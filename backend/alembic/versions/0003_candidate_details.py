"""add candidate detail fields

Revision ID: 0003_candidate_details
Revises: 0002_room_pin
Create Date: 2026-11-26 15:46:00.000000
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = "0003_candidate_details"
down_revision = "0002_room_pin"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("candidates", sa.Column("birth_date", sa.String(length=20), nullable=True))
    op.add_column("candidates", sa.Column("graduation_year", sa.Integer(), nullable=True))
    op.add_column("candidates", sa.Column("target_group", sa.String(length=100), nullable=True))
    op.add_column("candidates", sa.Column("attempt_number", sa.Integer(), nullable=False, server_default="1"))
    op.add_column("candidates", sa.Column("room_name", sa.String(length=200), nullable=True))


def downgrade() -> None:
    op.drop_column("candidates", "room_name")
    op.drop_column("candidates", "attempt_number")
    op.drop_column("candidates", "target_group")
    op.drop_column("candidates", "graduation_year")
    op.drop_column("candidates", "birth_date")
