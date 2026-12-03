from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Body, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db, get_current_admin, require_role
from app.models import Candidate, Exam, ExamRoom, ExamSession, ExamSitting
from app.models.enums import SessionStatus, SittingStatus
from app.schemas import SessionOut

router = APIRouter(prefix="/api/admin/monitor", tags=["admin-monitor"])


@router.get("/sessions")
async def list_sessions(
    _: Annotated[dict, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
    sitting_id: uuid.UUID | None = None,
    room_name: str | None = None,
):
    q = (
        select(ExamSession, Candidate)
        .join(Candidate, ExamSession.candidate_id == Candidate.id)
        .order_by(ExamSession.created_at)
    )
    if sitting_id:
        q = q.where(ExamSession.sitting_id == sitting_id)
    if room_name:
        q = q.where(Candidate.room_name == room_name)
    result = await db.execute(q)
    items = []
    for sess, cand in result.all():
        items.append({
            "id": str(sess.id),
            "sitting_id": str(sess.sitting_id),
            "candidate_id": str(sess.candidate_id),
            "room_id": str(sess.room_id) if sess.room_id else None,
            "status": sess.status.value if hasattr(sess.status, "value") else sess.status,
            "score": sess.score,
            "started_at": sess.started_at,
            "submitted_at": sess.submitted_at,
            "candidate_name": cand.full_name,
            "cccd": cand.cccd,
            "room_name": cand.room_name,
            "seat_number": cand.seat_number,
        })
    return items


@router.post("/sessions/{session_id}/admit", response_model=SessionOut)
async def admit_candidate(
    session_id: uuid.UUID,
    _: Annotated[dict, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(ExamSession).where(ExamSession.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    session.status = SessionStatus.admitted
    await db.commit()
    await db.refresh(session)
    return session


@router.post("/sessions/{session_id}/expel", response_model=SessionOut)
async def expel_candidate(
    session_id: uuid.UUID,
    _: Annotated[dict, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(ExamSession).where(ExamSession.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    session.status = SessionStatus.expelled
    await db.commit()
    await db.refresh(session)
    return session


@router.post("/sittings/{sitting_id}/start", response_model=dict)
async def start_sitting(
    sitting_id: uuid.UUID,
    _: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(ExamSitting).where(ExamSitting.id == sitting_id))
    sitting = result.scalar_one_or_none()
    if not sitting:
        raise HTTPException(status_code=404, detail="Sitting not found")
    if sitting.status != SittingStatus.pending:
        raise HTTPException(status_code=400, detail="Sitting is not in pending state")
    sitting.status = SittingStatus.running
    sitting.started_at = datetime.now(timezone.utc)
    # Auto-activate parent exam if still in draft
    exam_res = await db.execute(select(Exam).where(Exam.id == sitting.exam_id))
    exam = exam_res.scalar_one_or_none()
    if exam and exam.status.value == "draft":
        from app.models.enums import ExamStatus
        exam.status = ExamStatus.active
    await db.commit()
    return {"status": "running"}


@router.post("/sittings/{sitting_id}/pause", response_model=dict)
async def pause_sitting(
    sitting_id: uuid.UUID,
    _: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor", "room_proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(ExamSitting).where(ExamSitting.id == sitting_id))
    sitting = result.scalar_one_or_none()
    if not sitting:
        raise HTTPException(status_code=404, detail="Sitting not found")
    if sitting.status != SittingStatus.running:
        raise HTTPException(status_code=400, detail="Ca thi không ở trạng thái đang diễn ra")
    sitting.status = SittingStatus.paused
    await db.commit()
    return {"status": "paused"}


@router.post("/sittings/{sitting_id}/resume", response_model=dict)
async def resume_sitting(
    sitting_id: uuid.UUID,
    _: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor", "room_proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(ExamSitting).where(ExamSitting.id == sitting_id))
    sitting = result.scalar_one_or_none()
    if not sitting:
        raise HTTPException(status_code=404, detail="Sitting not found")
    if sitting.status != SittingStatus.paused:
        raise HTTPException(status_code=400, detail="Ca thi không ở trạng thái tạm dừng")
    sitting.status = SittingStatus.running
    await db.commit()
    return {"status": "running"}


@router.post("/sittings/{sitting_id}/extend", response_model=dict)
async def extend_sitting_time(
    sitting_id: uuid.UUID,
    _: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor", "room_proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
    minutes: int = Body(..., embed=True, ge=1, le=180),
):
    result = await db.execute(select(ExamSitting).where(ExamSitting.id == sitting_id))
    sitting = result.scalar_one_or_none()
    if not sitting:
        raise HTTPException(status_code=404, detail="Sitting not found")
    sitting.duration_minutes = (sitting.duration_minutes or 60) + minutes
    await db.commit()
    return {"duration_minutes": sitting.duration_minutes}


@router.post("/sittings/{sitting_id}/end", response_model=dict)
async def end_sitting(
    sitting_id: uuid.UUID,
    _: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(ExamSitting).where(ExamSitting.id == sitting_id))
    sitting = result.scalar_one_or_none()
    if not sitting:
        raise HTTPException(status_code=404, detail="Sitting not found")
    sitting.status = SittingStatus.ended
    sitting.ended_at = datetime.now(timezone.utc)
    await db.commit()
    return {"status": "ended"}


@router.post("/sittings/{sitting_id}/assign-candidates", response_model=dict)
async def assign_candidates_to_sitting(
    sitting_id: uuid.UUID,
    _: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
    room_names: list[str] | None = Body(default=None, embed=True),
):
    """Auto-create ExamSession for candidates matching their Excel room_name (optionally filtered by room_names)."""
    sitting_res = await db.execute(select(ExamSitting).where(ExamSitting.id == sitting_id))
    if not sitting_res.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Sitting not found")

    rooms_res = await db.execute(select(ExamRoom))
    room_by_name = {r.name: r.id for r in rooms_res.scalars().all()}

    existing_res = await db.execute(
        select(ExamSession.candidate_id).where(ExamSession.sitting_id == sitting_id)
    )
    existing_candidate_ids = set(existing_res.scalars().all())

    q = select(Candidate)
    if room_names:
        q = q.where(Candidate.room_name.in_(room_names))
    cands_res = await db.execute(q)
    created = 0
    skipped = 0

    for cand in cands_res.scalars().all():
        if cand.id in existing_candidate_ids:
            skipped += 1
            continue
        room_id = room_by_name.get(cand.room_name) if cand.room_name else None
        if not room_id:
            skipped += 1
            continue
        db.add(
            ExamSession(
                id=uuid.uuid4(),
                sitting_id=sitting_id,
                candidate_id=cand.id,
                room_id=room_id,
                status=SessionStatus.waiting,
            )
        )
        created += 1

    await db.commit()
    return {"created": created, "skipped": skipped}
