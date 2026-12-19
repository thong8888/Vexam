from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Body, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db, get_current_admin, require_role
from app.models import Candidate, Exam, ExamAnswer, ExamRoom, ExamSession, ExamSitting
from app.models.enums import SessionStatus, SittingStatus
from app.schemas import SessionOut

router = APIRouter(prefix="/api/admin/monitor", tags=["admin-monitor"])


@router.get("/sessions/{session_id}/answers")
async def get_session_answers(
    session_id: uuid.UUID,
    _: Annotated[dict, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Return a candidate's submitted/saved answers paired with question texts for grading."""
    row = (
        await db.execute(
            select(ExamSession, ExamSitting)
            .join(ExamSitting, ExamSession.sitting_id == ExamSitting.id)
            .where(ExamSession.id == session_id)
        )
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail="Session not found")
    sess, sitting = row
    ans_rows = (
        await db.execute(select(ExamAnswer).where(ExamAnswer.session_id == session_id))
    ).scalars().all()
    questions_by_id = {str(q.get("id")): q for q in (sitting.questions or [])}
    items = []
    for a in ans_rows:
        q_id = str(a.question_id)
        q_obj = questions_by_id.get(q_id, {})
        items.append({
            "question_id": q_id,
            "question_text": q_obj.get("text", ""),
            "question_image_url": q_obj.get("image_url"),
            "question_type": q_obj.get("type", "mcq"),
            "answer": a.answer,
        })
    return {"session_id": str(sess.id), "score": sess.score, "items": items}


@router.get("/sessions")
async def list_sessions(
    actor: Annotated[dict, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
    sitting_id: uuid.UUID | None = None,
    room_name: str | None = None,
):
    q = (
        select(ExamSession, Candidate, ExamSitting, Exam)
        .join(Candidate, ExamSession.candidate_id == Candidate.id)
        .join(ExamSitting, ExamSession.sitting_id == ExamSitting.id)
        .join(Exam, ExamSitting.exam_id == Exam.id)
        .order_by(ExamSession.created_at.desc())
    )
    if actor.get("role") == "room_proctor":
        from app.models import ExamRoom

        proctor_id = uuid.UUID(actor["sub"])
        room_res = await db.execute(select(ExamRoom.name).where(ExamRoom.proctor_id == proctor_id))
        assigned_rooms = [rn for rn in room_res.scalars().all() if rn]
        if not assigned_rooms:
            return []
        q = q.where(ExamSitting.status.notin_([SittingStatus.ended]))
        q = q.where(Candidate.room_name.in_(assigned_rooms))
    if sitting_id:
        q = q.where(ExamSession.sitting_id == sitting_id)
    if room_name:
        q = q.where(Candidate.room_name == room_name)
    result = await db.execute(q)
    from app.core.redis import get_redis

    r = await get_redis()
    items = []
    for sess, cand, sitting, exam in result.all():
        data = SessionOut.model_validate(sess).model_dump()
        ts_raw = await r.get(f"tab_switch:{sess.id}")
        meta = await r.hgetall(f"session_meta:{sess.id}")
        data.update({
            "candidate_name": cand.full_name,
            "cccd": cand.cccd,
            "room_name": cand.room_name,
            "seat_number": getattr(cand, "seat_number", None),
            "tab_switches": int(ts_raw) if ts_raw else 0,
            "exam_name": exam.name,
            "sitting_name": sitting.name,
            "sitting_status": sitting.status.value if hasattr(sitting.status, "value") else sitting.status,
            "created_at": sess.created_at.isoformat() if sess.created_at else None,
            "expel_reason": meta.get("expel_reason"),
            "penalty_points": float(meta["penalty_points"]) if meta.get("penalty_points") else 0,
            "penalty_reason": meta.get("penalty_reason"),
        })
        items.append(data)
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
    if session.status in (SessionStatus.submitted, SessionStatus.expelled):
        raise HTTPException(status_code=400, detail="Không thể duyệt thí sinh đã nộp bài hoặc bị cấm thi")
    session.status = SessionStatus.admitted
    await db.commit()
    await db.refresh(session)
    return session


@router.post("/sessions/{session_id}/expel", response_model=SessionOut)
async def expel_candidate(
    session_id: uuid.UUID,
    actor: Annotated[dict, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
    payload: dict | None = None,
):
    result = await db.execute(select(ExamSession).where(ExamSession.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    reason = ((payload or {}).get("reason") or "").strip()
    if not reason:
        raise HTTPException(status_code=400, detail="Vui lòng nhập lý do cấm thi")
    session.status = SessionStatus.expelled
    await db.commit()
    await db.refresh(session)
    from app.core.redis import get_redis

    r = await get_redis()
    await r.hset(f"session_meta:{session.id}", "expel_reason", reason)
    await _log_proctor_action(actor, f"cấm thi phiên {str(session.id)[:8]} (Lý do: {reason})", "-")
    return session


@router.post("/sessions/{session_id}/deduct")
async def deduct_candidate_points(
    session_id: uuid.UUID,
    actor: Annotated[dict, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
    payload: dict | None = None,
):
    result = await db.execute(select(ExamSession).where(ExamSession.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    points = float((payload or {}).get("points") or 0)
    reason = ((payload or {}).get("reason") or "").strip()
    if points <= 0 or not reason:
        raise HTTPException(status_code=400, detail="Vui lòng nhập số điểm trừ (> 0) và lý do")

    if session.score is not None:
        session.score = max(0.0, float(session.score) - points)
        await db.commit()

    from app.core.redis import get_redis

    r = await get_redis()
    prev = float(await r.hget(f"session_meta:{session.id}", "penalty_points") or 0)
    await r.hset(
        f"session_meta:{session.id}",
        mapping={"penalty_points": str(prev + points), "penalty_reason": reason},
    )
    await _log_proctor_action(actor, f"trừ {points}đ phiên {str(session.id)[:8]} (Lý do: {reason})", "-")
    return {"status": "ok", "penalty_points": prev + points, "penalty_reason": reason}


@router.get("/show-score")
async def get_show_score(_: Annotated[dict, Depends(get_current_admin)]):
    from app.core.redis import get_redis

    r = await get_redis()
    val = await r.get("show_score_to_candidate")
    return {"show_score": val == "1" or val == b"1"}


@router.post("/show-score")
async def set_show_score(
    _: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor"))],
    payload: dict | None = None,
):
    from app.core.redis import get_redis

    enabled = bool((payload or {}).get("show_score", False))
    r = await get_redis()
    await r.set("show_score_to_candidate", "1" if enabled else "0")
    return {"show_score": enabled}


@router.post("/sessions/{session_id}/grade")
async def grade_session(
    session_id: uuid.UUID,
    actor: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
    payload: dict | None = None,
):
    result = await db.execute(select(ExamSession).where(ExamSession.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    score_val = (payload or {}).get("score")
    if score_val is None:
        raise HTTPException(status_code=400, detail="Vui lòng nhập điểm")
    from app.core.redis import get_redis

    r = await get_redis()
    penalty_raw = await r.hget(f"session_meta:{session.id}", "penalty_points")
    penalty = float(penalty_raw) if penalty_raw else 0.0
    session.score = max(0.0, float(score_val) - penalty)
    await db.commit()
    await _log_proctor_action(actor, f"chấm điểm ({session.score}đ) phiên {str(session.id)[:8]}", "-")
    return {"status": "ok", "score": session.score}


async def _log_proctor_action(actor: dict, action: str, sitting_name: str) -> None:
    """Record proctor/admin sitting actions in Redis for council/admin notifications."""
    from app.core.redis import get_redis

    r = await get_redis()
    ts = datetime.now(timezone.utc).strftime("%H:%M:%S")
    username = actor.get("username", "unknown")
    role = actor.get("role", "")
    msg = f"[{ts} UTC] {username} ({role}) {action} ca thi '{sitting_name}'"
    await r.lpush("audit_logs", msg)
    await r.ltrim("audit_logs", 0, 49)


@router.get("/audit-logs", response_model=list[str])
async def get_audit_logs(
    _: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor"))],
):
    from app.core.redis import get_redis

    r = await get_redis()
    logs = await r.lrange("audit_logs", 0, 19)
    return [x.decode() if isinstance(x, bytes) else x for x in logs]


async def _ensure_sitting_scope(actor: dict, sitting_id: uuid.UUID, db: AsyncSession) -> None:
    if actor.get("role") != "room_proctor":
        return
    from app.models import ExamRoom

    proctor_id = uuid.UUID(actor["sub"])
    room_res = await db.execute(select(ExamRoom.name).where(ExamRoom.proctor_id == proctor_id))
    room_names = [r for r in room_res.scalars().all() if r]
    if not room_names:
        raise HTTPException(status_code=403, detail="Bạn chưa được phân công phụ trách phòng thi nào")
    sess_res = await db.execute(
        select(ExamSession.id)
        .join(Candidate, ExamSession.candidate_id == Candidate.id)
        .where(ExamSession.sitting_id == sitting_id, Candidate.room_name.in_(room_names))
        .limit(1)
    )
    if sess_res.scalar_one_or_none() is None:
        raise HTTPException(status_code=403, detail="Ca thi này không có thí sinh thuộc phòng bạn phụ trách")


@router.post("/sittings/{sitting_id}/start", response_model=dict)
async def start_sitting(
    sitting_id: uuid.UUID,
    actor: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor", "room_proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await _ensure_sitting_scope(actor, sitting_id, db)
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
    await _log_proctor_action(actor, "đã BẮT ĐẦU", sitting.name)
    return {"status": "running"}


@router.post("/sittings/{sitting_id}/pause", response_model=dict)
async def pause_sitting(
    sitting_id: uuid.UUID,
    actor: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor", "room_proctor"))],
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
    await _log_proctor_action(actor, "đã TẠM DỪNG", sitting.name)
    return {"status": "paused"}


@router.post("/sittings/{sitting_id}/resume", response_model=dict)
async def resume_sitting(
    sitting_id: uuid.UUID,
    actor: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor", "room_proctor"))],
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
    await _log_proctor_action(actor, "đã TIẾP TỤC", sitting.name)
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
    actor: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor", "room_proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    await _ensure_sitting_scope(actor, sitting_id, db)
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
