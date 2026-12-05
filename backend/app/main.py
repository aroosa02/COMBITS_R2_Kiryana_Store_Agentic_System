from __future__ import annotations

import json
import secrets
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, PlainTextResponse, Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .agent.llm_client import GroqModelClient
from .agent.orchestrator import handle_inbound_message
from .config import Settings, get_settings
from .db import Base, SessionLocal, engine, get_db
from .models import (
    AliasOverride,
    Customer,
    Decision,
    LedgerEntry,
    Message,
    Order,
    OrderLine,
    OrderVersion,
    PriceHistory,
    Product,
    StockMovement,
    TraceLog,
)
from .outputs.pdf_csv import build_csv_bom, generate_invoice_pdf_bytes
from .rules.matching import normalize_phrase
from .rules.phone import load_rules_config, validate_whatsapp_phone
from .rules.pricing import calculate_line_price, parse_bulk_and_loose_rule
from .services.order_service import (
    apply_order_edits_atomic,
    build_whatsapp_confirmation_text,
    get_customer_current_balance_paisa,
    milli_to_num,
    paisa_to_rs_num,
    serialize_order,
)
from .services.seed_import import (
    import_catalog_rows,
    import_customer_rows,
    import_history_rows,
    parse_rows_from_bytes,
    seed_from_data_dir,
)
from .services.whatsapp_cloud import (
    build_twiml_response,
    download_meta_media,
    download_twilio_media,
    is_meta_configured,
    is_twilio_configured,
    normalize_wa_to_intl,
    send_meta_whatsapp_reply,
    send_meta_whatsapp_text,
)

settings = get_settings()
_active_tokens: set[str] = set()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_from_data_dir(db, settings.data_dir, force_reset=False)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Kiryana Dost — Agentic Order & Shop Operations API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_model_client() -> GroqModelClient:
    return GroqModelClient(settings)


class LoginIn(BaseModel):
    pin: str


class PhoneValidateIn(BaseModel):
    phone: str


class StatusUpdateIn(BaseModel):
    status: str


class DecisionResolveIn(BaseModel):
    action: str  # approve | reject | correct | reply
    line_id: int | None = None
    sku: str | None = None
    quantity: float | None = None
    unit: str | None = None
    learn_scope: str | None = "customer"
    text: str | None = None


class ProductPatchIn(BaseModel):
    price: float | None = None
    bulk_min: float | None = None
    bulk_price: float | None = None
    stock: float | None = None
    reorder_level: float | None = None
    max_household_qty: float | None = None


class ResetIn(BaseModel):
    confirm: str


@app.get("/health")
def health(db: Session = Depends(get_db)):
    db_ok = db.query(Product).count() >= 0
    return {
        "db": "ok" if db_ok else "error",
        "stt": settings.stt_model if settings.groq_api_key else "missing_key",
        "vision": settings.vision_model if settings.groq_api_key else "missing_key",
        "llm": settings.llm_model if settings.groq_api_key else "missing_key",
    }


@app.post("/auth/login")
def login_owner(body: LoginIn):
    if body.pin != settings.owner_pin:
        raise HTTPException(status_code=401, detail="Invalid owner PIN.")
    token = secrets.token_urlsafe(24)
    _active_tokens.add(token)
    return {"token": token, "expires_at": "session"}


def _serialize_customer_summary(db: Session, c: Customer) -> dict:
    bal_paisa = get_customer_current_balance_paisa(db, c)
    orders = (
        db.query(Order)
        .filter(Order.customer_id == c.id, Order.status.in_(["new", "packed", "delivered"]))
        .order_by(Order.id.desc())
        .all()
    )
    usual_map: dict[str, dict] = {}
    for o in orders:
        for ln in o.lines:
            if not ln.removed and ln.sku not in usual_map:
                usual_map[ln.sku] = {
                    "sku": ln.sku,
                    "name_en": ln.name_en,
                    "name_ur": ln.name_ur,
                    "usual_qty": milli_to_num(ln.qty_milli),
                    "unit": ln.unit,
                }
    return {
        "id": c.id,
        "phone": c.phone,
        "name": c.name,
        "type": c.type,
        "preferred_lang": c.preferred_lang,
        "credit_limit": paisa_to_rs_num(c.credit_limit_paisa),
        "current_balance": paisa_to_rs_num(bal_paisa),
        "usual_items": list(usual_map.values()),
        "order_count": len(orders),
    }


@app.post("/chat/validate-phone")
def validate_phone(body: PhoneValidateIn, db: Session = Depends(get_db)):
    rules = load_rules_config(settings.data_dir)
    # Try normalized match in DB to check has_whatsapp flag
    pre = validate_whatsapp_phone(body.phone, rules)
    existing = None
    if pre.normalized:
        existing = db.query(Customer).filter(Customer.phone == pre.normalized).first()

    res = validate_whatsapp_phone(
        body.phone,
        rules,
        db_has_whatsapp=existing.has_whatsapp if existing else None,
    )
    return {
        "valid_11_digit": res.valid_11_digit,
        "normalized_phone": res.normalized,
        "has_whatsapp": res.has_whatsapp,
        "message_en": res.message_en,
        "message_ur": res.message_ur,
        "customer": _serialize_customer_summary(db, existing) if (existing and res.has_whatsapp) else None,
    }


@app.get("/chat/{phone}/messages")
def get_chat_messages(phone: str, after_id: int | None = None, db: Session = Depends(get_db)):
    rules = load_rules_config(settings.data_dir)
    check = validate_whatsapp_phone(phone, rules)
    if not check.valid_11_digit:
        raise HTTPException(status_code=400, detail={"error": {"code": check.error_code, "message": check.message_en}})

    cust = db.query(Customer).filter(Customer.phone == check.normalized).first()
    if not cust:
        return {"messages": [], "customer": None, "active_order": None}

    q = db.query(Message).filter(Message.customer_id == cust.id)
    if after_id:
        q = q.filter(Message.id > after_id)
    msgs = q.order_by(Message.id.asc()).all()

    out_msgs = []
    for m in msgs:
        ext_items = []
        if m.extracted_json:
            try:
                ext_data = json.loads(m.extracted_json)
                for l in ext_data.get("lines", []):
                    ext_items.append(
                        {
                            "item": l.get("item"),
                            "quantity": l.get("quantity_text"),
                            "unit": l.get("unit_text"),
                            "brand": l.get("brand"),
                            "confidence": l.get("confidence"),
                        }
                    )
            except Exception:
                pass

        ord_obj = db.get(Order, m.order_id) if m.order_id else None
        out_msgs.append(
            {
                "id": m.id,
                "direction": m.direction,
                "kind": m.kind,
                "text": m.text,
                "transcript": m.transcript,
                "media_url": f"/api/media/{Path(m.media_path).name}" if m.media_path else None,
                "audio_duration_sec": m.audio_duration_sec,
                "extracted_items": ext_items,
                "reply": json.loads(m.reply_json) if m.reply_json else None,
                "order": serialize_order(db, ord_obj) if ord_obj else None,
                "flags": json.loads(m.flags_json) if m.flags_json else [],
                "trace_id": m.trace_id,
                "created_at": m.sent_at.isoformat() if m.sent_at else datetime.now(timezone.utc).isoformat(),
            }
        )

    active_order = (
        db.query(Order)
        .filter(Order.customer_id == cust.id)
        .order_by(Order.id.desc())
        .first()
    )
    return {
        "messages": out_msgs,
        "customer": _serialize_customer_summary(db, cust),
        "active_order": serialize_order(db, active_order) if active_order else None,
    }


@app.post("/chat/messages")
async def post_chat_message(
    phone: str = Form(...),
    text: str | None = Form(None),
    audio: UploadFile | None = File(None),
    image: UploadFile | None = File(None),
    client_id: str | None = Form(None),
    db: Session = Depends(get_db),
    model_client: GroqModelClient = Depends(get_model_client),
):
    audio_bytes: bytes | None = None
    audio_name: str | None = None
    image_bytes: bytes | None = None
    media_rel_path: str | None = None

    if audio is not None:
        audio_bytes = await audio.read()
        if len(audio_bytes) > 20 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="Audio file too large (max 20 MB).")
        ext = Path(audio.filename or "voice.webm").suffix or ".webm"
        fname = f"{uuid.uuid4().hex}{ext}"
        dest = settings.uploads_dir / fname
        dest.write_bytes(audio_bytes)
        audio_name = audio.filename or fname
        media_rel_path = fname

    elif image is not None:
        image_bytes = await image.read()
        if len(image_bytes) > 15 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="Image file too large (max 15 MB).")
        ext = Path(image.filename or "list.jpg").suffix or ".jpg"
        fname = f"{uuid.uuid4().hex}{ext}"
        dest = settings.uploads_dir / fname
        dest.write_bytes(image_bytes)
        media_rel_path = fname

    elif not (text and text.strip()):
        raise HTTPException(status_code=422, detail="Provide text, audio, or image.")

    try:
        return await handle_inbound_message(
            db=db,
            settings=settings,
            model_client=model_client,
            raw_phone=phone,
            text=text,
            audio_bytes=audio_bytes,
            audio_filename=audio_name,
            image_bytes=image_bytes,
            media_rel_url=media_rel_path,
            client_id=client_id,
        )
    except ValueError as ve:
        raw = str(ve)
        if "::" in raw:
            code, msg = raw.split("::", 1)
            raise HTTPException(status_code=422, detail={"error": {"code": code, "message": msg}})
        raise HTTPException(status_code=422, detail=raw)


@app.get("/media/{filename}")
def get_media(filename: str):
    safe_name = Path(filename).name
    target = settings.uploads_dir / safe_name
    if not target.exists():
        raise HTTPException(status_code=404, detail="Media file not found.")
    return FileResponse(target)


@app.get("/decisions")
def list_decisions(status: str = "pending", db: Session = Depends(get_db)):
    rows = (
        db.query(Decision)
        .filter(Decision.status == status)
        .order_by(Decision.id.desc())
        .all()
    )
    prods = [
        {"sku": p.sku, "name": p.name, "price": paisa_to_rs_num(p.price_paisa)}
        for p in db.query(Product).filter(Product.active.is_(True)).all()
    ]
    out = []
    for d in rows:
        cust = db.get(Customer, d.customer_id) if d.customer_id else None
        out.append(
            {
                "id": d.id,
                "type": d.type,
                "status": d.status,
                "order_id": d.order_id,
                "customer_id": d.customer_id,
                "customer_name": cust.name if cust else None,
                "customer_phone": cust.phone if cust else None,
                "reason": d.reason,
                "values": json.loads(d.values_json or "{}"),
                "message_text": d.message_text,
                "media_url": f"/api/media/{Path(d.media_path).name}" if d.media_path else None,
                "suggested_skus": json.loads(d.suggested_skus_json or "[]") or prods[:6],
                "created_at": d.created_at.isoformat() if d.created_at else None,
                "resolved_at": d.resolved_at.isoformat() if d.resolved_at else None,
            }
        )
    return out


@app.post("/decisions/{decision_id}/resolve")
async def resolve_decision(decision_id: int, body: DecisionResolveIn, db: Session = Depends(get_db)):
    dec = db.get(Decision, decision_id)
    if not dec:
        raise HTTPException(status_code=404, detail="Decision not found.")
    if dec.status != "pending":
        ord_obj = db.get(Order, dec.order_id) if dec.order_id else None
        return {
            "decision": {"id": dec.id, "status": dec.status, "type": dec.type, "reason": dec.reason, "created_at": dec.created_at.isoformat()},
            "order": serialize_order(db, ord_obj) if ord_obj else None,
            "learned": False,
        }

    learned = False
    now = datetime.now(timezone.utc)
    ord_obj = db.get(Order, dec.order_id) if dec.order_id else None

    if body.action == "approve":
        if dec.type == "packed_edit" and ord_obj:
            vals = json.loads(dec.values_json or "{}")
            ops = vals.get("operations", [])
            ok, msg, ord_obj = apply_order_edits_atomic(db, ord_obj, ops, allow_if_packed=True)
            if not ok:
                raise HTTPException(status_code=409, detail=msg)
        elif ord_obj and ord_obj.status == "needs_clarification":
            # Re-check stock & commit held order atomically
            for ln in ord_obj.lines:
                if ln.removed:
                    continue
                prod = db.get(Product, ln.sku)
                needed = round(ln.qty_milli / 12) if (ln.unit == "piece" and prod and prod.unit == "dozen") else ln.qty_milli
                if not prod or prod.stock_milli < needed:
                    raise HTTPException(
                        status_code=409,
                        detail=f"Only {milli_to_num(prod.stock_milli) if prod else 0} left for {ln.name_en}.",
                    )
            for ln in ord_obj.lines:
                if ln.removed:
                    continue
                prod = db.get(Product, ln.sku)
                needed = round(ln.qty_milli / 12) if (ln.unit == "piece" and prod and prod.unit == "dozen") else ln.qty_milli
                prod.stock_milli -= needed
                db.add(StockMovement(sku=prod.sku, delta_milli=-needed, reason=f"owner_approve:#{ord_obj.id}", order_id=ord_obj.id))

            ord_obj.status = "new"
            ord_obj.confirmed_at = now
            ord_obj.reason = None
            if ord_obj.payment == "credit":
                prev_bal = get_customer_current_balance_paisa(db, ord_obj.customer)
                db.add(
                    LedgerEntry(
                        customer_id=ord_obj.customer_id,
                        order_id=ord_obj.id,
                        debit_paisa=ord_obj.total_paisa,
                        credit_paisa=0,
                        balance_after_paisa=prev_bal + ord_obj.total_paisa,
                        note=f"Owner approved Order #{ord_obj.id}",
                    )
                )
            ord_obj.whatsapp_confirmation = build_whatsapp_confirmation_text(ord_obj)

        dec.status = "approved"
        dec.resolved_at = now

    elif body.action == "correct":
        if not body.sku:
            raise HTTPException(status_code=422, detail="SKU required for correction.")
        prod = db.get(Product, body.sku)
        if not prod:
            raise HTTPException(status_code=404, detail="Product SKU not found.")

        # Persist correction into AliasOverride so bot learns for future messages
        phrase_source = dec.message_text or ""
        if ord_obj and ord_obj.lines:
            phrase_source = ord_obj.lines[0].raw_phrase or phrase_source
        phrase_norm = normalize_phrase(phrase_source)
        if phrase_norm:
            scope_cust_id = dec.customer_id if body.learn_scope == "customer" else None
            existing_ovr = (
                db.query(AliasOverride)
                .filter(AliasOverride.customer_id == scope_cust_id, AliasOverride.phrase_norm == phrase_norm)
                .first()
            )
            if existing_ovr:
                existing_ovr.sku = prod.sku
            else:
                db.add(AliasOverride(customer_id=scope_cust_id, phrase_norm=phrase_norm, sku=prod.sku))
            learned = True

        if ord_obj and ord_obj.lines:
            target_line = ord_obj.lines[0]
            new_qty_milli = int(Decimal(str(body.quantity)) * 1000) if body.quantity else target_line.qty_milli
            target_line.sku = prod.sku
            target_line.name_en = prod.name
            target_line.name_ur = prod.name_ur
            target_line.qty_milli = new_qty_milli
            priced = calculate_line_price(
                qty_milli=new_qty_milli,
                unit=target_line.unit,
                sku_unit=prod.unit,
                price_paisa=prod.price_paisa,
                bulk_min_milli=prod.bulk_min_milli,
                bulk_price_paisa=prod.bulk_price_paisa,
                loose_price_paisa=prod.loose_price_paisa,
            )
            target_line.unit_price_paisa = priced.unit_price_paisa
            target_line.line_total_paisa = priced.line_total_paisa
            ord_obj.total_paisa = sum(ln.line_total_paisa for ln in ord_obj.lines if not ln.removed)
            ord_obj.subtotal_paisa = ord_obj.total_paisa
            ord_obj.status = "new"
            ord_obj.confirmed_at = now
            ord_obj.whatsapp_confirmation = build_whatsapp_confirmation_text(ord_obj)

        dec.status = "corrected"
        dec.resolved_at = now

    elif body.action == "reply":
        if dec.customer_id and body.text:
            db.add(
                Message(
                    customer_id=dec.customer_id,
                    direction="outbound",
                    kind="text",
                    text=body.text,
                    reply_json=json.dumps({"text": body.text, "kind": "ack", "options": []}),
                )
            )
        dec.status = "replied"
        dec.resolved_at = now

    elif body.action == "reject":
        if ord_obj and ord_obj.status == "needs_clarification":
            ord_obj.status = "cancelled"
        dec.status = "rejected"
        dec.resolved_at = now
    else:
        raise HTTPException(status_code=422, detail="Unknown decision action.")

    dec.resolution_json = json.dumps(body.model_dump())
    db.commit()

    if is_meta_configured(settings):
        cust = db.get(Customer, dec.customer_id) if dec.customer_id else None
        if cust:
            push_text = None
            if body.action == "approve" and ord_obj:
                push_text = ord_obj.whatsapp_confirmation or f"Order #{ord_obj.id} has been approved by Kiryana Dost!"
            elif body.action == "correct" and ord_obj:
                push_text = ord_obj.whatsapp_confirmation or f"Order #{ord_obj.id} updated by owner."
            elif body.action == "reply" and body.text:
                push_text = body.text
            elif body.action == "reject" and ord_obj:
                push_text = f"Order #{ord_obj.id} could not be approved. Please call or message the shop."
            if push_text:
                await send_meta_whatsapp_text(settings, cust.phone, push_text)

    return {
        "decision": {"id": dec.id, "status": dec.status, "type": dec.type, "reason": dec.reason, "created_at": dec.created_at.isoformat()},
        "order": serialize_order(db, ord_obj) if ord_obj else None,
        "learned": learned,
    }


@app.get("/orders")
def list_orders(status: str | None = None, db: Session = Depends(get_db)):
    q = db.query(Order)
    if status:
        q = q.filter(Order.status == status)
    orders = q.order_by(Order.id.desc()).all()
    return [serialize_order(db, o) for o in orders]


@app.get("/orders/{order_id}")
def get_order(order_id: int, db: Session = Depends(get_db)):
    ord_obj = db.get(Order, order_id)
    if not ord_obj:
        raise HTTPException(status_code=404, detail="Order not found.")
    return serialize_order(db, ord_obj, include_versions=True)


@app.post("/orders/{order_id}/status")
async def update_order_status(order_id: int, body: StatusUpdateIn, db: Session = Depends(get_db)):
    ord_obj = db.get(Order, order_id)
    if not ord_obj:
        raise HTTPException(status_code=404, detail="Order not found.")
    allowed = {
        "new": {"packed", "cancelled"},
        "packed": {"delivered"},
        "needs_clarification": {"cancelled"},
    }
    if body.status not in allowed.get(ord_obj.status, set()):
        raise HTTPException(
            status_code=409,
            detail=f"Cannot move order from '{ord_obj.status}' to '{body.status}'.",
        )
    ord_obj.status = body.status
    db.commit()

    if is_meta_configured(settings) and ord_obj.customer:
        status_note = {
            "packed": f"Order #{ord_obj.id} is packed and getting ready for delivery! Total: Rs {paisa_to_rs_num(ord_obj.total_paisa)}.",
            "delivered": f"Order #{ord_obj.id} has been delivered. Thank you for shopping with Kiryana Dost!",
            "cancelled": f"Order #{ord_obj.id} was cancelled.",
        }.get(body.status)
        if status_note:
            await send_meta_whatsapp_text(settings, ord_obj.customer.phone, status_note)

    return serialize_order(db, ord_obj)


@app.get("/orders/{order_id}/invoice.pdf")
def get_order_pdf(
    order_id: int,
    version: int | None = None,
    lang: str = "bilingual",
    db: Session = Depends(get_db),
):
    ord_obj = db.get(Order, order_id)
    if not ord_obj:
        raise HTTPException(status_code=404, detail="Order not found.")
    serialized = serialize_order(db, ord_obj, include_versions=True)
    if version is not None and serialized.get("versions"):
        matched_v = next((v for v in serialized["versions"] if v["version"] == version), None)
        if matched_v:
            serialized["lines"] = matched_v["lines"]
            serialized["total"] = matched_v["total"]
            serialized["version"] = matched_v["version"]

    pdf_bytes = generate_invoice_pdf_bytes(serialized, settings.pdfs_dir, lang_mode=lang)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="invoice-{order_id}-v{serialized["version"]}.pdf"'},
    )


@app.get("/customers")
def list_customers(q: str | None = None, db: Session = Depends(get_db)):
    query = db.query(Customer)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter((Customer.name.ilike(like)) | (Customer.phone.ilike(like)))
    return [_serialize_customer_summary(db, c) for c in query.order_by(Customer.id.asc()).all()]


@app.get("/customers/{customer_id}")
def get_customer_detail(customer_id: int, db: Session = Depends(get_db)):
    c = db.get(Customer, customer_id)
    if not c:
        raise HTTPException(status_code=404, detail="Customer not found.")
    base = _serialize_customer_summary(db, c)
    orders = db.query(Order).filter(Order.customer_id == c.id).order_by(Order.id.desc()).all()
    ledger = db.query(LedgerEntry).filter(LedgerEntry.customer_id == c.id).order_by(LedgerEntry.id.desc()).all()
    base["past_orders"] = [serialize_order(db, o) for o in orders]
    base["ledger"] = [
        {
            "id": l.id,
            "order_id": l.order_id,
            "debit": paisa_to_rs_num(l.debit_paisa),
            "credit": paisa_to_rs_num(l.credit_paisa),
            "balance_after": paisa_to_rs_num(l.balance_after_paisa),
            "note": l.note,
            "created_at": l.created_at.isoformat() if l.created_at else "",
        }
        for l in ledger
    ]
    return base


@app.get("/products")
def list_products(low_only: bool = False, db: Session = Depends(get_db)):
    q = db.query(Product).filter(Product.active.is_(True))
    items = q.order_by(Product.sku.asc()).all()
    out = []
    for p in items:
        if low_only and p.stock_milli > p.reorder_milli:
            continue
        out.append(
            {
                "sku": p.sku,
                "name": p.name,
                "name_ur": p.name_ur,
                "aliases": json.loads(p.aliases_json or "[]"),
                "category": p.category,
                "unit": p.unit,
                "price": paisa_to_rs_num(p.price_paisa),
                "bulk_min": milli_to_num(p.bulk_min_milli) if p.bulk_min_milli else None,
                "bulk_price": paisa_to_rs_num(p.bulk_price_paisa) if p.bulk_price_paisa else None,
                "bulk_rule_text": p.bulk_rule_text,
                "stock": milli_to_num(p.stock_milli),
                "reorder_level": milli_to_num(p.reorder_milli),
                "max_household_qty": milli_to_num(p.max_household_milli) if p.max_household_milli else None,
                "active": p.active,
            }
        )
    return out


@app.patch("/products/{sku}")
def patch_product(sku: str, body: ProductPatchIn, db: Session = Depends(get_db)):
    p = db.get(Product, sku)
    if not p:
        raise HTTPException(status_code=404, detail="Product not found.")
    if body.price is not None:
        p.price_paisa = int(Decimal(str(body.price)) * 100)
        db.add(PriceHistory(sku=p.sku, price_paisa=p.price_paisa, bulk_min_milli=p.bulk_min_milli, bulk_price_paisa=p.bulk_price_paisa))
    if body.stock is not None:
        new_milli = int(Decimal(str(body.stock)) * 1000)
        if new_milli < 0:
            raise HTTPException(status_code=422, detail="Stock cannot be negative.")
        delta = new_milli - p.stock_milli
        p.stock_milli = new_milli
        db.add(StockMovement(sku=p.sku, delta_milli=delta, reason="owner_manual_edit"))
    if body.reorder_level is not None:
        p.reorder_milli = int(Decimal(str(body.reorder_level)) * 1000)
    db.commit()
    return {
        "sku": p.sku,
        "name": p.name,
        "price": paisa_to_rs_num(p.price_paisa),
        "stock": milli_to_num(p.stock_milli),
    }


@app.get("/summary/daily")
def daily_summary(db: Session = Depends(get_db)):
    today_local = datetime.now(settings.tz).date()
    confirmed = (
        db.query(Order)
        .filter(Order.status.in_(["new", "packed", "delivered"]))
        .all()
    )
    today_orders = [
        o for o in confirmed
        if (o.confirmed_at or o.created_at).astimezone(settings.tz).date() == today_local
    ]
    sales_paisa = sum(o.total_paisa for o in today_orders)
    cash_paisa = sum(o.total_paisa for o in today_orders if o.payment == "cash")
    credit_paisa = sum(o.total_paisa for o in today_orders if o.payment == "credit")

    low_count = (
        db.query(Product)
        .filter(Product.active.is_(True), Product.stock_milli <= Product.reorder_milli)
        .count()
    )
    credit_outstanding_paisa = sum(
        get_customer_current_balance_paisa(db, c) for c in db.query(Customer).all()
    )
    pending_decisions = db.query(Decision).filter(Decision.status == "pending").count()

    item_totals: dict[str, int] = {}
    for o in today_orders:
        for ln in o.lines:
            if not ln.removed:
                item_totals[ln.name_en] = item_totals.get(ln.name_en, 0) + ln.line_total_paisa

    top_items = []
    if sales_paisa > 0:
        for name, amt in sorted(item_totals.items(), key=lambda x: x[1], reverse=True)[:5]:
            top_items.append(
                {
                    "name": name,
                    "share_pct": round((amt / sales_paisa) * 100, 1),
                    "amount": paisa_to_rs_num(amt),
                }
            )

    hourly: dict[str, int] = {}
    for o in today_orders:
        hr = (o.confirmed_at or o.created_at).astimezone(settings.tz).strftime("%H:00")
        hourly[hr] = hourly.get(hr, 0) + o.total_paisa
    hourly_sales = [{"label": k, "amount": paisa_to_rs_num(v)} for k, v in sorted(hourly.items())]

    return {
        "orders_today": len(today_orders),
        "sales_today": paisa_to_rs_num(sales_paisa),
        "cash_total": paisa_to_rs_num(cash_paisa),
        "credit_total": paisa_to_rs_num(credit_paisa),
        "low_stock_count": low_count,
        "credit_outstanding": paisa_to_rs_num(credit_outstanding_paisa),
        "pending_decisions": pending_decisions,
        "hourly_sales": hourly_sales,
        "top_items": top_items,
    }


@app.get("/exports/stock.csv")
def export_stock_csv(db: Session = Depends(get_db)):
    rows = []
    for p in db.query(Product).filter(Product.active.is_(True)).order_by(Product.sku.asc()).all():
        rows.append([p.sku, p.name, p.name_ur, p.unit, paisa_to_rs_num(p.price_paisa), milli_to_num(p.stock_milli), milli_to_num(p.reorder_milli), p.bulk_rule_text])
    csv_bytes = build_csv_bom(["SKU", "Item Name", "Urdu Name", "Unit", "Price (Rs)", "Stock", "Reorder Level", "Bulk Rule"], rows)
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="stock.csv"'},
    )


@app.get("/exports/sales.csv")
def export_sales_csv(db: Session = Depends(get_db)):
    rows = []
    for o in db.query(Order).filter(Order.status.in_(["new", "packed", "delivered"])).order_by(Order.id.desc()).all():
        rows.append([o.id, o.customer.phone, o.customer.name, o.status, o.version, o.payment, paisa_to_rs_num(o.total_paisa), o.delivery_date, (o.confirmed_at or o.created_at).isoformat()])
    csv_bytes = build_csv_bom(["Order ID", "Phone", "Customer", "Status", "Version", "Payment", "Total (Rs)", "Delivery", "Timestamp"], rows)
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="sales.csv"'},
    )


@app.get("/exports/ledger.csv")
def export_ledger_csv(db: Session = Depends(get_db)):
    rows = []
    for l in db.query(LedgerEntry).order_by(LedgerEntry.id.desc()).all():
        cust = db.get(Customer, l.customer_id)
        rows.append([l.id, cust.phone if cust else "", cust.name if cust else "", l.order_id or "", paisa_to_rs_num(l.debit_paisa), paisa_to_rs_num(l.credit_paisa), paisa_to_rs_num(l.balance_after_paisa), l.note, l.created_at.isoformat()])
    csv_bytes = build_csv_bom(["Entry ID", "Phone", "Customer", "Order ID", "Debit (Rs)", "Credit (Rs)", "Balance After (Rs)", "Note", "Timestamp"], rows)
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="ledger.csv"'},
    )


@app.get("/trace")
def get_traces(phone: str | None = None, message_id: int | None = None, limit: int = Query(40, le=200), db: Session = Depends(get_db)):
    q = db.query(TraceLog)
    if phone:
        q = q.filter(TraceLog.phone.ilike(f"%{phone.strip()}%"))
    if message_id:
        q = q.filter(TraceLog.message_id == message_id)
    traces = q.order_by(TraceLog.id.desc()).limit(limit).all()
    return [
        {
            "id": tr.id,
            "message_id": tr.message_id,
            "phone": tr.phone,
            "kind": tr.kind,
            "raw_text": tr.raw_text,
            "detected_language": tr.detected_language,
            "extracted_json": json.loads(tr.extracted_json) if tr.extracted_json else None,
            "flags": json.loads(tr.flags_json or "[]"),
            "total_ms": tr.total_ms,
            "total_tokens_in": tr.total_tokens_in,
            "total_tokens_out": tr.total_tokens_out,
            "steps": json.loads(tr.steps_json or "[]"),
            "created_at": tr.created_at.isoformat() if tr.created_at else None,
        }
        for tr in traces
    ]


@app.post("/admin/import")
async def admin_import(
    catalog: UploadFile | None = File(None),
    customers: UploadFile | None = File(None),
    history: UploadFile | None = File(None),
    dry_run: bool = Form(False),
    db: Session = Depends(get_db),
):
    rules = load_rules_config(settings.data_dir)
    counts: dict[str, int] = {}
    errors: list[dict] = []

    if catalog is not None:
        rows = parse_rows_from_bytes(await catalog.read(), catalog.filename or "catalog.csv")
        cnt, errs = import_catalog_rows(db, rows, dry_run=dry_run)
        counts["catalog"] = cnt
        errors.extend(errs)

    if customers is not None:
        rows = parse_rows_from_bytes(await customers.read(), customers.filename or "customers.csv")
        cnt, errs = import_customer_rows(db, rows, rules, dry_run=dry_run)
        counts["customers"] = cnt
        errors.extend(errs)

    if history is not None:
        rows = parse_rows_from_bytes(await history.read(), history.filename or "history.json")
        cnt, errs = import_history_rows(db, rows, rules, dry_run=dry_run)
        counts["history"] = cnt
        errors.extend(errs)

    if errors or dry_run:
        db.rollback()
    else:
        db.commit()

    return {"counts": counts, "warnings": [], "errors": errors}


@app.post("/admin/replay")
async def admin_replay(
    messages_file: UploadFile = File(...),
    db: Session = Depends(get_db),
    model_client: GroqModelClient = Depends(get_model_client),
):
    rows = parse_rows_from_bytes(await messages_file.read(), messages_file.filename or "messages.json")
    results = []
    for row in rows:
        phone = str(row.get("phone") or row.get("sender") or "")
        text = row.get("text") or row.get("message")
        try:
            res = await handle_inbound_message(
                db=db,
                settings=settings,
                model_client=model_client,
                raw_phone=phone,
                text=str(text) if text is not None else None,
            )
            results.append({"phone": phone, "ok": True, "result": res})
        except Exception as exc:
            results.append({"phone": phone, "ok": False, "error": str(exc)})
    return {"processed": len(results), "results": results}


@app.post("/admin/reset")
def admin_reset(body: ResetIn, db: Session = Depends(get_db)):
    if body.confirm.strip() != "RESET":
        raise HTTPException(status_code=400, detail='Confirm must equal "RESET".')
    seed_from_data_dir(db, settings.data_dir, force_reset=True)
    return {"ok": True}


# ---------------------------------------------------------------------------
# Real WhatsApp Interactive Bot Webhooks (Meta Cloud API + Twilio Sandbox)
# ---------------------------------------------------------------------------


@app.get("/webhooks/whatsapp/status")
def whatsapp_webhook_status():
    return {
        "meta_configured": is_meta_configured(settings),
        "twilio_configured": is_twilio_configured(settings),
        "bot_number": normalize_wa_to_intl(settings.whatsapp_bot_number) if settings.whatsapp_bot_number else None,
        "verify_token_configured": bool(settings.whatsapp_verify_token),
        "endpoints": {
            "meta_webhook": "/api/webhooks/whatsapp",
            "twilio_webhook": "/api/webhooks/whatsapp/twilio",
        },
    }


@app.get("/webhooks/whatsapp")
def verify_meta_whatsapp_webhook(
    mode: str | None = Query(None, alias="hub.mode"),
    token: str | None = Query(None, alias="hub.verify_token"),
    challenge: str | None = Query(None, alias="hub.challenge"),
):
    if mode == "subscribe" and token == settings.whatsapp_verify_token and challenge is not None:
        return PlainTextResponse(content=challenge, status_code=200)
    raise HTTPException(status_code=403, detail="WhatsApp webhook verify token mismatch.")


def _extract_meta_message_text(msg: dict) -> str | None:
    msg_type = msg.get("type")
    if msg_type == "text":
        return (msg.get("text") or {}).get("body")
    if msg_type == "button":
        return (msg.get("button") or {}).get("text")
    if msg_type == "interactive":
        inter = msg.get("interactive") or {}
        if inter.get("type") == "button_reply":
            return (inter.get("button_reply") or {}).get("title")
        if inter.get("type") == "list_reply":
            return (inter.get("list_reply") or {}).get("title")
    return None


@app.post("/webhooks/whatsapp")
async def receive_meta_whatsapp_webhook(
    request: Request,
    db: Session = Depends(get_db),
    model_client: GroqModelClient = Depends(get_model_client),
):
    try:
        payload = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON webhook payload.")

    processed: list[dict] = []
    for entry in payload.get("entry") or []:
        for change in entry.get("changes") or []:
            value = change.get("value") or {}
            for msg in value.get("messages") or []:
                sender_raw = str(msg.get("from") or "")
                wa_msg_id = str(msg.get("id") or "")
                msg_type = str(msg.get("type") or "")

                text_val = _extract_meta_message_text(msg)
                audio_bytes = None
                audio_name = None
                image_bytes = None
                media_rel_path = None

                if msg_type in {"audio", "voice"}:
                    media_id = str((msg.get(msg_type) or {}).get("id") or "")
                    downloaded = await download_meta_media(settings, media_id)
                    if downloaded:
                        audio_bytes, mime = downloaded
                        ext = ".ogg" if "ogg" in mime else ".mp3" if "mpeg" in mime else ".webm"
                        fname = f"{uuid.uuid4().hex}{ext}"
                        (settings.uploads_dir / fname).write_bytes(audio_bytes)
                        audio_name = fname
                        media_rel_path = fname
                    else:
                        text_val = text_val or "Voice note received"
                elif msg_type == "image":
                    img_obj = msg.get("image") or {}
                    media_id = str(img_obj.get("id") or "")
                    caption = img_obj.get("caption")
                    downloaded = await download_meta_media(settings, media_id)
                    if downloaded:
                        image_bytes, mime = downloaded
                        ext = ".png" if "png" in mime else ".jpg"
                        fname = f"{uuid.uuid4().hex}{ext}"
                        (settings.uploads_dir / fname).write_bytes(image_bytes)
                        media_rel_path = fname
                        if caption and not text_val:
                            text_val = caption
                    else:
                        text_val = caption or text_val or "Image received"

                if not sender_raw or (not text_val and audio_bytes is None and image_bytes is None):
                    continue

                try:
                    result = await handle_inbound_message(
                        db=db,
                        settings=settings,
                        model_client=model_client,
                        raw_phone=sender_raw,
                        text=text_val,
                        audio_bytes=audio_bytes,
                        audio_filename=audio_name,
                        image_bytes=image_bytes,
                        media_rel_url=media_rel_path,
                        client_id=wa_msg_id or None,
                    )
                    send_results = []
                    for rep in result.get("replies") or []:
                        send_res = await send_meta_whatsapp_reply(settings, sender_raw, rep)
                        send_results.append(send_res)
                    processed.append(
                        {
                            "from": sender_raw,
                            "message_id": result.get("message_id"),
                            "replies": result.get("replies"),
                            "delivery": send_results,
                        }
                    )
                except ValueError as ve:
                    err_txt = str(ve).split("::", 1)[-1]
                    await send_meta_whatsapp_text(settings, sender_raw, err_txt)
                    processed.append({"from": sender_raw, "error": err_txt})

    return {"ok": True, "processed_count": len(processed), "processed": processed}


@app.post("/webhooks/whatsapp/twilio")
async def receive_twilio_whatsapp_webhook(
    request: Request,
    db: Session = Depends(get_db),
    model_client: GroqModelClient = Depends(get_model_client),
):
    form = await request.form()
    sender_raw = str(form.get("From") or "").replace("whatsapp:", "").strip()
    body_text = str(form.get("Body") or "").strip()
    msg_sid = str(form.get("MessageSid") or "") or None
    try:
        num_media = int(str(form.get("NumMedia") or "0"))
    except ValueError:
        num_media = 0

    audio_bytes = None
    audio_name = None
    image_bytes = None
    media_rel_path = None

    if num_media > 0:
        media_url = str(form.get("MediaUrl0") or "")
        media_mime = str(form.get("MediaContentType0") or "").lower()
        dl = await download_twilio_media(settings, media_url)
        if dl:
            if media_mime.startswith("audio/") or "ogg" in media_mime:
                audio_bytes = dl
                ext = ".ogg" if "ogg" in media_mime else ".mp3"
                fname = f"{uuid.uuid4().hex}{ext}"
                (settings.uploads_dir / fname).write_bytes(dl)
                audio_name = fname
                media_rel_path = fname
            elif media_mime.startswith("image/"):
                image_bytes = dl
                ext = ".png" if "png" in media_mime else ".jpg"
                fname = f"{uuid.uuid4().hex}{ext}"
                (settings.uploads_dir / fname).write_bytes(dl)
                media_rel_path = fname

    if not sender_raw:
        twiml = build_twiml_response([{"text": "Sender phone missing.", "options": []}])
        return Response(content=twiml, media_type="application/xml")

    try:
        result = await handle_inbound_message(
            db=db,
            settings=settings,
            model_client=model_client,
            raw_phone=sender_raw,
            text=body_text or None,
            audio_bytes=audio_bytes,
            audio_filename=audio_name,
            image_bytes=image_bytes,
            media_rel_url=media_rel_path,
            client_id=msg_sid,
        )
        twiml = build_twiml_response(result.get("replies") or [])
    except ValueError as ve:
        err_txt = str(ve).split("::", 1)[-1]
        twiml = build_twiml_response([{"text": err_txt, "options": []}])

    return Response(content=twiml, media_type="application/xml")
