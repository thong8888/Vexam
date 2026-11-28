"""initial schema

Revision ID: 0001
Revises:
Create Date: 2026-11-26

"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Enums
    user_role = postgresql.ENUM("super_admin", "admin", "proctor", "room_proctor", name="user_role")
    exam_status = postgresql.ENUM("draft", "active", "closed", name="exam_status")
    sitting_status = postgresql.ENUM("pending", "running", "paused", "ended", name="sitting_status")
    session_status = postgresql.ENUM("waiting", "admitted", "active", "paused", "submitted", "expelled", name="session_status")

    user_role.create(op.get_bind(), checkfirst=True)
    exam_status.create(op.get_bind(), checkfirst=True)
    sitting_status.create(op.get_bind(), checkfirst=True)
    session_status.create(op.get_bind(), checkfirst=True)

    op.create_table(
        "admins",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("username", sa.String(80), nullable=False, unique=True),
        sa.Column("hashed_password", sa.String(200), nullable=False),
        sa.Column("full_name", sa.String(200), nullable=False, server_default=""),
        sa.Column("role", postgresql.ENUM("super_admin", "admin", "proctor", "room_proctor", name="user_role", create_type=False), nullable=False),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default="true"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_admins_username", "admins", ["username"])

    op.create_table(
        "candidates",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("cccd", sa.String(20), nullable=False, unique=True),
        sa.Column("full_name", sa.String(200), nullable=False),
        sa.Column("student_id", sa.String(50), nullable=True, unique=True),
        sa.Column("class_name", sa.String(100), nullable=True),
        sa.Column("faculty", sa.String(200), nullable=True),
        sa.Column("photo_path", sa.String(500), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_candidates_cccd", "candidates", ["cccd"])
    op.create_index("ix_candidates_student_id", "candidates", ["student_id"])

    op.create_table(
        "exam_rooms",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("capacity", sa.Integer, nullable=False, server_default="30"),
        sa.Column("seating_map", postgresql.JSONB, nullable=True),
        sa.Column("proctor_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("admins.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "exams",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(300), nullable=False),
        sa.Column("description", sa.Text, nullable=True),
        sa.Column("status", postgresql.ENUM("draft", "active", "closed", name="exam_status", create_type=False), nullable=False, server_default="draft"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "exam_sittings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("exam_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("exams.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(300), nullable=False),
        sa.Column("duration_minutes", sa.Integer, nullable=False, server_default="60"),
        sa.Column("status", postgresql.ENUM("pending", "running", "paused", "ended", name="sitting_status", create_type=False), nullable=False, server_default="pending"),
        sa.Column("questions", postgresql.JSONB, nullable=False, server_default="[]"),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "exam_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("sitting_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("exam_sittings.id", ondelete="CASCADE"), nullable=False),
        sa.Column("candidate_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("candidates.id", ondelete="CASCADE"), nullable=False),
        sa.Column("room_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("exam_rooms.id", ondelete="SET NULL"), nullable=True),
        sa.Column("seat_label", sa.String(20), nullable=True),
        sa.Column("status", postgresql.ENUM("waiting", "admitted", "active", "paused", "submitted", "expelled", name="session_status", create_type=False), nullable=False, server_default="waiting"),
        sa.Column("score", sa.Integer, nullable=True),
        sa.Column("login_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("submit_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_heartbeat", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "exam_answers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("session_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("exam_sessions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("question_id", sa.String(100), nullable=False),
        sa.Column("answer", postgresql.JSONB, nullable=True),
        sa.Column("is_correct", sa.Boolean, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_exam_answers_session_id", "exam_answers", ["session_id"])

    op.create_table(
        "exam_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("session_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("exam_sessions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("event_type", sa.String(80), nullable=False),
        sa.Column("event_data", postgresql.JSONB, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_exam_events_session_id", "exam_events", ["session_id"])

    op.create_table(
        "license_state",
        sa.Column("id", sa.Integer, primary_key=True, server_default="1"),
        sa.Column("license_key", sa.Text, nullable=True),
        sa.Column("is_valid", sa.Boolean, nullable=False, server_default="false"),
        sa.Column("licensed_to", sa.String(300), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_trial", sa.Boolean, nullable=False, server_default="true"),
        sa.Column("trial_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("license_state")
    op.drop_table("exam_events")
    op.drop_table("exam_answers")
    op.drop_table("exam_sessions")
    op.drop_table("exam_sittings")
    op.drop_table("exams")
    op.drop_table("exam_rooms")
    op.drop_table("candidates")
    op.drop_table("admins")

    op.execute("DROP TYPE IF EXISTS session_status")
    op.execute("DROP TYPE IF EXISTS sitting_status")
    op.execute("DROP TYPE IF EXISTS exam_status")
    op.execute("DROP TYPE IF EXISTS user_role")
