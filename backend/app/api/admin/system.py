import os
import time
from collections import deque
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_db, get_current_admin
from app.core.redis import get_redis

router = APIRouter()

START_TIME = time.time()
REQUEST_STATS = {"total": 0, "errors": 0}
ERROR_LOGS: deque[dict] = deque(maxlen=200)


def record_request() -> None:
    REQUEST_STATS["total"] += 1


def record_error(method: str, path: str, status_code: int, detail: str) -> None:
    REQUEST_STATS["errors"] += 1
    ERROR_LOGS.appendleft(
        {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "method": method,
            "path": path,
            "status_code": status_code,
            "detail": detail[:500],
        }
    )


def _read_linux_memory() -> dict:
    try:
        info = {}
        with open("/proc/meminfo", "r", encoding="utf-8") as f:
            for line in f:
                parts = line.split(":")
                if len(parts) == 2:
                    key = parts[0].strip()
                    val_kb = int(parts[1].strip().split()[0])
                    info[key] = val_kb
        total_mb = round(info.get("MemTotal", 0) / 1024, 1)
        avail_mb = round(info.get("MemAvailable", info.get("MemFree", 0)) / 1024, 1)
        used_mb = round(max(0.0, total_mb - avail_mb), 1)
        pct = round((used_mb / total_mb) * 100, 1) if total_mb > 0 else 0.0
        return {"total_mb": total_mb, "used_mb": used_mb, "percent": pct}
    except Exception:
        return {"total_mb": 0, "used_mb": 0, "percent": 0.0}


def _read_cpu_load() -> dict:
    try:
        load1, load5, load15 = os.getloadavg()
        cores = os.cpu_count() or 1
        return {
            "load_1m": round(load1, 2),
            "load_5m": round(load5, 2),
            "load_15m": round(load15, 2),
            "cores": cores,
        }
    except Exception:
        return {"load_1m": 0.0, "load_5m": 0.0, "load_15m": 0.0, "cores": os.cpu_count() or 1}


@router.get("/health")
async def get_system_health(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_admin),
):
    raw_role = current_user.get("role") if isinstance(current_user, dict) else getattr(current_user, "role", None)
    role_val = getattr(raw_role, "value", raw_role)
    if role_val not in ("super_admin", "admin"):
        raise HTTPException(status_code=403, detail="Chỉ quản trị viên mới có quyền xem thông số hệ thống")

    # Check PostgreSQL
    db_status = "ok"
    db_latency_ms = 0.0
    db_error = None
    try:
        t0 = time.perf_counter()
        await db.execute(text("SELECT 1"))
        db_latency_ms = round((time.perf_counter() - t0) * 1000, 2)
    except Exception as e:
        db_status = "error"
        db_error = str(e)

    # Check Redis
    redis_status = "ok"
    redis_latency_ms = 0.0
    redis_memory = "-"
    redis_clients = 0
    redis_error = None
    try:
        r = await get_redis()
        t0 = time.perf_counter()
        await r.ping()
        redis_latency_ms = round((time.perf_counter() - t0) * 1000, 2)
        try:
            info = await r.info(section="memory")
            clients_info = await r.info(section="clients")
            redis_memory = info.get("used_memory_human", "-")
            redis_clients = clients_info.get("connected_clients", 0)
        except Exception:
            pass
    except Exception as e:
        redis_status = "error"
        redis_error = str(e)

    return {
        "uptime_seconds": int(time.time() - START_TIME),
        "requests": dict(REQUEST_STATS),
        "postgres": {
            "status": db_status,
            "latency_ms": db_latency_ms,
            "error": db_error,
        },
        "redis": {
            "status": redis_status,
            "latency_ms": redis_latency_ms,
            "used_memory": redis_memory,
            "connected_clients": redis_clients,
            "error": redis_error,
        },
        "server": {
            "memory": _read_linux_memory(),
            "cpu": _read_cpu_load(),
        },
        "errors": list(ERROR_LOGS),
    }


@router.post("/errors/clear")
async def clear_error_logs(current_user=Depends(get_current_admin)):
    raw_role = current_user.get("role") if isinstance(current_user, dict) else getattr(current_user, "role", None)
    role_val = getattr(raw_role, "value", raw_role)
    if role_val not in ("super_admin", "admin"):
        raise HTTPException(status_code=403, detail="Chỉ quản trị viên mới có quyền xóa log")
    ERROR_LOGS.clear()
    REQUEST_STATS["errors"] = 0
    return {"ok": True}


@router.get("/dashboard")
async def get_dashboard_summary(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_admin),
):
    """Combined dashboard summary endpoint to avoid 4 parallel frontend requests."""
    from sqlalchemy import func, select
    from app.models import Candidate, Exam, ExamSession
    from app.models.enums import ExamStatus, SessionStatus

    total_exams = (await db.execute(select(func.count(Exam.id)).where(Exam.status != ExamStatus.closed))).scalar() or 0
    active_exams = (await db.execute(select(func.count(Exam.id)).where(Exam.status == ExamStatus.active))).scalar() or 0
    closed_exams = (await db.execute(select(func.count(Exam.id)).where(Exam.status == ExamStatus.closed))).scalar() or 0
    total_candidates = (await db.execute(select(func.count(Candidate.id)))).scalar() or 0
    active_sessions = (await db.execute(select(func.count(ExamSession.id)).where(ExamSession.status == SessionStatus.active))).scalar() or 0
    recent_res = await db.execute(
        select(Exam).where(Exam.status != ExamStatus.closed).order_by(Exam.created_at.desc()).limit(5)
    )
    recent_exams = [
        {"id": str(e.id), "name": e.name, "description": e.description, "status": e.status.value}
        for e in recent_res.scalars().all()
    ]
    return {
        "stats": {
            "currentExams": total_exams,
            "activeExams": active_exams,
            "closedExams": closed_exams,
            "candidates": total_candidates,
            "activeSessions": active_sessions,
        },
        "recentExams": recent_exams,
    }


@router.get("/audit-logs")
async def get_audit_logs(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_admin),
):
    raw_role = current_user.get("role") if isinstance(current_user, dict) else getattr(current_user, "role", None)
    role_val = getattr(raw_role, "value", raw_role)
    if role_val not in ("super_admin", "admin"):
        raise HTTPException(status_code=403, detail="Chỉ quản trị viên mới có quyền xem Audit Log")

    from sqlalchemy import select
    from app.models.audit import AuditLog

    res = await db.execute(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(50))
    rows = res.scalars().all()
    return [
        {
            "id": str(r.id),
            "created_at": r.created_at.isoformat(),
            "username": r.username,
            "action": r.action,
            "ip_address": r.ip_address,
            "user_agent": r.user_agent,
            "detail": r.detail,
        }
        for r in rows
    ]
