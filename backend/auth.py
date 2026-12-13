"""Dual Firebase ID-token verification for Owner and Client portals."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Optional

import firebase_admin
from fastapi import Depends, Header, HTTPException, status
from firebase_admin import auth as fb_auth
from firebase_admin import credentials as fb_credentials
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from .config import BASE_DIR, get_env_settings
from .database import Database

_google_http_request = google_requests.Request()
_admin_apps: Dict[str, firebase_admin.App] = {}


@dataclass(frozen=True)
class AuthenticatedUser:
    """Verified identity extracted from a Firebase ID token."""

    role: str  # "owner" | "client"
    uid: str
    email: str
    name: str
    project_id: str


def _resolve_credentials_path(raw_path: str) -> Optional[Path]:
    if not raw_path:
        return None
    p = Path(raw_path)
    if not p.is_absolute():
        p = BASE_DIR / p
    return p if p.is_file() else None


def _get_or_init_admin_app(app_name: str, cred_path_raw: str, project_id: str) -> Optional[firebase_admin.App]:
    if app_name in _admin_apps:
        return _admin_apps[app_name]
    try:
        existing = firebase_admin.get_app(app_name)
        _admin_apps[app_name] = existing
        return existing
    except ValueError:
        pass

    cred_path = _resolve_credentials_path(cred_path_raw)
    if not cred_path:
        return None
    cred = fb_credentials.Certificate(str(cred_path))
    options = {"projectId": project_id} if project_id else None
    app = firebase_admin.initialize_app(cred, options=options, name=app_name)
    _admin_apps[app_name] = app
    return app


def verify_firebase_id_token(token: str, project_id: str, app_name: str, cred_path_raw: str) -> Dict[str, Any]:
    """Verify a Firebase ID token using Firebase Admin SDK if available, else Google public JWKS."""
    admin_app = _get_or_init_admin_app(app_name, cred_path_raw, project_id)
    if admin_app is not None:
        return fb_auth.verify_id_token(token, app=admin_app, clock_skew_seconds=60)

    if not project_id:
        raise ValueError(f"Firebase projectId is not configured for {app_name}.")

    claims = google_id_token.verify_firebase_token(
        token,
        _google_http_request,
        audience=project_id,
        clock_skew_in_seconds=60,
    )
    if not claims:
        raise ValueError("Empty Firebase token claims.")
    return claims


def authenticate_bearer_token(
    token: str,
    role_hint: Optional[str],
    db: Database,
) -> AuthenticatedUser:
    """Validate Bearer token against either Owner Firebase setup or Client Google Firebase setup."""
    settings = db.get_public_firebase_settings()
    env_cfg = get_env_settings()
    owner_project_id = str(settings["ownerConfig"].get("projectId") or "").strip()
    client_project_id = str(settings["clientConfig"].get("projectId") or "").strip()
    owner_email = settings["ownerEmail"].strip().lower()

    hint = (role_hint or "").strip().lower()

    def _verify_owner() -> AuthenticatedUser:
        if not settings["ownerConfigured"] and not env_cfg["ownerCredentialsPath"]:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Owner Firebase setup is not configured yet.",
            )
        claims = verify_firebase_id_token(
            token,
            owner_project_id,
            "owner_app",
            env_cfg["ownerCredentialsPath"],
        )
        email = str(claims.get("email") or "").strip().lower()
        if not email or email != owner_email:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"{email or 'unknown'}, you are not authorized as owner.",
            )
        return AuthenticatedUser(
            role="owner",
            uid=str(claims.get("uid") or claims.get("sub") or ""),
            email=email,
            name=str(claims.get("name") or "Freelancer Owner"),
            project_id=owner_project_id,
        )

    def _verify_client() -> AuthenticatedUser:
        if not settings["clientConfigured"] and not env_cfg["clientCredentialsPath"]:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Client Google Firebase setup is not configured yet.",
            )
        claims = verify_firebase_id_token(
            token,
            client_project_id,
            "client_app",
            env_cfg["clientCredentialsPath"],
        )
        email = str(claims.get("email") or "").strip().lower()
        uid = str(claims.get("uid") or claims.get("sub") or "")
        if not uid and not email:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Firebase token does not contain a valid user ID or email.",
            )
        if email and uid:
            db.bind_client_uid(email, uid)
        return AuthenticatedUser(
            role="client",
            uid=uid,
            email=email,
            name=str(claims.get("name") or (email.split("@")[0] if email else "Client Guest")),
            project_id=client_project_id,
        )

    try:
        if hint == "owner":
            return _verify_owner()
        if hint == "client":
            return _verify_client()

        # Without an explicit hint, try owner first, then client
        if settings["ownerConfigured"] or env_cfg["ownerCredentialsPath"]:
            try:
                return _verify_owner()
            except HTTPException as exc:
                if exc.status_code == status.HTTP_403_FORBIDDEN and not (
                    settings["clientConfigured"] or env_cfg["clientCredentialsPath"]
                ):
                    raise
            except Exception:
                pass
        return _verify_client()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired Firebase ID token: {exc}",
        ) from exc


def extract_bearer_token(authorization: Optional[str]) -> str:
    """Extract JWT from 'Authorization: Bearer <token>' header."""
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization Bearer token.",
        )
    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Authorization header format. Expected 'Bearer <token>'.",
        )
    return parts[1].strip()


def get_db() -> Database:
    """FastAPI dependency placeholder overridden at app startup."""
    raise RuntimeError("Database dependency is not initialized.")


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    x_auth_role: Optional[str] = Header(default=None),
    db: Database = Depends(get_db),
) -> AuthenticatedUser:
    """Verify incoming Firebase Bearer token and resolve Owner or Client user."""
    token = extract_bearer_token(authorization)
    return authenticate_bearer_token(token, x_auth_role, db)


def get_optional_user(
    authorization: Optional[str] = Header(default=None),
    x_auth_role: Optional[str] = Header(default=None),
    db: Database = Depends(get_db),
) -> Optional[AuthenticatedUser]:
    """Return AuthenticatedUser when Authorization header is provided, otherwise None."""
    if not authorization:
        return None
    token = extract_bearer_token(authorization)
    return authenticate_bearer_token(token, x_auth_role, db)
