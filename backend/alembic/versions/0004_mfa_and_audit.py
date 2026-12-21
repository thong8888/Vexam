"""add MFA columns, user_recovery_codes, and audit_logs

Revision ID: 0004_mfa_and_audit
Revises: 0003_candidate_details
Create Date: 2026-12-21
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0004_mfa_and_audit"
down_revision = "0003_candidate_details"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("admins", sa.Column("totp_secret_enc", sa.Text(), nullable=True))
    op.add_column("admins", sa.Column("totp_enabled", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("admins", sa.Column("totp_confirmed_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("admins", sa.Column("token_version", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("admins", sa.Column("must_change_password", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("admins", sa.Column("password_changed_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("admins", sa.Column("failed_login_count", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("admins", sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True))
    op.add_column("admins", sa.Column("totp_last_step", sa.BigInteger(), nullable=True))

    # Require password change for existing super_admin accounts that have never changed password
    op.execute(
        "UPDATE admins SET must_change_password = true WHERE role = 'super_admin' AND password_changed_at IS NULL"
    )

    op.create_table(
        "user_recovery_codes",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("admins.id", ondelete="CASCADE"), nullable=False),
        sa.Column("code_hash", sa.String(200), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_user_recovery_codes_user_id", "user_recovery_codes", ["user_id"])

    op.create_table(
        "audit_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("admins.id", ondelete="SET NULL"), nullable=True),
        sa.Column("username", sa.String(80), nullable=False, server_default=""),
        sa.Column("action", sa.String(64), nullable=False),
        sa.Column("ip_address", sa.String(64), nullable=False, server_default=""),
        sa.Column("user_agent", sa.Text(), nullable=False, server_default=""),
        sa.Column("detail", sa.Text(), nullable=False, default="", server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_audit_logs_user_id", "audit_logs", ["user_id"])
    op.create_index("ix_audit_logs_action", "audit_logs", ["action"])
    op.create_index("ix_audit_logs_created_at", "audit_logs", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_audit_logs_created_at", table_name="audit_logs")
    op.drop_index("ix_audit_logs_action", table_name="audit_logs")
    op.drop_index("ix_audit_logs_user_id", table_name="audit_logs")
    op.drop_table("audit_logs")

    op.drop_index("ix_user_recovery_codes_user_id", table_name="user_recovery_codes")
    op.drop_table("user_recovery_codes")

    op.drop_column("admins", "totp_last_step")
    op.drop_column("admins", "locked_until")
    op.drop_column("admins", "failed_login_count")
    op.drop_column("admins", "password_changed_at")
    op.drop_column("admins", "must_change_password")
    op.drop_column("admins", "token_version")
    op.drop_column("admins", "totp_confirmed_at")
    op.drop_column("admins", "totp_enabled")
    op.drop_column("admins", "totp_secret_enc")
