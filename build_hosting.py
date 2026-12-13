"""Build the static Firebase Hosting bundle inside ./public without exposing backend secrets."""

from __future__ import annotations

import json
import os
import shutil
from pathlib import Path

from backend.config import BASE_DIR, get_env_settings, is_valid_firebase_config


def build_public_bundle() -> Path:
    """Copy frontend assets and generate public Firebase Web App config into ./public."""
    public_dir = BASE_DIR / "public"
    if public_dir.exists():
        shutil.rmtree(public_dir)
    public_dir.mkdir(parents=True, exist_ok=True)

    # Copy main HTML as index.html
    shutil.copy2(
        BASE_DIR / "freelance_project_hub_teams_workspace_app.html",
        public_dir / "index.html",
    )

    # Copy CSS and JS directories
    shutil.copytree(BASE_DIR / "css", public_dir / "css")
    shutil.copytree(BASE_DIR / "js", public_dir / "js")

    # Copy local Firebase compat scripts if installed via npm
    vendor_src = BASE_DIR / "node_modules" / "firebase"
    vendor_dst = public_dir / "vendor" / "firebase"
    vendor_dst.mkdir(parents=True, exist_ok=True)
    for filename in ("firebase-app-compat.js", "firebase-auth-compat.js"):
        src_file = vendor_src / filename
        if src_file.is_file():
            shutil.copy2(src_file, vendor_dst / filename)

    # Generate public hosting-config.js (contains ONLY public Firebase Web App config, never OWNER_EMAIL or secrets)
    env_cfg = get_env_settings()
    public_api_url = os.getenv("PUBLIC_API_BASE_URL", "").strip().rstrip("/")
    hosting_payload = {
        "ownerConfig": env_cfg["ownerConfig"] if is_valid_firebase_config(env_cfg["ownerConfig"]) else None,
        "clientConfig": env_cfg["clientConfig"] if is_valid_firebase_config(env_cfg["clientConfig"]) else None,
    }
    hosting_js = (
        "window.FreelanceHub = window.FreelanceHub || {};\n"
        f"window.FreelanceHub.HOSTING_FIREBASE_CONFIG = {json.dumps(hosting_payload, indent=2)};\n"
        f"window.FreelanceHub.HOSTING_API_BASE_URL = {json.dumps(public_api_url)};\n"
    )
    (public_dir / "js" / "hosting-config.js").write_text(hosting_js, encoding="utf-8")
    return public_dir


if __name__ == "__main__":
    out_dir = build_public_bundle()
    print(f"Built Firebase Hosting bundle at {out_dir}")
