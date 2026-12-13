"""Pydantic request and response models for Freelance Project Hub."""

from __future__ import annotations

from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field

StageType = Literal["scheduled", "in_progress", "completed"]
PermissionType = Literal["view", "edit"]


class MilestoneModel(BaseModel):
    """Single deliverable milestone inside a project."""

    id: str
    text: str = Field(..., min_length=1, max_length=300)
    done: bool = False


class SharedClientModel(BaseModel):
    """Client access entry linking email and optional Google Firebase UID."""

    email: str = Field(..., min_length=3, max_length=200)
    name: str = Field(default="Client Guest", max_length=120)
    permission: PermissionType = "view"
    firebaseUid: Optional[str] = None


class LogEntryModel(BaseModel):
    """Audit trail log item for a project."""

    timestamp: str
    actor: str
    text: str


class ProjectCreateRequest(BaseModel):
    """Payload to create a new project."""

    title: str = Field(..., min_length=1, max_length=200)
    client: str = Field(default="Internal", max_length=120)
    stage: StageType = "scheduled"
    startDate: str
    dueDate: str
    description: str = ""
    privateNotes: str = ""
    reminderEnabled: bool = True


class ProjectUpdateRequest(BaseModel):
    """Payload to update project core metadata."""

    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    client: Optional[str] = Field(default=None, max_length=120)
    stage: Optional[StageType] = None
    startDate: Optional[str] = None
    dueDate: Optional[str] = None
    description: Optional[str] = None
    privateNotes: Optional[str] = None
    reminderEnabled: Optional[bool] = None
    logText: Optional[str] = None


class StageChangeRequest(BaseModel):
    """Payload to transition a project's stage."""

    stage: StageType


class MilestoneCreateRequest(BaseModel):
    """Payload to add a new milestone."""

    text: str = Field(..., min_length=1, max_length=300)


class MilestoneToggleRequest(BaseModel):
    """Payload to set or toggle milestone completion."""

    done: Optional[bool] = None


class LogCreateRequest(BaseModel):
    """Payload to post a progress update note and stage."""

    note: str = Field(..., min_length=1, max_length=1000)
    stage: StageType


class GrantClientRequest(BaseModel):
    """Payload to grant or update client access on a project."""

    email: str = Field(..., min_length=3, max_length=200)
    name: str = Field(default="Client Guest", max_length=120)
    permission: PermissionType = "view"
    firebaseUid: Optional[str] = None


class ClientPermissionUpdateRequest(BaseModel):
    """Payload to update an existing client's permission level."""

    permission: PermissionType


class PublicFirebaseConfigUpdate(BaseModel):
    """Public Firebase configuration saved from the setup panel."""

    ownerEmail: Optional[str] = None
    ownerConfig: Optional[Dict[str, str]] = None
    clientConfig: Optional[Dict[str, str]] = None


class AgentCommandRequest(BaseModel):
    """Natural-language quick command sent to the project agent endpoint."""

    command: str = Field(..., min_length=1, max_length=500)
    perspective: Optional[str] = None
