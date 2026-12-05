from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class PhoneCheckResult:
    valid_11_digit: bool
    normalized: str
    display: str
    has_whatsapp: bool
    error_code: str | None = None
    message_en: str = ""
    message_ur: str = ""


def load_rules_config(data_dir: Path) -> dict:
    rules_path = data_dir / "rules.json"
    if rules_path.exists():
        return json.loads(rules_path.read_text(encoding="utf-8"))
    return {}


def validate_whatsapp_phone(
    raw_phone: str,
    rules: dict,
    db_has_whatsapp: bool | None = None,
) -> PhoneCheckResult:
    """Validate 11-digit Pakistani WhatsApp mobile number (03XXXXXXXXX)."""
    cleaned = (raw_phone or "").strip()
    if not cleaned:
        return PhoneCheckResult(
            valid_11_digit=False,
            normalized="",
            display="",
            has_whatsapp=False,
            error_code="INVALID_PHONE",
            message_en="Enter an 11-digit WhatsApp mobile number (e.g. 03005550192).",
            message_ur="براہِ کرم 11 ہندسوں کا واٹس ایپ نمبر درج کریں (مثلاً 03005550192)۔",
        )

    digits = re.sub(r"\D", "", cleaned)
    if digits.startswith("0092") and len(digits) == 14:
        digits = "0" + digits[4:]
    elif digits.startswith("92") and len(digits) == 12:
        digits = "0" + digits[2:]

    if len(digits) != 11:
        return PhoneCheckResult(
            valid_11_digit=False,
            normalized=digits,
            display=cleaned,
            has_whatsapp=False,
            error_code="INVALID_PHONE",
            message_en=(
                f"Invalid phone number ({len(digits)} digits). "
                "Pakistani WhatsApp numbers must be exactly 11 digits (e.g. 03005550192)."
            ),
            message_ur=(
                f"غلط نمبر ({len(digits)} ہندسے)۔ پاکستانی واٹس ایپ نمبر پورے 11 ہندسوں کا ہونا ضروری ہے (مثلاً 03005550192)۔"
            ),
        )

    if not digits.startswith("03"):
        return PhoneCheckResult(
            valid_11_digit=False,
            normalized=digits,
            display=cleaned,
            has_whatsapp=False,
            error_code="INVALID_PHONE",
            message_en="Invalid WhatsApp number. Pakistani mobile numbers must start with 03 and have 11 digits.",
            message_ur="غلط واٹس ایپ نمبر۔ پاکستانی موبائل نمبر 03 سے شروع اور 11 ہندسوں کا ہونا چاہیے۔",
        )

    display = f"+92-{digits[1:4]}-{digits[4:]}"

    # Check WhatsApp registration status (DB record flag or configured non-WA suffix pattern)
    non_wa_suffixes = [str(s) for s in rules.get("non_whatsapp_suffixes", [])]
    has_wa = True
    if db_has_whatsapp is False:
        has_wa = False
    elif any(digits.endswith(suf) for suf in non_wa_suffixes):
        has_wa = False

    if not has_wa:
        return PhoneCheckResult(
            valid_11_digit=True,
            normalized=digits,
            display=display,
            has_whatsapp=False,
            error_code="NO_WHATSAPP",
            message_en=(
                f"No WhatsApp account is registered on {display}. "
                "Cannot process WhatsApp messages for this number."
            ),
            message_ur=(
                f"نمبر {display} پر واٹس ایپ موجود نہیں ہے۔ اس نمبر پر واٹس ایپ آرڈر نہیں چل سکتا۔"
            ),
        )

    return PhoneCheckResult(
        valid_11_digit=True,
        normalized=digits,
        display=display,
        has_whatsapp=True,
    )
