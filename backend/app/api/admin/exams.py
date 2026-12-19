from __future__ import annotations

import io
import os
import re
import uuid
import xml.etree.ElementTree as ET
import zipfile
from typing import Annotated

from fastapi import APIRouter, Body, Depends, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from app.api.deps import get_db, require_role
from app.models import Candidate, Exam, ExamSession, ExamSitting
from app.models.enums import ExamStatus
from app.schemas import ExamCreate, ExamUpdate, ExamOut, SittingCreate, SittingUpdate, SittingOut

router = APIRouter(prefix="/api/admin/exams", tags=["admin-exams"])
PROCTOR_UP = require_role("super_admin", "admin", "proctor")


@router.get("", response_model=list[ExamOut])
async def list_exams(
    _: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor", "room_proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(Exam).order_by(Exam.created_at.desc()))
    return result.scalars().all()


@router.post("", response_model=ExamOut, status_code=201)
async def create_exam(
    body: ExamCreate,
    _: Annotated[dict, Depends(PROCTOR_UP)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    exam = Exam(id=uuid.uuid4(), name=body.name, description=body.description)
    db.add(exam)
    await db.commit()
    await db.refresh(exam)
    return exam


@router.get("/{exam_id}", response_model=ExamOut)
async def get_exam(
    exam_id: uuid.UUID,
    _: Annotated[dict, Depends(PROCTOR_UP)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(Exam).where(Exam.id == exam_id))
    exam = result.scalar_one_or_none()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    return exam


@router.patch("/{exam_id}", response_model=ExamOut)
async def update_exam(
    exam_id: uuid.UUID,
    body: ExamUpdate,
    _: Annotated[dict, Depends(PROCTOR_UP)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(Exam).where(Exam.id == exam_id))
    exam = result.scalar_one_or_none()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    if body.name is not None:
        exam.name = body.name
    if body.description is not None:
        exam.description = body.description
    if body.status is not None:
        exam.status = ExamStatus(body.status)
    await db.commit()
    await db.refresh(exam)
    return exam


@router.delete("/{exam_id}", status_code=204, response_model=None)
async def delete_exam(
    exam_id: uuid.UUID,
    _: Annotated[dict, Depends(PROCTOR_UP)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(Exam).where(Exam.id == exam_id))
    exam = result.scalar_one_or_none()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    await db.delete(exam)
    await db.commit()


# ===== Sittings =====
@router.get("/{exam_id}/sittings", response_model=list[SittingOut])
async def list_sittings(
    exam_id: uuid.UUID,
    actor: Annotated[dict, Depends(require_role("super_admin", "admin", "proctor", "room_proctor"))],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    if actor.get("role") == "room_proctor":
        from app.models import Candidate, ExamRoom, ExamSession

        proctor_id = uuid.UUID(actor["sub"])
        room_res = await db.execute(select(ExamRoom.name).where(ExamRoom.proctor_id == proctor_id))
        assigned_rooms = [rn for rn in room_res.scalars().all() if rn]
        if not assigned_rooms:
            return []
        result = await db.execute(
            select(ExamSitting)
            .join(ExamSession, ExamSession.sitting_id == ExamSitting.id)
            .join(Candidate, ExamSession.candidate_id == Candidate.id)
            .where(ExamSitting.exam_id == exam_id, Candidate.room_name.in_(assigned_rooms))
            .distinct()
            .order_by(ExamSitting.created_at)
        )
        return result.scalars().all()

    result = await db.execute(select(ExamSitting).where(ExamSitting.exam_id == exam_id).order_by(ExamSitting.created_at))
    return result.scalars().all()


@router.post("/{exam_id}/sittings", response_model=SittingOut, status_code=201)
async def create_sitting(
    exam_id: uuid.UUID,
    body: SittingCreate,
    _: Annotated[dict, Depends(PROCTOR_UP)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    sitting = ExamSitting(
        id=uuid.uuid4(),
        exam_id=exam_id,
        name=body.name,
        duration_minutes=body.duration_minutes,
        scheduled_start_at=body.scheduled_start_at,
    )
    db.add(sitting)
    await db.commit()
    await db.refresh(sitting)
    return sitting


# ===== Questions =====
@router.get("/{exam_id}/sittings/{sitting_id}/questions")
async def get_questions(
    exam_id: uuid.UUID,
    sitting_id: uuid.UUID,
    _: Annotated[dict, Depends(PROCTOR_UP)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(ExamSitting).where(ExamSitting.id == sitting_id, ExamSitting.exam_id == exam_id))
    sitting = result.scalar_one_or_none()
    if not sitting:
        raise HTTPException(status_code=404, detail="Sitting not found")
    return sitting.questions or []


@router.put("/{exam_id}/sittings/{sitting_id}/questions")
async def save_questions(
    exam_id: uuid.UUID,
    sitting_id: uuid.UUID,
    body: list = Body(...),
    _: Annotated[dict, Depends(PROCTOR_UP)] = None,
    db: Annotated[AsyncSession, Depends(get_db)] = None,
):
    """Replace all questions for a sitting.
    Each question: {id, text, options:[{id,text}], correct_answers:[str], points:int}
    """
    result = await db.execute(select(ExamSitting).where(ExamSitting.id == sitting_id, ExamSitting.exam_id == exam_id))
    sitting = result.scalar_one_or_none()
    if not sitting:
        raise HTTPException(status_code=404, detail="Sitting not found")

    validated = []
    for i, q in enumerate(body):
        if not isinstance(q, dict):
            continue
        q_type = str(q.get("type") or "mcq")
        if q_type not in ("mcq", "essay"):
            q_type = "mcq"
        validated.append({
            "id": str(q.get("id") or f"q{i+1}"),
            "type": q_type,
            "text": str(q.get("text", "")),
            "image_url": str(q["image_url"]) if q.get("image_url") else None,
            "options": [
                {"id": str(o.get("id", f"opt{j}")), "text": str(o.get("text", ""))}
                for j, o in enumerate(q.get("options", []))
                if isinstance(o, dict)
            ] if q_type == "mcq" else [],
            "correct_answers": [str(a) for a in q.get("correct_answers", [])] if q_type == "mcq" else [],
            "rubric": str(q.get("rubric", "")) if q_type == "essay" else "",
            "points": float(q.get("points", 1)),
        })
    sitting.questions = validated
    flag_modified(sitting, "questions")
    await db.commit()
    return {"saved": len(validated)}


@router.post("/questions/upload-image")
async def upload_question_image(
    file: UploadFile = File(...),
    _: Annotated[dict, Depends(PROCTOR_UP)] = None,
):
    """Upload an image, GIF, or video for a question and return its public URL."""
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in (".png", ".jpg", ".jpeg", ".gif", ".webp", ".mp4", ".webm", ".mov"):
        raise HTTPException(status_code=400, detail="Chỉ hỗ trợ ảnh/GIF (.png, .jpg, .gif, .webp) và video (.mp4, .webm, .mov)")
    content = await file.read()
    if len(content) > 50 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File không được vượt quá 50MB")
    is_valid_media = (
        content.startswith(b"\x89PNG\r\n\x1a\n")
        or content.startswith(b"\xff\xd8\xff")
        or content.startswith((b"GIF87a", b"GIF89a"))
        or (len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP")
        or (len(content) >= 12 and content[4:8] == b"ftyp")
        or content.startswith(b"\x1a\x45\xdf\xa3")
    )
    if not is_valid_media:
        raise HTTPException(status_code=400, detail="Nội dung file không phải ảnh hoặc video hợp lệ")
    os.makedirs("/app/uploads/questions", exist_ok=True)
    filename = f"{uuid.uuid4().hex}{ext}"
    filepath = os.path.join("/app/uploads/questions", filename)
    with open(filepath, "wb") as f:
        f.write(content)
    return {"url": f"/api/uploads/questions/{filename}"}


def _strip_html(raw: str) -> str:
    return re.sub(r"<[^>]+>", " ", raw or "").strip()


def _parse_aiken(text: str) -> list[dict]:
    questions = []
    blocks = re.split(r"\r?\n\s*\r?\n", text.strip())
    for idx, block in enumerate(blocks):
        lines = [l.strip() for l in block.splitlines() if l.strip()]
        if len(lines) < 2:
            continue
        q_text = lines[0]
        options = []
        correct = []
        for line in lines[1:]:
            m_opt = re.match(r"^([A-Za-z])[.)]\s+(.+)$", line)
            if m_opt:
                options.append({"id": m_opt.group(1).upper(), "text": m_opt.group(2).strip()})
                continue
            m_ans = re.match(r"^ANSWER\s*:\s*([A-Za-z,\s]+)$", line, re.IGNORECASE)
            if m_ans:
                correct = [a.strip().upper() for a in re.split(r"[,\s]+", m_ans.group(1)) if a.strip()]
        if q_text and options:
            questions.append({
                "id": f"aiken_{idx+1}",
                "type": "mcq",
                "text": q_text,
                "image_url": None,
                "options": options,
                "correct_answers": correct,
                "rubric": "",
                "points": 1.0,
            })
    return questions


def _parse_gift(text: str) -> list[dict]:
    questions = []
    # Remove comment lines starting with //
    cleaned = "\n".join(l for l in text.splitlines() if not l.strip().startswith("//"))
    blocks = re.split(r"\r?\n\s*\r?\n", cleaned.strip())
    for idx, block in enumerate(blocks):
        block = block.strip()
        if not block:
            continue
        # Optional title ::Title::
        block = re.sub(r"^::[^:]+::\s*", "", block)
        m = re.match(r"^(.*?)\{(.*)\}\s*$", block, re.DOTALL)
        if not m:
            continue
        q_text = m.group(1).strip()
        body = m.group(2).strip()
        if not body:
            # Empty {} in GIFT means essay question
            questions.append({
                "id": f"gift_{idx+1}",
                "type": "essay",
                "text": q_text,
                "image_url": None,
                "options": [],
                "correct_answers": [],
                "rubric": "",
                "points": 1.0,
            })
            continue
        options = []
        correct = []
        opt_idx = 0
        for line in re.findall(r"([=~])([^=~#]+)(?:#[^=~]*)?", body):
            prefix, opt_text = line[0], line[1].strip()
            if not opt_text:
                continue
            opt_id = chr(65 + opt_idx) if opt_idx < 26 else f"O{opt_idx}"
            options.append({"id": opt_id, "text": opt_text})
            if prefix == "=":
                correct.append(opt_id)
            opt_idx += 1
        if q_text and options:
            questions.append({
                "id": f"gift_{idx+1}",
                "type": "mcq",
                "text": q_text,
                "image_url": None,
                "options": options,
                "correct_answers": correct,
                "rubric": "",
                "points": 1.0,
            })
    return questions


def _parse_qti_xml(xml_bytes: bytes) -> list[dict]:
    upper = xml_bytes[:4096].upper()
    if b"<!DOCTYPE" in upper or b"<!ENTITY" in upper:
        raise HTTPException(status_code=400, detail="XML chứa DOCTYPE/ENTITY không được phép")
    questions = []
    root = ET.fromstring(xml_bytes)

    def local_tag(el) -> str:
        return el.tag.split("}")[-1] if "}" in el.tag else el.tag

    # QTI 2.x: assessmentItem
    if local_tag(root) == "assessmentItem" or root.findall(".//{*}assessmentItem"):
        items = [root] if local_tag(root) == "assessmentItem" else root.findall(".//{*}assessmentItem")
        for idx, item in enumerate(items):
            correct_ids = [
                (v.text or "").strip()
                for v in item.findall(".//{*}correctResponse/{*}value")
                if (v.text or "").strip()
            ]
            item_body = item.find(".//{*}itemBody")
            q_parts = []
            if item_body is not None:
                for p in item_body.findall("./{*}p") or item_body.findall("./{*}div"):
                    t = _strip_html("".join(p.itertext()))
                    if t:
                        q_parts.append(t)
                if not q_parts:
                    prompt = item_body.find(".//{*}prompt")
                    if prompt is not None:
                        q_parts.append(_strip_html("".join(prompt.itertext())))
            q_text = " ".join(q_parts).strip() or item.attrib.get("title", f"Câu {idx+1}")

            choices = item.findall(".//{*}simpleChoice")
            if choices:
                options = []
                mapped_correct = []
                for c_idx, ch in enumerate(choices):
                    ident = ch.attrib.get("identifier", "")
                    opt_id = chr(65 + c_idx) if c_idx < 26 else f"O{c_idx}"
                    opt_text = _strip_html("".join(ch.itertext()))
                    options.append({"id": opt_id, "text": opt_text})
                    if ident in correct_ids:
                        mapped_correct.append(opt_id)
                questions.append({
                    "id": item.attrib.get("identifier", f"qti_{idx+1}"),
                    "type": "mcq",
                    "text": q_text,
                    "image_url": None,
                    "options": options,
                    "correct_answers": mapped_correct,
                    "rubric": "",
                    "points": 1.0,
                })
            elif item.find(".//{*}extendedTextInteraction") is not None:
                questions.append({
                    "id": item.attrib.get("identifier", f"qti_{idx+1}"),
                    "type": "essay",
                    "text": q_text,
                    "image_url": None,
                    "options": [],
                    "correct_answers": [],
                    "rubric": "",
                    "points": 1.0,
                })
        return questions

    # QTI 1.2: <item>
    for idx, item in enumerate(root.findall(".//{*}item")):
        mat = item.find(".//{*}presentation/{*}material/{*}mattext")
        q_text = _strip_html(mat.text if mat is not None and mat.text else "") or item.attrib.get("title", f"Câu {idx+1}")
        correct_idents = [
            (ve.text or "").strip()
            for ve in item.findall(".//{*}resprocessing//{*}varequal")
            if (ve.text or "").strip()
        ]
        labels = item.findall(".//{*}response_lid//{*}response_label")
        if labels:
            options = []
            mapped_correct = []
            for l_idx, lb in enumerate(labels):
                ident = lb.attrib.get("ident", "")
                opt_id = chr(65 + l_idx) if l_idx < 26 else f"O{l_idx}"
                mt = lb.find(".//{*}mattext")
                opt_text = _strip_html(mt.text if mt is not None and mt.text else "")
                options.append({"id": opt_id, "text": opt_text})
                if ident in correct_idents:
                    mapped_correct.append(opt_id)
            questions.append({
                "id": item.attrib.get("ident", f"qti12_{idx+1}"),
                "type": "mcq",
                "text": q_text,
                "image_url": None,
                "options": options,
                "correct_answers": mapped_correct,
                "rubric": "",
                "points": 1.0,
            })
        elif item.find(".//{*}response_str") is not None:
            questions.append({
                "id": item.attrib.get("ident", f"qti12_{idx+1}"),
                "type": "essay",
                "text": q_text,
                "image_url": None,
                "options": [],
                "correct_answers": [],
                "rubric": "",
                "points": 1.0,
            })
    return questions


@router.post("/questions/import-package")
async def import_question_package(
    file: UploadFile = File(...),
    _: Annotated[dict, Depends(PROCTOR_UP)] = None,
):
    """Import questions from QTI (.xml/.zip), Aiken (.txt), or GIFT (.txt)."""
    name = (file.filename or "").lower()
    content = await file.read()
    if len(content) > 20 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File tải lên vượt quá giới hạn 20MB")
    questions: list[dict] = []

    if name.endswith(".zip"):
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as zf:
                if sum(info.file_size for info in zf.infolist()) > 50 * 1024 * 1024:
                    raise HTTPException(status_code=400, detail="Dung lượng giải nén ZIP vượt quá 50MB")
                for member in zf.namelist():
                    if member.lower().endswith(".xml") and not member.lower().endswith("imsmanifest.xml"):
                        try:
                            questions.extend(_parse_qti_xml(zf.read(member)))
                        except ET.ParseError:
                            continue
        except zipfile.BadZipFile:
            raise HTTPException(status_code=400, detail="File ZIP không hợp lệ")
    elif name.endswith(".xml"):
        try:
            questions = _parse_qti_xml(content)
        except ET.ParseError:
            raise HTTPException(status_code=400, detail="File XML không hợp lệ")
    elif name.endswith(".txt") or name.endswith(".gift") or name.endswith(".aiken"):
        text = content.decode("utf-8", errors="replace")
        if "ANSWER:" in text.upper():
            questions = _parse_aiken(text)
        else:
            questions = _parse_gift(text)
    else:
        raise HTTPException(status_code=400, detail="Chỉ hỗ trợ file .zip, .xml (QTI) hoặc .txt (Aiken/GIFT)")

    if not questions:
        raise HTTPException(status_code=400, detail="Không tìm thấy câu hỏi hợp lệ trong file")
    return {"questions": questions, "count": len(questions)}


@router.delete("/{exam_id}/sittings/{sitting_id}", status_code=204, response_model=None)
async def delete_sitting(
    exam_id: uuid.UUID,
    sitting_id: uuid.UUID,
    _: Annotated[dict, Depends(PROCTOR_UP)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(ExamSitting).where(ExamSitting.id == sitting_id, ExamSitting.exam_id == exam_id))
    sitting = result.scalar_one_or_none()
    if not sitting:
        raise HTTPException(status_code=404, detail="Sitting not found")
    await db.delete(sitting)
    await db.commit()


@router.get("/{exam_id}/export-results")
async def export_exam_results(
    exam_id: uuid.UUID,
    _: Annotated[dict, Depends(PROCTOR_UP)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    """Export exam results to a 2-sheet Excel workbook (Kết quả + Chi tiết đáp án)."""
    import openpyxl

    exam_res = await db.execute(select(Exam).where(Exam.id == exam_id))
    exam = exam_res.scalar_one_or_none()
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")

    rows_res = await db.execute(
        select(ExamSession, Candidate, ExamSitting)
        .join(Candidate, ExamSession.candidate_id == Candidate.id)
        .join(ExamSitting, ExamSession.sitting_id == ExamSitting.id)
        .where(ExamSitting.exam_id == exam_id)
        .order_by(Candidate.cccd.asc())
    )
    rows = rows_res.all()

    from datetime import timedelta, timezone as _tz
    from app.core.redis import get_redis
    from app.models.answer import ExamAnswer

    vn_tz = _tz(timedelta(hours=7))
    status_vi = {
        "waiting": "Đợi duyệt vào phòng thi",
        "admitted": "Đã duyệt vào phòng",
        "active": "Đang thi",
        "paused": "Tạm dừng",
        "submitted": "Đã nộp bài",
        "expelled": "Cấm thi",
    }
    r = await get_redis()

    wb = openpyxl.Workbook()
    ws_summary = wb.active
    ws_summary.title = "Kết quả"
    ws_summary.append([
        "SBD", "CCCD", "Họ tên", "Phòng thi", "Ca thi",
        "Trạng thái", "Điểm", "Thời gian nộp", "Vi phạm / Trừ điểm", "Lý do / Ghi chú",
    ])

    ws_detail = wb.create_sheet("Chi tiết đáp án")
    ws_detail.append(["CCCD", "Họ tên", "Phòng thi", "Ca thi", "Câu số", "Đáp án chọn", "Đáp án đúng"])

    for sess, cand, sitting in rows:
        raw_status = str(sess.status.value if hasattr(sess.status, "value") else sess.status)
        submit_str = (
            sess.submit_at.astimezone(vn_tz).strftime("%d/%m/%Y %H:%M:%S")
            if sess.submit_at
            else ""
        )
        meta = await r.hgetall(f"session_meta:{sess.id}")
        expel_reason = meta.get("expel_reason") or ""
        penalty_pts = meta.get("penalty_points") or ""
        penalty_reason = meta.get("penalty_reason") or ""

        violation_text = ""
        note_text = ""
        if raw_status == "expelled":
            violation_text = "Cấm thi"
            note_text = expel_reason
        elif penalty_pts:
            violation_text = f"Trừ {penalty_pts}đ"
            note_text = penalty_reason

        ws_summary.append([
            cand.student_id or "",
            cand.cccd,
            cand.full_name,
            cand.room_name or "",
            sitting.name,
            status_vi.get(raw_status, raw_status),
            sess.score if sess.score is not None else "",
            submit_str,
            violation_text,
            note_text,
        ])
        ans_res = await db.execute(select(ExamAnswer).where(ExamAnswer.session_id == sess.id))
        answers = {str(a.question_id): a.answer for a in ans_res.scalars().all()}
        questions = sitting.questions or []
        for idx, q in enumerate(questions, start=1):
            qid = str(q.get("id", idx))
            chosen = answers.get(qid, "")
            correct = q.get("correct_answers", q.get("correct_answer", q.get("answer", "")))
            ws_detail.append([cand.cccd, cand.full_name, cand.room_name or "", sitting.name, idx, str(chosen), str(correct)])

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    filename = f"ket_qua_{exam_id}.xlsx"
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
