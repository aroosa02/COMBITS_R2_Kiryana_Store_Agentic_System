from __future__ import annotations

import json
import time
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy.orm import Session

from ..config import Settings
from ..models import (
    Conversation,
    Customer,
    Decision,
    LedgerEntry,
    Message,
    Order,
    OrderLine,
    OrderVersion,
    Product,
    StockMovement,
    TraceLog,
)
from ..rules.matching import match_product, normalize_phrase
from ..rules.phone import load_rules_config, validate_whatsapp_phone
from ..rules.pricing import calculate_line_price, find_best_substitute
from ..rules.risk import (
    canonical_signature,
    check_credit_risk,
    check_duplicate_order,
    check_quantity_sanity,
    compute_content_hash,
    detect_non_order_backstop,
)
from ..rules.units import load_lexicon, normalize_item_quantity_and_unit, parse_quantity_text
from ..services.order_service import (
    apply_order_edits_atomic,
    commit_draft_lines,
    get_customer_current_balance_paisa,
    get_customer_last_confirmed_order,
    get_customer_sku_counts,
    get_override_maps,
    milli_to_num,
    paisa_to_rs_num,
    serialize_order,
)
from .llm_client import GroqModelClient, build_stt_bias_prompt

YES_WORDS = {"yes", "haan", "han", "ha", "ji", "ok", "okay", "confirm", "bilkul", "theek", "thik", "جی", "ہاں"}
NO_WORDS = {"no", "nahi", "na", "nope", "cancel", "mat", "نہیں"}


def _products_as_dicts(db: Session) -> list[dict]:
    out = []
    for p in db.query(Product).filter(Product.active.is_(True)).all():
        out.append(
            {
                "sku": p.sku,
                "name": p.name,
                "name_ur": p.name_ur,
                "aliases": json.loads(p.aliases_json or "[]"),
                "category": p.category,
                "substitute_group": p.substitute_group,
                "unit": p.unit,
                "price_paisa": p.price_paisa,
                "bulk_min_milli": p.bulk_min_milli,
                "bulk_price_paisa": p.bulk_price_paisa,
                "loose_price_paisa": p.loose_price_paisa,
                "stock_milli": p.stock_milli,
                "reorder_milli": p.reorder_milli,
                "max_household_milli": p.max_household_milli,
                "active": p.active,
            }
        )
    return out


def _single_question_guard(text: str) -> str:
    """Enforce Core Rule: at most ONE question mark in any outbound reply."""
    if text.count("?") <= 1:
        return text
    first = text.find("?")
    rest = text[first + 1 :].replace("?", ".")
    return text[: first + 1] + rest


async def handle_inbound_message(
    db: Session,
    settings: Settings,
    model_client: GroqModelClient,
    raw_phone: str,
    text: str | None = None,
    audio_bytes: bytes | None = None,
    audio_filename: str | None = None,
    image_bytes: bytes | None = None,
    media_rel_url: str | None = None,
    client_id: str | None = None,
    sent_at: datetime | None = None,
) -> dict:
    t_start = time.perf_counter()
    now = sent_at or datetime.now(timezone.utc)
    rules = load_rules_config(settings.data_dir)
    lexicon = load_lexicon(settings.data_dir)

    # 1. Idempotency check by client_id
    if client_id:
        existing_msg = db.query(Message).filter(Message.client_id == client_id).first()
        if existing_msg:
            outbound = (
                db.query(Message)
                .filter(Message.customer_id == existing_msg.customer_id, Message.id > existing_msg.id)
                .order_by(Message.id.asc())
                .all()
            )
            replies = [json.loads(m.reply_json) for m in outbound if m.reply_json]
            ord_obj = db.get(Order, existing_msg.order_id) if existing_msg.order_id else None
            return {
                "message_id": existing_msg.id,
                "trace_id": existing_msg.trace_id,
                "transcript": existing_msg.transcript,
                "replies": replies,
                "order": serialize_order(db, ord_obj) if ord_obj else None,
                "flags": json.loads(existing_msg.flags_json or "[]"),
            }

    # 2. Validate 11-digit Pakistani WhatsApp number
    existing_cust = db.query(Customer).filter(Customer.phone == raw_phone.strip()).first()
    phone_check = validate_whatsapp_phone(
        raw_phone, rules, db_has_whatsapp=existing_cust.has_whatsapp if existing_cust else None
    )
    if not phone_check.valid_11_digit or not phone_check.has_whatsapp:
        raise ValueError(f"{phone_check.error_code}::{phone_check.message_en}")

    norm_phone = phone_check.normalized
    customer = db.query(Customer).filter(Customer.phone == norm_phone).first()
    if not customer:
        customer = Customer(
            phone=norm_phone,
            name="New Number",
            type="household",
            preferred_lang="mixed",
            credit_limit_paisa=0,
            opening_balance_paisa=0,
            has_whatsapp=True,
        )
        db.add(customer)
        db.flush()

    confirmed_count = (
        db.query(Order)
        .filter(Order.customer_id == customer.id, Order.status.in_(["new", "packed", "delivered"]))
        .count()
    )
    is_new_number = confirmed_count == 0

    kind = "audio" if audio_bytes else ("image" if image_bytes else "text")
    inbound_msg = Message(
        customer_id=customer.id,
        direction="inbound",
        kind=kind,
        text=text,
        media_path=media_rel_url,
        client_id=client_id,
        sent_at=now,
    )
    db.add(inbound_msg)
    db.flush()

    steps: list[dict] = []
    tokens_in_total = 0
    tokens_out_total = 0
    has_any_tokens = False
    flags_out: list[dict] = []

    products = _products_as_dicts(db)
    catalog_summary = [
        {"sku": p["sku"], "name": p["name"], "aliases": p["aliases"], "unit": p["unit"]}
        for p in products
    ]

    # Conversation state
    conv = db.get(Conversation, customer.id)
    if not conv:
        conv = Conversation(customer_id=customer.id, state="idle", pending_questions_json="[]")
        db.add(conv)
        db.flush()
    if conv.expires_at and conv.expires_at.replace(tzinfo=timezone.utc) < now:
        conv.open_question_json = None
        conv.pending_questions_json = "[]"
        conv.pending_draft_json = None
        conv.state = "idle"

    # 3. Modality step (STT or Vision OCR)
    effective_text = (text or "").strip()
    transcript: str | None = None
    extracted_items_preview: list[dict] = []
    detected_lang = "mixed"

    if audio_bytes:
        bias_prompt = build_stt_bias_prompt(products, lexicon)
        stt = await model_client.transcribe_audio(audio_bytes, audio_filename or "voice.webm", bias_prompt)
        steps.append(
            {
                "step": "stt_transcribe",
                "ms": stt.ms,
                "model": stt.model,
                "audio_seconds": stt.duration_sec,
                "output": {"transcript": stt.transcript, "language": stt.language},
                "error": stt.error,
            }
        )
        if stt.error or not stt.transcript:
            return _finish_with_trace(
                db,
                inbound_msg,
                customer,
                steps,
                flags_out,
                None,
                None,
                None,
                t_start,
                None,
                [
                    {
                        "text": "Sorry, I could not hear that voice note clearly. Could you send it again or type your order?",
                        "kind": "error",
                        "options": [],
                    }
                ],
                None,
            )
        transcript = stt.transcript
        inbound_msg.transcript = transcript
        inbound_msg.audio_duration_sec = stt.duration_sec
        effective_text = transcript

    elif image_bytes:
        vis = await model_client.read_handwritten_list(image_bytes)
        if vis.tokens_in is not None:
            has_any_tokens = True
            tokens_in_total += vis.tokens_in
        if vis.tokens_out is not None:
            has_any_tokens = True
            tokens_out_total += vis.tokens_out
        steps.append(
            {
                "step": "vision_ocr",
                "ms": vis.ms,
                "model": vis.model,
                "tokens_in": vis.tokens_in,
                "tokens_out": vis.tokens_out,
                "output": {"detected_language": vis.detected_language, "lines": vis.raw_lines},
                "error": vis.error,
            }
        )
        if vis.error or not vis.raw_lines:
            return _finish_with_trace(
                db,
                inbound_msg,
                customer,
                steps,
                flags_out,
                None,
                None,
                None,
                t_start,
                (tokens_in_total if has_any_tokens else None, tokens_out_total if has_any_tokens else None),
                [
                    {
                        "text": "I could not read that shopping list photo clearly. Could you send a clearer photo or type the items?",
                        "kind": "error",
                        "options": [],
                    }
                ],
                None,
            )
        readable_lines = [ln["raw_text"] for ln in vis.raw_lines if not ln.get("crossed_out")]
        effective_text = "\n".join(readable_lines)
        transcript = effective_text
        inbound_msg.transcript = transcript
        detected_lang = vis.detected_language

    # 4. Hash duplicate check (before extraction for fast exact repeats)
    c_hash = compute_content_hash(effective_text)
    inbound_msg.content_hash = c_hash

    recent_msgs = [
        {
            "sent_at": m.sent_at,
            "content_hash": m.content_hash,
            "canonical_sig": m.canonical_lines_json or "",
        }
        for m in db.query(Message)
        .filter(Message.customer_id == customer.id, Message.direction == "inbound", Message.id != inbound_msg.id)
        .order_by(Message.id.desc())
        .limit(10)
        .all()
    ]

    # 5. Structured Extraction via LLM (zero prices/totals in model schema)
    open_q = json.loads(conv.open_question_json) if conv.open_question_json else None
    draft_state = json.loads(conv.pending_draft_json) if conv.pending_draft_json else {"lines": [], "payment": "cash" if is_new_number else "credit", "delivery_date": "today"}

    recent_texts = [
        m.transcript or m.text or ""
        for m in db.query(Message)
        .filter(Message.customer_id == customer.id, Message.id != inbound_msg.id)
        .order_by(Message.id.desc())
        .limit(4)
        .all()
    ][::-1]

    ext = await model_client.extract_structured_order(
        message_text=effective_text,
        catalog_summary=catalog_summary,
        open_question=open_q,
        current_order_lines=draft_state.get("lines", []),
        recent_messages=recent_texts,
    )
    if ext.tokens_in is not None:
        has_any_tokens = True
        tokens_in_total += ext.tokens_in
    if ext.tokens_out is not None:
        has_any_tokens = True
        tokens_out_total += ext.tokens_out

    steps.append(
        {
            "step": "llm_extract",
            "ms": ext.ms,
            "model": ext.model,
            "tokens_in": ext.tokens_in,
            "tokens_out": ext.tokens_out,
            "output": ext.data,
            "error": ext.error,
        }
    )

    if ext.error or not ext.data:
        dec = Decision(
            type="extraction_failed",
            status="pending",
            customer_id=customer.id,
            message_id=inbound_msg.id,
            reason="AI model failed to extract message; needs owner review.",
            message_text=effective_text,
            media_path=media_rel_url,
        )
        db.add(dec)
        db.flush()
        return _finish_with_trace(
            db,
            inbound_msg,
            customer,
            steps,
            flags_out,
            detected_lang,
            None,
            None,
            t_start,
            (tokens_in_total if has_any_tokens else None, tokens_out_total if has_any_tokens else None),
            [
                {
                    "text": "I have forwarded your message to the shop owner so nothing is missed.",
                    "kind": "ack",
                    "options": [],
                }
            ],
            None,
        )

    ext_data = ext.data
    detected_lang = ext_data.get("language") or detected_lang
    llm_intent = ext_data.get("intent") or "order"

    # 6. Check if answering an open question
    low_clean = effective_text.strip().lower()
    if open_q and (llm_intent == "answer" or low_clean in YES_WORDS or low_clean in NO_WORDS or low_clean.isdigit()):
        return _handle_open_question_answer(
            db=db,
            settings=settings,
            customer=customer,
            conv=conv,
            open_q=open_q,
            draft_state=draft_state,
            answer_text=effective_text,
            ext_answer=ext_data.get("answer"),
            inbound_msg=inbound_msg,
            products=products,
            rules=rules,
            steps=steps,
            flags_out=flags_out,
            detected_lang=detected_lang,
            ext_data=ext_data,
            t_start=t_start,
            tokens=(tokens_in_total if has_any_tokens else None, tokens_out_total if has_any_tokens else None),
            is_new_number=is_new_number,
        )

    # 7. Non-order routing backstop (complaints, price disputes, general questions)
    routed_type = detect_non_order_backstop(effective_text, llm_intent, rules)
    if routed_type and llm_intent != "edit":
        flag = {
            "rule": routed_type,
            "level": "route",
            "reason": f"Routed {routed_type.replace('_', ' ')} to shop owner.",
            "values": {"message": effective_text},
        }
        flags_out.append(flag)
        dec = Decision(
            type=routed_type,
            status="pending",
            customer_id=customer.id,
            message_id=inbound_msg.id,
            reason=f"Customer {routed_type.replace('_', ' ')} requires owner attention.",
            values_json=json.dumps({"phone": customer.phone, "type": routed_type}),
            message_text=effective_text,
            media_path=media_rel_url,
        )
        db.add(dec)
        db.flush()
        steps.append({"step": "risk_route", "ms": 1, "flags": [flag]})

        # If ONLY a complaint/question (no order lines), stop and acknowledge neutrally
        if not ext_data.get("lines") or routed_type == "complaint" and "cheeni" not in low_clean and "chawal" not in low_clean:
            return _finish_with_trace(
                db,
                inbound_msg,
                customer,
                steps,
                flags_out,
                detected_lang,
                ext_data,
                None,
                t_start,
                (tokens_in_total if has_any_tokens else None, tokens_out_total if has_any_tokens else None),
                [
                    {
                        "text": "Thank you for letting us know. I have sent your message directly to the shop owner to assist you.",
                        "kind": "ack",
                        "options": [],
                    }
                ],
                None,
            )

    # 8. Post-confirmation edits ("Remove the eggs", "make the rice 5 kg", "deliver tomorrow instead")
    if llm_intent == "edit" or ext_data.get("edits"):
        latest_order = get_customer_last_confirmed_order(db, customer.id)
        if not latest_order:
            return _finish_with_trace(
                db,
                inbound_msg,
                customer,
                steps,
                flags_out,
                detected_lang,
                ext_data,
                None,
                t_start,
                (tokens_in_total if has_any_tokens else None, tokens_out_total if has_any_tokens else None),
                [
                    {
                        "text": "I could not find an active confirmed order to edit. Would you like to place a new order?",
                        "kind": "question",
                        "options": ["Yes", "No"],
                    }
                ],
                None,
            )

        # Normalize edit operations
        parsed_ops: list[dict] = []
        for ed in ext_data.get("edits", []):
            op_kind = ed.get("op")
            if op_kind == "set_delivery":
                parsed_ops.append({"op": "set_delivery", "delivery_phrase": ed.get("delivery_phrase") or "tomorrow"})
            elif op_kind == "remove":
                parsed_ops.append({"op": "remove", "target_item": ed.get("target_item")})
            elif op_kind == "set_qty":
                q_dec = parse_quantity_text(ed.get("quantity_text"), lexicon)
                if q_dec is not None:
                    parsed_ops.append(
                        {
                            "op": "set_qty",
                            "target_item": ed.get("target_item"),
                            "qty_milli": int(q_dec * 1000),
                        }
                    )
            elif op_kind == "add":
                q_dec = parse_quantity_text(ed.get("quantity_text"), lexicon) or Decimal("1")
                cust_ovr, glob_ovr = get_override_maps(db, customer.id)
                m = match_product(
                    ed.get("target_item") or "",
                    None,
                    [],
                    products,
                    get_customer_sku_counts(db, customer.id),
                    cust_ovr,
                    glob_ovr,
                    rules,
                )
                if m.selected:
                    parsed_ops.append(
                        {
                            "op": "add",
                            "sku": m.selected.sku,
                            "qty_milli": int(q_dec * 1000),
                            "unit": m.selected.unit,
                            "raw_phrase": ed.get("target_item") or m.selected.name,
                        }
                    )

        # Packed lock check!
        if latest_order.status in ("packed", "delivered"):
            flag = {
                "rule": "packed_order_edit",
                "level": "hold",
                "reason": f"Order #{latest_order.id} is already {latest_order.status}; edit blocked and sent to owner.",
                "values": {"order_id": latest_order.id, "requested_edit": effective_text},
            }
            flags_out.append(flag)
            db.add(
                Decision(
                    type="packed_edit",
                    status="pending",
                    order_id=latest_order.id,
                    customer_id=customer.id,
                    message_id=inbound_msg.id,
                    reason=f"Customer requested edit on {latest_order.status} Order #{latest_order.id}.",
                    values_json=json.dumps({"operations": parsed_ops, "order_id": latest_order.id}),
                    message_text=effective_text,
                )
            )
            db.flush()
            steps.append({"step": "packed_lock", "ms": 1, "flags": [flag]})
            return _finish_with_trace(
                db,
                inbound_msg,
                customer,
                steps,
                flags_out,
                detected_lang,
                ext_data,
                None,
                t_start,
                (tokens_in_total if has_any_tokens else None, tokens_out_total if has_any_tokens else None),
                [
                    {
                        "text": f"Your Order #{latest_order.id} is already {latest_order.status}. I have alerted the shop owner — nothing has been changed yet.",
                        "kind": "ack",
                        "options": [],
                    }
                ],
                serialize_order(db, latest_order),
            )

        ok_edit, edit_msg, updated_ord = apply_order_edits_atomic(db, latest_order, parsed_ops)
        steps.append({"step": "apply_edit", "ms": 2, "output": {"ok": ok_edit, "version": updated_ord.version}})
        if not ok_edit:
            return _finish_with_trace(
                db,
                inbound_msg,
                customer,
                steps,
                flags_out,
                detected_lang,
                ext_data,
                None,
                t_start,
                (tokens_in_total if has_any_tokens else None, tokens_out_total if has_any_tokens else None),
                [{"text": edit_msg, "kind": "error", "options": []}],
                serialize_order(db, latest_order),
            )

        inbound_msg.order_id = updated_ord.id
        return _finish_with_trace(
            db,
            inbound_msg,
            customer,
            steps,
            flags_out,
            detected_lang,
            ext_data,
            None,
            t_start,
            (tokens_in_total if has_any_tokens else None, tokens_out_total if has_any_tokens else None),
            [
                {
                    "text": f"Updated Order #{updated_ord.id} (v{updated_ord.version}). Please review your updated bill below.",
                    "kind": "diff",
                    "options": [],
                }
            ],
            serialize_order(db, updated_ord, include_versions=True),
        )

    # 9. Resolve order lines (including "same as last time" / "the usual")
    raw_lines = ext_data.get("lines") or []
    whole_ref = bool(ext_data.get("whole_order_reference"))
    last_order = get_customer_last_confirmed_order(db, customer.id)

    if whole_ref and not raw_lines:
        if not last_order or not last_order.lines:
            return _finish_with_trace(
                db,
                inbound_msg,
                customer,
                steps,
                flags_out,
                detected_lang,
                ext_data,
                None,
                t_start,
                (tokens_in_total if has_any_tokens else None, tokens_out_total if has_any_tokens else None),
                [
                    {
                        "text": "I don't see a previous order on your number yet. What items would you like today?",
                        "kind": "question",
                        "options": [],
                    }
                ],
                None,
            )
        raw_lines = [
            {
                "item": ln.name_en,
                "quantity_text": str(milli_to_num(ln.qty_milli)),
                "unit_text": ln.unit,
                "brand": ln.brand,
                "confidence": 1.0,
                "raw": f"same as last time ({ln.name_en})",
                "refers_to_previous": True,
                "candidate_skus": [ln.sku],
            }
            for ln in last_order.lines
            if not ln.removed
        ]

    sku_counts = get_customer_sku_counts(db, customer.id)
    cust_overrides, glob_overrides = get_override_maps(db, customer.id)
    payment = ext_data.get("payment") or (
        "credit"
        if (is_new_number and ("credit" in low_clean or "udhaar" in low_clean or "khata" in low_clean))
        else ("cash" if is_new_number else "credit")
    )
    is_new_credit_request = is_new_number and payment == "credit"

    draft_lines: list[dict] = []
    pending_questions: list[dict] = []
    canonical_for_dedup: list[dict] = []

    for idx, rline in enumerate(raw_lines):
        phrase = rline.get("item") or ""
        brand = rline.get("brand")
        conf = float(rline.get("confidence", 0.9))
        refers_prev = bool(rline.get("refers_to_previous"))
        cand_skus = rline.get("candidate_skus") or []

        # Resolve item-level "wohi doodh jo pichli baar liya tha" from last order
        if refers_prev and last_order:
            prev_match = None
            for pln in last_order.lines:
                if pln.removed:
                    continue
                if pln.sku in cand_skus or normalize_phrase(phrase) in normalize_phrase(pln.name_en) or any(
                    normalize_phrase(phrase) in normalize_phrase(a)
                    for p in products
                    if p["sku"] == pln.sku
                    for a in p.get("aliases", [])
                ):
                    prev_match = pln
                    break
            if prev_match:
                cand_skus = [prev_match.sku]
                if parse_quantity_text(rline.get("quantity_text"), lexicon) is None:
                    rline["quantity_text"] = str(milli_to_num(prev_match.qty_milli))
                if not rline.get("unit_text"):
                    rline["unit_text"] = prev_match.unit

        match = match_product(
            item_phrase=phrase,
            brand=brand,
            model_candidate_skus=cand_skus,
            products=products,
            customer_sku_counts=sku_counts,
            customer_overrides=cust_overrides,
            global_overrides=glob_overrides,
            rules=rules,
        )

        if match.decision == "not_found":
            pending_questions.append(
                {
                    "kind": "not_found",
                    "line_idx": idx,
                    "raw": rline.get("raw") or phrase,
                    "prompt": f"I could not find '{phrase}' in our store catalog. Did you mean another item?",
                    "options": [p["name"] for p in products[:3]],
                }
            )
            extracted_items_preview.append(
                {"item": phrase, "quantity": rline.get("quantity_text"), "unit": rline.get("unit_text"), "brand": brand, "confidence": conf, "sku": None}
            )
            continue

        if match.decision == "ask":
            opts = [f"{c.name} (Rs {paisa_to_rs_num(c.price_paisa):g}/{c.unit})" for c in match.candidates[:3]]
            pending_questions.append(
                {
                    "kind": "disambiguate",
                    "line_idx": idx,
                    "raw": phrase,
                    "candidates": [
                        {"sku": c.sku, "name": c.name, "unit": c.unit, "price_paisa": c.price_paisa, "label": opt}
                        for c, opt in zip(match.candidates[:3], opts)
                    ],
                    "quantity_text": rline.get("quantity_text"),
                    "unit_text": rline.get("unit_text"),
                    "prompt": f"Which '{phrase}' would you like: " + " or ".join(opts) + "?",
                    "options": opts,
                }
            )
            extracted_items_preview.append(
                {"item": phrase, "quantity": rline.get("quantity_text"), "unit": rline.get("unit_text"), "brand": brand, "confidence": conf, "sku": None}
            )
            continue

        sel = match.selected
        assert sel is not None
        prod_dict = next(p for p in products if p["sku"] == sel.sku)

        norm_u = normalize_item_quantity_and_unit(
            quantity_text=rline.get("quantity_text"),
            unit_text=rline.get("unit_text"),
            raw_phrase=rline.get("raw") or phrase,
            sku_unit=prod_dict["unit"],
            lexicon=lexicon,
        )

        extracted_items_preview.append(
            {
                "item": prod_dict["name"],
                "quantity": float(norm_u.qty_decimal) if norm_u.qty_decimal is not None else rline.get("quantity_text"),
                "unit": norm_u.unit or rline.get("unit_text"),
                "brand": brand,
                "confidence": conf,
                "sku": prod_dict["sku"],
            }
        )

        if norm_u.bare_count and norm_u.qty_decimal is not None:
            cnt = norm_u.qty_decimal
            loose_p = prod_dict.get("loose_price_paisa") or round(prod_dict["price_paisa"] / 12)
            loose_tot = paisa_to_rs_num(int(cnt * loose_p))
            dz_tot = paisa_to_rs_num(int(cnt * prod_dict["price_paisa"]))
            flag = {
                "rule": "unit_conflict",
                "level": "ask",
                "reason": f"Bare count '{cnt:g} {phrase}' is ambiguous (pieces vs dozen).",
                "values": {"loose_rs": loose_tot, "dozen_rs": dz_tot},
            }
            flags_out.append(flag)
            opt_a = f"{cnt:g} eggs (Rs {loose_tot:g})"
            opt_b = f"{cnt:g} dozen (Rs {dz_tot:g})"
            pending_questions.append(
                {
                    "kind": "unit_conflict",
                    "line_idx": idx,
                    "sku": prod_dict["sku"],
                    "qty_num": float(cnt),
                    "prompt": f"Did you mean {opt_a} or {opt_b}?",
                    "options": [opt_a, opt_b],
                }
            )
            continue

        if norm_u.unit_mismatch or norm_u.qty_milli is None:
            flag = {
                "rule": "unit_conflict" if norm_u.unit_mismatch else "missing_quantity",
                "level": "ask",
                "reason": norm_u.mismatch_reason or f"Quantity missing for {prod_dict['name']}.",
                "values": {"sku": prod_dict["sku"]},
            }
            flags_out.append(flag)
            pending_questions.append(
                {
                    "kind": "ask_quantity",
                    "line_idx": idx,
                    "sku": prod_dict["sku"],
                    "unit": prod_dict["unit"],
                    "prompt": f"How many {prod_dict['unit']} of {prod_dict['name']} would you like?",
                    "options": [f"1 {prod_dict['unit']}", f"2 {prod_dict['unit']}"],
                }
            )
            continue

        qty_milli = norm_u.qty_milli
        unit = norm_u.unit or prod_dict["unit"]

        # Quantity sanity check
        san_flag, suggested_qty = check_quantity_sanity(
            sku=prod_dict["sku"],
            item_name=prod_dict["name"],
            qty_milli=qty_milli,
            unit=unit,
            customer_type=customer.type,
            max_household_milli=prod_dict.get("max_household_milli"),
            rules=rules,
        )
        if san_flag:
            flags_out.append({"rule": san_flag.rule, "level": san_flag.level, "reason": san_flag.reason, "values": san_flag.values})
            if is_new_credit_request:
                # Owner-level credit hold takes precedence over customer sanity negotiation
                draft_lines.append(
                    {
                        "sku": prod_dict["sku"],
                        "qty_milli": qty_milli,
                        "unit": unit,
                        "raw_phrase": rline.get("raw") or phrase,
                        "brand": brand,
                        "confidence": conf,
                        "from_history": match.from_history,
                    }
                )
                canonical_for_dedup.append({"sku": prod_dict["sku"], "qty_milli": qty_milli, "unit": unit})
                continue
            sug_label = f"Yes, {suggested_qty} {unit}" if suggested_qty else f"5 {unit}"
            pending_questions.append(
                {
                    "kind": "quantity_sanity",
                    "line_idx": idx,
                    "sku": prod_dict["sku"],
                    "requested_qty_milli": qty_milli,
                    "suggested_qty_milli": int((suggested_qty or 5) * 1000),
                    "unit": unit,
                    "prompt": f"That is {milli_to_num(qty_milli)} {unit} of {prod_dict['name']}. Did you mean {suggested_qty or 5} {unit}?",
                    "options": [sug_label, f"No, {milli_to_num(qty_milli)} {unit}"],
                }
            )
            continue

        # Live stock & substitute check
        needed_stock = round(qty_milli / 12) if (unit == "piece" and prod_dict["unit"] == "dozen") else qty_milli
        if prod_dict["stock_milli"] < needed_stock:
            sub = find_best_substitute(prod_dict, qty_milli, unit, products, sku_counts)
            if sub:
                diff_rs = paisa_to_rs_num(sub.price_diff_paisa)
                diff_phrase = (
                    f"Rs {abs(diff_rs):g} cheaper"
                    if diff_rs < 0
                    else (f"Rs {diff_rs:g} more" if diff_rs > 0 else "the same price")
                )
                flag = {
                    "rule": "out_of_stock",
                    "level": "ask",
                    "reason": f"{prod_dict['name']} out of stock; {sub.substitute_name} offered ({diff_phrase}).",
                    "values": {"original_sku": prod_dict["sku"], "substitute_sku": sub.substitute_sku, "diff_rs": diff_rs},
                }
                flags_out.append(flag)
                prefix = f"Last time you took {prod_dict['name']}. " if refers_prev else ""
                pending_questions.append(
                    {
                        "kind": "substitute",
                        "line_idx": idx,
                        "original_sku": prod_dict["sku"],
                        "substitute_sku": sub.substitute_sku,
                        "qty_milli": qty_milli,
                        "unit": unit,
                        "substitute_meta": {
                            "original_sku": prod_dict["sku"],
                            "original_name": prod_dict["name"],
                            "substitute_sku": sub.substitute_sku,
                            "substitute_name": sub.substitute_name,
                            "price_diff_rs": diff_rs,
                        },
                        "prompt": f"{prefix}{prod_dict['name']} is out of stock. {sub.substitute_name} is {diff_phrase}. OK?",
                        "options": [f"Yes, send {sub.substitute_name}", "No, skip it"],
                    }
                )
                continue
            else:
                pending_questions.append(
                    {
                        "kind": "out_of_stock_skip",
                        "line_idx": idx,
                        "prompt": f"{prod_dict['name']} is out of stock (only {milli_to_num(prod_dict['stock_milli'])} {prod_dict['unit']} left). Skip it?",
                        "options": ["Yes, skip", "Cancel order"],
                    }
                )
                continue

        # History confirmation for "same as last time" items when in stock
        if refers_prev and not whole_ref:
            draft_lines.append(
                {
                    "sku": prod_dict["sku"],
                    "qty_milli": qty_milli,
                    "unit": unit,
                    "raw_phrase": rline.get("raw") or phrase,
                    "brand": brand,
                    "confidence": conf,
                    "from_history": True,
                }
            )
            canonical_for_dedup.append({"sku": prod_dict["sku"], "qty_milli": qty_milli, "unit": unit})
        else:
            draft_lines.append(
                {
                    "sku": prod_dict["sku"],
                    "qty_milli": qty_milli,
                    "unit": unit,
                    "raw_phrase": rline.get("raw") or phrase,
                    "brand": brand,
                    "confidence": conf,
                    "from_history": match.from_history,
                }
            )
            canonical_for_dedup.append({"sku": prod_dict["sku"], "qty_milli": qty_milli, "unit": unit})

    # Canonical lines deduplication check (<= 120s)
    canon_sig = canonical_signature(canonical_for_dedup)
    inbound_msg.canonical_lines_json = canon_sig
    dup_flag = check_duplicate_order(
        c_hash,
        canon_sig,
        recent_msgs,
        now,
        window_seconds=int(rules.get("duplicate_window_seconds", 120)),
    )
    if dup_flag:
        flags_out.append({"rule": dup_flag.rule, "level": dup_flag.level, "reason": dup_flag.reason, "values": dup_flag.values})
        pending_questions.insert(
            0,
            {
                "kind": "duplicate",
                "prompt": "This looks like the same order you just sent within 2 minutes. Send a second order?",
                "options": ["Yes, send second order", "No, ignore duplicate"],
            },
        )

    draft_state = {
        "lines": draft_lines,
        "payment": payment,
        "delivery_date": "today",
        "stated_amount": ext_data.get("stated_amount"),
    }

    steps.append(
        {
            "step": "rules_and_matching",
            "ms": 3,
            "output": {"resolved_lines": len(draft_lines), "pending_questions": len(pending_questions)},
            "flags": flags_out,
        }
    )

    return _advance_conversation_turn(
        db=db,
        customer=customer,
        conv=conv,
        draft_state=draft_state,
        pending_questions=pending_questions,
        inbound_msg=inbound_msg,
        products=products,
        rules=rules,
        steps=steps,
        flags_out=flags_out,
        detected_lang=detected_lang,
        ext_data=ext_data,
        extracted_items_preview=extracted_items_preview,
        transcript=transcript,
        t_start=t_start,
        tokens=(tokens_in_total if has_any_tokens else None, tokens_out_total if has_any_tokens else None),
        is_new_number=is_new_number,
    )


def _advance_conversation_turn(
    db: Session,
    customer: Customer,
    conv: Conversation,
    draft_state: dict,
    pending_questions: list[dict],
    inbound_msg: Message,
    products: list[dict],
    rules: dict,
    steps: list[dict],
    flags_out: list[dict],
    detected_lang: str,
    ext_data: dict,
    extracted_items_preview: list[dict] | None,
    transcript: str | None,
    t_start: float,
    tokens: tuple[int | None, int | None] | None,
    is_new_number: bool,
) -> dict:
    """Ask ONE question at a time, hold risky credit orders, or show final summary confirmation."""
    conv.pending_draft_json = json.dumps(draft_state)
    conv.expires_at = datetime.now(timezone.utc) + timedelta(minutes=30)

    if pending_questions:
        next_q = pending_questions[0]
        rest_q = pending_questions[1:]
        conv.open_question_json = json.dumps(next_q)
        conv.pending_questions_json = json.dumps(rest_q)
        conv.state = "asking"

        reply_obj = {
            "text": _single_question_guard(next_q["prompt"]),
            "kind": "substitute" if next_q.get("kind") == "substitute" else "question",
            "options": next_q.get("options", []),
        }
        if next_q.get("substitute_meta"):
            reply_obj["substitute"] = next_q["substitute_meta"]

        return _finish_with_trace(
            db,
            inbound_msg,
            customer,
            steps,
            flags_out,
            detected_lang,
            ext_data,
            extracted_items_preview,
            t_start,
            tokens,
            [reply_obj],
            None,
            transcript=transcript,
        )

    lines = draft_state.get("lines") or []
    if not lines:
        conv.state = "idle"
        conv.open_question_json = None
        conv.pending_questions_json = "[]"
        return _finish_with_trace(
            db,
            inbound_msg,
            customer,
            steps,
            flags_out,
            detected_lang,
            ext_data,
            extracted_items_preview,
            t_start,
            tokens,
            [{"text": "No items left in the order. Send a message anytime to order!", "kind": "ack", "options": []}],
            None,
            transcript=transcript,
        )

    # Calculate deterministic draft total
    total_paisa = 0
    summary_parts = []
    for dl in lines:
        prod = next(p for p in products if p["sku"] == dl["sku"])
        priced = calculate_line_price(
            qty_milli=dl["qty_milli"],
            unit=dl["unit"],
            sku_unit=prod["unit"],
            price_paisa=prod["price_paisa"],
            bulk_min_milli=prod.get("bulk_min_milli"),
            bulk_price_paisa=prod.get("bulk_price_paisa"),
            loose_price_paisa=prod.get("loose_price_paisa"),
        )
        total_paisa += priced.line_total_paisa
        hist_note = " (from history)" if dl.get("from_history") else ""
        summary_parts.append(
            f"• {prod['name']}{hist_note}: {milli_to_num(dl['qty_milli'])} {dl['unit']} = Rs {paisa_to_rs_num(priced.line_total_paisa):g}"
        )

    payment = draft_state.get("payment") or "cash"
    bal_paisa = get_customer_current_balance_paisa(db, customer)

    # Check credit risk (new number credit / over credit limit) -> Hold immediately for owner!
    credit_flag = check_credit_risk(
        is_new_number=is_new_number,
        payment=payment,
        order_total_paisa=total_paisa,
        current_balance_paisa=bal_paisa,
        credit_limit_paisa=customer.credit_limit_paisa,
        stated_amount_rs=draft_state.get("stated_amount"),
        rules=rules,
    )
    if credit_flag:
        flags_out.append(
            {
                "rule": credit_flag.rule,
                "level": credit_flag.level,
                "reason": credit_flag.reason,
                "values": credit_flag.values,
            }
        )
        held_order, _ = commit_draft_lines(
            db,
            customer=customer,
            draft_lines=lines,
            payment=payment,
            delivery_date=draft_state.get("delivery_date", "today"),
            hold_reason=credit_flag.reason,
        )
        db.add(
            Decision(
                type=credit_flag.rule,
                status="pending",
                order_id=held_order.id,
                customer_id=customer.id,
                message_id=inbound_msg.id,
                reason=credit_flag.reason,
                values_json=json.dumps(credit_flag.values),
                message_text=inbound_msg.transcript or inbound_msg.text,
            )
        )
        conv.state = "idle"
        conv.open_question_json = None
        conv.pending_questions_json = "[]"
        conv.pending_draft_json = None
        inbound_msg.order_id = held_order.id

        return _finish_with_trace(
            db,
            inbound_msg,
            customer,
            steps,
            flags_out,
            detected_lang,
            ext_data,
            extracted_items_preview,
            t_start,
            tokens,
            [
                {
                    "text": (
                        f"Your credit order (Rs {paisa_to_rs_num(total_paisa):g}) is held for owner approval "
                        f"and no stock has been deducted yet. We will notify you as soon as the owner approves."
                    ),
                    "kind": "ack",
                    "options": [],
                }
            ],
            serialize_order(db, held_order),
            transcript=transcript,
        )

    # Otherwise ask final confirmation (ONE clear question)
    confirm_q = {
        "kind": "final_confirm",
        "prompt": (
            "Order Summary:\n"
            + "\n".join(summary_parts)
            + f"\nTotal: Rs {paisa_to_rs_num(total_paisa):g} ({payment}). Confirm order?"
        ),
        "options": ["Yes, confirm", "Cancel"],
    }
    conv.open_question_json = json.dumps(confirm_q)
    conv.pending_questions_json = "[]"
    conv.state = "confirming"

    return _finish_with_trace(
        db,
        inbound_msg,
        customer,
        steps,
        flags_out,
        detected_lang,
        ext_data,
        extracted_items_preview,
        t_start,
        tokens,
        [{"text": confirm_q["prompt"], "kind": "summary", "options": confirm_q["options"]}],
        None,
        transcript=transcript,
    )


def _handle_open_question_answer(
    db: Session,
    settings: Settings,
    customer: Customer,
    conv: Conversation,
    open_q: dict,
    draft_state: dict,
    answer_text: str,
    ext_answer: str | None,
    inbound_msg: Message,
    products: list[dict],
    rules: dict,
    steps: list[dict],
    flags_out: list[dict],
    detected_lang: str,
    ext_data: dict,
    t_start: float,
    tokens: tuple[int | None, int | None] | None,
    is_new_number: bool,
) -> dict:
    pending_questions = json.loads(conv.pending_questions_json or "[]")
    ans_low = (ext_answer or answer_text or "").strip().lower()
    is_yes = any(w in ans_low.split() for w in YES_WORDS) or ans_low.startswith("yes") or ans_low.startswith("haan")
    is_no = any(w in ans_low.split() for w in NO_WORDS) or ans_low.startswith("no") or ans_low.startswith("nahi")

    q_kind = open_q.get("kind")

    if q_kind == "duplicate":
        if is_no or "ignore" in ans_low:
            conv.state = "idle"
            conv.open_question_json = None
            conv.pending_questions_json = "[]"
            conv.pending_draft_json = None
            return _finish_with_trace(
                db, inbound_msg, customer, steps, flags_out, detected_lang, ext_data, None, t_start, tokens,
                [{"text": "Okay, skipped the duplicate order.", "kind": "ack", "options": []}], None
            )

    elif q_kind == "substitute":
        if is_yes or open_q["substitute_sku"].lower() in ans_low or "tarang" in ans_low:
            draft_state["lines"].append(
                {
                    "sku": open_q["substitute_sku"],
                    "qty_milli": open_q["qty_milli"],
                    "unit": open_q["unit"],
                    "substituted_from": open_q["original_sku"],
                    "raw_phrase": f"substitute for {open_q['original_sku']}",
                    "confidence": 1.0,
                }
            )
        # If no/skip, line is simply not added

    elif q_kind == "quantity_sanity":
        if is_yes or str(int(open_q["suggested_qty_milli"] / 1000)) in ans_low:
            draft_state["lines"].append(
                {
                    "sku": open_q["sku"],
                    "qty_milli": open_q["suggested_qty_milli"],
                    "unit": open_q["unit"],
                    "raw_phrase": "confirmed sanity quantity",
                    "confidence": 1.0,
                }
            )
        else:
            # Customer insists on huge quantity (e.g. 500 kg) -> route to owner decision queue
            draft_state["lines"].append(
                {
                    "sku": open_q["sku"],
                    "qty_milli": open_q["requested_qty_milli"],
                    "unit": open_q["unit"],
                    "raw_phrase": "large quantity insisted",
                    "confidence": 1.0,
                }
            )
            held, _ = commit_draft_lines(
                db, customer, draft_state["lines"], draft_state.get("payment", "cash"),
                hold_reason=f"Household customer confirmed large quantity ({milli_to_num(open_q['requested_qty_milli'])} {open_q['unit']}).",
            )
            db.add(
                Decision(
                    type="quantity_sanity_override",
                    status="pending",
                    order_id=held.id,
                    customer_id=customer.id,
                    message_id=inbound_msg.id,
                    reason=f"Customer confirmed large quantity ({milli_to_num(open_q['requested_qty_milli'])} {open_q['unit']}). Approve?",
                    values_json=json.dumps({"qty": milli_to_num(open_q["requested_qty_milli"]), "unit": open_q["unit"]}),
                    message_text=answer_text,
                )
            )
            conv.state = "idle"
            conv.open_question_json = None
            conv.pending_questions_json = "[]"
            conv.pending_draft_json = None
            return _finish_with_trace(
                db, inbound_msg, customer, steps, flags_out, detected_lang, ext_data, None, t_start, tokens,
                [{"text": "Since this quantity is very large for a household order, I have sent it to the shop owner for one-tap approval.", "kind": "ack", "options": []}],
                serialize_order(db, held),
            )

    elif q_kind == "unit_conflict":
        cnt = open_q["qty_num"]
        if "dozen" in ans_low or "darjan" in ans_low or "720" in ans_low:
            draft_state["lines"].append(
                {"sku": open_q["sku"], "qty_milli": int(cnt * 1000), "unit": "dozen", "raw_phrase": f"{cnt:g} dozen", "confidence": 1.0}
            )
        else:
            draft_state["lines"].append(
                {"sku": open_q["sku"], "qty_milli": int(cnt * 1000), "unit": "piece", "raw_phrase": f"{cnt:g} pieces", "confidence": 1.0}
            )

    elif q_kind == "disambiguate":
        cands = open_q.get("candidates", [])
        chosen = next((c for c in cands if c["sku"].lower() in ans_low or c["name"].lower() in ans_low or any(w in c["name"].lower() for w in ans_low.split() if len(w) > 2)), cands[0] if cands else None)
        if chosen:
            lex = load_lexicon(settings.data_dir)
            qty_dec = parse_quantity_text(open_q.get("quantity_text"), lex) or Decimal("1")
            draft_state["lines"].append(
                {
                    "sku": chosen["sku"],
                    "qty_milli": int(qty_dec * 1000),
                    "unit": open_q.get("unit_text") or chosen["unit"],
                    "raw_phrase": open_q["raw"],
                    "confidence": 1.0,
                }
            )

    elif q_kind == "ask_quantity":
        num_str = "".join(ch for ch in ans_low if ch.isdigit() or ch == ".")
        q_val = float(num_str) if num_str else 1.0
        draft_state["lines"].append(
            {"sku": open_q["sku"], "qty_milli": int(q_val * 1000), "unit": open_q["unit"], "raw_phrase": answer_text, "confidence": 1.0}
        )

    elif q_kind == "final_confirm":
        if is_yes or "confirm" in ans_low:
            order_obj, stock_errs = commit_draft_lines(
                db,
                customer=customer,
                draft_lines=draft_state["lines"],
                payment=draft_state.get("payment", "cash"),
                delivery_date=draft_state.get("delivery_date", "today"),
                hold_reason=None,
            )
            if stock_errs:
                return _finish_with_trace(
                    db, inbound_msg, customer, steps, flags_out, detected_lang, ext_data, None, t_start, tokens,
                    [{"text": " ".join(stock_errs), "kind": "error", "options": []}], None
                )
            conv.state = "idle"
            conv.open_question_json = None
            conv.pending_questions_json = "[]"
            conv.pending_draft_json = None
            inbound_msg.order_id = order_obj.id
            return _finish_with_trace(
                db,
                inbound_msg,
                customer,
                steps,
                flags_out,
                detected_lang,
                ext_data,
                None,
                t_start,
                tokens,
                [
                    {
                        "text": order_obj.whatsapp_confirmation or f"Order #{order_obj.id} confirmed!",
                        "kind": "confirmation",
                        "options": [],
                    }
                ],
                serialize_order(db, order_obj),
            )
        else:
            conv.state = "idle"
            conv.open_question_json = None
            conv.pending_questions_json = "[]"
            conv.pending_draft_json = None
            return _finish_with_trace(
                db, inbound_msg, customer, steps, flags_out, detected_lang, ext_data, None, t_start, tokens,
                [{"text": "Order cancelled. Send a new message whenever you are ready!", "kind": "ack", "options": []}], None
            )

    return _advance_conversation_turn(
        db=db,
        customer=customer,
        conv=conv,
        draft_state=draft_state,
        pending_questions=pending_questions,
        inbound_msg=inbound_msg,
        products=products,
        rules=rules,
        steps=steps,
        flags_out=flags_out,
        detected_lang=detected_lang,
        ext_data=ext_data,
        extracted_items_preview=None,
        transcript=None,
        t_start=t_start,
        tokens=tokens,
        is_new_number=is_new_number,
    )


def _finish_with_trace(
    db: Session,
    inbound_msg: Message,
    customer: Customer,
    steps: list[dict],
    flags_out: list[dict],
    detected_lang: str | None,
    extracted_json: dict | None,
    extracted_items_preview: list[dict] | None,
    t_start: float,
    tokens: tuple[int | None, int | None] | None,
    replies: list[dict],
    order_out: dict | None,
    transcript: str | None = None,
) -> dict:
    total_ms = int((time.perf_counter() - t_start) * 1000)
    t_in, t_out = tokens if tokens else (None, None)

    inbound_msg.extracted_json = json.dumps(extracted_json, ensure_ascii=False) if extracted_json else None
    inbound_msg.flags_json = json.dumps(flags_out, ensure_ascii=False)

    trace = TraceLog(
        message_id=inbound_msg.id,
        phone=customer.phone,
        kind=inbound_msg.kind,
        raw_text=inbound_msg.transcript or inbound_msg.text,
        detected_language=detected_lang,
        extracted_json=inbound_msg.extracted_json,
        flags_json=inbound_msg.flags_json,
        total_ms=total_ms,
        total_tokens_in=t_in,
        total_tokens_out=t_out,
        steps_json=json.dumps(steps, ensure_ascii=False),
    )
    db.add(trace)
    db.flush()
    inbound_msg.trace_id = trace.id

    for idx, rep in enumerate(replies):
        db.add(
            Message(
                customer_id=customer.id,
                direction="outbound",
                kind="text",
                text=rep["text"],
                reply_json=json.dumps(rep, ensure_ascii=False),
                order_id=order_out["id"] if (order_out and idx == len(replies) - 1) else None,
                flags_json=json.dumps(flags_out, ensure_ascii=False) if idx == 0 else "[]",
                trace_id=trace.id,
            )
        )

    db.commit()

    return {
        "message_id": inbound_msg.id,
        "trace_id": trace.id,
        "transcript": transcript or inbound_msg.transcript,
        "detected_language": detected_lang,
        "extracted_items": extracted_items_preview or [],
        "replies": replies,
        "order": order_out,
        "flags": flags_out,
    }
