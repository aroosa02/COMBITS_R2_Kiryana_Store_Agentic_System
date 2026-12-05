from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from datetime import datetime, timezone


@dataclass(frozen=True)
class RiskFlagOut:
    rule: str
    level: str  # ask | hold | route
    reason: str
    values: dict


def compute_content_hash(text: str) -> str:
    norm = " ".join((text or "").strip().lower().split())
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()


def canonical_signature(lines: list[dict]) -> str:
    pairs = sorted(f"{l.get('sku')}:{l.get('qty_milli')}:{l.get('unit')}" for l in lines if l.get("sku"))
    return "|".join(pairs)


def check_duplicate_order(
    content_hash: str,
    canonical_sig: str,
    recent_inbound_messages: list[dict],
    now: datetime,
    window_seconds: int = 120,
) -> RiskFlagOut | None:
    """Flag duplicate order if identical hash OR identical canonical lines arrived within <= 120s."""
    for prev in recent_inbound_messages:
        sent_at: datetime = prev["sent_at"]
        if sent_at.tzinfo is None:
            sent_at = sent_at.replace(tzinfo=timezone.utc)
        now_utc = now if now.tzinfo else now.replace(tzinfo=timezone.utc)
        delta = (now_utc - sent_at).total_seconds()
        if 0 <= delta <= window_seconds:
            same_hash = content_hash and prev.get("content_hash") == content_hash
            same_lines = canonical_sig and prev.get("canonical_sig") == canonical_sig
            if same_hash or same_lines:
                return RiskFlagOut(
                    rule="duplicate_order",
                    level="ask",
                    reason=f"Same order received twice within {int(delta)} seconds (limit {window_seconds}s).",
                    values={"elapsed_seconds": int(delta), "window_seconds": window_seconds},
                )
    return None


def check_quantity_sanity(
    sku: str,
    item_name: str,
    qty_milli: int,
    unit: str,
    customer_type: str,
    max_household_milli: int | None,
    rules: dict,
) -> tuple[RiskFlagOut | None, float | None]:
    """Catch unrealistic household quantities (e.g. 500 kg sugar -> suggest 5 kg)."""
    if customer_type == "wholesale":
        wholesale_limits = rules.get("wholesale_max_by_unit", {})
        limit_num = float(wholesale_limits.get(unit, 1000))
    else:
        if max_household_milli is not None:
            limit_num = max_household_milli / 1000.0
        else:
            hh_limits = rules.get("household_max_by_unit", {})
            limit_num = float(hh_limits.get(unit, 50))

    qty_num = qty_milli / 1000.0
    if qty_num > limit_num:
        suggested = round(qty_num / 100.0, 2) if (qty_num / 100.0) >= 0.25 and (qty_num / 100.0) <= limit_num else None
        if suggested is not None and suggested.is_integer():
            suggested = int(suggested)
        return (
            RiskFlagOut(
                rule="quantity_sanity",
                level="ask",
                reason=f"{qty_num:g} {unit} of {item_name} exceeds {customer_type} limit ({limit_num:g} {unit}).",
                values={"sku": sku, "requested": qty_num, "limit": limit_num, "suggested": suggested},
            ),
            suggested,
        )
    return None, None


def detect_non_order_backstop(text: str, llm_intent: str, rules: dict) -> str | None:
    """
    Ensure complaints, price disputes, and general questions are routed to owner
    even if mixed with product words (e.g. 'Kal wale anday kharab niklay thay').
    """
    low = (text or "").lower()
    if any(k in low for k in rules.get("complaint_keywords", [])):
        return "complaint"
    if any(k in low for k in rules.get("price_dispute_keywords", [])):
        return "price_dispute"
    if llm_intent in ("complaint", "price_dispute", "general_question"):
        return llm_intent
    if any(k in low for k in rules.get("general_question_keywords", [])):
        return "general_question"
    return None


def check_credit_risk(
    is_new_number: bool,
    payment: str,
    order_total_paisa: int,
    current_balance_paisa: int,
    credit_limit_paisa: int,
    stated_amount_rs: float | None,
    rules: dict,
) -> RiskFlagOut | None:
    """Hold high-value credit requests from new numbers OR over-limit khata orders."""
    threshold_paisa = int(float(rules.get("new_number_high_credit_rs", 5000)) * 100)
    stated_paisa = int(stated_amount_rs * 100) if stated_amount_rs else 0
    effective_paisa = max(order_total_paisa, stated_paisa)

    if is_new_number and payment == "credit":
        if effective_paisa >= threshold_paisa:
            return RiskFlagOut(
                rule="new_number_high_credit",
                level="hold",
                reason=(
                    f"New number requesting Rs {effective_paisa / 100:,.0f} on credit "
                    f"(threshold Rs {threshold_paisa / 100:,.0f}). Owner approval required."
                ),
                values={"amount_rs": effective_paisa / 100, "threshold_rs": threshold_paisa / 100},
            )
        # Even smaller credit from brand-new untrusted number requires owner OK
        return RiskFlagOut(
            rule="new_number_credit",
            level="hold",
            reason=f"New number requesting Rs {effective_paisa / 100:,.0f} on credit. Owner approval required.",
            values={"amount_rs": effective_paisa / 100},
        )

    if payment == "credit" and (current_balance_paisa + order_total_paisa) > credit_limit_paisa:
        over_rs = (current_balance_paisa + order_total_paisa - credit_limit_paisa) / 100
        return RiskFlagOut(
            rule="credit_limit_exceeded",
            level="hold",
            reason=(
                f"Order exceeds credit limit by Rs {over_rs:,.0f} "
                f"(balance Rs {current_balance_paisa / 100:,.0f} + order Rs {order_total_paisa / 100:,.0f} "
                f"> limit Rs {credit_limit_paisa / 100:,.0f})."
            ),
            values={
                "balance_rs": current_balance_paisa / 100,
                "order_rs": order_total_paisa / 100,
                "limit_rs": credit_limit_paisa / 100,
                "over_by_rs": over_rs,
            },
        )
    return None
