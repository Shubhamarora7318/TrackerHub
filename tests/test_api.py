"""End-to-end API and dual-Firebase auth tests for Freelance Project Hub."""

from __future__ import annotations

from pathlib import Path
from typing import Dict

import pytest
from fastapi.testclient import TestClient

from backend import auth
from backend.database import Database
from backend.main import create_app


@pytest.fixture()
def test_ctx(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Create an isolated SQLite DB, mocked Firebase token verifier, and FastAPI TestClient."""
    monkeypatch.setenv("OWNER_EMAIL", "owner@freelancehub.io")
    monkeypatch.setenv("OWNER_FIREBASE_PROJECT_ID", "owner-proj-1")
    monkeypatch.setenv("OWNER_FIREBASE_API_KEY", "owner-api-key")
    monkeypatch.setenv("CLIENT_FIREBASE_PROJECT_ID", "client-proj-2")
    monkeypatch.setenv("CLIENT_FIREBASE_API_KEY", "client-api-key")

    fake_tokens: Dict[str, Dict[str, str]] = {
        "owner-token": {
            "project_id": "owner-proj-1",
            "uid": "owner-uid-1",
            "email": "owner@freelancehub.io",
            "name": "Freelancer Owner",
        },
        "wrong-owner-token": {
            "project_id": "owner-proj-1",
            "uid": "stranger-uid",
            "email": "stranger@gmail.com",
            "name": "Stranger",
        },
        "client-abc-token": {
            "project_id": "client-proj-2",
            "uid": "google-client-uid-abc",
            "email": "abc@client.com",
            "name": "ABC Google User",
        },
        "client-view-token": {
            "project_id": "client-proj-2",
            "uid": "google-client-uid-view",
            "email": "viewer@client.com",
            "name": "Viewer Client",
        },
        "client-unmapped-token": {
            "project_id": "client-proj-2",
            "uid": "google-client-uid-new",
            "email": "newclient@gmail.com",
            "name": "New Google Client",
        },
    }

    def fake_verify_firebase_id_token(token: str, project_id: str, app_name: str, cred_path_raw: str):
        info = fake_tokens.get(token)
        if not info:
            raise ValueError("Unknown test token")
        if info["project_id"] != project_id:
            raise ValueError(f"Audience mismatch: expected {project_id}, got {info['project_id']}")
        return {
            "sub": info["uid"],
            "uid": info["uid"],
            "email": info["email"],
            "name": info["name"],
        }

    monkeypatch.setattr(auth, "verify_firebase_id_token", fake_verify_firebase_id_token)

    db = Database(db_path=tmp_path / "test_hub.db")
    app = create_app(db_instance=db)
    client = TestClient(app)
    return client, db


def _auth_headers(token: str, role: str) -> Dict[str, str]:
    return {"Authorization": f"Bearer {token}", "X-Auth-Role": role}


def test_health_and_frontend_served(test_ctx):
    client, _ = test_ctx
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    html_res = client.get("/")
    assert html_res.status_code == 200
    assert "Project Hub" in html_res.text

    cors_res = client.get("/api/health", headers={"Origin": "https://tracker-hub.web.app"})
    assert cors_res.status_code == 200
    assert cors_res.headers.get("access-control-allow-origin") == "https://tracker-hub.web.app"


def test_dual_firebase_public_config(test_ctx):
    client, _ = test_ctx
    res = client.get("/api/config/public")
    assert res.status_code == 200
    body = res.json()
    assert body["ownerConfigured"] is True
    assert body["clientConfigured"] is True
    assert body["ownerConfig"]["projectId"] == "owner-proj-1"
    assert body["clientConfig"]["projectId"] == "client-proj-2"

    # Unauthenticated overwrite must be blocked once owner Firebase is configured
    unauth = client.put("/api/config/public", json={"ownerEmail": "hacker@evil.com"})
    assert unauth.status_code == 403


def test_owner_and_client_session_resolution(test_ctx):
    client, _ = test_ctx

    # Owner verifies against Owner Firebase project
    owner_res = client.get("/api/auth/session", headers=_auth_headers("owner-token", "owner"))
    assert owner_res.status_code == 200
    assert owner_res.json()["status"] == "authorized"
    assert owner_res.json()["session"]["role"] == "owner"

    # Non-owner email using Owner Firebase project is rejected without leaking owner email
    bad_owner = client.get("/api/auth/session", headers=_auth_headers("wrong-owner-token", "owner"))
    assert bad_owner.status_code == 403
    assert "stranger@gmail.com, you are not authorized as owner." in bad_owner.json()["detail"]
    assert "owner@freelancehub.io" not in bad_owner.json()["detail"]

    # Owner token rejected on Client Firebase project (separate projectId)
    cross_res = client.get("/api/auth/session", headers=_auth_headers("owner-token", "client"))
    assert cross_res.status_code == 401

    # Invited client verifies against Client Google Firebase project and binds UID
    client_res = client.get("/api/auth/session", headers=_auth_headers("client-abc-token", "client"))
    assert client_res.status_code == 200
    assert client_res.json()["status"] == "authorized"
    assert client_res.json()["session"]["uid"] == "google-client-uid-abc"

    # Uninvited client returns unmapped with their Google Firebase UID
    unmapped = client.get("/api/auth/session", headers=_auth_headers("client-unmapped-token", "client"))
    assert unmapped.status_code == 200
    assert unmapped.json()["status"] == "unmapped"
    assert unmapped.json()["uid"] == "google-client-uid-new"


def test_project_privacy_and_permissions(test_ctx):
    client, _ = test_ctx

    # Owner sees all 4 seeded projects with privateNotes
    owner_list = client.get("/api/projects", headers=_auth_headers("owner-token", "owner"))
    assert owner_list.status_code == 200
    owner_projects = owner_list.json()["projects"]
    assert len(owner_projects) == 4
    prj2_owner = next(p for p in owner_projects if p["id"] == "PRJ-2")
    assert "Confidential" in prj2_owner["privateNotes"]

    # Client sees only PRJ-2 and privateNotes must be stripped
    client_list = client.get("/api/projects", headers=_auth_headers("client-abc-token", "client"))
    assert client_list.status_code == 200
    client_projects = client_list.json()["projects"]
    assert [p["id"] for p in client_projects] == ["PRJ-2"]
    assert client_projects[0]["privateNotes"] == ""

    # Grant view-only access to viewer@client.com on PRJ-1
    grant = client.post(
        "/api/projects/PRJ-1/clients",
        headers=_auth_headers("owner-token", "owner"),
        json={"email": "viewer@client.com", "name": "Viewer", "permission": "view"},
    )
    assert grant.status_code == 200

    # View-only client cannot edit stage or add milestones
    denied = client.post(
        "/api/projects/PRJ-1/stage",
        headers=_auth_headers("client-view-token", "client"),
        json={"stage": "completed"},
    )
    assert denied.status_code == 403

    # Edit-mode client (abc@client.com) can post a log update on PRJ-2
    log_res = client.post(
        "/api/projects/PRJ-2/logs",
        headers=_auth_headers("client-abc-token", "client"),
        json={"note": "Client approved KYC screens", "stage": "in_progress"},
    )
    assert log_res.status_code == 200
    assert log_res.json()["project"]["privateNotes"] == ""
    assert any("Client approved KYC screens" in l["text"] for l in log_res.json()["project"]["logs"])

    # Client cannot create or delete projects
    create_denied = client.post(
        "/api/projects",
        headers=_auth_headers("client-abc-token", "client"),
        json={
            "title": "Unauthorized",
            "client": "X",
            "stage": "scheduled",
            "startDate": "2026-12-12",
            "dueDate": "2026-12-15",
        },
    )
    assert create_denied.status_code == 403


def test_owner_crud_and_agent_commands(test_ctx):
    client, _ = test_ctx

    created = client.post(
        "/api/projects",
        headers=_auth_headers("owner-token", "owner"),
        json={
            "title": "Project 5 - Python FastAPI Integration",
            "client": "Delta Co",
            "stage": "scheduled",
            "startDate": "2026-12-12",
            "dueDate": "2026-12-21",
            "description": "API backend setup",
            "privateNotes": "Secret owner rate",
            "reminderEnabled": True,
        },
    )
    assert created.status_code == 201
    prj5 = created.json()["project"]
    assert prj5["id"] == "PRJ-5"

    # Agent command: Complete Project 5
    agent_res = client.post(
        "/api/agent/command",
        headers=_auth_headers("owner-token", "owner"),
        json={"command": "Complete Project 5"},
    )
    assert agent_res.status_code == 200
    assert agent_res.json()["action"] == "updated"
    assert agent_res.json()["project"]["stage"] == "completed"

    # Delete Project 5
    del_res = client.delete("/api/projects/PRJ-5", headers=_auth_headers("owner-token", "owner"))
    assert del_res.status_code == 200
    assert del_res.json()["deleted"] is True
