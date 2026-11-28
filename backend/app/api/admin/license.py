from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db, get_current_admin, require_role
from app.models import LicenseState
from app.schemas import LicenseSetRequest, LicenseStatusOut
from app.services.license_service import verify_and_save_license

router = APIRouter(prefix="/api/admin/license", tags=["admin-license"])

SUPER = require_role("super_admin", "admin")


@router.get("", response_model=LicenseStatusOut)
async def get_license(
    _: Annotated[dict, Depends(SUPER)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(LicenseState).where(LicenseState.id == 1))
    state = result.scalar_one_or_none()
    if not state:
        raise HTTPException(status_code=404, detail="License state not found")
    return state


@router.post("", response_model=LicenseStatusOut)
async def set_license(
    body: LicenseSetRequest,
    _: Annotated[dict, Depends(SUPER)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    state = await verify_and_save_license(body.license_key, db)
    return state
