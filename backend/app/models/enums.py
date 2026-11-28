from __future__ import annotations

import enum


class UserRole(str, enum.Enum):
    super_admin = "super_admin"
    admin = "admin"
    proctor = "proctor"
    room_proctor = "room_proctor"


class ExamStatus(str, enum.Enum):
    draft = "draft"
    active = "active"
    closed = "closed"


class SittingStatus(str, enum.Enum):
    pending = "pending"
    running = "running"
    paused = "paused"
    ended = "ended"


class SessionStatus(str, enum.Enum):
    waiting = "waiting"
    admitted = "admitted"
    active = "active"
    paused = "paused"
    submitted = "submitted"
    expelled = "expelled"


class QuestionType(str, enum.Enum):
    single = "single"
    multiple = "multiple"
    text = "text"
