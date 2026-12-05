from __future__ import annotations

import json
import re
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path


@dataclass(frozen=True)
class NormalizedUnitResult:
    qty_milli: int | None
    qty_decimal: Decimal | None
    unit: str | None
    bare_count: bool = False
    unit_mismatch: bool = False
    mismatch_reason: str | None = None
    note: str = ""


def load_lexicon(data_dir: Path) -> dict:
    p = data_dir / "lexicon.json"
    if p.exists():
        return json.loads(p.read_text(encoding="utf-8"))
    return {"fraction_words": {}, "number_words": {}, "unit_aliases": {}}


def parse_quantity_text(qty_text: str | int | float | None, lexicon: dict) -> Decimal | None:
    if qty_text is None:
        return None
    if isinstance(qty_text, (int, float)):
        return Decimal(str(qty_text))

    s = str(qty_text).strip().lower()
    if not s:
        return None

    # Direct fraction e.g. "1/2", "3/4"
    frac_match = re.fullmatch(r"(\d+)\s*/\s*(\d+)", s)
    if frac_match:
        num = Decimal(frac_match.group(1))
        den = Decimal(frac_match.group(2))
        if den != 0:
            return num / den

    # Direct numeric
    num_match = re.fullmatch(r"(\d+(?:\.\d+)?)", s)
    if num_match:
        return Decimal(num_match.group(1))

    frac_words: dict[str, float] = lexicon.get("fraction_words", {})
    num_words: dict[str, float] = lexicon.get("number_words", {})

    tokens = re.split(r"\s+", s)
    # Compound patterns: "dedh paao" -> 1.5 * 0.25 = 0.375; "sawa 2" -> 2.25; "paune 2" -> 1.75; "saade 2" -> 2.5
    if len(tokens) == 2:
        w1, w2 = tokens[0], tokens[1]
        if w1 in ("paune", "pauna", "پونے", "پونا") and (w2.isdigit() or w2 in num_words):
            base = Decimal(str(int(w2) if w2.isdigit() else num_words[w2]))
            return max(Decimal("0.25"), base - Decimal("0.25"))
        if w1 in ("sawa", "سوا") and (w2.isdigit() or w2 in num_words):
            base = Decimal(str(int(w2) if w2.isdigit() else num_words[w2]))
            return base + Decimal("0.25")
        if w1 in ("saade", "sadhe", "saaray", "ساڑھے") and (w2.isdigit() or w2 in num_words):
            base = Decimal(str(int(w2) if w2.isdigit() else num_words[w2]))
            return base + Decimal("0.5")
        if w1 in frac_words and w2 in frac_words:
            return Decimal(str(frac_words[w1])) * Decimal(str(frac_words[w2]))
        if w1 in num_words and w2 in frac_words:
            return Decimal(str(num_words[w1])) * Decimal(str(frac_words[w2]))

    # Single word lookup or embedded number
    total = Decimal("0")
    matched = False
    for tok in tokens:
        if tok in frac_words:
            val = Decimal(str(frac_words[tok]))
            total = (total * val) if matched else val
            matched = True
        elif tok in num_words:
            val = Decimal(str(num_words[tok]))
            total = total + val if matched else val
            matched = True
        else:
            m = re.match(r"^(\d+(?:\.\d+)?)$", tok)
            if m:
                val = Decimal(m.group(1))
                total = total + val if matched else val
                matched = True

    return total if matched else None


def normalize_unit_name(unit_text: str | None, lexicon: dict) -> str | None:
    if not unit_text:
        return None
    s = unit_text.strip().lower()
    aliases: dict[str, str] = lexicon.get("unit_aliases", {})
    if s in aliases:
        return aliases[s]
    # Check if unit_text contains a known alias e.g. "kg bag"
    for k, v in aliases.items():
        if re.search(rf"(?<!\w){re.escape(k)}(?!\w)", s):
            return v
    return s


def normalize_item_quantity_and_unit(
    quantity_text: str | int | float | None,
    unit_text: str | None,
    raw_phrase: str,
    sku_unit: str,
    lexicon: dict,
) -> NormalizedUnitResult:
    """
    Convert local units (dedh=1.5, paao=250g/0.25kg, darjan=12) and check unit conflicts.
    """
    qty = parse_quantity_text(quantity_text, lexicon)
    unit = normalize_unit_name(unit_text, lexicon)

    # Fallback: detect paao/dedh/darjan inside raw_phrase if extractor put them together
    raw_lower = (raw_phrase or "").lower()
    if qty is None:
        for word, val in lexicon.get("fraction_words", {}).items():
            if re.search(rf"(?<!\w){re.escape(word)}(?!\w)", raw_lower):
                qty = Decimal(str(val))
                break

    # "paao" as unit_text (e.g., quantity="1", unit="paao") => 0.25 kg
    if unit in ("paao", "pao", "پاؤ"):
        qty = (qty or Decimal("1")) * Decimal("0.25")
        unit = "kg"

    # Also handle when quantity_text itself was "dedh paao" or "paao" with null unit_text for kg SKU
    if unit is None and quantity_text:
        qt_lower = str(quantity_text).lower()
        if any(p in qt_lower for p in ("paao", "pao", "پاؤ")) and sku_unit == "kg":
            unit = "kg"

    # Convert grams to kg if SKU is sold in kg
    if unit == "g" and sku_unit == "kg" and qty is not None:
        qty = qty / Decimal("1000")
        unit = "kg"

    # Check bare count on dozen-sold item ("2 anday" without dozen/piece)
    if sku_unit == "dozen":
        if unit is None and qty is not None:
            # Bare integer like "2 anday" -> ambiguous between 2 eggs vs 2 dozen
            return NormalizedUnitResult(
                qty_milli=int((qty * Decimal("1000")).quantize(Decimal("1"), rounding=ROUND_HALF_UP)),
                qty_decimal=qty,
                unit=None,
                bare_count=True,
                note="bare_count_on_dozen",
            )
        if unit == "piece" and qty is not None:
            # 12 pieces = 1 dozen, keep unit="piece" if loose eggs or convert cleanly
            pass

    # Check incompatible units (e.g. litre of rice, kg of milk when sold in packs)
    if unit is not None and unit != sku_unit:
        compatible_pairs = {
            ("piece", "dozen"),
            ("g", "kg"),
        }
        if (unit, sku_unit) not in compatible_pairs:
            return NormalizedUnitResult(
                qty_milli=int((qty * Decimal("1000")).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
                if qty is not None
                else None,
                qty_decimal=qty,
                unit=unit,
                unit_mismatch=True,
                mismatch_reason=f"Requested unit '{unit}' does not match product unit '{sku_unit}'.",
            )

    final_unit = unit or sku_unit
    qty_milli = (
        int((qty * Decimal("1000")).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
        if qty is not None
        else None
    )
    return NormalizedUnitResult(
        qty_milli=qty_milli,
        qty_decimal=qty,
        unit=final_unit,
        note=f"normalized:{qty} {final_unit}" if qty is not None else "",
    )
