from __future__ import annotations

import asyncio
import sys

from sqlalchemy import delete, select

from app.core.config import get_settings
from app.database import AsyncSessionLocal
from app.demo_seed import DEMO_EXAM_NAME
from app.models import Exam, ExamSession, ExamSitting
from app.models.enums import SittingStatus


async def reset_demo() -> None:
    settings = get_settings()
    if not getattr(settings, "demo_mode", False):
        print(
            "TỪ CHỐI: demo_reset chỉ được chạy khi DEMO_MODE=true để bảo vệ dữ liệu thật.",
            file=sys.stderr,
        )
        sys.exit(1)

    async with AsyncSessionLocal() as db:
        res_exam = await db.execute(select(Exam).where(Exam.name == DEMO_EXAM_NAME))
        exam = res_exam.scalar_one_or_none()
        if exam is None:
            print(f"Không tìm thấy kỳ thi '{DEMO_EXAM_NAME}'. Chưa có gì để reset.")
            return

        res_sittings = await db.execute(
            select(ExamSitting).where(ExamSitting.exam_id == exam.id)
        )
        sittings = res_sittings.scalars().all()
        sitting_ids = [s.id for s in sittings]

        if sitting_ids:
            # Xóa phiên thi (Answer có ondelete CASCADE theo session_id)
            await db.execute(
                delete(ExamSession).where(ExamSession.sitting_id.in_(sitting_ids))
            )
            for s in sittings:
                s.status = SittingStatus.pending
                s.started_at = None
                s.ended_at = None

        await db.commit()
        print(
            f"Đã reset {len(sitting_ids)} ca thi của '{DEMO_EXAM_NAME}' về trạng thái sẵn sàng (pending)."
        )


if __name__ == "__main__":
    asyncio.run(reset_demo())
