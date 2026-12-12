from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db, get_current_candidate
from app.models import Exam, ExamSession, ExamSitting, Candidate
from app.models.enums import SessionStatus, SittingStatus
from app.core.security import create_access_token, verify_password
from app.schemas import CandidateLoginRequest, CandidateTokenResponse

router = APIRouter(prefix="/api/exam/auth", tags=["exam-auth"])


@router.get("/sittings")
async def list_available_sittings(db: Annotated[AsyncSession, Depends(get_db)]):
    """Public list of pending/running sittings for candidate login dropdown."""
    res = await db.execute(
        select(ExamSitting, Exam.name)
        .join(Exam, Exam.id == ExamSitting.exam_id)
        .where(ExamSitting.status != SittingStatus.ended)
        .order_by(ExamSitting.created_at.desc())
    )
    return [
        {
            "id": str(sitting.id),
            "name": sitting.name,
            "exam_name": exam_name,
            "status": sitting.status.value if hasattr(sitting.status, "value") else str(sitting.status),
        }
        for sitting, exam_name in res.all()
    ]


@router.post("/login", response_model=CandidateTokenResponse)
async def candidate_login(
    body: CandidateLoginRequest,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    # Find candidate by CCCD
    result = await db.execute(select(Candidate).where(Candidate.cccd == body.cccd))
    candidate = result.scalar_one_or_none()
    if not candidate:
        raise HTTPException(status_code=401, detail="CCCD không tồn tại")

    # Find session for this candidate in this sitting
    result = await db.execute(
        select(ExamSession).where(
            ExamSession.candidate_id == candidate.id,
            ExamSession.sitting_id == body.sitting_id,
        )
    )
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Thí sinh không có phiên thi này")
    if session.status == SessionStatus.submitted:
        raise HTTPException(status_code=400, detail="Bạn đã nộp bài rồi")
    if session.status == SessionStatus.expelled:
        raise HTTPException(status_code=403, detail="Bạn đã bị đình chỉ thi")

    # Chỉ chuyển sang waiting nếu chưa được duyệt hoặc đang làm bài
    if session.status not in (SessionStatus.admitted, SessionStatus.active, SessionStatus.paused):
        session.status = SessionStatus.waiting
    session.login_at = datetime.now(timezone.utc)
    await db.commit()

    import uuid as _uuid
    from app.core.redis import get_redis

    jti = _uuid.uuid4().hex
    r = await get_redis()
    await r.set(f"active_jti:{session.id}", jti, ex=8 * 3600)

    token = create_access_token({
        "sub": str(session.id),
        "candidate_id": str(candidate.id),
        "sitting_id": str(body.sitting_id),
        "type": "candidate",
        "jti": jti,
    })
    return CandidateTokenResponse(access_token=token, session_id=session.id)
