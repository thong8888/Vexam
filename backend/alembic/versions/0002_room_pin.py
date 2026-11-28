"""add pin_code to exam_rooms

Revision ID: 0002_room_pin
Revises: 0001_initial_schema
Create Date: 2026-11-26 14:56:00.000000
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = "0002_room_pin"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("exam_rooms", sa.Column("pin_code", sa.String(length=20), nullable=True))


def downgrade() -> None:
    op.drop_column("exam_rooms", "pin_code")
