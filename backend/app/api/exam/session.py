from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db, get_current_candidate
from app.models import ExamSession, ExamSitting, ExamAnswer
from app.models.enums import SessionStatus
from app.schemas import SaveAnswerRequest

router = APIRouter(prefix="/api/exam", tags=["exam"])


@router.get("/session")
async def get_session_info(
    current: Annotated[dict, Depends(get_current_candidate)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    session_id = uuid.UUID(current["sub"])
    sess_res = await db.execute(select(ExamSession).where(ExamSession.id == session_id))
    sess = sess_res.scalar_one_or_none()
    if sess and sess.status == SessionStatus.expelled:
        raise HTTPException(status_code=403, detail="Bạn đã bị đình chỉ thi")
    result = await db.execute(select(ExamSession).where(ExamSession.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    sitting_result = await db.execute(select(ExamSitting).where(ExamSitting.id == session.sitting_id))
    sitting = sitting_result.scalar_one_or_none()
    if not sitting:
        raise HTTPException(status_code=404, detail="Sitting not found")

    # Return exam package only when sitting is running and candidate is admitted/active
    can_view_questions = (
        session.status.value in ("admitted", "active")
        and sitting.status.value == "running"
    )
    safe_questions = []
    if can_view_questions:
        for q in (sitting.questions or []):
            q_copy = {k: v for k, v in q.items() if k != "correct_answers"}
            q_copy["allow_multiple"] = len(q.get("correct_answers") or []) > 1
            safe_questions.append(q_copy)

    saved_answers: dict[str, list[str]] = {}
    if can_view_questions:
        ans_res = await db.execute(select(ExamAnswer).where(ExamAnswer.session_id == session.id))
        for ans in ans_res.scalars().all():
            val = ans.answer
            if isinstance(val, list):
                saved_answers[str(ans.question_id)] = [str(x) for x in val]
            elif val is not None:
                saved_answers[str(ans.question_id)] = [str(val)]

    from app.core.redis import get_redis

    r = await get_redis()
    expel_reason = await r.hget(f"session_meta:{session.id}", "expel_reason")
    show_score_raw = await r.get("show_score_to_candidate")
    show_score = show_score_raw == "1" or show_score_raw == b"1"

    return {
        "session_id": str(session.id),
        "status": session.status.value,
        "expel_reason": expel_reason,
        "score": session.score if show_score else None,
        "sitting_id": str(sitting.id),
        "sitting_name": sitting.name,
        "sitting_status": sitting.status.value,
        "duration_minutes": sitting.duration_minutes,
        "started_at": sitting.started_at.isoformat() if sitting.started_at else None,
        "questions": safe_questions,
        "answers": saved_answers,
    }


@router.post("/heartbeat", status_code=204, response_model=None)
async def heartbeat(
    current: Annotated[dict, Depends(get_current_candidate)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    session_id = uuid.UUID(current["sub"])
    sess_res = await db.execute(select(ExamSession).where(ExamSession.id == session_id))
    sess = sess_res.scalar_one_or_none()
    if sess and sess.status == SessionStatus.expelled:
        raise HTTPException(status_code=403, detail="Bạn đã bị đình chỉ thi")
    result = await db.execute(select(ExamSession).where(ExamSession.id == session_id))
    session = result.scalar_one_or_none()
    if session:
        session.last_heartbeat = datetime.now(timezone.utc)
        if session.status == SessionStatus.admitted:
            session.status = SessionStatus.active
        await db.commit()


@router.post("/tab-switch", status_code=204, response_model=None)
async def report_tab_switch(current: Annotated[dict, Depends(get_current_candidate)]):
    """Increment candidate tab-switch counter in Redis for proctor monitoring."""
    from app.core.redis import get_redis

    session_id = current["sub"]
    r = await get_redis()
    await r.incr(f"tab_switch:{session_id}")


@router.post("/submit", response_model=dict)
async def submit_exam(
    current: Annotated[dict, Depends(get_current_candidate)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    session_id = uuid.UUID(current["sub"])
    sess_res = await db.execute(select(ExamSession).where(ExamSession.id == session_id))
    sess = sess_res.scalar_one_or_none()
    if sess and sess.status == SessionStatus.expelled:
        raise HTTPException(status_code=403, detail="Bạn đã bị đình chỉ thi")
    result = await db.execute(select(ExamSession).where(ExamSession.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.status == SessionStatus.expelled:
        raise HTTPException(status_code=403, detail="Bạn đã bị đình chỉ thi")
    if session.status == SessionStatus.submitted:
        return {"message": "Đã nộp bài rồi", "score": session.score}

    # Score answers
    answers_result = await db.execute(select(ExamAnswer).where(ExamAnswer.session_id == session_id))
    answers = answers_result.scalars().all()

    sitting_result = await db.execute(select(ExamSitting).where(ExamSitting.id == session.sitting_id))
    sitting = sitting_result.scalar_one_or_none()

    score = 0
    if sitting and sitting.questions:
        q_map = {q["id"]: q for q in sitting.questions if isinstance(q, dict)}
        for ans in answers:
            q = q_map.get(ans.question_id)
            if not q or not ans.answer:
                continue
            if q.get("type", "mcq") == "essay":
                # Essay questions are graded manually later
                continue
            correct_answers = set(q.get("correct_answers", []))
            given = set(ans.answer) if isinstance(ans.answer, list) else {ans.answer}
            is_correct = given == correct_answers
            ans.is_correct = is_correct
            if is_correct:
                score += q.get("points", 1)

    from app.core.redis import get_redis

    r = await get_redis()
    penalty_raw = await r.hget(f"session_meta:{session.id}", "penalty_points")
    penalty = float(penalty_raw) if penalty_raw else 0.0

    session.score = max(0.0, float(score) - penalty)
    session.status = SessionStatus.submitted
    session.submit_at = datetime.now(timezone.utc)
    await db.commit()
    show_score_raw = await r.get("show_score_to_candidate")
    show_score = show_score_raw == "1" or show_score_raw == b"1"
    return {"message": "Nộp bài thành công", "score": session.score if show_score else None}


@router.post("/answers", status_code=204, response_model=None)
async def save_answer(
    body: SaveAnswerRequest,
    current: Annotated[dict, Depends(get_current_candidate)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    session_id = uuid.UUID(current["sub"])
    sess_res = await db.execute(select(ExamSession).where(ExamSession.id == session_id))
    sess = sess_res.scalar_one_or_none()
    if sess and sess.status == SessionStatus.expelled:
        raise HTTPException(status_code=403, detail="Bạn đã bị đình chỉ thi")
    result = await db.execute(
        select(ExamAnswer).where(
            ExamAnswer.session_id == session_id,
            ExamAnswer.question_id == body.question_id,
        )
    )
    answer = result.scalar_one_or_none()
    if answer:
        answer.answer = body.answer
    else:
        answer = ExamAnswer(
            id=uuid.uuid4(),
            session_id=session_id,
            question_id=body.question_id,
            answer=body.answer,
        )
        db.add(answer)
    await db.commit()
