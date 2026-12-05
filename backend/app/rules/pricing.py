from __future__ import annotations

import re
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP


def parse_bulk_and_loose_rule(rule_text: str | None) -> tuple[int | None, int | None, int | None]:
    """
    Parse strings like:
    - "10+ kg: Rs 300/kg" -> (bulk_min_milli=10000, bulk_price_paisa=30000, loose_price_paisa=None)
    - "None (Rs 30/egg)" -> (None, None, loose_price_paisa=3000)
    """
    txt = (rule_text or "").strip()
    if not txt:
        return None, None, None

    loose_match = re.search(r"none\s*\(\s*rs\.?\s*(\d+(?:\.\d+)?)", txt, flags=re.IGNORECASE)
    if loose_match:
        loose_paisa = int((Decimal(loose_match.group(1)) * Decimal("100")).quantize(Decimal("1")))
        return None, None, loose_paisa

    bulk_match = re.search(r"(\d+(?:\.\d+)?)\+\s*\w*\s*:\s*rs\.?\s*(\d+(?:\.\d+)?)", txt, flags=re.IGNORECASE)
    if bulk_match:
        bulk_min_milli = int((Decimal(bulk_match.group(1)) * Decimal("1000")).quantize(Decimal("1")))
        bulk_paisa = int((Decimal(bulk_match.group(2)) * Decimal("100")).quantize(Decimal("1")))
        return bulk_min_milli, bulk_paisa, None

    return None, None, None


@dataclass(frozen=True)
class LinePriceResult:
    unit_price_paisa: int
    line_total_paisa: int
    tier_note: str | None
    regular_total_paisa: int
    savings_paisa: int


def calculate_line_price(
    qty_milli: int,
    unit: str,
    sku_unit: str,
    price_paisa: int,
    bulk_min_milli: int | None,
    bulk_price_paisa: int | None,
    loose_price_paisa: int | None,
) -> LinePriceResult:
    """Deterministic integer-paisa line pricing."""
    qty_dec = Decimal(qty_milli) / Decimal("1000")

    # Loose piece pricing on dozen-sold item (e.g., 2 eggs @ Rs 30/egg = Rs 60)
    if unit == "piece" and sku_unit == "dozen":
        per_piece_paisa = loose_price_paisa if loose_price_paisa is not None else round(price_paisa / 12)
        total_paisa = int((qty_dec * Decimal(per_piece_paisa)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
        return LinePriceResult(
            unit_price_paisa=per_piece_paisa,
            line_total_paisa=total_paisa,
            tier_note="Loose piece rate",
            regular_total_paisa=total_paisa,
            savings_paisa=0,
        )

    regular_total = int((qty_dec * Decimal(price_paisa)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))

    if bulk_min_milli is not None and bulk_price_paisa is not None and qty_milli >= bulk_min_milli:
        bulk_total = int(
            (qty_dec * Decimal(bulk_price_paisa)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
        )
        bulk_min_num = Decimal(bulk_min_milli) / Decimal("1000")
        return LinePriceResult(
            unit_price_paisa=bulk_price_paisa,
            line_total_paisa=bulk_total,
            tier_note=f"Bulk rate ({bulk_min_num:g}+ {sku_unit})",
            regular_total_paisa=regular_total,
            savings_paisa=max(0, regular_total - bulk_total),
        )

    return LinePriceResult(
        unit_price_paisa=price_paisa,
        line_total_paisa=regular_total,
        tier_note=None,
        regular_total_paisa=regular_total,
        savings_paisa=0,
    )


@dataclass(frozen=True)
class SubstituteOffer:
    original_sku: str
    original_name: str
    substitute_sku: str
    substitute_name: str
    price_diff_paisa: int  # substitute_line_total - original_line_total (negative = cheaper)
    unit_diff_paisa: int


def find_best_substitute(
    out_of_stock_product: dict,
    qty_milli: int,
    unit: str,
    products: list[dict],
    customer_sku_counts: dict[str, int],
) -> SubstituteOffer | None:
    """Find best in-stock substitute in same substitute_group or category and compute exact line price diff."""
    group = (out_of_stock_product.get("substitute_group") or "").strip().lower()
    category = (out_of_stock_product.get("category") or "").strip().lower()
    orig_sku = out_of_stock_product["sku"]

    needed_milli = qty_milli
    if unit == "piece" and out_of_stock_product["unit"] == "dozen":
        needed_milli = round(qty_milli / 12)

    orig_price = calculate_line_price(
        qty_milli=qty_milli,
        unit=unit,
        sku_unit=out_of_stock_product["unit"],
        price_paisa=out_of_stock_product["price_paisa"],
        bulk_min_milli=out_of_stock_product.get("bulk_min_milli"),
        bulk_price_paisa=out_of_stock_product.get("bulk_price_paisa"),
        loose_price_paisa=out_of_stock_product.get("loose_price_paisa"),
    )

    candidates: list[tuple[int, int, dict, LinePriceResult]] = []
    for p in products:
        if not p.get("active", True) or p["sku"] == orig_sku:
            continue
        if p["stock_milli"] < needed_milli or p["stock_milli"] <= 0:
            continue
        if p["unit"] != out_of_stock_product["unit"]:
            continue

        p_group = (p.get("substitute_group") or "").strip().lower()
        p_cat = (p.get("category") or "").strip().lower()
        if group and p_group == group:
            group_rank = 2
        elif category and p_cat == category:
            group_rank = 1
        else:
            continue

        sub_price = calculate_line_price(
            qty_milli=qty_milli,
            unit=unit,
            sku_unit=p["unit"],
            price_paisa=p["price_paisa"],
            bulk_min_milli=p.get("bulk_min_milli"),
            bulk_price_paisa=p.get("bulk_price_paisa"),
            loose_price_paisa=p.get("loose_price_paisa"),
        )
        candidates.append((group_rank, customer_sku_counts.get(p["sku"], 0), p, sub_price))

    if not candidates:
        return None

    candidates.sort(
        key=lambda x: (
            x[0],
            x[1],
            -abs(x[3].line_total_paisa - orig_price.line_total_paisa),
        ),
        reverse=True,
    )
    _, _, best_p, best_price = candidates[0]
    return SubstituteOffer(
        original_sku=orig_sku,
        original_name=out_of_stock_product["name"],
        substitute_sku=best_p["sku"],
        substitute_name=best_p["name"],
        price_diff_paisa=best_price.line_total_paisa - orig_price.line_total_paisa,
        unit_diff_paisa=best_price.unit_price_paisa - orig_price.unit_price_paisa,
    )
