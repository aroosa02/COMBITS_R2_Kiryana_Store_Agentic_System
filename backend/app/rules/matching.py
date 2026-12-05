from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from rapidfuzz import fuzz


def normalize_phrase(text: str) -> str:
    s = (text or "").strip().lower()
    # Normalize common Urdu character variants (ye, he, alef)
    s = s.replace("ے", "ی").replace("ہ", "ھ").replace("أ", "ا").replace("آ", "ا")
    s = re.sub(r"[^\w\s\u0600-\u06FF]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


@dataclass
class MatchCandidate:
    sku: str
    name: str
    price_paisa: int
    unit: str
    stock_milli: int
    score: float
    why: str
    history_share: float = 0.0


@dataclass
class MatchDecision:
    decision: str  # auto | ask | not_found
    selected: MatchCandidate | None = None
    candidates: list[MatchCandidate] = field(default_factory=list)
    from_history: bool = False
    from_learned_override: bool = False


def match_product(
    item_phrase: str,
    brand: str | None,
    model_candidate_skus: list[str],
    products: list[dict],
    customer_sku_counts: dict[str, int],
    customer_overrides: dict[str, str],
    global_overrides: dict[str, str],
    rules: dict,
) -> MatchDecision:
    """
    Deterministic multi-stage matcher:
    1. Learned owner override (customer-specific, then global)
    2. Exact alias/name match
    3. Fuzzy match (rapidfuzz)
    4. Semantic candidate_skus proposed by extractor
    Ranks ambiguous matches by customer history; asks ONLY when prices differ.
    """
    phrase_norm = normalize_phrase(f"{brand or ''} {item_phrase}".strip())
    item_norm = normalize_phrase(item_phrase)
    brand_norm = normalize_phrase(brand or "")

    by_sku = {p["sku"]: p for p in products if p.get("active", True)}
    fuzzy_min = float(rules.get("fuzzy_match_min_score", 78))
    autopick_share = float(rules.get("history_autopick_share", 0.65))

    # 1. Learned override check
    for key in (phrase_norm, item_norm):
        if key in customer_overrides and customer_overrides[key] in by_sku:
            p = by_sku[customer_overrides[key]]
            cand = MatchCandidate(
                sku=p["sku"],
                name=p["name"],
                price_paisa=p["price_paisa"],
                unit=p["unit"],
                stock_milli=p["stock_milli"],
                score=100.0,
                why="learned_customer_override",
                history_share=1.0,
            )
            return MatchDecision(
                decision="auto",
                selected=cand,
                candidates=[cand],
                from_learned_override=True,
            )
        if key in global_overrides and global_overrides[key] in by_sku:
            p = by_sku[global_overrides[key]]
            cand = MatchCandidate(
                sku=p["sku"],
                name=p["name"],
                price_paisa=p["price_paisa"],
                unit=p["unit"],
                stock_milli=p["stock_milli"],
                score=99.0,
                why="learned_global_override",
                history_share=1.0,
            )
            return MatchDecision(
                decision="auto",
                selected=cand,
                candidates=[cand],
                from_learned_override=True,
            )

    # Collect candidates via exact, fuzzy, and semantic
    scored: dict[str, tuple[float, str]] = {}
    for sku, p in by_sku.items():
        aliases = [normalize_phrase(a) for a in p.get("aliases", [])]
        name_n = normalize_phrase(p["name"])
        name_ur_n = normalize_phrase(p.get("name_ur", ""))
        targets = [t for t in [name_n, name_ur_n, *aliases] if t]

        best_score = 0.0
        reason = ""

        # Exact match
        if item_norm in targets or phrase_norm in targets:
            best_score = 100.0
            reason = "exact_alias"
        else:
            # Check if a specific distinguishing alias token (e.g. "basmati", "sella", "tarang", "olpers") is explicitly present
            phrase_tokens = set(phrase_norm.split())
            specific_hits = [t for t in targets if t in phrase_tokens and len(t) >= 4]
            if specific_hits:
                best_score = 96.0
                reason = "specific_alias_token"
            else:
                for tgt in targets:
                    s1 = fuzz.WRatio(item_norm, tgt) if item_norm else 0.0
                    s2 = fuzz.WRatio(phrase_norm, tgt) if phrase_norm else 0.0
                    s = max(s1, s2)
                    if s > best_score:
                        best_score = s
                        reason = "fuzzy"

        if brand_norm and any(brand_norm in t for t in targets):
            best_score = min(100.0, max(best_score, 88.0) + 8.0)
            reason = "brand_match"

        if sku in model_candidate_skus and best_score < 82.0:
            best_score = max(best_score, 80.0)
            reason = reason or "semantic_candidate"

        if best_score >= fuzzy_min:
            scored[sku] = (best_score, reason)

    if not scored:
        return MatchDecision(decision="not_found", candidates=[])

    # If brand or specific alias matched strongly (>=95), keep only that top tier
    max_s = max(v[0] for v in scored.values())
    if brand_norm or max_s >= 95.0:
        top_skus = {k: v for k, v in scored.items() if v[0] >= max_s - 5.0}
    else:
        top_skus = {k: v for k, v in scored.items() if v[0] >= max(fuzzy_min, max_s - 12.0)}

    # History ranking across candidate SKUs
    total_hist = sum(customer_sku_counts.get(sku, 0) for sku in top_skus)
    candidates: list[MatchCandidate] = []
    for sku, (sc, why) in top_skus.items():
        p = by_sku[sku]
        hist_count = customer_sku_counts.get(sku, 0)
        share = (hist_count / total_hist) if total_hist > 0 else 0.0
        candidates.append(
            MatchCandidate(
                sku=sku,
                name=p["name"],
                price_paisa=p["price_paisa"],
                unit=p["unit"],
                stock_milli=p["stock_milli"],
                score=round(sc, 1),
                why=why,
                history_share=round(share, 3),
            )
        )

    candidates.sort(key=lambda c: (c.history_share, c.score, c.stock_milli), reverse=True)

    if len(candidates) == 1:
        return MatchDecision(
            decision="auto",
            selected=candidates[0],
            candidates=candidates,
            from_history=candidates[0].history_share > 0,
        )

    # Clear customer history winner (>= 65% share) -> auto-pick and disclose
    if candidates[0].history_share >= autopick_share:
        return MatchDecision(
            decision="auto",
            selected=candidates[0],
            candidates=candidates,
            from_history=True,
        )

    # Ask ONLY when choice changes price
    distinct_prices = {c.price_paisa for c in candidates}
    if len(distinct_prices) <= 1:
        return MatchDecision(
            decision="auto",
            selected=candidates[0],
            candidates=candidates,
            from_history=candidates[0].history_share > 0,
        )

    return MatchDecision(decision="ask", selected=None, candidates=candidates)
