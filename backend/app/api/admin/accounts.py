from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db, get_current_admin, require_role
from app.core.security import hash_password
from app.models import Admin
from app.models.enums import UserRole
from app.schemas import AdminCreate, AdminUpdate, AdminOut

router = APIRouter(prefix="/api/admin/accounts", tags=["admin-accounts"])

SUPER = require_role("super_admin")
ADMIN_UP = require_role("super_admin", "admin")


@router.get("", response_model=list[AdminOut])
async def list_accounts(
    _: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(Admin).order_by(Admin.created_at))
    return result.scalars().all()


@router.post("", response_model=AdminOut, status_code=201)
async def create_account(
    body: AdminCreate,
    _: Annotated[dict, Depends(SUPER)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    existing = await db.execute(select(Admin).where(Admin.username == body.username))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Username already exists")
    try:
        role = UserRole(body.role)
    except ValueError:
        raise HTTPException(status_code=422, detail=f"Invalid role: {body.role}")
    admin = Admin(
        id=uuid.uuid4(),
        username=body.username,
        hashed_password=hash_password(body.password),
        full_name=body.full_name,
        role=role,
    )
    db.add(admin)
    await db.commit()
    await db.refresh(admin)
    return admin


@router.patch("/{admin_id}", response_model=AdminOut)
async def update_account(
    admin_id: uuid.UUID,
    body: AdminUpdate,
    _: Annotated[dict, Depends(SUPER)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(Admin).where(Admin.id == admin_id))
    admin = result.scalar_one_or_none()
    if not admin:
        raise HTTPException(status_code=404, detail="Account not found")
    if body.full_name is not None:
        admin.full_name = body.full_name
    if body.is_active is not None:
        admin.is_active = body.is_active
    if body.password:
        admin.hashed_password = hash_password(body.password)
    await db.commit()
    await db.refresh(admin)
    return admin


@router.delete("/{admin_id}", status_code=204, response_model=None)
async def delete_account(
    admin_id: uuid.UUID,
    _: Annotated[dict, Depends(SUPER)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(Admin).where(Admin.id == admin_id))
    admin = result.scalar_one_or_none()
    if not admin:
        raise HTTPException(status_code=404, detail="Account not found")
    await db.delete(admin)
    await db.commit()
