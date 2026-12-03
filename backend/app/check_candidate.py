"""CLI tra cứu nhanh thông tin & bài thi của một thí sinh theo CCCD/SBD.

Cách dùng trong container:
    docker exec -it vexam-backend-1 python3 -m app.check_candidate <CCCD>
"""
from __future__ import annotations

import asyncio
import sys

from sqlalchemy import select

from app.database import AsyncSessionLocal
from app.models import Candidate, ExamAttempt


async def main() -> int:
    if len(sys.argv) != 2:
        print("Cách dùng: python3 -m app.check_candidate <CCCD>")
        return 1

    cccd = sys.argv[1].strip()
    async with AsyncSessionLocal() as db:
        res = await db.execute(select(Candidate).where(Candidate.cccd == cccd))
        candidate = res.scalar_one_or_none()
        if not candidate:
            print(f"Không tìm thấy thí sinh với CCCD: {cccd}")
            return 1

        print(f"Thí sinh: {candidate.full_name} | CCCD: {candidate.cccd} | SBD: {candidate.sbd or '-'}")
        att_res = await db.execute(
            select(ExamAttempt).where(ExamAttempt.candidate_id == candidate.id)
        )
        attempts = att_res.scalars().all()
        if not attempts:
            print("Chưa có lượt thi nào.")
            return 0

        for att in attempts:
            print(
                f"  - Attempt #{att.id} | sitting_id={att.sitting_id} | "
                f"status={att.status} | score={att.score} | submitted_at={att.submitted_at}"
            )
        return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
