from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import String, DateTime, ForeignKey, Enum as SAEnum, Integer, Float
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.enums import SessionStatus


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ExamSession(Base):
    __tablename__ = "exam_sessions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    sitting_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("exam_sittings.id", ondelete="CASCADE"), nullable=False)
    candidate_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("candidates.id", ondelete="CASCADE"), nullable=False)
    room_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("exam_rooms.id", ondelete="SET NULL"), nullable=True)
    seat_label: Mapped[str | None] = mapped_column(String(20), nullable=True)
    status: Mapped[SessionStatus] = mapped_column(SAEnum(SessionStatus, name="session_status"), nullable=False, default=SessionStatus.waiting)
    score: Mapped[float | None] = mapped_column(Float, nullable=True)
    login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    submit_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_heartbeat: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    sitting: Mapped["ExamSitting"] = relationship("ExamSitting", back_populates="sessions")
    candidate: Mapped["Candidate"] = relationship("Candidate", lazy="select")
    room: Mapped["ExamRoom | None"] = relationship("ExamRoom", lazy="select")
    answers: Mapped[list["ExamAnswer"]] = relationship("ExamAnswer", back_populates="session", lazy="select")
    events: Mapped[list["ExamEvent"]] = relationship("ExamEvent", back_populates="session", lazy="select")
