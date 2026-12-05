from __future__ import annotations

import csv
import io
import json
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

from sqlalchemy.orm import Session

from ..models import (
    AliasOverride,
    Conversation,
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
from ..rules.phone import load_rules_config, validate_whatsapp_phone
from ..rules.pricing import calculate_line_price, parse_bulk_and_loose_rule


def _col(row: dict, *candidates: str) -> str:
    lower_map = {str(k).strip().lower(): v for k, v in row.items()}
    for c in candidates:
        if c.lower() in lower_map and lower_map[c.lower()] is not None:
            return str(lower_map[c.lower()]).strip()
    return ""


def _parse_number_prefix(val: str) -> Decimal:
    s = (val or "").strip().split()[0] if val and val.strip() else "0"
    s = s.replace(",", "")
    return Decimal(s)


def _parse_bool(val: str, default: bool = True) -> bool:
    s = (val or "").strip().lower()
    if not s:
        return default
    return s in ("1", "true", "yes", "y")


def parse_rows_from_bytes(content: bytes, filename: str) -> list[dict]:
    name = (filename or "").lower()
    text = content.decode("utf-8-sig")
    if name.endswith(".json"):
        data = json.loads(text)
        if not isinstance(data, list):
            raise ValueError("JSON import must be a top-level array of objects.")
        return data
    reader = csv.DictReader(io.StringIO(text))
    return list(reader)


def import_catalog_rows(db: Session, rows: list[dict], dry_run: bool = False) -> tuple[int, list[dict]]:
    errors: list[dict] = []
    count = 0
    seen_skus: set[str] = set()

    for idx, row in enumerate(rows, start=2):
        try:
            sku = _col(row, "sku", "SKU", "item_code")
            name = _col(row, "name", "Item Name", "item_name", "title")
            unit = _col(row, "unit", "Unit") or "kg"
            price_raw = _col(row, "price", "Price", "Price (Rs)", "price_rs")
            stock_raw = _col(row, "stock", "Stock", "qty")

            if not sku or not name or not price_raw:
                raise ValueError("Missing required sku, name, or price column.")

            price_paisa = int(_parse_number_prefix(price_raw) * 100)
            stock_milli = int(_parse_number_prefix(stock_raw or "0") * 1000)
            if stock_milli < 0 or price_paisa < 0:
                raise ValueError("Price and stock must be non-negative.")

            bulk_text = _col(row, "bulk_rule", "Bulk Rule", "bulk")
            bulk_min_milli, bulk_price_paisa, loose_price_paisa = parse_bulk_and_loose_rule(bulk_text)

            reorder_raw = _col(row, "reorder_level", "reorder") or "10"
            reorder_milli = int(_parse_number_prefix(reorder_raw) * 1000)

            max_hh_raw = _col(row, "max_household_qty")
            max_hh_milli = int(_parse_number_prefix(max_hh_raw) * 1000) if max_hh_raw else None

            aliases_raw = _col(row, "aliases", "Aliases")
            aliases = [a.strip() for a in aliases_raw.split(",") if a.strip()] if aliases_raw else []
            name_ur = _col(row, "name_ur", "Name Urdu", "urdu")
            category = _col(row, "category", "Category") or "general"
            sub_group = _col(row, "substitute_group", "sub_group")

            seen_skus.add(sku)
            count += 1
            if not dry_run:
                existing = db.get(Product, sku)
                if existing:
                    existing.name = name
                    existing.name_ur = name_ur or existing.name_ur
                    existing.aliases_json = json.dumps(aliases, ensure_ascii=False)
                    existing.category = category
                    existing.substitute_group = sub_group
                    existing.unit = unit
                    existing.price_paisa = price_paisa
                    existing.bulk_min_milli = bulk_min_milli
                    existing.bulk_price_paisa = bulk_price_paisa
                    existing.bulk_rule_text = bulk_text
                    existing.loose_price_paisa = loose_price_paisa
                    existing.stock_milli = stock_milli
                    existing.reorder_milli = reorder_milli
                    existing.max_household_milli = max_hh_milli
                    existing.active = True
                else:
                    db.add(
                        Product(
                            sku=sku,
                            name=name,
                            name_ur=name_ur,
                            aliases_json=json.dumps(aliases, ensure_ascii=False),
                            category=category,
                            substitute_group=sub_group,
                            unit=unit,
                            price_paisa=price_paisa,
                            bulk_min_milli=bulk_min_milli,
                            bulk_price_paisa=bulk_price_paisa,
                            bulk_rule_text=bulk_text,
                            loose_price_paisa=loose_price_paisa,
                            stock_milli=stock_milli,
                            reorder_milli=reorder_milli,
                            max_household_milli=max_hh_milli,
                            active=True,
                        )
                    )
                db.flush()
                db.add(
                    PriceHistory(
                        sku=sku,
                        price_paisa=price_paisa,
                        bulk_min_milli=bulk_min_milli,
                        bulk_price_paisa=bulk_price_paisa,
                    )
                )
        except Exception as exc:
            errors.append({"file": "catalog", "row": idx, "column": "row", "message": str(exc)})

    if not dry_run and not errors and seen_skus:
        # Deactivate SKUs removed from new catalog while preserving historical foreign keys
        for prod in db.query(Product).all():
            if prod.sku not in seen_skus:
                prod.active = False

    return count, errors


def import_customer_rows(
    db: Session, rows: list[dict], rules: dict, dry_run: bool = False
) -> tuple[int, list[dict]]:
    errors: list[dict] = []
    count = 0
    for idx, row in enumerate(rows, start=2):
        try:
            raw_phone = _col(row, "phone", "Phone", "mobile")
            name = _col(row, "name", "Name") or "Customer"
            ctype = (_col(row, "type", "Type") or "household").lower()
            pref_lang = _col(row, "preferred_lang", "lang") or "mixed"
            limit_raw = _col(row, "credit_limit", "Credit Limit") or "0"
            bal_raw = _col(row, "current_balance", "Current Balance", "balance") or "0"
            has_wa = _parse_bool(_col(row, "has_whatsapp", "whatsapp"), True)

            check = validate_whatsapp_phone(raw_phone, rules, db_has_whatsapp=has_wa)
            if not check.valid_11_digit:
                raise ValueError(check.message_en)

            limit_paisa = int(_parse_number_prefix(limit_raw) * 100)
            bal_paisa = int(_parse_number_prefix(bal_raw) * 100)
            count += 1

            if not dry_run:
                cust = db.query(Customer).filter(Customer.phone == check.normalized).first()
                if cust:
                    cust.name = name
                    cust.type = ctype
                    cust.preferred_lang = pref_lang
                    cust.credit_limit_paisa = limit_paisa
                    cust.opening_balance_paisa = bal_paisa
                    cust.has_whatsapp = has_wa
                else:
                    cust = Customer(
                        phone=check.normalized,
                        name=name,
                        type=ctype,
                        preferred_lang=pref_lang,
                        credit_limit_paisa=limit_paisa,
                        opening_balance_paisa=bal_paisa,
                        has_whatsapp=has_wa,
                    )
                    db.add(cust)
                    db.flush()
                    if bal_paisa > 0:
                        db.add(
                            LedgerEntry(
                                customer_id=cust.id,
                                debit_paisa=bal_paisa,
                                credit_paisa=0,
                                balance_after_paisa=bal_paisa,
                                note="Opening balance",
                            )
                        )
        except Exception as exc:
            errors.append({"file": "customers", "row": idx, "column": "phone", "message": str(exc)})
    return count, errors


def import_history_rows(
    db: Session, rows: list[dict], rules: dict, dry_run: bool = False
) -> tuple[int, list[dict]]:
    errors: list[dict] = []
    count = 0
    for idx, entry in enumerate(rows, start=1):
        try:
            raw_phone = str(entry.get("phone", ""))
            check = validate_whatsapp_phone(raw_phone, rules)
            if not check.valid_11_digit:
                raise ValueError(check.message_en)
            cust = db.query(Customer).filter(Customer.phone == check.normalized).first()
            if not cust and not dry_run:
                raise ValueError(f"Unknown customer phone {check.normalized}")

            lines_in = entry.get("lines", [])
            if not lines_in:
                raise ValueError("History order has empty lines.")

            count += 1
            if not dry_run and cust:
                days_ago = int(entry.get("days_ago", 3))
                ts = datetime.now(timezone.utc) - timedelta(days=days_ago)
                ord_obj = Order(
                    customer_id=cust.id,
                    status="delivered",
                    payment=entry.get("payment", "credit"),
                    delivery_date=entry.get("delivery_date", "same_day"),
                    version=1,
                    created_at=ts,
                    confirmed_at=ts,
                    updated_at=ts,
                )
                db.add(ord_obj)
                db.flush()

                total_paisa = 0
                for li in lines_in:
                    prod = db.get(Product, li["sku"])
                    if not prod:
                        raise ValueError(f"Unknown SKU {li['sku']}")
                    qty_milli = int(Decimal(str(li["quantity"])) * 1000)
                    unit = li.get("unit", prod.unit)
                    priced = calculate_line_price(
                        qty_milli=qty_milli,
                        unit=unit,
                        sku_unit=prod.unit,
                        price_paisa=prod.price_paisa,
                        bulk_min_milli=prod.bulk_min_milli,
                        bulk_price_paisa=prod.bulk_price_paisa,
                        loose_price_paisa=prod.loose_price_paisa,
                    )
                    total_paisa += priced.line_total_paisa
                    db.add(
                        OrderLine(
                            order_id=ord_obj.id,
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
                            raw_phrase=prod.name,
                            confidence=1.0,
                        )
                    )
                ord_obj.subtotal_paisa = total_paisa
                ord_obj.total_paisa = total_paisa
        except Exception as exc:
            errors.append({"file": "history", "row": idx, "column": "lines", "message": str(exc)})
    return count, errors


def seed_from_data_dir(db: Session, data_dir: Path, force_reset: bool = False) -> None:
    if force_reset:
        for tbl in (
            TraceLog,
            Decision,
            Message,
            Conversation,
            LedgerEntry,
            StockMovement,
            OrderVersion,
            OrderLine,
            Order,
            AliasOverride,
            PriceHistory,
            Customer,
            Product,
        ):
            db.query(tbl).delete()
        db.commit()

    if db.query(Product).count() > 0:
        return

    rules = load_rules_config(data_dir)
    seed_dir = data_dir / "seed"

    cat_path = seed_dir / "catalog.csv"
    if cat_path.exists():
        rows = parse_rows_from_bytes(cat_path.read_bytes(), cat_path.name)
        _, errs = import_catalog_rows(db, rows, dry_run=False)
        if errs:
            raise RuntimeError(f"Seed catalog error: {errs}")
        db.commit()

    cust_path = seed_dir / "customers.csv"
    if cust_path.exists():
        rows = parse_rows_from_bytes(cust_path.read_bytes(), cust_path.name)
        _, errs = import_customer_rows(db, rows, rules, dry_run=False)
        if errs:
            raise RuntimeError(f"Seed customers error: {errs}")
        db.commit()

    hist_path = seed_dir / "history.json"
    if hist_path.exists():
        rows = parse_rows_from_bytes(hist_path.read_bytes(), hist_path.name)
        _, errs = import_history_rows(db, rows, rules, dry_run=False)
        if errs:
            raise RuntimeError(f"Seed history error: {errs}")
        db.commit()
