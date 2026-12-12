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
