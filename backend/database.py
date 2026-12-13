"""SQLite persistence layer for Freelance Project Hub."""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional

from .config import DEFAULT_OWNER_EMAIL, get_database_path, get_env_settings, is_valid_firebase_config

SEED_PROJECTS: List[Dict[str, Any]] = [
    {
        "id": "PRJ-1",
        "title": "Project 1 - SaaS Marketing Website & Brand Kit",
        "client": "Northstar Labs",
        "stage": "scheduled",
        "startDate": "2026-12-12",
        "dueDate": "2026-12-20",
        "description": "Design and build responsive landing page, pricing grid, and brand typography tokens.",
        "privateNotes": "Internal rate: $95/hr. Keep 20% buffer for animation polish.",
        "reminderEnabled": True,
        "visibility": "private",
        "sharedClients": [],
        "milestones": [
            {"id": "m1", "text": "Wireframes & design system tokens", "done": True},
            {"id": "m2", "text": "Responsive hero & pricing page build", "done": False},
            {"id": "m3", "text": "Client QA & deployment", "done": False},
        ],
        "logs": [
            {
                "timestamp": "2026-12-10 10:15",
                "actor": "Freelancer Owner",
                "text": "Created Project 1 scheduled to start on 2026-12-12.",
            }
        ],
    },
    {
        "id": "PRJ-2",
        "title": "Project 2 - Mobile App Onboarding & KYC Flow",
        "client": "ABC Client",
        "stage": "in_progress",
        "startDate": "2026-12-08",
        "dueDate": "2026-12-16",
        "description": "Interactive 4-step mobile onboarding, ID verification screens, and API integration.",
        "privateNotes": "Confidential internal margin note: Escalate any compliance scope creep immediately.",
        "reminderEnabled": True,
        "visibility": "private",
        "sharedClients": [
            {"email": "abc@client.com", "name": "ABC Client", "permission": "edit", "firebaseUid": None}
        ],
        "milestones": [
            {"id": "m21", "text": "OTP & phone verification flow", "done": True},
            {"id": "m22", "text": "Document upload & liveness UI", "done": True},
            {"id": "m23", "text": "Final UAT sign-off with ABC Client", "done": False},
        ],
        "logs": [
            {
                "timestamp": "2026-12-08 09:00",
                "actor": "Freelancer Owner",
                "text": "Started Project 2 (Private project shared with ABC Client in Edit Mode).",
            },
            {
                "timestamp": "2026-12-11 16:40",
                "actor": "ABC Client [Edit Mode]",
                "text": "Updated description to include ID verification screens.",
            },
        ],
    },
    {
        "id": "PRJ-3",
        "title": "Project 3 - E-Commerce Checkout Speed Audit",
        "client": "Veloce Retail",
        "stage": "in_progress",
        "startDate": "2026-12-05",
        "dueDate": "2026-12-13",
        "description": "Core Web Vitals optimization, cart bundle splitting, and Stripe Express Checkout.",
        "privateNotes": "Deliver Lighthouse before/after PDF report.",
        "reminderEnabled": True,
        "visibility": "private",
        "sharedClients": [],
        "milestones": [
            {"id": "m31", "text": "Baseline Lighthouse & bundle audit", "done": True},
            {"id": "m32", "text": "Lazy-load third-party scripts", "done": False},
        ],
        "logs": [
            {
                "timestamp": "2026-12-05 11:20",
                "actor": "Freelancer Owner",
                "text": "Started Project 3 performance sprint.",
            }
        ],
    },
    {
        "id": "PRJ-4",
        "title": "Project 4 - Analytics Dashboard Component Library",
        "client": "MetricPulse",
        "stage": "completed",
        "startDate": "2026-11-25",
        "dueDate": "2026-12-04",
        "description": "Delivered 18 accessible chart & KPI card components with dark/light theme support.",
        "privateNotes": "Invoice #1042 paid in full.",
        "reminderEnabled": False,
        "visibility": "private",
        "sharedClients": [],
        "milestones": [
            {"id": "m41", "text": "KPI summary cards & tables", "done": True},
            {"id": "m42", "text": "Documentation & handoff", "done": True},
        ],
        "logs": [
            {
                "timestamp": "2026-12-04 17:05",
                "actor": "Freelancer Owner",
                "text": "Marked Project 4 as Completed.",
            }
        ],
    },
]


def get_now_stamp() -> str:
    """Return formatted current local date and time timestamp."""
    return datetime.now().strftime("%Y-%m-%d %H:%M")


# [End of Section 1: Seed Data & Timestamp Helpers]
# Defines the 4 default starter projects (PRJ-1..PRJ-4) seeded on first launch
# and formats audit log timestamps using the current local date and time.


class Database:
    """Thread-safe SQLite repository for projects, client access, and Firebase config."""

    def __init__(self, db_path: Optional[Path] = None) -> None:
        self.db_path = db_path or get_database_path()
        self.init_schema()
        self.seed_if_empty()

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        """Yield a SQLite connection with foreign keys and Row factory enabled."""
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    # [End of Section 2: Connection Lifecycle]
    # Ensures every DB operation runs with SQLite foreign keys enabled,
    # commits on success, rolls back on errors, and closes the connection.

    def init_schema(self) -> None:
        """Create tables if they do not exist."""
        with self.connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS projects (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    client TEXT NOT NULL DEFAULT 'Internal',
                    stage TEXT NOT NULL DEFAULT 'scheduled',
                    start_date TEXT NOT NULL,
                    due_date TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    private_notes TEXT NOT NULL DEFAULT '',
                    reminder_enabled INTEGER NOT NULL DEFAULT 1,
                    visibility TEXT NOT NULL DEFAULT 'private',
                    sort_order INTEGER NOT NULL DEFAULT 0
                );

                CREATE TABLE IF NOT EXISTS milestones (
                    id TEXT PRIMARY KEY,
                    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                    text TEXT NOT NULL,
                    done INTEGER NOT NULL DEFAULT 0,
                    position INTEGER NOT NULL DEFAULT 0
                );

                CREATE TABLE IF NOT EXISTS shared_clients (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                    email TEXT NOT NULL,
                    name TEXT NOT NULL DEFAULT 'Client Guest',
                    permission TEXT NOT NULL DEFAULT 'view',
                    firebase_uid TEXT,
                    UNIQUE(project_id, email)
                );

                CREATE TABLE IF NOT EXISTS project_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                    timestamp TEXT NOT NULL,
                    actor TEXT NOT NULL,
                    text TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS app_settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );
                """
            )

    def seed_if_empty(self) -> None:
        """Populate initial projects on first launch."""
        with self.connect() as conn:
            count = conn.execute("SELECT COUNT(*) FROM projects").fetchone()[0]
            if count > 0:
                return
            for idx, project in enumerate(SEED_PROJECTS):
                self._insert_project_tree(conn, project, sort_order=len(SEED_PROJECTS) - idx)

    def _insert_project_tree(self, conn: sqlite3.Connection, project: Dict[str, Any], sort_order: int) -> None:
        conn.execute(
            """
            INSERT INTO projects (
                id, title, client, stage, start_date, due_date,
                description, private_notes, reminder_enabled, visibility, sort_order
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                project["id"],
                project["title"],
                project.get("client", "Internal"),
                project.get("stage", "scheduled"),
                project["startDate"],
                project["dueDate"],
                project.get("description", ""),
                project.get("privateNotes", ""),
                1 if project.get("reminderEnabled", True) else 0,
                project.get("visibility", "private"),
                sort_order,
            ),
        )
        for pos, milestone in enumerate(project.get("milestones", [])):
            conn.execute(
                "INSERT INTO milestones (id, project_id, text, done, position) VALUES (?, ?, ?, ?, ?)",
                (milestone["id"], project["id"], milestone["text"], 1 if milestone.get("done") else 0, pos),
            )
        for client in project.get("sharedClients", []):
            conn.execute(
                """
                INSERT INTO shared_clients (project_id, email, name, permission, firebase_uid)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    project["id"],
                    client["email"].strip().lower(),
                    client.get("name", "Client Guest"),
                    client.get("permission", "view"),
                    client.get("firebaseUid"),
                ),
            )
        for log in project.get("logs", []):
            conn.execute(
                "INSERT INTO project_logs (project_id, timestamp, actor, text) VALUES (?, ?, ?, ?)",
                (project["id"], log["timestamp"], log["actor"], log["text"]),
            )

    # [End of Section 3: Schema Creation & Initial Seeding]
    # Creates relational tables (projects, milestones, shared_clients, project_logs,
    # app_settings) with ON DELETE CASCADE and seeds SEED_PROJECTS when empty.

    def _hydrate_project(self, conn: sqlite3.Connection, row: sqlite3.Row, include_private: bool = True) -> Dict[str, Any]:
        pid = row["id"]
        milestones = [
            {"id": m["id"], "text": m["text"], "done": bool(m["done"])}
            for m in conn.execute(
                "SELECT id, text, done FROM milestones WHERE project_id = ? ORDER BY position ASC, id ASC",
                (pid,),
            ).fetchall()
        ]
        shared_clients = [
            {
                "email": c["email"],
                "name": c["name"],
                "permission": c["permission"],
                "firebaseUid": c["firebase_uid"],
            }
            for c in conn.execute(
                "SELECT email, name, permission, firebase_uid FROM shared_clients WHERE project_id = ? ORDER BY id ASC",
                (pid,),
            ).fetchall()
        ]
        logs = [
            {"timestamp": l["timestamp"], "actor": l["actor"], "text": l["text"]}
            for l in conn.execute(
                "SELECT timestamp, actor, text FROM project_logs WHERE project_id = ? ORDER BY id ASC",
                (pid,),
            ).fetchall()
        ]
        return {
            "id": pid,
            "title": row["title"],
            "client": row["client"],
            "stage": row["stage"],
            "startDate": row["start_date"],
            "dueDate": row["due_date"],
            "description": row["description"],
            "privateNotes": row["private_notes"] if include_private else "",
            "reminderEnabled": bool(row["reminder_enabled"]),
            "visibility": row["visibility"],
            "sharedClients": shared_clients if include_private else [
                c for c in shared_clients
            ],
            "milestones": milestones,
            "logs": logs,
        }

    def list_projects(self, role: str, client_email: Optional[str] = None, client_uid: Optional[str] = None) -> List[Dict[str, Any]]:
        """Return all projects for owner, or only shared projects (without private notes) for a client."""
        with self.connect() as conn:
            if role == "owner":
                rows = conn.execute("SELECT * FROM projects ORDER BY sort_order DESC, id ASC").fetchall()
                return [self._hydrate_project(conn, r, include_private=True) for r in rows]

            normalized_email = (client_email or "").strip().lower()
            normalized_uid = (client_uid or "").strip() or None
            rows = conn.execute(
                """
                SELECT DISTINCT p.*
                FROM projects p
                INNER JOIN shared_clients sc ON sc.project_id = p.id
                WHERE LOWER(sc.email) = ?
                   OR (? IS NOT NULL AND sc.firebase_uid = ?)
                ORDER BY p.sort_order DESC, p.id ASC
                """,
                (normalized_email, normalized_uid, normalized_uid),
            ).fetchall()

            projects: List[Dict[str, Any]] = []
            for row in rows:
                item = self._hydrate_project(conn, row, include_private=False)
                # Only expose the signed-in client's own sharing entry to the client
                item["sharedClients"] = [
                    c for c in item["sharedClients"]
                    if c["email"].lower() == normalized_email
                    or (normalized_uid and c.get("firebaseUid") == normalized_uid)
                ]
                projects.append(item)
            return projects

    def get_project(self, project_id: str, include_private: bool = True) -> Optional[Dict[str, Any]]:
        """Fetch a single project by ID."""
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
            if not row:
                return None
            return self._hydrate_project(conn, row, include_private=include_private)

    def bind_client_uid(self, email: str, firebase_uid: str) -> None:
        """Associate a client's Google Firebase UID with any matching email invites."""
        normalized_email = email.strip().lower()
        if not normalized_email or not firebase_uid:
            return
        with self.connect() as conn:
            conn.execute(
                """
                UPDATE shared_clients
                SET firebase_uid = ?
                WHERE LOWER(email) = ? AND (firebase_uid IS NULL OR firebase_uid = '')
                """,
                (firebase_uid, normalized_email),
            )

    # [End of Section 4: Project Hydration & Role-Scoped Queries]
    # Reconstructs nested project JSON, hides privateNotes from clients, filters
    # shared projects by email/UID, and binds a client's Google Firebase UID on login.

    def generate_project_id(self) -> str:
        """Generate the next sequential PRJ-N identifier."""
        with self.connect() as conn:
            rows = conn.execute("SELECT id FROM projects").fetchall()
        max_num = 0
        for row in rows:
            pid = str(row["id"])
            if pid.upper().startswith("PRJ-"):
                suffix = pid[4:]
                if suffix.isdigit():
                    max_num = max(max_num, int(suffix))
        return f"PRJ-{max_num + 1}"

    def create_project(self, data: Dict[str, Any], actor: str) -> Dict[str, Any]:
        """Insert a new project with an initial milestone and audit log."""
        with self.connect() as conn:
            max_order = conn.execute("SELECT COALESCE(MAX(sort_order), 0) FROM projects").fetchone()[0]
            new_id = self.generate_project_id()
            now_ms = int(datetime.now().timestamp() * 1000)
            project = {
                "id": new_id,
                "title": data["title"].strip(),
                "client": (data.get("client") or "Internal").strip(),
                "stage": data.get("stage", "scheduled"),
                "startDate": data["startDate"],
                "dueDate": data["dueDate"],
                "description": (data.get("description") or "").strip() or "New project milestone.",
                "privateNotes": (data.get("privateNotes") or "").strip(),
                "reminderEnabled": bool(data.get("reminderEnabled", True)),
                "visibility": "private",
                "sharedClients": [],
                "milestones": [
                    {"id": f"m-{now_ms}", "text": "Initial setup & deliverable", "done": False}
                ],
                "logs": [
                    {
                        "timestamp": get_now_stamp(),
                        "actor": actor,
                        "text": f"Created project (Start: {data['startDate']}).",
                    }
                ],
            }
            self._insert_project_tree(conn, project, sort_order=max_order + 1)
            row = conn.execute("SELECT * FROM projects WHERE id = ?", (new_id,)).fetchone()
            return self._hydrate_project(conn, row, include_private=True)

    def update_project(self, project_id: str, updates: Dict[str, Any], actor: str) -> Optional[Dict[str, Any]]:
        """Update core project fields and append an audit log entry."""
        with self.connect() as conn:
            existing = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
            if not existing:
                return None
            new_title = updates.get("title") if updates.get("title") is not None else existing["title"]
            new_client = updates.get("client") if updates.get("client") is not None else existing["client"]
            new_stage = updates.get("stage") if updates.get("stage") is not None else existing["stage"]
            new_start = updates.get("startDate") if updates.get("startDate") is not None else existing["start_date"]
            new_due = updates.get("dueDate") if updates.get("dueDate") is not None else existing["due_date"]
            new_desc = updates.get("description") if updates.get("description") is not None else existing["description"]
            new_notes = updates.get("privateNotes") if updates.get("privateNotes") is not None else existing["private_notes"]
            new_rem = (
                (1 if updates["reminderEnabled"] else 0)
                if updates.get("reminderEnabled") is not None
                else existing["reminder_enabled"]
            )
            conn.execute(
                """
                UPDATE projects
                SET title = ?, client = ?, stage = ?, start_date = ?, due_date = ?,
                    description = ?, private_notes = ?, reminder_enabled = ?
                WHERE id = ?
                """,
                (new_title, new_client, new_stage, new_start, new_due, new_desc, new_notes, new_rem, project_id),
            )
            log_text = updates.get("logText") or f"Updated project details ({new_start} -> {new_due})."
            conn.execute(
                "INSERT INTO project_logs (project_id, timestamp, actor, text) VALUES (?, ?, ?, ?)",
                (project_id, get_now_stamp(), actor, log_text),
            )
            row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
            return self._hydrate_project(conn, row, include_private=True)

    def delete_project(self, project_id: str) -> bool:
        """Delete a project and all cascaded children."""
        with self.connect() as conn:
            cur = conn.execute("DELETE FROM projects WHERE id = ?", (project_id,))
            return cur.rowcount > 0

    # [End of Section 5: Project CRUD Operations]
    # Generates sequential PRJ-N IDs and handles creating, updating, and
    # deleting projects while recording corresponding audit history entries.

    def add_milestone(self, project_id: str, text: str, actor: str) -> Optional[Dict[str, Any]]:
        """Append a deliverable milestone to a project."""
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
            if not row:
                return None
            max_pos = conn.execute(
                "SELECT COALESCE(MAX(position), -1) FROM milestones WHERE project_id = ?", (project_id,)
            ).fetchone()[0]
            mid = f"m-{int(datetime.now().timestamp() * 1000)}"
            conn.execute(
                "INSERT INTO milestones (id, project_id, text, done, position) VALUES (?, ?, ?, 0, ?)",
                (mid, project_id, text.strip(), max_pos + 1),
            )
            conn.execute(
                "INSERT INTO project_logs (project_id, timestamp, actor, text) VALUES (?, ?, ?, ?)",
                (project_id, get_now_stamp(), actor, f"Added deliverable: {text.strip()}"),
            )
            return self._hydrate_project(conn, row, include_private=True)

    def toggle_milestone(
        self, project_id: str, milestone_id: str, actor: str, done_override: Optional[bool] = None
    ) -> Optional[Dict[str, Any]]:
        """Toggle or set milestone completion status."""
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
            if not row:
                return None
            m = conn.execute(
                "SELECT id, text, done FROM milestones WHERE id = ? AND project_id = ?",
                (milestone_id, project_id),
            ).fetchone()
            if not m:
                return None
            next_done = (not bool(m["done"])) if done_override is None else bool(done_override)
            conn.execute("UPDATE milestones SET done = ? WHERE id = ?", (1 if next_done else 0, milestone_id))
            prefix = "Completed deliverable: " if next_done else "Reopened deliverable: "
            conn.execute(
                "INSERT INTO project_logs (project_id, timestamp, actor, text) VALUES (?, ?, ?, ?)",
                (project_id, get_now_stamp(), actor, f"{prefix}{m['text']}"),
            )
            return self._hydrate_project(conn, row, include_private=True)

    def add_log_and_stage(self, project_id: str, note: str, stage: str, actor: str) -> Optional[Dict[str, Any]]:
        """Update project stage and append an audit log entry."""
        stage_labels = {
            "scheduled": "Scheduled / Start",
            "in_progress": "In Progress",
            "completed": "Completed",
        }
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
            if not row:
                return None
            conn.execute("UPDATE projects SET stage = ? WHERE id = ?", (stage, project_id))
            conn.execute(
                "INSERT INTO project_logs (project_id, timestamp, actor, text) VALUES (?, ?, ?, ?)",
                (project_id, get_now_stamp(), actor, f"{note.strip()} [{stage_labels.get(stage, stage)}]"),
            )
            updated = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
            return self._hydrate_project(conn, updated, include_private=True)

    # [End of Section 6: Deliverables, Milestones & Stage Logs]
    # Adds or toggles deliverable checkboxes and posts stage-transition logs
    # with the authenticated actor's label and timestamp.

    def grant_client(
        self,
        project_id: str,
        email: str,
        name: str,
        permission: str,
        firebase_uid: Optional[str],
        actor: str,
    ) -> Optional[Dict[str, Any]]:
        """Grant or update client access on a project."""
        normalized_email = email.strip().lower()
        clean_name = (name or "Client Guest").strip()
        clean_uid = firebase_uid.strip() if firebase_uid else None
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
            if not row:
                return None
            existing = conn.execute(
                "SELECT id FROM shared_clients WHERE project_id = ? AND LOWER(email) = ?",
                (project_id, normalized_email),
            ).fetchone()
            if existing:
                conn.execute(
                    """
                    UPDATE shared_clients
                    SET name = ?, permission = ?, firebase_uid = COALESCE(?, firebase_uid)
                    WHERE id = ?
                    """,
                    (clean_name, permission, clean_uid, existing["id"]),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO shared_clients (project_id, email, name, permission, firebase_uid)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (project_id, normalized_email, clean_name, permission, clean_uid),
                )
            uid_note = f" [UID: {clean_uid}]" if clean_uid else ""
            conn.execute(
                "INSERT INTO project_logs (project_id, timestamp, actor, text) VALUES (?, ?, ?, ?)",
                (
                    project_id,
                    get_now_stamp(),
                    actor,
                    f"Granted {permission.upper()} access to {clean_name} ({normalized_email}){uid_note}.",
                ),
            )
            return self._hydrate_project(conn, row, include_private=True)

    def update_client_permission(self, project_id: str, email: str, permission: str, actor: str) -> Optional[Dict[str, Any]]:
        """Update permission mode for an existing client on a project."""
        normalized_email = email.strip().lower()
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
            if not row:
                return None
            cur = conn.execute(
                "UPDATE shared_clients SET permission = ? WHERE project_id = ? AND LOWER(email) = ?",
                (permission, project_id, normalized_email),
            )
            if cur.rowcount == 0:
                return None
            conn.execute(
                "INSERT INTO project_logs (project_id, timestamp, actor, text) VALUES (?, ?, ?, ?)",
                (
                    project_id,
                    get_now_stamp(),
                    actor,
                    f"Changed {normalized_email} permission to {permission.upper()} mode.",
                ),
            )
            return self._hydrate_project(conn, row, include_private=True)

    def revoke_client(self, project_id: str, email: str, actor: str) -> Optional[Dict[str, Any]]:
        """Remove client access from a project."""
        normalized_email = email.strip().lower()
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
            if not row:
                return None
            cur = conn.execute(
                "DELETE FROM shared_clients WHERE project_id = ? AND LOWER(email) = ?",
                (project_id, normalized_email),
            )
            if cur.rowcount == 0:
                return None
            conn.execute(
                "INSERT INTO project_logs (project_id, timestamp, actor, text) VALUES (?, ?, ?, ?)",
                (project_id, get_now_stamp(), actor, f"Revoked client access for {normalized_email}."),
            )
            return self._hydrate_project(conn, row, include_private=True)

    # [End of Section 7: Client Access & Permission Management]
    # Grants, updates (view/edit), or revokes external client access on a project
    # by email and optional Google Firebase UID, logging every permission change.

    def get_public_firebase_settings(self) -> Dict[str, Any]:
        """Merge .env settings with any runtime Firebase Web App configs saved in SQLite."""
        env_cfg = get_env_settings()
        saved_raw: Dict[str, Any] = {}
        with self.connect() as conn:
            row = conn.execute("SELECT value FROM app_settings WHERE key = 'firebase_public_config'").fetchone()
            if row:
                try:
                    saved_raw = json.loads(row["value"])
                except json.JSONDecodeError:
                    saved_raw = {}

        owner_config = (
            env_cfg["ownerConfig"]
            if is_valid_firebase_config(env_cfg["ownerConfig"])
            else saved_raw.get("ownerConfig") or env_cfg["ownerConfig"]
        )
        client_config = (
            env_cfg["clientConfig"]
            if is_valid_firebase_config(env_cfg["clientConfig"])
            else saved_raw.get("clientConfig") or env_cfg["clientConfig"]
        )
        owner_email = (
            env_cfg["ownerEmail"]
            if env_cfg["ownerEmail"] != DEFAULT_OWNER_EMAIL
            else (saved_raw.get("ownerEmail") or env_cfg["ownerEmail"])
        ).strip().lower()

        return {
            "ownerEmail": owner_email,
            "ownerConfig": owner_config,
            "clientConfig": client_config,
            "ownerConfigured": is_valid_firebase_config(owner_config),
            "clientConfigured": is_valid_firebase_config(client_config),
            "ownerAdminSdkEnabled": bool(env_cfg["ownerCredentialsPath"]),
            "clientAdminSdkEnabled": bool(env_cfg["clientCredentialsPath"]),
        }

    def save_public_firebase_settings(
        self,
        owner_email: Optional[str] = None,
        owner_config: Optional[Dict[str, str]] = None,
        client_config: Optional[Dict[str, str]] = None,
    ) -> Dict[str, Any]:
        """Persist public Firebase Web App settings in SQLite."""
        current = self.get_public_firebase_settings()
        payload = {
            "ownerEmail": (owner_email or current["ownerEmail"]).strip().lower(),
            "ownerConfig": owner_config if owner_config is not None else current["ownerConfig"],
            "clientConfig": client_config if client_config is not None else current["clientConfig"],
        }
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO app_settings (key, value) VALUES ('firebase_public_config', ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value
                """,
                (json.dumps(payload),),
            )
        return self.get_public_firebase_settings()

    # [End of Section 8: Dual Firebase Configuration Storage]
    # Merges .env Firebase defaults with SQLite-saved Owner and Client Web App
    # configurations so both auth portals stay synchronized across server restarts.
