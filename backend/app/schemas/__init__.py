from __future__ import annotations

from datetime import datetime
from typing import Any
import uuid

from pydantic import BaseModel, Field


# ===== Auth =====
class LoginRequest(BaseModel):
    username: str
    password: str | None = None
    pin: str | None = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    username: str


class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str = Field(..., min_length=6)


# ===== Admin Account =====
class AdminCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=80)
    password: str = Field(..., min_length=6)
    full_name: str = Field(..., min_length=1)
    role: str


class AdminUpdate(BaseModel):
    full_name: str | None = None
    is_active: bool | None = None
    password: str | None = None


class AdminOut(BaseModel):
    id: uuid.UUID
    username: str
    full_name: str
    role: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# ===== Candidate =====
class CandidateCreate(BaseModel):
    cccd: str = Field(..., min_length=9, max_length=20)
    full_name: str
    student_id: str | None = None
    class_name: str | None = None
    faculty: str | None = None
    birth_date: str | None = None
    graduation_year: int | None = None
    target_group: str | None = None
    attempt_number: int = 1
    room_name: str | None = None


class CandidateUpdate(BaseModel):
    full_name: str | None = None
    student_id: str | None = None
    class_name: str | None = None
    faculty: str | None = None
    birth_date: str | None = None
    graduation_year: int | None = None
    target_group: str | None = None
    attempt_number: int | None = None
    room_name: str | None = None


class CandidateOut(BaseModel):
    id: uuid.UUID
    cccd: str
    full_name: str
    student_id: str | None
    class_name: str | None
    faculty: str | None
    birth_date: str | None = None
    graduation_year: int | None = None
    target_group: str | None = None
    attempt_number: int = 1
    room_name: str | None = None
    photo_path: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


# ===== Exam =====
class ExamCreate(BaseModel):
    name: str
    description: str | None = None


class ExamUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    status: str | None = None


class ExamOut(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


# ===== Sitting =====
class SittingCreate(BaseModel):
    name: str
    duration_minutes: int = Field(60, gt=0)
    scheduled_start_at: datetime | None = None


class SittingUpdate(BaseModel):
    name: str | None = None
    duration_minutes: int | None = None


class SittingOut(BaseModel):
    id: uuid.UUID
    exam_id: uuid.UUID
    name: str
    duration_minutes: int
    status: str
    started_at: datetime | None
    ended_at: datetime | None
    scheduled_start_at: datetime | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


# ===== Room =====
class RoomCreate(BaseModel):
    name: str
    capacity: int = Field(30, gt=0)
    proctor_id: uuid.UUID | None = None


class RoomUpdate(BaseModel):
    name: str | None = None
    capacity: int | None = None
    proctor_id: uuid.UUID | None = None


class RoomOut(BaseModel):
    id: uuid.UUID
    name: str
    capacity: int
    proctor_id: uuid.UUID | None
    pin_code: str | None = None
    seating_map: Any | None
    created_at: datetime

    model_config = {"from_attributes": True}


class RoomPinRequest(BaseModel):
    pin: str | None = Field(None, min_length=4, max_length=20)


class RoomPinResponse(BaseModel):
    room_id: uuid.UUID
    pin: str


# ===== Session =====
class SessionOut(BaseModel):
    id: uuid.UUID
    sitting_id: uuid.UUID
    candidate_id: uuid.UUID
    room_id: uuid.UUID | None
    seat_label: str | None
    status: str
    score: float | None
    login_at: datetime | None
    submit_at: datetime | None
    last_heartbeat: datetime | None

    model_config = {"from_attributes": True}


# ===== Exam Login (Candidate) =====
class CandidateLoginRequest(BaseModel):
    cccd: str
    sitting_id: uuid.UUID


class CandidateTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    session_id: uuid.UUID


# ===== Answers =====
class SaveAnswerRequest(BaseModel):
    question_id: str
    answer: Any  # list[str] or str


# ===== License =====
class LicenseSetRequest(BaseModel):
    license_key: str


class LicenseStatusOut(BaseModel):
    is_valid: bool
    licensed_to: str | None
    expires_at: datetime | None
    is_trial: bool
    trial_expires_at: datetime | None

    model_config = {"from_attributes": True}
