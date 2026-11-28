from __future__ import annotations

import asyncio
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import get_settings
from app.database import AsyncSessionLocal
from app.bootstrap import bootstrap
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
