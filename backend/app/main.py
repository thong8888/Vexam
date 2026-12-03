from __future__ import annotations

import asyncio
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.core.config import get_settings
from app.core.redis import get_redis
from app.database import AsyncSessionLocal
from app.bootstrap import bootstrap
from app.services.license_service import is_license_active
from app.websocket.manager import manager
from app.websocket.routes import router as ws_router
from app.api.admin import auth as admin_auth
from app.api.admin import accounts as admin_accounts
from app.api.admin import candidates as admin_candidates
from app.api.admin import exams as admin_exams
from app.api.admin import rooms as admin_rooms
from app.api.admin import monitor as admin_monitor
from app.api.admin import license as admin_license
from app.api.exam import auth as exam_auth
from app.api.exam import session as exam_session

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Seed database
    async with AsyncSessionLocal() as db:
        await bootstrap(db)

    # Start Redis subscriber background task
    task = asyncio.create_task(manager.redis_subscriber_loop())
    yield
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass


app = FastAPI(
    title="vExam API",
    version="1.0.0",
    description="Hệ thống quản lý phòng thi vExam",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    """Redis-backed rate limiter to protect against DoS and brute-force attacks."""
    path = request.url.path
    if path == "/health" or path.startswith("/api/uploads") or path.startswith("/ws"):
        return await call_next(request)


@app.middleware("http")
async def license_middleware(request: Request, call_next):
    """Block exam & admin operations once the 30-day trial or license expires."""
    path = request.url.path
    allow_prefixes = (
        "/health",
        "/api/health",
        "/docs",
        "/openapi.json",
        "/api/admin/auth",
        "/api/admin/license",
    )
    if path.startswith(allow_prefixes):
        return await call_next(request)

    async with AsyncSessionLocal() as db:
        active = await is_license_active(db)

    if not active:
        return JSONResponse(
            status_code=402,
            content={
                "detail": "Hệ thống đã hết hạn dùng thử 30 ngày hoặc giấy phép hết hạn. Vui lòng nhập License Key để tiếp tục."
            },
        )

    return await call_next(request)

    client_ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (
        request.client.host if request.client else "unknown"
    )
    is_login = path.endswith("/auth/login")
    limit = 15 if is_login else 120
    bucket = "login" if is_login else "api"
    key = f"rl:{bucket}:{client_ip}"

    try:
        r = await get_redis()
        count = await r.incr(key)
        if count == 1:
            await r.expire(key, 60)
        if count > limit:
            return JSONResponse(
                status_code=429,
                content={"detail": "Quá nhiều yêu cầu, vui lòng thử lại sau ít phút."},
                headers={"Retry-After": "60"},
            )
    except Exception:
        # Fail-open if Redis is temporarily unavailable
        pass

    return await call_next(request)


@app.middleware("http")
async def license_middleware(request: Request, call_next):
    """Block exam & admin operations once the 30-day trial or license expires."""
    path = request.url.path
    allow_prefixes = (
        "/health",
        "/api/health",
        "/docs",
        "/openapi.json",
        "/api/admin/auth",
        "/api/admin/license",
    )
    if path.startswith(allow_prefixes):
        return await call_next(request)

    async with AsyncSessionLocal() as db:
        active = await is_license_active(db)

    if not active:
        return JSONResponse(
            status_code=402,
            content={
                "detail": "Hệ thống đã hết hạn dùng thử 30 ngày hoặc giấy phép hết hạn. Vui lòng nhập License Key để tiếp tục."
            },
        )

    return await call_next(request)

# Routers
app.include_router(admin_auth.router)
app.include_router(admin_accounts.router)
app.include_router(admin_candidates.router)
app.include_router(admin_exams.router)
app.include_router(admin_rooms.router)
app.include_router(admin_monitor.router)
app.include_router(admin_license.router)
app.include_router(exam_auth.router)
app.include_router(exam_session.router)
app.include_router(ws_router)

os.makedirs("/app/uploads/questions", exist_ok=True)
app.mount("/api/uploads", StaticFiles(directory="/app/uploads"), name="uploads")


@app.get("/health")
async def health():
    return {"status": "ok", "app": "vExam"}


@app.get("/api/health")
async def api_health():
    """Deep health check verifying PostgreSQL and Redis connectivity."""
    from sqlalchemy import text

    db_ok = False
    redis_ok = False
    try:
        async with AsyncSessionLocal() as db:
            await db.execute(text("SELECT 1"))
            db_ok = True
    except Exception:
        pass

    try:
        r = await get_redis()
        redis_ok = bool(await r.ping())
    except Exception:
        pass

    status_code = 200 if (db_ok and redis_ok) else 503
    return JSONResponse(
        status_code=status_code,
        content={"status": "ok" if status_code == 200 else "degraded", "db": db_ok, "redis": redis_ok},
    )
