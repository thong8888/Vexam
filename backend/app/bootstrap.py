from __future__ import annotations

import uuid
from datetime import datetime, timezone, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Admin, LicenseState
from app.models.enums import UserRole
from app.core.security import hash_password


async def bootstrap(db: AsyncSession) -> None:
    """Seed initial data: all 4 roles + license state."""
    await _ensure_super_admin(db)
    await _ensure_admin(db)
    await _ensure_proctor(db)
    await _ensure_room_proctors(db)
    await _ensure_license_state(db)
    await db.commit()


async def _ensure_super_admin(db: AsyncSession) -> None:
    result = await db.execute(select(Admin).where(Admin.username == "admin"))
    if result.scalar_one_or_none() is not None:
        return
    admin = Admin(
        id=uuid.uuid4(),
        username="admin",
        hashed_password=hash_password("admin123"),
        full_name="Super Administrator",
        role=UserRole.super_admin,
        is_active=True,
        must_change_password=True,
    )
    db.add(admin)


async def _ensure_admin(db: AsyncSession) -> None:
    result = await db.execute(select(Admin).where(Admin.username == "exam_admin"))
    if result.scalar_one_or_none() is not None:
        return
    admin = Admin(
        id=uuid.uuid4(),
        username="exam_admin",
        hashed_password=hash_password("admin123"),
        full_name="Quản trị viên",
        role=UserRole.admin,
        is_active=True,
    )
    db.add(admin)


async def _ensure_proctor(db: AsyncSession) -> None:
    result = await db.execute(select(Admin).where(Admin.username == "hoidong1"))
    if result.scalar_one_or_none() is not None:
        return

    # Rename the previous default council account if it is still in the database.
    legacy = await db.execute(select(Admin).where(Admin.username == "proctor1"))
    proctor = legacy.scalar_one_or_none()
    if proctor is not None:
        proctor.username = "hoidong1"
        proctor.hashed_password = hash_password("hoidong123")
        return

    proctor = Admin(
        id=uuid.uuid4(),
        username="hoidong1",
        hashed_password=hash_password("hoidong123"),
        full_name="Chủ tịch hội đồng thi",
        role=UserRole.proctor,
        is_active=True,
    )
    db.add(proctor)


async def _ensure_room_proctors(db: AsyncSession) -> None:
    for i in range(1, 11):
        username = f"giamthi{i}"
        result = await db.execute(select(Admin).where(Admin.username == username))
        if result.scalar_one_or_none() is not None:
            continue
        proctor = Admin(
            id=uuid.uuid4(),
            username=username,
            hashed_password=hash_password(f"{username}123"),
            full_name=f"Giám thị {i}",
            role=UserRole.room_proctor,
            is_active=True,
        )
        db.add(proctor)


async def _ensure_license_state(db: AsyncSession) -> None:
    result = await db.execute(select(LicenseState).where(LicenseState.id == 1))
    if result.scalar_one_or_none() is not None:
        return
    trial_expires = datetime.now(timezone.utc) + timedelta(days=90)
    state = LicenseState(
        id=1,
        license_key=None,
        is_valid=False,
        is_trial=True,
        trial_expires_at=trial_expires,
    )
    db.add(state)
