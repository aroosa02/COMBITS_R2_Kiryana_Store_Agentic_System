from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.agent.llm_client import ExtractionResult, STTResult, VisionResult
from app.config import get_settings
from app.db import Base, SessionLocal, engine
from app.main import app, get_model_client
from app.rules.phone import load_rules_config, validate_whatsapp_phone
from app.rules.units import load_lexicon, normalize_item_quantity_and_unit
from app.services.seed_import import seed_from_data_dir


class FakeModelClient:
    """Deterministic fake client for fast offline tests without consuming API quota."""

    async def transcribe_audio(self, audio_bytes: bytes, filename: str, bias_prompt: str) -> STTResult:
        return STTResult(
            transcript="2 kg chawal, dedh dozen anday, aur wohi doodh jo pichli baar liya tha.",
            language="mixed",
            duration_sec=5.2,
            model="fake-whisper",
            ms=12,
        )

    async def read_handwritten_list(self, image_bytes: bytes) -> VisionResult:
        return VisionResult(
            raw_lines=[{"raw_text": "1 paao cheeni", "readable": True, "crossed_out": False}],
            detected_language="roman_ur",
            model="fake-vision",
            ms=15,
            tokens_in=100,
            tokens_out=30,
        )

    async def extract_structured_order(
        self,
        message_text: str,
        catalog_summary: list[dict],
        open_question: dict | None,
        current_order_lines: list[dict],
        recent_messages: list[str],
    ) -> ExtractionResult:
        low = message_text.lower()
        if open_question and low.strip() in ("yes", "haan", "no", "nahi", "yes, confirm", "yes, send tarang tea whitener (1l)"):
            return ExtractionResult(
                data={"language": "en", "intent": "answer", "lines": [], "edits": [], "whole_order_reference": False, "answer": message_text},
                model="fake-llm",
                ms=8,
                tokens_in=50,
                tokens_out=20,
            )
        if "kharab" in low:
            return ExtractionResult(
                data={"language": "roman_ur", "intent": "complaint", "lines": [], "edits": [], "whole_order_reference": False},
                model="fake-llm",
                ms=8,
                tokens_in=50,
                tokens_out=20,
            )
        if "remove" in low or "make the rice" in low or "deliver tomorrow" in low:
            edits = []
            if "remove" in low:
                edits.append({"op": "remove", "target_item": "eggs"})
            if "5 kg" in low:
                edits.append({"op": "set_qty", "target_item": "rice", "quantity_text": "5", "unit_text": "kg"})
            if "tomorrow" in low:
                edits.append({"op": "set_delivery", "delivery_phrase": "tomorrow"})
            return ExtractionResult(
                data={"language": "en", "intent": "edit", "lines": [], "edits": edits, "whole_order_reference": False},
                model="fake-llm",
                ms=10,
                tokens_in=60,
                tokens_out=25,
            )
        if "500 kg" in low:
            return ExtractionResult(
                data={
                    "language": "roman_ur",
                    "intent": "order",
                    "lines": [{"item": "cheeni", "quantity_text": "500", "unit_text": "kg", "brand": None, "confidence": 0.98, "raw": message_text, "refers_to_previous": False, "candidate_skus": ["SUG-01"]}],
                    "edits": [],
                    "whole_order_reference": False,
                },
                model="fake-llm",
                ms=9,
                tokens_in=60,
                tokens_out=25,
            )
        if "2 anday" in low:
            return ExtractionResult(
                data={
                    "language": "roman_ur",
                    "intent": "order",
                    "lines": [{"item": "anday", "quantity_text": "2", "unit_text": None, "brand": None, "confidence": 0.95, "raw": message_text, "refers_to_previous": False, "candidate_skus": ["EGG-01"]}],
                    "edits": [],
                    "whole_order_reference": False,
                },
                model="fake-llm",
                ms=9,
                tokens_in=60,
                tokens_out=25,
            )
        if "18000" in low or "credit" in low:
            return ExtractionResult(
                data={
                    "language": "en",
                    "intent": "order",
                    "lines": [{"item": "sugar", "quantity_text": "120", "unit_text": "kg", "brand": None, "confidence": 0.95, "raw": message_text, "refers_to_previous": False, "candidate_skus": ["SUG-01"]}],
                    "edits": [],
                    "whole_order_reference": False,
                    "payment": "credit",
                    "stated_amount": 18000,
                },
                model="fake-llm",
                ms=9,
                tokens_in=60,
                tokens_out=25,
            )
        if "1 paao" in low:
            return ExtractionResult(
                data={
                    "language": "roman_ur",
                    "intent": "order",
                    "lines": [{"item": "cheeni", "quantity_text": "1", "unit_text": "paao", "brand": None, "confidence": 0.95, "raw": "1 paao cheeni", "refers_to_previous": False, "candidate_skus": ["SUG-01"]}],
                    "edits": [],
                    "whole_order_reference": False,
                },
                model="fake-llm",
                ms=9,
                tokens_in=60,
                tokens_out=25,
            )
        if "wohi doodh" in low:
            return ExtractionResult(
                data={
                    "language": "mixed",
                    "intent": "order",
                    "lines": [
                        {"item": "chawal", "quantity_text": "2", "unit_text": "kg", "brand": None, "confidence": 0.98, "raw": "2 kg chawal", "refers_to_previous": False, "candidate_skus": ["RICE-01", "RICE-02"]},
                        {"item": "anday", "quantity_text": "dedh", "unit_text": "dozen", "brand": None, "confidence": 0.97, "raw": "dedh dozen anday", "refers_to_previous": False, "candidate_skus": ["EGG-01"]},
                        {"item": "doodh", "quantity_text": None, "unit_text": None, "brand": None, "confidence": 0.93, "raw": "wohi doodh jo pichli baar liya tha", "refers_to_previous": True, "candidate_skus": ["MILK-01", "MILK-02"]},
                    ],
                    "edits": [],
                    "whole_order_reference": False,
                },
                model="fake-llm",
                ms=10,
                tokens_in=80,
                tokens_out=40,
            )
        return ExtractionResult(
            data={
                "language": "en",
                "intent": "order",
                "lines": [{"item": "sugar", "quantity_text": "2", "unit_text": "kg", "brand": None, "confidence": 0.96, "raw": message_text, "refers_to_previous": False, "candidate_skus": ["SUG-01"]}],
                "edits": [],
                "whole_order_reference": False,
            },
            model="fake-llm",
            ms=8,
            tokens_in=40,
            tokens_out=20,
        )


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.create_all(bind=engine)
    settings = get_settings()
    db = SessionLocal()
    seed_from_data_dir(db, settings.data_dir, force_reset=True)
    db.close()
    app.dependency_overrides[get_model_client] = lambda: FakeModelClient()
    yield
    app.dependency_overrides.clear()


def test_whatsapp_11_digit_validation():
    settings = get_settings()
    rules = load_rules_config(settings.data_dir)
    assert validate_whatsapp_phone("03005550192", rules).valid_11_digit is True
    assert validate_whatsapp_phone("+92-300-5550192", rules).normalized == "03005550192"
    assert validate_whatsapp_phone("0300555", rules).valid_11_digit is False
    assert validate_whatsapp_phone("02112345678", rules).valid_11_digit is False
    assert validate_whatsapp_phone("03110000000", rules, db_has_whatsapp=False).has_whatsapp is False


def test_local_units_normalization():
    settings = get_settings()
    lex = load_lexicon(settings.data_dir)
    r1 = normalize_item_quantity_and_unit("dedh", "dozen", "dedh dozen anday", "dozen", lex)
    assert float(r1.qty_decimal) == 1.5 and r1.unit == "dozen"

    r2 = normalize_item_quantity_and_unit("1", "paao", "1 paao cheeni", "kg", lex)
    assert float(r2.qty_decimal) == 0.25 and r2.unit == "kg"

    r3 = normalize_item_quantity_and_unit("2", None, "2 anday", "dozen", lex)
    assert r3.bare_count is True


def test_full_tariq_voice_substitute_edit_and_packed_lock():
    client = TestClient(app)

    # 1. Invalid phone rejected
    bad = client.post("/chat/validate-phone", json={"phone": "03001234"})
    assert bad.status_code == 200 and bad.json()["valid_11_digit"] is False

    # 2. Tariq sends mixed voice note -> resolves RICE-01 from history, 1.5 dz eggs, offers Tarang Rs 20 cheaper
    res = client.post("/chat/messages", data={"phone": "03005550192"}, files={"audio": ("note.wav", b"RIFF0000", "audio/wav")})
    assert res.status_code == 200
    body = res.json()
    assert "Rs 20 cheaper" in body["replies"][0]["text"]

    # 3. Tariq accepts Tarang substitute -> asks final confirm
    r2 = client.post("/chat/messages", data={"phone": "03005550192", "text": "Yes"})
    assert r2.status_code == 200
    assert "Confirm order?" in r2.json()["replies"][0]["text"]

    # 4. Tariq confirms -> order committed (2*320 + 1.5*360 + 270 = 1450)
    r3 = client.post("/chat/messages", data={"phone": "03005550192", "text": "Yes"})
    assert r3.status_code == 200
    order = r3.json()["order"]
    assert order["status"] == "new"
    assert order["total"] == 1450.0

    # 5. Post-confirm edit before packing: make rice 5 kg and remove eggs -> v2 (5*320 + 270 = 1870)
    r4 = client.post("/chat/messages", data={"phone": "03005550192", "text": "Make the rice 5 kg and remove the eggs"})
    assert r4.status_code == 200
    v2_order = r4.json()["order"]
    assert v2_order["version"] == 2
    assert v2_order["total"] == 1870.0

    # 6. Mark packed, then send edit -> blocked & creates owner decision!
    pk = client.post(f"/orders/{order['id']}/status", json={"status": "packed"})
    assert pk.status_code == 200
    r5 = client.post("/chat/messages", data={"phone": "03005550192", "text": "Deliver tomorrow instead"})
    assert r5.status_code == 200
    assert "already packed" in r5.json()["replies"][0]["text"].lower()
    decs = client.get("/decisions?status=pending").json()
    assert any(d["type"] == "packed_edit" for d in decs)

    # 7. PDF invoice & CSV exports succeed
    pdf = client.get(f"/orders/{order['id']}/invoice.pdf")
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    assert client.get("/exports/stock.csv").status_code == 200
    assert client.get("/exports/sales.csv").status_code == 200
    assert client.get("/exports/ledger.csv").status_code == 200


def test_guardrails_sanity_duplicate_new_credit_and_complaint():
    client = TestClient(app)

    # Quantity sanity
    s = client.post("/chat/messages", data={"phone": "03005550192", "text": "500 kg cheeni bhej dein"})
    assert s.status_code == 200 and "Did you mean 5 kg?" in s.json()["replies"][0]["text"]

    # Unit conflict
    u = client.post("/chat/messages", data={"phone": "03005550192", "text": "2 anday"})
    assert u.status_code == 200 and "Rs 60" in u.json()["replies"][0]["text"] and "Rs 720" in u.json()["replies"][0]["text"]

    # Complaint routing
    c = client.post("/chat/messages", data={"phone": "03005550192", "text": "Kal wale anday kharab niklay thay"})
    assert c.status_code == 200
    assert any(d["type"] == "complaint" for d in client.get("/decisions?status=pending").json())

    # New number high-value credit hold
    nc = client.post("/chat/messages", data={"phone": "03459998877", "text": "Send 120 kg sugar on credit Rs 18000"})
    assert nc.status_code == 200
    assert nc.json()["order"]["status"] == "needs_clarification"
    assert any(d["type"] == "new_number_high_credit" for d in client.get("/decisions?status=pending").json())

    # Duplicate order within 2 minutes
    d1 = client.post("/chat/messages", data={"phone": "03214440888", "text": "2 kg sugar"})
    assert d1.status_code == 200
    d2 = client.post("/chat/messages", data={"phone": "03214440888", "text": "2 kg sugar"})
    assert d2.status_code == 200
    assert "within 2 minutes" in d2.json()["replies"][0]["text"].lower()


def test_real_whatsapp_webhooks_meta_and_twilio():
    client = TestClient(app)

    # 1. Status endpoint
    st = client.get("/webhooks/whatsapp/status")
    assert st.status_code == 200 and "endpoints" in st.json()

    # 2. Meta webhook challenge verification
    v = client.get(
        "/webhooks/whatsapp",
        params={"hub.mode": "subscribe", "hub.verify_token": "kiryana-verify-token", "hub.challenge": "998877"},
    )
    assert v.status_code == 200 and v.text == "998877"

    # 3. Meta inbound real WhatsApp text message -> interactive summary reply generated
    meta_res = client.post(
        "/webhooks/whatsapp",
        json={
            "entry": [
                {
                    "changes": [
                        {
                            "value": {
                                "messages": [
                                    {
                                        "from": "923005550192",
                                        "id": "wamid.test1",
                                        "type": "text",
                                        "text": {"body": "2 kg sugar"},
                                    }
                                ]
                            }
                        }
                    ]
                }
            ]
        },
    )
    assert meta_res.status_code == 200
    meta_json = meta_res.json()
    assert meta_json["processed_count"] == 1
    assert "Confirm order?" in meta_json["processed"][0]["replies"][0]["text"]

    # 4. Meta interactive button tap "Yes" -> confirms real WhatsApp order
    meta_confirm = client.post(
        "/webhooks/whatsapp",
        json={
            "entry": [
                {
                    "changes": [
                        {
                            "value": {
                                "messages": [
                                    {
                                        "from": "923005550192",
                                        "id": "wamid.test2",
                                        "type": "interactive",
                                        "interactive": {
                                            "type": "button_reply",
                                            "button_reply": {"id": "opt_0_yes", "title": "Yes"},
                                        },
                                    }
                                ]
                            }
                        }
                    ]
                }
            ]
        },
    )
    assert meta_confirm.status_code == 200
    assert "Order #" in meta_confirm.json()["processed"][0]["replies"][0]["text"]

    # 5. Twilio WhatsApp webhook returns valid TwiML <Response><Message> reply
    tw_res = client.post(
        "/webhooks/whatsapp/twilio",
        data={"From": "whatsapp:+923214440888", "Body": "2 kg sugar", "NumMedia": "0"},
    )
    assert tw_res.status_code == 200
    assert "<Response><Message>" in tw_res.text and "Confirm order?" in tw_res.text
