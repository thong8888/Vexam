from __future__ import annotations

from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.security import decode_token
from app.database import AsyncSessionLocal
from sqlalchemy.ext.asyncio import AsyncSession


bearer_scheme = HTTPBearer(auto_error=True)


async def get_db():
    async with AsyncSessionLocal() as session:
        yield session


def _extract_payload(credentials: HTTPAuthorizationCredentials) -> dict:
    try:
        return decode_token(credentials.credentials)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token expired")
    except jwt.PyJWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")


async def get_current_admin(
    credentials: Annotated[HTTPAuthorizationCredentials, Depends(bearer_scheme)],
) -> dict:
    payload = _extract_payload(credentials)
    if payload.get("type") != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    scope = payload.get("scope")
    if scope in ("mfa_pending", "mfa_enroll"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="MFA verification required")

    sub = payload.get("sub")
    tv = payload.get("tv")
    if sub is not None and tv is not None:
        from sqlalchemy import select
        from app.models import Admin
        from app.core.redis import get_redis
        import uuid

        cached_tv = None
        try:
            r = await get_redis()
            raw = await r.get(f"tv_cache:{sub}")
            if raw is not None:
                cached_tv = int(raw.decode() if isinstance(raw, bytes) else raw)
        except Exception:
            pass

        if cached_tv is None:
            async with AsyncSessionLocal() as session:
                res = await session.execute(select(Admin.token_version).where(Admin.id == uuid.UUID(sub)))
                row = res.scalar_one_or_none()
                if row is None:
                    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
                cached_tv = int(row)
                try:
                    r = await get_redis()
                    await r.setex(f"tv_cache:{sub}", 10, str(cached_tv))
                except Exception:
                    pass

        if int(tv) != cached_tv:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Phiên đăng nhập đã hết hiệu lực")
    return payload


async def get_current_candidate(
    credentials: Annotated[HTTPAuthorizationCredentials, Depends(bearer_scheme)],
) -> dict:
    payload = _extract_payload(credentials)
    if payload.get("type") != "candidate":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Candidate access required")
    jti = payload.get("jti")
    sub = payload.get("sub")
    if jti and sub:
        from app.core.redis import get_redis

        r = await get_redis()
        active_jti = await r.get(f"active_jti:{sub}")
        if isinstance(active_jti, bytes):
            active_jti = active_jti.decode()
        if active_jti and active_jti != jti:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Phiên thi đã được đăng nhập trên thiết bị khác",
            )
    return payload


def require_role(*roles: str):
    async def _checker(current: Annotated[dict, Depends(get_current_admin)]) -> dict:
        if current.get("role") not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Bạn không có quyền thực hiện thao tác này")
        return current
    return _checker
