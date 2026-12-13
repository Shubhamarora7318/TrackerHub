"""Configuration helpers for the Freelance Project Hub backend."""

from __future__ import annotations

import os
from datetime import date, timedelta
from pathlib import Path
from typing import Any, Dict

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DEFAULT_OWNER_EMAIL = "owner@freelancehub.io"


def get_today_str() -> str:
    """Return the current local date in YYYY-MM-DD format."""
    return date.today().isoformat()


def get_offset_date_str(days: int) -> str:
    """Return a YYYY-MM-DD date offset from today by the given number of days."""
    return (date.today() + timedelta(days=days)).isoformat()


def is_valid_firebase_config(cfg: Dict[str, Any] | None) -> bool:
    """Return True if a Firebase Web App config dictionary contains non-placeholder values."""
    if not isinstance(cfg, dict):
        return False
    api_key = str(cfg.get("apiKey") or "").strip()
    auth_domain = str(cfg.get("authDomain") or "").strip()
    project_id = str(cfg.get("projectId") or "").strip()
    if not api_key or not auth_domain or not project_id:
        return False
    return not any(
        val.startswith("YOUR_") or "YOUR_" in val
        for val in (api_key, auth_domain, project_id)
    )


def _env_firebase_web_config(prefix: str) -> Dict[str, str]:
    project_id = os.getenv(f"{prefix}_FIREBASE_PROJECT_ID", "").strip()
    api_key = os.getenv(f"{prefix}_FIREBASE_API_KEY", "").strip()
    auth_domain = os.getenv(f"{prefix}_FIREBASE_AUTH_DOMAIN", "").strip()
    if not auth_domain and project_id:
        auth_domain = f"{project_id}.firebaseapp.com"
    storage_bucket = os.getenv(f"{prefix}_FIREBASE_STORAGE_BUCKET", "").strip()
    if not storage_bucket and project_id:
        storage_bucket = f"{project_id}.firebasestorage.app"
    return {
        "apiKey": api_key,
        "authDomain": auth_domain,
        "projectId": project_id,
        "storageBucket": storage_bucket,
        "messagingSenderId": os.getenv(f"{prefix}_FIREBASE_MESSAGING_SENDER_ID", "").strip(),
        "appId": os.getenv(f"{prefix}_FIREBASE_APP_ID", "").strip(),
    }


def get_database_path() -> Path:
    """Resolve the configured SQLite database file path."""
    raw = os.getenv("DATABASE_PATH", "data/freelance_hub.db").strip()
    path = Path(raw)
    if not path.is_absolute():
        path = BASE_DIR / path
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def get_allowed_origins() -> list[str]:
    """Return CORS allowed origins from ALLOWED_ORIGINS or safe defaults for Firebase Hosting + local dev."""
    raw = os.getenv("ALLOWED_ORIGINS", "").strip()
    if raw:
        return [origin.strip().rstrip("/") for origin in raw.split(",") if origin.strip()]
    return [
        "https://tracker-hub.web.app",
        "https://tracker-hub-99125.web.app",
        "http://localhost:8001",
        "http://127.0.0.1:8001",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]


def get_env_settings() -> Dict[str, Any]:
    """Return environment-derived Firebase and server settings."""
    port_raw = os.getenv("PORT") or os.getenv("APP_PORT", "8000")
    return {
        "host": os.getenv("APP_HOST", "127.0.0.1").strip(),
        "port": int(str(port_raw).strip()),
        "ownerEmail": os.getenv("OWNER_EMAIL", DEFAULT_OWNER_EMAIL).strip().lower(),
        "ownerConfig": _env_firebase_web_config("OWNER"),
        "clientConfig": _env_firebase_web_config("CLIENT"),
        "ownerCredentialsPath": os.getenv("OWNER_FIREBASE_CREDENTIALS", "").strip(),
        "clientCredentialsPath": os.getenv("CLIENT_FIREBASE_CREDENTIALS", "").strip(),
    }
