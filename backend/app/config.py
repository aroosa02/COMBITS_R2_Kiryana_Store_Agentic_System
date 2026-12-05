from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT_DIR = Path(__file__).resolve().parents[2]
ENV_PATH = ROOT_DIR / ".env"


def _load_dotenv_into_environ() -> None:
    if not ENV_PATH.exists():
        return
    for raw in ENV_PATH.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


_load_dotenv_into_environ()


@dataclass(frozen=True)
class Settings:
    groq_api_key: str
    gemini_api_key: str
    stt_model: str
    stt_fallback_model: str
    vision_model: str
    llm_model: str
    llm_fallback_model: str
    owner_pin: str
    data_dir: Path
    var_dir: Path
    tz: ZoneInfo
    whatsapp_verify_token: str = "kiryana-verify-token"
    whatsapp_access_token: str = ""
    whatsapp_phone_number_id: str = ""
    whatsapp_bot_number: str = ""
    whatsapp_graph_version: str = "v21.0"
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_whatsapp_from: str = ""

    @property
    def db_path(self) -> Path:
        return self.var_dir / "kiryana.db"

    @property
    def uploads_dir(self) -> Path:
        return self.var_dir / "uploads"

    @property
    def pdfs_dir(self) -> Path:
        return self.var_dir / "pdfs"


def get_settings() -> Settings:
    data_dir = Path(os.environ.get("DATA_DIR", str(ROOT_DIR / "data")))
    var_dir = Path(os.environ.get("VAR_DIR", str(ROOT_DIR / "var")))
    var_dir.mkdir(parents=True, exist_ok=True)
    (var_dir / "uploads").mkdir(parents=True, exist_ok=True)
    (var_dir / "pdfs").mkdir(parents=True, exist_ok=True)

    return Settings(
        groq_api_key=os.environ.get("GROQ_API_KEY", ""),
        gemini_api_key=os.environ.get("GEMINI_API_KEY", ""),
        stt_model=os.environ.get("STT_MODEL", "whisper-large-v3"),
        stt_fallback_model=os.environ.get("STT_FALLBACK_MODEL", "whisper-large-v3-turbo"),
        vision_model=os.environ.get("VISION_MODEL", "qwen/qwen3.8-27b"),
        llm_model=os.environ.get("LLM_MODEL", "qwen/qwen3.8-27b"),
        llm_fallback_model=os.environ.get(
            "LLM_FALLBACK_MODEL",
            os.environ.get("GROQ_MODEL", "openai/gpt-oss-20b"),
        ),
        owner_pin=os.environ.get("OWNER_PIN", "1234"),
        data_dir=data_dir,
        var_dir=var_dir,
        tz=ZoneInfo(os.environ.get("APP_TZ", "Asia/Karachi")),
        whatsapp_verify_token=os.environ.get("WHATSAPP_VERIFY_TOKEN", "kiryana-verify-token"),
        whatsapp_access_token=os.environ.get("WHATSAPP_ACCESS_TOKEN", ""),
        whatsapp_phone_number_id=os.environ.get("WHATSAPP_PHONE_NUMBER_ID", ""),
        whatsapp_bot_number=os.environ.get("WHATSAPP_BOT_NUMBER", ""),
        whatsapp_graph_version=os.environ.get("WHATSAPP_GRAPH_VERSION", "v21.0"),
        twilio_account_sid=os.environ.get("TWILIO_ACCOUNT_SID", ""),
        twilio_auth_token=os.environ.get("TWILIO_AUTH_TOKEN", ""),
        twilio_whatsapp_from=os.environ.get("TWILIO_WHATSAPP_FROM", ""),
    )
