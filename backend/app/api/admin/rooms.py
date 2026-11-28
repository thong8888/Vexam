from __future__ import annotations

import secrets
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db, get_current_admin, require_role
from app.models import ExamRoom
from app.schemas import RoomCreate, RoomUpdate, RoomOut, RoomPinRequest, RoomPinResponse

router = APIRouter(prefix="/api/admin/rooms", tags=["admin-rooms"])


@router.get("", response_model=list[RoomOut])
async def list_rooms(
    _: Annotated[dict, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(ExamRoom).order_by(ExamRoom.name))
    return result.scalars().all()


@router.post("", response_model=RoomOut, status_code=201)
async def create_room(
    body: RoomCreate,
    _: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    room = ExamRoom(id=uuid.uuid4(), **body.model_dump())
    db.add(room)
    await db.commit()
    await db.refresh(room)
    return room


@router.get("/{room_id}", response_model=RoomOut)
async def get_room(
    room_id: uuid.UUID,
    _: Annotated[dict, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(ExamRoom).where(ExamRoom.id == room_id))
    room = result.scalar_one_or_none()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return room


@router.patch("/{room_id}", response_model=RoomOut)
async def update_room(
    room_id: uuid.UUID,
    body: RoomUpdate,
    _: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(ExamRoom).where(ExamRoom.id == room_id))
    room = result.scalar_one_or_none()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    for field, val in body.model_dump(exclude_none=True).items():
        setattr(room, field, val)
    await db.commit()
    await db.refresh(room)
    return room


@router.delete("/{room_id}", status_code=204, response_model=None)
async def delete_room(
    room_id: uuid.UUID,
    _: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(ExamRoom).where(ExamRoom.id == room_id))
    room = result.scalar_one_or_none()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    await db.delete(room)
    await db.commit()


@router.post("/{room_id}/pin", response_model=RoomPinResponse)
async def set_room_pin(
    room_id: uuid.UUID,
    _: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
    body: RoomPinRequest | None = None,
):
    """Generate or set a room PIN for room_proctor login."""
    result = await db.execute(select(ExamRoom).where(ExamRoom.id == room_id))
    room = result.scalar_one_or_none()
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    pin = body.pin if (body and body.pin) else f"{secrets.randbelow(1000000):06d}"
    room.pin_code = pin
    await db.commit()
    return RoomPinResponse(room_id=room.id, pin=pin)
