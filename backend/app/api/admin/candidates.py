from __future__ import annotations

import io
import uuid
import unicodedata
import re
from typing import Annotated

import openpyxl
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db, require_role
from app.models import Candidate, ExamRoom
from app.schemas import CandidateCreate, CandidateUpdate, CandidateOut

router = APIRouter(prefix="/api/admin/candidates", tags=["admin-candidates"])
ADMIN_UP = require_role("super_admin", "admin")
PROCTOR_UP = require_role("super_admin", "admin", "proctor")


def _normalize(s: str) -> str:
    """Normalize Vietnamese text for header matching: NFKC + lowercase + strip."""
    if not s:
        return ""
    # NFKC normalization to canonical form
    normalized = unicodedata.normalize("NFKC", s)
    return normalized.strip().lower()


def _strip_accents(s: str) -> str:
    """Remove all diacritics (including đ/Đ) for fuzzy matching."""
    nfd = unicodedata.normalize("NFD", s)
    return "".join(c for c in nfd if unicodedata.category(c) != "Mn").replace("đ", "d").replace("Đ", "D")


def _match_header(header_raw: str) -> str | None:
    """Return canonical field name for a header string, or None if unknown."""
    h = _normalize(header_raw)
    h_plain = _strip_accents(h).replace(" ", "").replace("/", "").replace("(", "").replace(")", "").replace("-", "")

    # Positional mapping by keyword fingerprints (order-agnostic)
    patterns: list[tuple[str, list[str]]] = [
        # field_name, keywords_in_plain_lowercased_no_accent
        ("cccd", ["cccd"]),
        ("full_name", ["hoten", "hovaten"]),
        ("birth_date", ["ngaysinh", "dob", "birthday"]),
        ("faculty", ["donvi", "unit"]),
        ("graduation_year", ["namtotnghiep", "namtn", "yeargrad"]),
        ("class_name", ["nganh", "major"]),
        ("target_group", ["doituong", "object", "category"]),
        ("attempt_number", ["landuthi", "lanthi", "attempt"]),
        ("room_name", ["phong", "room"]),
        ("student_id", ["mssv", "masv", "studentid"]),
    ]

    for field, keywords in patterns:
        for kw in keywords:
            if kw in h_plain:
                return field
    return None


@router.get("", response_model=list[CandidateOut])
async def list_candidates(
    _: Annotated[dict, Depends(PROCTOR_UP)],
    db: Annotated[AsyncSession, Depends(get_db)],
    skip: int = 0,
    limit: int = 500,
):
    result = await db.execute(select(Candidate).order_by(Candidate.full_name).offset(skip).limit(limit))
    return result.scalars().all()


@router.post("", response_model=CandidateOut, status_code=201)
async def create_candidate(
    body: CandidateCreate,
    _: Annotated[dict, Depends(ADMIN_UP)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    existing = await db.execute(select(Candidate).where(Candidate.cccd == body.cccd))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="CCCD already exists")
    candidate = Candidate(id=uuid.uuid4(), **body.model_dump())
    db.add(candidate)
    await db.commit()
    await db.refresh(candidate)
    return candidate


@router.get("/{candidate_id}", response_model=CandidateOut)
async def get_candidate(
    candidate_id: uuid.UUID,
    _: Annotated[dict, Depends(PROCTOR_UP)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(Candidate).where(Candidate.id == candidate_id))
    candidate = result.scalar_one_or_none()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")
    return candidate


@router.patch("/{candidate_id}", response_model=CandidateOut)
async def update_candidate(
    candidate_id: uuid.UUID,
    body: CandidateUpdate,
    _: Annotated[dict, Depends(ADMIN_UP)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(Candidate).where(Candidate.id == candidate_id))
    candidate = result.scalar_one_or_none()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")
    updates = body.model_dump(exclude_none=True)
    for field, val in updates.items():
        setattr(candidate, field, val)
    if "room_name" in updates:
        from app.models import ExamSession
        from app.models.enums import SessionStatus
        from sqlalchemy import update
        await db.execute(
            update(ExamSession)
            .where(
                ExamSession.candidate_id == candidate_id,
                ExamSession.status.notin_([SessionStatus.submitted, SessionStatus.expelled]),
            )
            .values(room_name=updates["room_name"])
        )
    await db.commit()
    await db.refresh(candidate)
    return candidate


@router.delete("/{candidate_id}", status_code=204, response_model=None)
async def delete_candidate(
    candidate_id: uuid.UUID,
    _: Annotated[dict, Depends(ADMIN_UP)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(Candidate).where(Candidate.id == candidate_id))
    candidate = result.scalar_one_or_none()
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")
    await db.delete(candidate)
    await db.commit()


@router.post("/import")
async def import_candidates_excel(
    _: Annotated[dict, Depends(ADMIN_UP)],
    db: Annotated[AsyncSession, Depends(get_db)],
    file: UploadFile = File(...),
):
    """Bulk import candidates from an .xlsx file.

    Supported column headers (Vietnamese, case-insensitive, accent-tolerant):
    CCCD/Hộ chiếu | Họ tên | Ngày sinh (YYYY-MM-DD) | Đơn vị | Năm tốt nghiệp | Ngành | Đối tượng | Lần dự thi | Phòng
    """
    if not file.filename or not file.filename.lower().endswith(".xlsx"):
        raise HTTPException(status_code=400, detail="Only .xlsx files are supported")

    content = await file.read()
    try:
        wb = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid Excel file: {exc}")

    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    wb.close()

    if not rows:
        return {"imported": 0, "skipped": 0, "errors": ["Empty workbook"]}

    # --- Detect header row ---
    # Build col_idx by matching each header cell
    first_row = rows[0]
    col_idx: dict[str, int] = {}
    for col_num, cell in enumerate(first_row):
        if cell is None:
            continue
        field = _match_header(str(cell))
        if field and field not in col_idx:
            col_idx[field] = col_num

    # If we found at least cccd or full_name in row 0 → it's a header row
    has_header = "cccd" in col_idx or "full_name" in col_idx
    if has_header:
        data_rows = rows[1:]
        start_row = 2
    else:
        # Positional fallback: assume columns in order
        POSITIONAL_ORDER = [
            "cccd", "full_name", "birth_date", "faculty",
            "graduation_year", "class_name", "target_group",
            "attempt_number", "room_name", "student_id",
        ]
        col_idx = {name: idx for idx, name in enumerate(POSITIONAL_ORDER)}
        data_rows = rows
        start_row = 1

    col_idx.setdefault("cccd", 0)
    col_idx.setdefault("full_name", 1)

    # Fetch existing candidates keyed by CCCD for upsert
    existing_res = await db.execute(select(Candidate))
    existing_by_cccd = {c.cccd: c for c in existing_res.scalars().all()}
    existing_rooms_res = await db.execute(select(ExamRoom.name))
    known_rooms = set(existing_rooms_res.scalars().all())

    imported = 0
    updated = 0
    skipped = 0
    errors: list[str] = []

    def _cell(row: tuple, key: str) -> str:
        idx = col_idx.get(key)
        if idx is None or idx >= len(row) or row[idx] is None:
            return ""
        val = str(row[idx]).strip()
        # NFKC normalize cell value as well
        return unicodedata.normalize("NFKC", val)

    def _int_cell(row: tuple, key: str, default: int | None = None) -> int | None:
        raw = _cell(row, key)
        if not raw:
            return default
        try:
            return int(float(raw))
        except (ValueError, OverflowError):
            return default

    for row_num, row in enumerate(data_rows, start=start_row):
        cccd = _cell(row, "cccd")
        full_name = _cell(row, "full_name")

        # Skip completely empty rows
        if not any(cell is not None and str(cell).strip() for cell in row):
            continue
        if not cccd and not full_name:
            continue

        if not cccd:
            errors.append(f"Dòng {row_num}: thiếu CCCD")
            continue
        if not full_name:
            errors.append(f"Dòng {row_num}: thiếu họ tên")
            continue

        room_name = _cell(row, "room_name") or None

        # Auto-create ExamRoom if new
        if room_name and room_name not in known_rooms:
            known_rooms.add(room_name)
            db.add(ExamRoom(id=uuid.uuid4(), name=room_name, capacity=30))

        existing_cand = existing_by_cccd.get(cccd)
        if existing_cand:
            existing_cand.full_name = full_name
            existing_cand.student_id = _cell(row, "student_id") or existing_cand.student_id
            existing_cand.class_name = _cell(row, "class_name") or existing_cand.class_name
            existing_cand.faculty = _cell(row, "faculty") or existing_cand.faculty
            existing_cand.birth_date = _cell(row, "birth_date") or existing_cand.birth_date
            grad_yr = _int_cell(row, "graduation_year")
            if grad_yr is not None:
                existing_cand.graduation_year = grad_yr
            existing_cand.target_group = _cell(row, "target_group") or existing_cand.target_group
            attempt_num = _int_cell(row, "attempt_number")
            if attempt_num is not None:
                existing_cand.attempt_number = attempt_num
            if room_name:
                existing_cand.room_name = room_name
            updated += 1
            continue

        new_cand = Candidate(
            id=uuid.uuid4(),
            cccd=cccd,
            full_name=full_name,
            student_id=_cell(row, "student_id") or None,
            class_name=_cell(row, "class_name") or None,
            faculty=_cell(row, "faculty") or None,
            birth_date=_cell(row, "birth_date") or None,
            graduation_year=_int_cell(row, "graduation_year"),
            target_group=_cell(row, "target_group") or None,
            attempt_number=_int_cell(row, "attempt_number", default=1) or 1,
            room_name=room_name,
        )
        existing_by_cccd[cccd] = new_cand
        db.add(new_cand)
        imported += 1

    await db.commit()
    return {"imported": imported, "updated": updated, "skipped": skipped, "errors": errors}
