from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db, get_current_admin
from app.core.security import verify_password, hash_password, create_access_token
from app.models import Admin, ExamRoom
from app.models.enums import UserRole
from app.schemas import LoginRequest, TokenResponse, ChangePasswordRequest, AdminOut

router = APIRouter(prefix="/api/admin/auth", tags=["admin-auth"])


@router.post("/login", response_model=TokenResponse)
async def login(
    body: LoginRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(Admin).where(Admin.username == body.username, Admin.is_active == True))
    admin = result.scalar_one_or_none()
    if not admin:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    authenticated = False
    if body.password and verify_password(body.password, admin.hashed_password):
        authenticated = True
    elif admin.role == UserRole.room_proctor:
        candidate_pin = body.pin or body.password
        if candidate_pin:
            room_res = await db.execute(
                select(ExamRoom).where(
                    ExamRoom.proctor_id == admin.id,
                    ExamRoom.pin_code == candidate_pin,
                )
            )
            if room_res.scalar_one_or_none() is not None:
                authenticated = True

    if not authenticated:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    token = create_access_token({"sub": str(admin.id), "role": admin.role.value, "type": "admin"})
    return TokenResponse(access_token=token, role=admin.role.value, username=admin.username)


@router.get("/me", response_model=AdminOut)
async def me(
    current: Annotated[dict, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    import uuid
    result = await db.execute(select(Admin).where(Admin.id == uuid.UUID(current["sub"])))
    admin = result.scalar_one_or_none()
    if not admin:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Admin not found")
    return admin


@router.post("/change-password", status_code=204, response_model=None)
async def change_password(
    body: ChangePasswordRequest,
    current: Annotated[dict, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    import uuid
    result = await db.execute(select(Admin).where(Admin.id == uuid.UUID(current["sub"])))
    admin = result.scalar_one_or_none()
    if not admin or not verify_password(body.old_password, admin.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Wrong old password")
    admin.hashed_password = hash_password(body.new_password)
    await db.commit()


@router.post("/logout", status_code=204, response_model=None)
async def logout(current: Annotated[dict, Depends(get_current_admin)]):
    # Stateless JWT — client discards the token
    pass
