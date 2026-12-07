from __future__ import annotations

import asyncio
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import hash_password
from app.database import AsyncSessionLocal
from app.models import Admin, Candidate, Exam, ExamRoom, ExamSitting
from app.models.enums import ExamStatus, SittingStatus, UserRole

DEMO_EXAM_NAME = "DEMO – Kiểm tra mẫu"
DEMO_SITTINGS = [
    ("Ca 1 – Sáng (Demo)", 5),
    ("Ca 2 – Chiều (Demo)", 5),
]
DEMO_ROOMS = [
    ("Phòng Demo 1", "demo_gt1", "Demo@123", "1111"),
    ("Phòng Demo 2", "demo_gt2", "Demo@123", "2222"),
    ("Phòng Demo 3", "demo_gt3", "Demo@123", "3333"),
]
DEMO_COUNCIL = ("demo_hoidong", "Demo@123", "Hội đồng Demo")

# 30 thí sinh giả hoàn toàn (CCCD 079000000001..079000000030)
DEMO_CANDIDATES = [
    (f"0790000000{i:02d}", f"Thí sinh Demo {i:02d}", f"DEMO{i:03d}")
    for i in range(1, 31)
]


def _build_demo_questions() -> list[dict]:
    questions: list[dict] = []
    # 15 câu trắc nghiệm (10 chọn 1, 5 nhiều lựa chọn)
    for i in range(1, 16):
        is_multi = i > 10
        questions.append(
            {
                "id": f"demo-q-{i}",
                "content": (
                    f"[Demo] Câu {i}: "
                    + (
                        "Chọn các phát biểu đúng về an toàn thông tin (nhiều đáp án):"
                        if is_multi
                        else f"Hệ thống thi trực tuyến vExam lưu trữ bài làm tự động theo cơ chế nào (mẫu {i})?"
                    )
                ),
                "type": "multiple" if is_multi else "single",
                "allow_multiple": is_multi,
                "options": [
                    {"key": "A", "text": "Lưu định kỳ và đồng bộ ngay khi chọn đáp án"},
                    {"key": "B", "text": "Chỉ lưu khi thí sinh bấm nút Nộp bài"},
                    {"key": "C", "text": "Lưu trên trình duyệt không gửi về máy chủ"},
                    {"key": "D", "text": "Tự động khôi phục khi F5/rớt mạng"},
                ],
                "correct_answers": ["A", "D"] if is_multi else ["A"],
                "points": 0.5,
            }
        )

    # 2 câu có ảnh minh họa (SVG inline data URI để hoạt động 100% offline không cần Internet)
    svg_sample = (
        "data:image/svg+xml;utf8,"
        "<svg xmlns='http://www.w3.org/2000/svg' width='320' height='100'>"
        "<rect width='100%25' height='100%25' fill='%23f1f5f9'/>"
        "<text x='20' y='55' font-family='sans-serif' font-size='18' fill='%231e293b'>"
        "Sơ đồ mạng LAN phòng thi (Mẫu Demo)</text></svg>"
    )
    for i in (16, 17):
        questions.append(
            {
                "id": f"demo-q-{i}",
                "content": f"[Demo] Câu {i} (có hình minh họa): Quan sát sơ đồ trên và chọn nhận định đúng:",
                "image_url": svg_sample,
                "type": "single",
                "allow_multiple": False,
                "options": [
                    {"key": "A", "text": "Máy thí sinh kết nối qua mạng LAN nội bộ tới máy chủ"},
                    {"key": "B", "text": "Bắt buộc phải có Internet mới thi được"},
                    {"key": "C", "text": "Dữ liệu không đi qua máy chủ"},
                    {"key": "D", "text": "Tất cả đều sai"},
                ],
                "correct_answers": ["A"],
                "points": 0.5,
            }
        )

    # 3 câu tự luận có barem
    for idx, i in enumerate((18, 19, 20), start=1):
        questions.append(
            {
                "id": f"demo-q-{i}",
                "content": f"[Demo] Câu {i} (Tự luận {idx}): Trình bày ngắn gọn quy trình xử lý khi thí sinh bị rớt mạng giữa giờ thi.",
                "type": "text",
                "allow_multiple": False,
                "options": [],
                "correct_answers": [],
                "rubric": "Nêu được: (1) Bài đã làm được lưu tự động; (2) Đăng nhập lại bằng CCCD; (3) Giám thị mở lại phiên nếu cần (1.0 điểm).",
                "points": 1.0,
            }
        )
    return questions


async def _ensure_admin(
    db: AsyncSession, username: str, password: str, full_name: str, role: UserRole
) -> Admin:
    res = await db.execute(select(Admin).where(Admin.username == username))
    existing = res.scalar_one_or_none()
    if existing is not None:
        return existing
    acc = Admin(
        id=uuid.uuid4(),
        username=username,
        hashed_password=hash_password(password),
        full_name=full_name,
        role=role,
        is_active=True,
    )
    db.add(acc)
    await db.flush()
    return acc


async def seed_demo(db: AsyncSession) -> None:
    settings = get_settings()
    duration = 5 if getattr(settings, "demo_mode", False) else 15

    # 1. Tài khoản hội đồng & giám thị
    await _ensure_admin(db, DEMO_COUNCIL[0], DEMO_COUNCIL[1], DEMO_COUNCIL[2], UserRole.proctor)

    for room_name, gt_user, gt_pass, pin in DEMO_ROOMS:
        proctor = await _ensure_admin(
            db, gt_user, gt_pass, f"Giám thị {room_name}", UserRole.room_proctor
        )
        res_room = await db.execute(select(ExamRoom).where(ExamRoom.name == room_name))
        if res_room.scalar_one_or_none() is None:
            db.add(
                ExamRoom(
                    id=uuid.uuid4(),
                    name=room_name,
                    capacity=15,
                    proctor_id=proctor.id,
                    pin_code=pin,
                )
            )

    # 2. 30 thí sinh giả chia đều 3 phòng
    for idx, (cccd, full_name, student_id) in enumerate(DEMO_CANDIDATES):
        res_c = await db.execute(select(Candidate).where(Candidate.cccd == cccd))
        if res_c.scalar_one_or_none() is None:
            room_name = DEMO_ROOMS[idx % len(DEMO_ROOMS)][0]
            db.add(
                Candidate(
                    id=uuid.uuid4(),
                    cccd=cccd,
                    full_name=full_name,
                    student_id=student_id,
                    class_name="DEMO-K1",
                    faculty="Khoa Demo",
                    room_name=room_name,
                )
            )

    # 3. Kỳ thi & 2 ca thi
    res_exam = await db.execute(select(Exam).where(Exam.name == DEMO_EXAM_NAME))
    exam = res_exam.scalar_one_or_none()
    if exam is None:
        exam = Exam(
            id=uuid.uuid4(),
            name=DEMO_EXAM_NAME,
            description="Kỳ thi mẫu phục vụ trình diễn hệ thống vExam (không dùng dữ liệu thật).",
            status=ExamStatus.active,
        )
        db.add(exam)
        await db.flush()

    questions = _build_demo_questions()
    for sitting_name, _ in DEMO_SITTINGS:
        res_sit = await db.execute(
            select(ExamSitting).where(
                ExamSitting.exam_id == exam.id, ExamSitting.name == sitting_name
            )
        )
        if res_sit.scalar_one_or_none() is None:
            db.add(
                ExamSitting(
                    id=uuid.uuid4(),
                    exam_id=exam.id,
                    name=sitting_name,
                    duration_minutes=duration,
                    status=SittingStatus.pending,
                    questions=questions,
                )
            )

    await db.commit()


def _print_summary() -> None:
    print("\n=== DEMO SEED HOÀN TẤT ===")
    print(f"Kỳ thi : {DEMO_EXAM_NAME} (2 ca, 20 câu hỏi)")
    print("Thí sinh: 30 thí sinh giả (CCCD: 079000000001 -> 079000000030)")
    print(f"Hội đồng: {DEMO_COUNCIL[0]} / {DEMO_COUNCIL[1]}")
    for room_name, gt_user, gt_pass, pin in DEMO_ROOMS:
        print(f"Giám thị ({room_name}): {gt_user} / {gt_pass} | PIN: {pin}")
    print("==========================\n")


async def main() -> None:
    async with AsyncSessionLocal() as db:
        await seed_demo(db)
    _print_summary()


if __name__ == "__main__":
    asyncio.run(main())
