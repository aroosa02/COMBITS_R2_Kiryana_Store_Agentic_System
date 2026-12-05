from __future__ import annotations

import logging
import re
from html import escape
from typing import Any

import httpx

from ..config import Settings

logger = logging.getLogger(__name__)


def normalize_wa_to_intl(raw_phone: str) -> str | None:
    """Convert 03XXXXXXXXX, +923XXXXXXXXX, or whatsapp:+923... into international digits (923XXXXXXXXX)."""
    cleaned = re.sub(r"^whatsapp:", "", (raw_phone or "").strip(), flags=re.I)
    digits = re.sub(r"\D", "", cleaned)
    if digits.startswith("0092") and len(digits) == 14:
        return digits[2:]
    if digits.startswith("92") and len(digits) == 12:
        return digits
    if digits.startswith("03") and len(digits) == 11:
        return "92" + digits[1:]
    if len(digits) >= 10:
        return digits
    return None


def is_meta_configured(settings: Settings) -> bool:
    return bool(settings.whatsapp_access_token.strip() and settings.whatsapp_phone_number_id.strip())


def is_twilio_configured(settings: Settings) -> bool:
    return bool(settings.twilio_account_sid.strip() and settings.twilio_auth_token.strip())


async def download_meta_media(settings: Settings, media_id: str) -> tuple[bytes, str] | None:
    """Fetch temporary media URL from Meta Graph API and download bytes."""
    if not is_meta_configured(settings) or not media_id:
        return None
    headers = {"Authorization": f"Bearer {settings.whatsapp_access_token}"}
    meta_url = f"https://graph.facebook.com/{settings.whatsapp_graph_version}/{media_id}"
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            info_res = await client.get(meta_url, headers=headers)
            if info_res.status_code != 200:
                logger.warning("Meta media lookup failed (%s): %s", info_res.status_code, info_res.text)
                return None
            info = info_res.json()
            dl_url = info.get("url")
            mime = info.get("mime_type", "application/octet-stream")
            if not dl_url:
                return None
            file_res = await client.get(dl_url, headers=headers)
            if file_res.status_code != 200:
                logger.warning("Meta media download failed (%s)", file_res.status_code)
                return None
            return file_res.content, mime
    except Exception as exc:
        logger.warning("Meta media download exception: %s", exc)
        return None


async def download_twilio_media(settings: Settings, media_url: str) -> bytes | None:
    if not media_url:
        return None
    auth = (
        (settings.twilio_account_sid, settings.twilio_auth_token)
        if is_twilio_configured(settings)
        else None
    )
    try:
        async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
            res = await client.get(media_url, auth=auth)
            if res.status_code == 200:
                return res.content
            logger.warning("Twilio media download failed (%s)", res.status_code)
    except Exception as exc:
        logger.warning("Twilio media download exception: %s", exc)
    return None


def _build_meta_payload(to_intl: str, reply: dict[str, Any]) -> dict[str, Any]:
    text = str(reply.get("text") or "").strip() or "Thank you for messaging Kiryana Dost."
    options = [str(opt).strip() for opt in (reply.get("options") or []) if str(opt).strip()]

    # Meta interactive buttons allow up to 3 buttons, each title max 20 chars
    if 1 <= len(options) <= 3 and all(len(opt) <= 20 for opt in options):
        return {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": to_intl,
            "type": "interactive",
            "interactive": {
                "type": "button",
                "body": {"text": text[:1024]},
                "action": {
                    "buttons": [
                        {
                            "type": "reply",
                            "reply": {
                                "id": f"opt_{idx}_{re.sub(r'[^a-zA-Z0-9_]', '', opt.lower())[:20]}",
                                "title": opt[:20],
                            },
                        }
                        for idx, opt in enumerate(options)
                    ]
                },
            },
        }

    # If options are longer or > 3, append numbered choices into the text body so WhatsApp user can reply
    if options:
        numbered = "\n".join(f"{i + 1}. {opt}" for i, opt in enumerate(options))
        text = f"{text}\n\n{numbered}"

    return {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": to_intl,
        "type": "text",
        "text": {"preview_url": False, "body": text[:4096]},
    }


async def send_meta_whatsapp_reply(
    settings: Settings,
    to_phone: str,
    reply: dict[str, Any],
) -> dict[str, Any]:
    """Send an interactive button or text reply to a real WhatsApp user via Meta Cloud API."""
    to_intl = normalize_wa_to_intl(to_phone)
    if not to_intl:
        return {"sent": False, "reason": "invalid_phone"}
    if not is_meta_configured(settings):
        return {"sent": False, "reason": "meta_not_configured", "to": to_intl}

    url = (
        f"https://graph.facebook.com/{settings.whatsapp_graph_version}/"
        f"{settings.whatsapp_phone_number_id}/messages"
    )
    headers = {
        "Authorization": f"Bearer {settings.whatsapp_access_token}",
        "Content-Type": "application/json",
    }
    payload = _build_meta_payload(to_intl, reply)
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            res = await client.post(url, headers=headers, json=payload)
            if 200 <= res.status_code < 300:
                return {"sent": True, "to": to_intl, "response": res.json()}
            # If interactive payload rejected, fallback gracefully to plain text
            if payload.get("type") == "interactive":
                fallback_payload = {
                    "messaging_product": "whatsapp",
                    "recipient_type": "individual",
                    "to": to_intl,
                    "type": "text",
                    "text": {"preview_url": False, "body": str(reply.get("text") or "")[:4096]},
                }
                fb_res = await client.post(url, headers=headers, json=fallback_payload)
                if 200 <= fb_res.status_code < 300:
                    return {"sent": True, "to": to_intl, "fallback": True, "response": fb_res.json()}
            logger.warning("Meta send failed (%s): %s", res.status_code, res.text)
            return {"sent": False, "status": res.status_code, "detail": res.text}
    except Exception as exc:
        logger.warning("Meta send exception: %s", exc)
        return {"sent": False, "reason": str(exc)}


async def send_meta_whatsapp_text(settings: Settings, to_phone: str, text: str) -> dict[str, Any]:
    return await send_meta_whatsapp_reply(settings, to_phone, {"text": text, "options": []})


def build_twiml_response(replies: list[dict[str, Any]]) -> str:
    """Build valid TwiML XML so Twilio WhatsApp Sandbox replies interactively."""
    parts: list[str] = []
    for rep in replies:
        body = str(rep.get("text") or "").strip()
        options = [str(opt).strip() for opt in (rep.get("options") or []) if str(opt).strip()]
        if options:
            body = f"{body}\n" + "\n".join(f"- {opt}" for opt in options)
        if body:
            parts.append(f"<Message>{escape(body[:1600])}</Message>")
    if not parts:
        parts.append("<Message>Thank you for messaging Kiryana Dost.</Message>")
    return f'<?xml version="1.0" encoding="UTF-8"?><Response>{"".join(parts)}</Response>'
