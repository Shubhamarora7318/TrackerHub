"""FastAPI application entrypoint for Freelance Project Hub."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import auth
from .auth import AuthenticatedUser, get_current_user, get_db, get_optional_user
from .config import BASE_DIR, get_allowed_origins, get_env_settings, get_offset_date_str, get_today_str
from .database import Database
from .models import (
    AgentCommandRequest,
    ClientPermissionUpdateRequest,
    GrantClientRequest,
    LogCreateRequest,
    MilestoneCreateRequest,
    MilestoneToggleRequest,
    ProjectCreateRequest,
    ProjectUpdateRequest,
    PublicFirebaseConfigUpdate,
    StageChangeRequest,
)


def create_app(db_instance: Optional[Database] = None) -> FastAPI:
    """Build and configure the FastAPI application."""
    app = FastAPI(title="Freelance Project Hub API", version="1.0.0")
    db = db_instance or Database()

    app.add_middleware(
        CORSMiddleware,
        allow_origins=get_allowed_origins(),
        allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.dependency_overrides[auth.get_db] = lambda: db

    def _require_owner(user: AuthenticatedUser) -> None:
        if user.role != "owner":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the Freelancer Owner can perform this action.",
            )

    def _can_access_project(project: Dict[str, Any], user: AuthenticatedUser) -> bool:
        if user.role == "owner":
            return True
        return any(
            c["email"].lower() == user.email.lower()
            or (user.uid and c.get("firebaseUid") == user.uid)
            for c in project.get("sharedClients", [])
        )

    def _can_edit_project(project: Dict[str, Any], user: AuthenticatedUser) -> bool:
        if user.role == "owner":
            return True
        for client in project.get("sharedClients", []):
            if client["email"].lower() == user.email.lower() or (
                user.uid and client.get("firebaseUid") == user.uid
            ):
                return client.get("permission") == "edit"
        return False

    def _actor_label(user: AuthenticatedUser, project: Optional[Dict[str, Any]] = None) -> str:
        if user.role == "owner":
            return "Freelancer Owner"
        if project:
            for c in project.get("sharedClients", []):
                if c["email"].lower() == user.email.lower() or (
                    user.uid and c.get("firebaseUid") == user.uid
                ):
                    return f"{c.get('name') or user.name} ({user.email})"
        return f"{user.name} ({user.email})"

    def _format_project_for_user(project: Dict[str, Any], user: AuthenticatedUser) -> Dict[str, Any]:
        if user.role == "owner":
            return project
        filtered = dict(project)
        filtered["privateNotes"] = ""
        filtered["sharedClients"] = [
            c
            for c in project.get("sharedClients", [])
            if c["email"].lower() == user.email.lower()
            or (user.uid and c.get("firebaseUid") == user.uid)
        ]
        return filtered

    @app.get("/api/health")
    def health() -> Dict[str, str]:
        return {"status": "ok", "service": "freelance-project-hub"}

    @app.get("/api/config/public")
    def get_public_config() -> Dict[str, Any]:
        return db.get_public_firebase_settings()

    @app.put("/api/config/public")
    def update_public_config(
        payload: PublicFirebaseConfigUpdate,
        user: Optional[AuthenticatedUser] = Depends(get_optional_user),
    ) -> Dict[str, Any]:
        current = db.get_public_firebase_settings()
        # Allow initial setup before owner Firebase is configured; once configured, require Owner token
        if current["ownerConfigured"] and (user is None or user.role != "owner"):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Owner Firebase authentication is required to change Firebase settings after setup.",
            )
        return db.save_public_firebase_settings(
            owner_email=payload.ownerEmail,
            owner_config=payload.ownerConfig,
            client_config=payload.clientConfig,
        )

    @app.get("/api/auth/session")
    def get_session(user: AuthenticatedUser = Depends(get_current_user)) -> Dict[str, Any]:
        if user.role == "owner":
            return {
                "status": "authorized",
                "session": {
                    "role": "owner",
                    "email": user.email,
                    "name": user.name or "Freelancer Owner",
                    "uid": user.uid,
                    "projectId": user.project_id,
                },
                "perspective": "owner",
            }

        visible = db.list_projects(role="client", client_email=user.email, client_uid=user.uid)
        if not visible:
            settings = db.get_public_firebase_settings()
            return {
                "status": "unmapped",
                "email": user.email,
                "uid": user.uid,
                "ownerEmail": settings["ownerEmail"],
                "session": None,
            }

        display_name = user.name
        for project in visible:
            for c in project.get("sharedClients", []):
                if c["email"].lower() == user.email.lower() and c.get("name"):
                    display_name = c["name"]
                    break

        return {
            "status": "authorized",
            "session": {
                "role": "client",
                "email": user.email,
                "name": display_name,
                "uid": user.uid,
                "projectId": user.project_id,
            },
            "perspective": f"client:{user.email}",
        }

    @app.get("/api/projects")
    def list_projects(user: AuthenticatedUser = Depends(get_current_user)) -> Dict[str, List[Dict[str, Any]]]:
        projects = db.list_projects(role=user.role, client_email=user.email, client_uid=user.uid)
        return {"projects": projects}

    @app.post("/api/projects", status_code=status.HTTP_201_CREATED)
    def create_project(
        payload: ProjectCreateRequest,
        user: AuthenticatedUser = Depends(get_current_user),
    ) -> Dict[str, Any]:
        _require_owner(user)
        if payload.dueDate < payload.startDate:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Target / Due Date cannot be earlier than Start Date.",
            )
        project = db.create_project(payload.model_dump(), actor=_actor_label(user))
        return {"project": project}

    @app.patch("/api/projects/{project_id}")
    def update_project(
        project_id: str,
        payload: ProjectUpdateRequest,
        user: AuthenticatedUser = Depends(get_current_user),
    ) -> Dict[str, Any]:
        existing = db.get_project(project_id, include_private=True)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

        updates = payload.model_dump(exclude_unset=True)
        if user.role != "owner":
            if not _can_edit_project(existing, user):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="View-only clients cannot modify projects.")
            # Clients in Edit Mode cannot change privateNotes
            updates.pop("privateNotes", None)

        new_start = updates.get("startDate", existing["startDate"])
        new_due = updates.get("dueDate", existing["dueDate"])
        if new_due < new_start:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Target / Due Date cannot be earlier than Start Date.",
            )

        updated = db.update_project(project_id, updates, actor=_actor_label(user, existing))
        return {"project": _format_project_for_user(updated, user)}

    @app.delete("/api/projects/{project_id}")
    def delete_project(
        project_id: str,
        user: AuthenticatedUser = Depends(get_current_user),
    ) -> Dict[str, Any]:
        _require_owner(user)
        deleted = db.delete_project(project_id)
        if not deleted:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
        return {"deleted": True, "id": project_id}

    @app.post("/api/projects/{project_id}/stage")
    def change_stage(
        project_id: str,
        payload: StageChangeRequest,
        user: AuthenticatedUser = Depends(get_current_user),
    ) -> Dict[str, Any]:
        existing = db.get_project(project_id, include_private=True)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
        if not _can_edit_project(existing, user):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have edit rights on this project.")
        stage_labels = {
            "scheduled": "Scheduled / Start",
            "in_progress": "In Progress",
            "completed": "Completed",
        }
        updated = db.update_project(
            project_id,
            {"stage": payload.stage, "logText": f"Changed stage to {stage_labels[payload.stage]}."},
            actor=_actor_label(user, existing),
        )
        return {"project": _format_project_for_user(updated, user)}

    @app.post("/api/projects/{project_id}/milestones")
    def add_milestone(
        project_id: str,
        payload: MilestoneCreateRequest,
        user: AuthenticatedUser = Depends(get_current_user),
    ) -> Dict[str, Any]:
        existing = db.get_project(project_id, include_private=True)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
        if not _can_edit_project(existing, user):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have edit rights on this project.")
        updated = db.add_milestone(project_id, payload.text, actor=_actor_label(user, existing))
        return {"project": _format_project_for_user(updated, user)}

    @app.patch("/api/projects/{project_id}/milestones/{milestone_id}")
    def toggle_milestone(
        project_id: str,
        milestone_id: str,
        payload: MilestoneToggleRequest,
        user: AuthenticatedUser = Depends(get_current_user),
    ) -> Dict[str, Any]:
        existing = db.get_project(project_id, include_private=True)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
        if not _can_edit_project(existing, user):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have edit rights on this project.")
        updated = db.toggle_milestone(project_id, milestone_id, actor=_actor_label(user, existing), done_override=payload.done)
        if not updated:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Milestone not found.")
        return {"project": _format_project_for_user(updated, user)}

    @app.post("/api/projects/{project_id}/logs")
    def post_log(
        project_id: str,
        payload: LogCreateRequest,
        user: AuthenticatedUser = Depends(get_current_user),
    ) -> Dict[str, Any]:
        existing = db.get_project(project_id, include_private=True)
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
        if not _can_edit_project(existing, user):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have edit rights on this project.")
        updated = db.add_log_and_stage(project_id, payload.note, payload.stage, actor=_actor_label(user, existing))
        return {"project": _format_project_for_user(updated, user)}

    @app.post("/api/projects/{project_id}/clients")
    def grant_client(
        project_id: str,
        payload: GrantClientRequest,
        user: AuthenticatedUser = Depends(get_current_user),
    ) -> Dict[str, Any]:
        _require_owner(user)
        updated = db.grant_client(
            project_id=project_id,
            email=payload.email,
            name=payload.name,
            permission=payload.permission,
            firebase_uid=payload.firebaseUid,
            actor=_actor_label(user),
        )
        if not updated:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
        return {"project": updated}

    @app.patch("/api/projects/{project_id}/clients/{client_email}")
    def update_client_permission(
        project_id: str,
        client_email: str,
        payload: ClientPermissionUpdateRequest,
        user: AuthenticatedUser = Depends(get_current_user),
    ) -> Dict[str, Any]:
        _require_owner(user)
        updated = db.update_client_permission(project_id, client_email, payload.permission, actor=_actor_label(user))
        if not updated:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project or client not found.")
        return {"project": updated}

    @app.delete("/api/projects/{project_id}/clients/{client_email}")
    def revoke_client(
        project_id: str,
        client_email: str,
        user: AuthenticatedUser = Depends(get_current_user),
    ) -> Dict[str, Any]:
        _require_owner(user)
        updated = db.revoke_client(project_id, client_email, actor=_actor_label(user))
        if not updated:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project or client not found.")
        return {"project": updated}

    @app.post("/api/agent/command")
    def execute_agent_command(
        payload: AgentCommandRequest,
        user: AuthenticatedUser = Depends(get_current_user),
    ) -> Dict[str, Any]:
        cmd = payload.command.strip()
        lower = cmd.lower()
        projects = db.list_projects(role=user.role, client_email=user.email, client_uid=user.uid)

        target = None
        num_match = re.search(r"project\s*(\d+)", lower)
        prj_match = re.search(r"\bprj-(\d+)\b", lower)
        for p in projects:
            if num_match and p["id"].lower() == f"prj-{num_match.group(1)}":
                target = p
                break
            if prj_match and p["id"].lower() == f"prj-{prj_match.group(1)}":
                target = p
                break
            if p["title"].lower() in lower:
                target = p
                break

        if lower.startswith(("view ", "open ", "inspect ")):
            if not target:
                return {"action": "not_found", "message": 'Try "View Project 1" or "View Project 2".'}
            if not _can_access_project(target, user):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access restricted.")
            return {"action": "inspect", "projectId": target["id"], "message": f"Inspecting {target['title']}"}

        if "abc client" in lower and target:
            _require_owner(user)
            perm = "view" if "view" in lower else "edit"
            updated = db.grant_client(target["id"], "abc@client.com", "ABC Client", perm, None, _actor_label(user))
            return {
                "action": "updated",
                "project": updated,
                "message": f"ABC Client set to {perm.upper()} mode on {target['id']}",
            }

        if lower.startswith("complete ") or ("mark" in lower and "complete" in lower):
            if not target:
                return {"action": "not_found", "message": 'Specify which project to complete (e.g. "Complete Project 3").'}
            if not _can_edit_project(target, user):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have edit rights on this project.")
            updated = db.update_project(
                target["id"],
                {"stage": "completed", "logText": "Marked project as Completed via Agent command."},
                actor=_actor_label(user, target),
            )
            return {
                "action": "updated",
                "project": _format_project_for_user(updated, user),
                "message": f"{target['title']} moved to Completed.",
            }

        if lower.startswith("update ") and target:
            if not _can_edit_project(target, user):
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have edit rights on this project.")
            date_match = re.search(r"(\d{4}-\d{2}-\d{2})", cmd)
            desc_match = re.search(r"description\s+to\s+(.+)$", cmd, flags=re.IGNORECASE)
            updates: Dict[str, Any] = {}
            changes: List[str] = []
            if date_match:
                new_date = date_match.group(1)
                if "due" in lower:
                    if new_date < target["startDate"]:
                        raise HTTPException(status_code=400, detail=f"Due date cannot be earlier than {target['startDate']}.")
                    changes.append(f"due date {target['dueDate']} -> {new_date}")
                    updates["dueDate"] = new_date
                else:
                    if new_date > target["dueDate"]:
                        raise HTTPException(status_code=400, detail=f"Start date cannot be later than {target['dueDate']}.")
                    changes.append(f"start date {target['startDate']} -> {new_date}")
                    updates["startDate"] = new_date
            if desc_match:
                updates["description"] = desc_match.group(1).strip()
                changes.append("updated description")
            if not changes:
                changes.append(f'logged status update: "{cmd}"')
            if target["stage"] == "scheduled":
                updates["stage"] = "in_progress"
            updates["logText"] = "Agent update: " + ", ".join(changes)
            updated = db.update_project(target["id"], updates, actor=_actor_label(user, target))
            return {
                "action": "updated",
                "project": _format_project_for_user(updated, user),
                "message": f"{target['title']} updated.",
            }

        if lower.startswith(("add ", "create ")):
            _require_owner(user)
            title_clean = re.sub(r"^(add|create)\s+", "", cmd, flags=re.IGNORECASE).strip()
            if not title_clean:
                raise HTTPException(status_code=400, detail='Provide a project title after "Add" or "Create".')
            created = db.create_project(
                {
                    "title": title_clean,
                    "client": "New Client",
                    "stage": "scheduled",
                    "startDate": get_today_str(),
                    "dueDate": get_offset_date_str(10),
                    "description": "Created via Project Agent quick command.",
                    "privateNotes": "",
                    "reminderEnabled": True,
                },
                actor=_actor_label(user),
            )
            return {
                "action": "created",
                "project": created,
                "message": f"{title_clean} added to Scheduled.",
            }

        return {
            "action": "tip",
            "message": 'Try "View Project 2", "Update Project 1 start date to 2026-12-15", or "Complete Project 3".',
        }

    # Serve static frontend assets with revalidation so UI/JS updates load immediately
    @app.middleware("http")
    async def no_cache_app_assets(request, call_next):
        response = await call_next(request)
        path = request.url.path
        if path in ("/", "/freelance_project_hub_teams_workspace_app.html") or path.startswith(("/js/", "/css/")):
            response.headers["Cache-Control"] = "no-cache, must-revalidate"
        return response

    @app.get("/js/hosting-config.js")
    def serve_local_hosting_config():
        from fastapi.responses import Response
        custom = BASE_DIR / "js" / "hosting-config.js"
        if custom.is_file():
            return FileResponse(custom, media_type="application/javascript")
        return Response(content="/* local dev: config served via /api/config/public */\n", media_type="application/javascript")

    app.mount("/css", StaticFiles(directory=str(BASE_DIR / "css")), name="css")
    app.mount("/js", StaticFiles(directory=str(BASE_DIR / "js")), name="js")
    firebase_vendor_dir = BASE_DIR / "node_modules" / "firebase"
    if firebase_vendor_dir.is_dir():
        app.mount("/vendor/firebase", StaticFiles(directory=str(firebase_vendor_dir)), name="firebase_vendor")

    @app.get("/")
    @app.get("/freelance_project_hub_teams_workspace_app.html")
    def serve_index() -> FileResponse:
        html_path = Path(BASE_DIR) / "freelance_project_hub_teams_workspace_app.html"
        return FileResponse(html_path)

    return app


app = create_app()
