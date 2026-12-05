from __future__ import annotations

import json
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy.orm import Session

from ..models import (
    AliasOverride,
    Customer,
    Decision,
    LedgerEntry,
    Order,
    OrderLine,
    OrderVersion,
    Product,
    StockMovement,
)
from ..rules.matching import normalize_phrase
from ..rules.pricing import calculate_line_price


def paisa_to_rs_num(paisa: int | None) -> float:
    if paisa is None:
        return 0.0
    return round(paisa / 100.0, 2)


def milli_to_num(milli: int | None) -> float:
    if milli is None:
        return 0.0
    val = milli / 1000.0
    return int(val) if val.is_integer() else round(val, 3)


def get_customer_current_balance_paisa(db: Session, customer: Customer) -> int:
    last_entry = (
        db.query(LedgerEntry)
        .filter(LedgerEntry.customer_id == customer.id)
        .order_by(LedgerEntry.id.desc())
        .first()
    )
    if last_entry is not None:
        return last_entry.balance_after_paisa
    return customer.opening_balance_paisa


def get_customer_sku_counts(db: Session, customer_id: int) -> dict[str, int]:
    counts: dict[str, int] = {}
    rows = (
        db.query(OrderLine.sku)
        .join(Order, Order.id == OrderLine.order_id)
        .filter(
            Order.customer_id == customer_id,
            Order.status.in_(["new", "packed", "delivered"]),
            OrderLine.removed.is_(False),
        )
        .all()
    )
    for (sku,) in rows:
        counts[sku] = counts.get(sku, 0) + 1
    return counts


def get_customer_last_confirmed_order(db: Session, customer_id: int) -> Order | None:
    return (
        db.query(Order)
        .filter(
            Order.customer_id == customer_id,
            Order.status.in_(["new", "packed", "delivered"]),
        )
        .order_by(Order.confirmed_at.desc(), Order.id.desc())
        .first()
    )


def get_override_maps(db: Session, customer_id: int) -> tuple[dict[str, str], dict[str, str]]:
    cust_map: dict[str, str] = {}
    glob_map: dict[str, str] = {}
    for row in db.query(AliasOverride).all():
        if row.customer_id == customer_id:
            cust_map[row.phrase_norm] = row.sku
        elif row.customer_id is None:
            glob_map[row.phrase_norm] = row.sku
    return cust_map, glob_map


def serialize_order(db: Session, order: Order, include_versions: bool = False) -> dict:
    cust = order.customer
    lines_out = []
    for ln in order.lines:
        lines_out.append(
            {
                "id": ln.id,
                "sku": ln.sku,
                "name_en": ln.name_en,
                "name_ur": ln.name_ur,
                "quantity": milli_to_num(ln.qty_milli),
                "unit": ln.unit,
                "unit_price": paisa_to_rs_num(ln.unit_price_paisa),
                "line_total": paisa_to_rs_num(ln.line_total_paisa),
                "tier_note": ln.tier_note,
                "substituted_from": ln.substituted_from,
                "confidence": ln.confidence,
                "change": ln.change_kind or "none",
                "old_quantity": milli_to_num(ln.old_qty_milli) if ln.old_qty_milli is not None else None,
                "old_line_total": (
                    paisa_to_rs_num(ln.old_line_total_paisa)
                    if ln.old_line_total_paisa is not None
                    else None
                ),
            }
        )

    diff_obj = json.loads(order.diff_json) if order.diff_json else None
    out = {
        "id": order.id,
        "customer_id": order.customer_id,
        "customer_name": cust.name if cust else None,
        "customer_phone": cust.phone if cust else None,
        "customer_type": cust.type if cust else "household",
        "status": order.status,
        "reason": order.reason,
        "version": order.version,
        "lines": lines_out,
        "subtotal": paisa_to_rs_num(order.subtotal_paisa),
        "discount_total": paisa_to_rs_num(order.discount_paisa),
        "total": paisa_to_rs_num(order.total_paisa),
        "credit_used": paisa_to_rs_num(order.total_paisa) if order.payment == "credit" else 0,
        "payment": order.payment,
        "delivery_date": order.delivery_date,
        "whatsapp_confirmation": order.whatsapp_confirmation,
        "diff": diff_obj,
        "created_at": order.created_at.isoformat() if order.created_at else None,
        "updated_at": order.updated_at.isoformat() if order.updated_at else None,
    }
    if include_versions:
        vers = (
            db.query(OrderVersion)
            .filter(OrderVersion.order_id == order.id)
            .order_by(OrderVersion.version.asc())
            .all()
        )
        out["versions"] = [
            {
                "version": v.version,
                **json.loads(v.snapshot_json),
                "diff": json.loads(v.diff_json) if v.diff_json else None,
                "created_at": v.created_at.isoformat() if v.created_at else None,
            }
            for v in vers
        ]
    return out


def build_whatsapp_confirmation_text(order: Order) -> str:
    active_lines = [ln for ln in order.lines if not ln.removed]
    lines_txt = "\n".join(
        f"• {ln.name_en}: {milli_to_num(ln.qty_milli)} {ln.unit} = Rs {paisa_to_rs_num(ln.line_total_paisa):g}"
        for ln in active_lines
    )
    return (
        f"Kiryana Dost — Order #{order.id} (v{order.version}) Confirmed!\n"
        f"{lines_txt}\n"
        f"Total: Rs {paisa_to_rs_num(order.total_paisa):g} | Payment: {order.payment} | Delivery: {order.delivery_date}"
    )


def _snapshot_payload(order: Order) -> str:
    return json.dumps(
        {
            "total": paisa_to_rs_num(order.total_paisa),
            "delivery_date": order.delivery_date,
            "lines": [
                {
                    "id": ln.id,
                    "sku": ln.sku,
                    "name_en": ln.name_en,
                    "name_ur": ln.name_ur,
                    "quantity": milli_to_num(ln.qty_milli),
                    "unit": ln.unit,
                    "unit_price": paisa_to_rs_num(ln.unit_price_paisa),
                    "line_total": paisa_to_rs_num(ln.line_total_paisa),
                    "change": ln.change_kind or "none",
                    "old_quantity": milli_to_num(ln.old_qty_milli) if ln.old_qty_milli is not None else None,
                    "old_line_total": (
                        paisa_to_rs_num(ln.old_line_total_paisa)
                        if ln.old_line_total_paisa is not None
                        else None
                    ),
                }
                for ln in order.lines
            ],
        },
        ensure_ascii=False,
    )


def commit_draft_lines(
    db: Session,
    customer: Customer,
    draft_lines: list[dict],
    payment: str,
    delivery_date: str = "today",
    hold_reason: str | None = None,
) -> tuple[Order, list[str]]:
    """
    Create and commit (or hold) an order transactionally.
    If hold_reason is None: deducts stock, records ledger debit (if credit), creates v1 snapshot.
    If hold_reason is set: status='needs_clarification', stock & ledger UNCHANGED.
    """
    stock_errors: list[str] = []
    now = datetime.now(timezone.utc)
    status = "needs_clarification" if hold_reason else "new"

    order = Order(
        customer_id=customer.id,
        status=status,
        reason=hold_reason,
        payment=payment,
        delivery_date=delivery_date,
        version=1,
        created_at=now,
        confirmed_at=None if hold_reason else now,
    )
    db.add(order)
    db.flush()

    subtotal_paisa = 0
    discount_paisa = 0

    for dl in draft_lines:
        prod = db.get(Product, dl["sku"])
        if not prod:
            stock_errors.append(f"Product {dl['sku']} not found.")
            continue

        qty_milli = int(dl["qty_milli"])
        unit = dl["unit"]
        needed_stock = round(qty_milli / 12) if (unit == "piece" and prod.unit == "dozen") else qty_milli

        if not hold_reason:
            if prod.stock_milli < needed_stock:
                stock_errors.append(
                    f"Only {milli_to_num(prod.stock_milli)} {prod.unit} left for {prod.name}."
                )
                continue
            prod.stock_milli -= needed_stock
            db.add(
                StockMovement(
                    sku=prod.sku,
                    delta_milli=-needed_stock,
                    reason=f"order_confirm_v1:#{order.id}",
                    order_id=order.id,
                )
            )

        priced = calculate_line_price(
            qty_milli=qty_milli,
            unit=unit,
            sku_unit=prod.unit,
            price_paisa=prod.price_paisa,
            bulk_min_milli=prod.bulk_min_milli,
            bulk_price_paisa=prod.bulk_price_paisa,
            loose_price_paisa=prod.loose_price_paisa,
        )
        subtotal_paisa += priced.regular_total_paisa
        discount_paisa += priced.savings_paisa

        db.add(
            OrderLine(
                order_id=order.id,
                sku=prod.sku,
                name_en=prod.name,
                name_ur=prod.name_ur,
                qty_milli=qty_milli,
                unit=unit,
                unit_price_paisa=priced.unit_price_paisa,
                price_snapshot_paisa=prod.price_paisa,
                bulk_min_snapshot=prod.bulk_min_milli,
                bulk_price_snapshot=prod.bulk_price_paisa,
                loose_price_snapshot=prod.loose_price_paisa,
                line_total_paisa=priced.line_total_paisa,
                tier_note=priced.tier_note,
                substituted_from=dl.get("substituted_from"),
                raw_phrase=dl.get("raw_phrase", prod.name),
                brand=dl.get("brand"),
                confidence=float(dl.get("confidence", 1.0)),
                change_kind="none",
            )
        )

    if stock_errors:
        db.rollback()
        return order, stock_errors

    order.subtotal_paisa = subtotal_paisa
    order.discount_paisa = discount_paisa
    order.total_paisa = subtotal_paisa - discount_paisa
    db.flush()

    if not hold_reason:
        if payment == "credit":
            prev_bal = get_customer_current_balance_paisa(db, customer)
            new_bal = prev_bal + order.total_paisa
            db.add(
                LedgerEntry(
                    customer_id=customer.id,
                    order_id=order.id,
                    debit_paisa=order.total_paisa,
                    credit_paisa=0,
                    balance_after_paisa=new_bal,
                    note=f"Order #{order.id} (v1)",
                )
            )
        order.whatsapp_confirmation = build_whatsapp_confirmation_text(order)
        db.add(
            OrderVersion(
                order_id=order.id,
                version=1,
                snapshot_json=_snapshot_payload(order),
            )
        )

    return order, []


def apply_order_edits_atomic(
    db: Session,
    order: Order,
    operations: list[dict],
    allow_if_packed: bool = False,
) -> tuple[bool, str, Order]:
    """
    Apply post-confirmation edits strictly to named lines (preserving untouched line snapshots),
    adjust stock by delta, adjust ledger, and emit v(N+1) with highlighted diff.
    Blocks silent edits if status is 'packed' or 'delivered' unless allow_if_packed=True.
    """
    if order.status in ("packed", "delivered") and not allow_if_packed:
        return False, "PACKED_LOCKED", order

    old_total_paisa = order.total_paisa
    old_delivery = order.delivery_date

    # Reset previous change markers
    for ln in order.lines:
        ln.change_kind = "removed" if ln.removed else "none"
        ln.old_qty_milli = None
        ln.old_line_total_paisa = None

    for op in operations:
        kind = op.get("op")
        if kind == "set_delivery":
            order.delivery_date = op.get("delivery_phrase") or "tomorrow"
            continue

        target_sku = op.get("sku")
        target_name = normalize_phrase(op.get("target_item") or "")

        matched_line: OrderLine | None = None
        for ln in order.lines:
            if ln.removed:
                continue
            if target_sku and ln.sku == target_sku:
                matched_line = ln
                break
            if target_name and (
                target_name in normalize_phrase(ln.name_en)
                or target_name in normalize_phrase(ln.raw_phrase)
            ):
                matched_line = ln
                break

        if kind == "remove" and matched_line:
            prod = db.get(Product, matched_line.sku)
            restore_milli = (
                round(matched_line.qty_milli / 12)
                if (matched_line.unit == "piece" and prod and prod.unit == "dozen")
                else matched_line.qty_milli
            )
            if prod:
                prod.stock_milli += restore_milli
                db.add(
                    StockMovement(
                        sku=prod.sku,
                        delta_milli=restore_milli,
                        reason=f"edit_remove:#{order.id}",
                        order_id=order.id,
                    )
                )
            matched_line.old_qty_milli = matched_line.qty_milli
            matched_line.old_line_total_paisa = matched_line.line_total_paisa
            matched_line.removed = True
            matched_line.change_kind = "removed"

        elif kind == "set_qty" and matched_line:
            new_qty_milli = int(op["qty_milli"])
            prod = db.get(Product, matched_line.sku)
            if not prod:
                continue
            old_stock_used = (
                round(matched_line.qty_milli / 12)
                if (matched_line.unit == "piece" and prod.unit == "dozen")
                else matched_line.qty_milli
            )
            new_stock_used = (
                round(new_qty_milli / 12)
                if (matched_line.unit == "piece" and prod.unit == "dozen")
                else new_qty_milli
            )
            delta = new_stock_used - old_stock_used
            if delta > 0 and prod.stock_milli < delta:
                return False, f"Only {milli_to_num(prod.stock_milli)} {prod.unit} left for {prod.name}.", order
            prod.stock_milli -= delta
            if delta != 0:
                db.add(
                    StockMovement(
                        sku=prod.sku,
                        delta_milli=-delta,
                        reason=f"edit_qty:#{order.id}",
                        order_id=order.id,
                    )
                )

            matched_line.old_qty_milli = matched_line.qty_milli
            matched_line.old_line_total_paisa = matched_line.line_total_paisa
            matched_line.qty_milli = new_qty_milli

            # Recompute bulk tier using the line's original price snapshot
            priced = calculate_line_price(
                qty_milli=new_qty_milli,
                unit=matched_line.unit,
                sku_unit=prod.unit,
                price_paisa=matched_line.price_snapshot_paisa,
                bulk_min_milli=matched_line.bulk_min_snapshot,
                bulk_price_paisa=matched_line.bulk_price_snapshot,
                loose_price_paisa=matched_line.loose_price_snapshot,
            )
            matched_line.unit_price_paisa = priced.unit_price_paisa
            matched_line.line_total_paisa = priced.line_total_paisa
            matched_line.tier_note = priced.tier_note
            matched_line.change_kind = "changed"

        elif kind == "add" and op.get("sku"):
            prod = db.get(Product, op["sku"])
            if not prod:
                continue
            qty_milli = int(op["qty_milli"])
            unit = op.get("unit") or prod.unit
            needed = round(qty_milli / 12) if (unit == "piece" and prod.unit == "dozen") else qty_milli
            if prod.stock_milli < needed:
                return False, f"Only {milli_to_num(prod.stock_milli)} {prod.unit} left for {prod.name}.", order
            prod.stock_milli -= needed
            db.add(
                StockMovement(
                    sku=prod.sku,
                    delta_milli=-needed,
                    reason=f"edit_add:#{order.id}",
                    order_id=order.id,
                )
            )
            priced = calculate_line_price(
                qty_milli=qty_milli,
                unit=unit,
                sku_unit=prod.unit,
                price_paisa=prod.price_paisa,
                bulk_min_milli=prod.bulk_min_milli,
                bulk_price_paisa=prod.bulk_price_paisa,
                loose_price_paisa=prod.loose_price_paisa,
            )
            db.add(
                OrderLine(
                    order_id=order.id,
                    sku=prod.sku,
                    name_en=prod.name,
                    name_ur=prod.name_ur,
                    qty_milli=qty_milli,
                    unit=unit,
                    unit_price_paisa=priced.unit_price_paisa,
                    price_snapshot_paisa=prod.price_paisa,
                    bulk_min_snapshot=prod.bulk_min_milli,
                    bulk_price_snapshot=prod.bulk_price_paisa,
                    loose_price_snapshot=prod.loose_price_paisa,
                    line_total_paisa=priced.line_total_paisa,
                    tier_note=priced.tier_note,
                    raw_phrase=op.get("raw_phrase", prod.name),
                    confidence=1.0,
                    change_kind="added",
                )
            )

    db.flush()
    active_lines = [ln for ln in order.lines if not ln.removed]
    new_total_paisa = sum(ln.line_total_paisa for ln in active_lines)
    total_delta_paisa = new_total_paisa - old_total_paisa

    order.total_paisa = new_total_paisa
    order.subtotal_paisa = new_total_paisa
    order.version += 1

    diff_payload = {
        "from_version": order.version - 1,
        "to_version": order.version,
        "total_delta": paisa_to_rs_num(total_delta_paisa),
        "delivery_changed": (
            f"{old_delivery} -> {order.delivery_date}" if old_delivery != order.delivery_date else None
        ),
    }
    order.diff_json = json.dumps(diff_payload)
    order.whatsapp_confirmation = build_whatsapp_confirmation_text(order)

    if order.payment == "credit" and total_delta_paisa != 0:
        prev_bal = get_customer_current_balance_paisa(db, order.customer)
        new_bal = prev_bal + total_delta_paisa
        db.add(
            LedgerEntry(
                customer_id=order.customer_id,
                order_id=order.id,
                debit_paisa=max(0, total_delta_paisa),
                credit_paisa=max(0, -total_delta_paisa),
                balance_after_paisa=new_bal,
                note=f"Order #{order.id} edit v{order.version}",
            )
        )

    db.add(
        OrderVersion(
            order_id=order.id,
            version=order.version,
            snapshot_json=_snapshot_payload(order),
            diff_json=order.diff_json,
        )
    )
    return True, "OK", order
