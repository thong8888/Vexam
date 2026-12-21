from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin, get_db
from app.core.config import get_settings
from app.core.mfa import (
    DUMMY_BCRYPT_HASH,
    build_otpauth_uri,
    decrypt_totp_secret,
    encrypt_totp_secret,
    generate_recovery_codes,
    generate_totp_secret,
    hash_recovery_code,
    validate_new_password,
    verify_recovery_code,
    verify_totp_code,
    write_audit_log,
)
from app.core.redis import get_redis
from app.core.security import create_access_token, decode_token, hash_password, verify_password
from app.models import Admin, ExamRoom, UserRecoveryCode
from app.models.enums import UserRole
from app.schemas import LoginRequest

router = APIRouter(prefix="/api/admin/auth", tags=["admin-auth"])
optional_bearer = HTTPBearer(auto_error=False)
settings = get_settings()

MAX_FAILED_ATTEMPTS = 5
LOCKOUT_MINUTES = 15


class MfaVerifyRequest(BaseModel):
    mfa_token: str
    code: str


class EnrollStartRequest(BaseModel):
    current_password: str | None = None
    code: str | None = None


class EnrollConfirmRequest(BaseModel):
    code: str


class DisableMfaRequest(BaseModel):
    current_password: str
    code: str


class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str
    code: str | None = None


def _is_mfa_required_role(role: UserRole) -> bool:
    return role.value in settings.mfa_required_roles_list


def _issue_full_token(admin: Admin, amr: list[str]) -> str:
    return create_access_token(
        {
            "sub": str(admin.id),
            "role": admin.role.value,
            "type": "admin",
            "tv": admin.token_version,
            "amr": amr,
        }
    )


async def _invalidate_tv_cache(admin_id: uuid.UUID) -> None:
    try:
        r = await get_redis()
        await r.delete(f"tv_cache:{admin_id}")
    except Exception:
        pass


async def _verify_code_for_admin(
    db: AsyncSession, admin: Admin, code: str, request: Request | None = None
) -> tuple[bool, bool]:
    """Return (ok, used_recovery_code). Updates totp_last_step or recovery code used_at."""
    if not admin.totp_secret_enc:
        return False, False
    secret = decrypt_totp_secret(admin.totp_secret_enc)
    ok_totp, step = verify_totp_code(secret, code, last_step=admin.totp_last_step)
    if ok_totp and step is not None:
        admin.totp_last_step = step
        return True, False

    res = await db.execute(
        select(UserRecoveryCode).where(
            UserRecoveryCode.user_id == admin.id,
            UserRecoveryCode.used_at.is_(None),
        )
    )
    for rc in res.scalars().all():
        if verify_recovery_code(code, rc.code_hash):
            rc.used_at = datetime.now(timezone.utc)
            await write_audit_log(db, "recovery_code_used", user_id=admin.id, username=admin.username, request=request)
            return True, True
    return False, False


async def _record_failure(db: AsyncSession, admin: Admin, request: Request | None, action: str) -> None:
    now = datetime.now(timezone.utc)
    admin.failed_login_count = (admin.failed_login_count or 0) + 1
    if admin.failed_login_count >= MAX_FAILED_ATTEMPTS:
        admin.locked_until = now + timedelta(minutes=LOCKOUT_MINUTES)
        await write_audit_log(db, "account_locked", user_id=admin.id, username=admin.username, request=request)
    else:
        await write_audit_log(db, action, user_id=admin.id, username=admin.username, request=request)
    await db.commit()


async def _get_admin_from_mfa_or_access(
    credentials: HTTPAuthorizationCredentials | None,
    db: AsyncSession,
    allowed_scopes: tuple[str | None, ...],
) -> tuple[Admin, dict]:
    if not credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Thiếu token xác thực")
    try:
        payload = decode_token(credentials.credentials)
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token không hợp lệ hoặc đã hết hạn")

    if payload.get("type") != "admin" or payload.get("scope") not in allowed_scopes:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Token không có quyền thực hiện thao tác này")

    admin_id = uuid.UUID(payload["sub"])
    res = await db.execute(select(Admin).where(Admin.id == admin_id, Admin.is_active == True))
    admin = res.scalar_one_or_none()
    if not admin:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Tài khoản không tồn tại")
    return admin, payload


@router.post("/login")
async def login(
    body: LoginRequest,
    request: Request,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    response.headers["Cache-Control"] = "no-store"
    result = await db.execute(select(Admin).where(Admin.username == body.username, Admin.is_active == True))
    admin = result.scalar_one_or_none()
    if not admin:
        # Constant-time dummy bcrypt check
        verify_password(body.password or "dummy_password", DUMMY_BCRYPT_HASH)
        await write_audit_log(db, "login_failed", username=body.username, request=request, detail="unknown_user")
        await db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sai tài khoản hoặc mật khẩu")

    now = datetime.now(timezone.utc)
    if admin.locked_until and admin.locked_until > now:
        await write_audit_log(db, "login_failed", user_id=admin.id, username=admin.username, request=request, detail="locked")
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Tài khoản tạm thời bị khóa do nhập sai nhiều lần. Vui lòng thử lại sau 15 phút.",
        )

    authenticated = False
    if body.password and verify_password(body.password, admin.hashed_password):
        authenticated = True
    elif admin.role == UserRole.room_proctor:
        candidate_pin = body.pin or body.password
        if candidate_pin:
            room_res = await db.execute(
                select(ExamRoom).where(ExamRoom.proctor_id == admin.id, ExamRoom.pin_code == candidate_pin)
            )
            if room_res.scalar_one_or_none() is not None:
                authenticated = True

    if not authenticated:
        await _record_failure(db, admin, request, "login_failed")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sai tài khoản hoặc mật khẩu")

    admin.failed_login_count = 0
    admin.locked_until = None

    needs_mfa = _is_mfa_required_role(admin.role) or admin.totp_enabled
    if needs_mfa:
        jti = str(uuid.uuid4())
        if admin.totp_enabled:
            mfa_token = create_access_token(
                {"sub": str(admin.id), "type": "admin", "scope": "mfa_pending", "jti": jti},
                expires_delta=timedelta(minutes=5),
            )
            try:
                r = await get_redis()
                await r.setex(f"mfa_pending:{jti}", 300, "0")
            except Exception:
                pass
            await write_audit_log(db, "mfa_required", user_id=admin.id, username=admin.username, request=request)
            await db.commit()
            return {
                "mfa_required": True,
                "enroll_required": False,
                "mfa_token": mfa_token,
                "role": admin.role.value,
                "username": admin.username,
                "must_change_password": admin.must_change_password,
            }
        else:
            enroll_token = create_access_token(
                {"sub": str(admin.id), "type": "admin", "scope": "mfa_enroll", "jti": jti},
                expires_delta=timedelta(minutes=10),
            )
            await write_audit_log(db, "mfa_required", user_id=admin.id, username=admin.username, request=request, detail="enroll_needed")
            await db.commit()
            return {
                "mfa_required": False,
                "enroll_required": True,
                "enroll_token": enroll_token,
                "role": admin.role.value,
                "username": admin.username,
                "must_change_password": admin.must_change_password,
            }

    token = _issue_full_token(admin, ["pwd"])
    await write_audit_log(db, "login_success", user_id=admin.id, username=admin.username, request=request)
    await db.commit()
    return {
        "access_token": token,
        "token_type": "bearer",
        "role": admin.role.value,
        "username": admin.username,
        "must_change_password": admin.must_change_password,
    }


@router.post("/2fa/verify")
async def verify_2fa(
    body: MfaVerifyRequest,
    request: Request,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
):
    response.headers["Cache-Control"] = "no-store"
    try:
        payload = decode_token(body.mfa_token)
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Phiên xác thực 2FA đã hết hạn")

    if payload.get("type") != "admin" or payload.get("scope") != "mfa_pending":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Token không hợp lệ")

    jti = payload.get("jti", "")
    r = None
    try:
        r = await get_redis()
        attempts_raw = await r.get(f"mfa_pending:{jti}")
        if attempts_raw is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Phiên xác thực 2FA đã được sử dụng hoặc hết hạn")
        attempts = int(attempts_raw.decode() if isinstance(attempts_raw, bytes) else attempts_raw)
        if attempts >= MAX_FAILED_ATTEMPTS:
            await r.delete(f"mfa_pending:{jti}")
            raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Quá số lần thử mã cho phép")
    except HTTPException:
        raise
    except Exception:
        pass

    admin_id = uuid.UUID(payload["sub"])
    res = await db.execute(select(Admin).where(Admin.id == admin_id, Admin.is_active == True))
    admin = res.scalar_one_or_none()
    if not admin:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Tài khoản không tồn tại")

    now = datetime.now(timezone.utc)
    if admin.locked_until and admin.locked_until > now:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Tài khoản đang bị khóa tạm thời")

    ok, _ = await _verify_code_for_admin(db, admin, body.code, request=request)
    if not ok:
        if r and jti:
            try:
                new_cnt = await r.incr(f"mfa_pending:{jti}")
                if new_cnt >= MAX_FAILED_ATTEMPTS:
                    await r.delete(f"mfa_pending:{jti}")
            except Exception:
                pass
        await _record_failure(db, admin, request, "mfa_failed")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Mã xác thực 2FA không đúng")

    if r and jti:
        try:
            await r.delete(f"mfa_pending:{jti}")
        except Exception:
            pass

    admin.failed_login_count = 0
    admin.locked_until = None
    token = _issue_full_token(admin, ["pwd", "otp"])
    await write_audit_log(db, "mfa_success", user_id=admin.id, username=admin.username, request=request)
    await db.commit()
    return {
        "access_token": token,
        "token_type": "bearer",
        "role": admin.role.value,
        "username": admin.username,
        "must_change_password": admin.must_change_password,
    }


@router.post("/2fa/enroll/start")
async def enroll_start(
    body: EnrollStartRequest,
    request: Request,
    response: Response,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(optional_bearer)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    response.headers["Cache-Control"] = "no-store"
    admin, payload = await _get_admin_from_mfa_or_access(credentials, db, ("mfa_enroll", None))

    if payload.get("scope") is None:
        if not body.current_password or not verify_password(body.current_password, admin.hashed_password):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Mật khẩu hiện tại không đúng")

    if admin.totp_enabled:
        if not body.current_password or not verify_password(body.current_password, admin.hashed_password):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Cần nhập mật khẩu hiện tại để thiết lập lại 2FA")
        ok, _ = await _verify_code_for_admin(db, admin, body.code or "", request=request)
        if not ok:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Mã 2FA hiện tại không đúng")

    secret = generate_totp_secret()
    admin.totp_secret_enc = encrypt_totp_secret(secret)
    await write_audit_log(db, "mfa_enroll_started", user_id=admin.id, username=admin.username, request=request)
    await db.commit()
    return {
        "secret": secret,
        "otpauth_uri": build_otpauth_uri(secret, admin.username),
    }


@router.post("/2fa/enroll/confirm")
async def enroll_confirm(
    body: EnrollConfirmRequest,
    request: Request,
    response: Response,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(optional_bearer)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    response.headers["Cache-Control"] = "no-store"
    admin, payload = await _get_admin_from_mfa_or_access(credentials, db, ("mfa_enroll", None))

    if not admin.totp_secret_enc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Chưa khởi tạo thiết lập 2FA")

    secret = decrypt_totp_secret(admin.totp_secret_enc)
    ok, step = verify_totp_code(secret, body.code, last_step=admin.totp_last_step)
    if not ok or step is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mã xác nhận 6 số không đúng")

    admin.totp_enabled = True
    admin.totp_confirmed_at = datetime.now(timezone.utc)
    admin.totp_last_step = step

    await db.execute(delete(UserRecoveryCode).where(UserRecoveryCode.user_id == admin.id))
    plain_codes = generate_recovery_codes(10)
    for c in plain_codes:
        db.add(UserRecoveryCode(user_id=admin.id, code_hash=hash_recovery_code(c)))

    await write_audit_log(db, "mfa_enabled", user_id=admin.id, username=admin.username, request=request)
    await db.commit()

    res_data: dict = {"ok": True, "recovery_codes": plain_codes}
    if payload.get("scope") == "mfa_enroll":
        res_data["access_token"] = _issue_full_token(admin, ["pwd", "otp"])
        res_data["role"] = admin.role.value
        res_data["username"] = admin.username
        res_data["must_change_password"] = admin.must_change_password
    return res_data


@router.post("/2fa/disable")
async def disable_2fa(
    body: DisableMfaRequest,
    request: Request,
    current: Annotated[dict, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    admin_id = uuid.UUID(current["sub"])
    res = await db.execute(select(Admin).where(Admin.id == admin_id))
    admin = res.scalar_one_or_none()
    if not admin:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài khoản")

    if _is_mfa_required_role(admin.role):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Vai trò này bắt buộc bật 2FA, không thể tắt")

    if not verify_password(body.current_password, admin.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Mật khẩu hiện tại không đúng")

    ok, _ = await _verify_code_for_admin(db, admin, body.code, request=request)
    if not ok:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Mã 2FA không đúng")

    admin.totp_enabled = False
    admin.totp_secret_enc = None
    admin.totp_confirmed_at = None
    admin.totp_last_step = None
    await db.execute(delete(UserRecoveryCode).where(UserRecoveryCode.user_id == admin.id))
    await write_audit_log(db, "mfa_disabled", user_id=admin.id, username=admin.username, request=request)
    await db.commit()
    return {"ok": True}


@router.post("/2fa/recovery-codes/regenerate")
async def regenerate_recovery_codes(
    body: DisableMfaRequest,
    request: Request,
    response: Response,
    current: Annotated[dict, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    response.headers["Cache-Control"] = "no-store"
    admin_id = uuid.UUID(current["sub"])
    res = await db.execute(select(Admin).where(Admin.id == admin_id))
    admin = res.scalar_one_or_none()
    if not admin or not admin.totp_enabled:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Tài khoản chưa bật 2FA")

    if not verify_password(body.current_password, admin.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Mật khẩu hiện tại không đúng")

    ok, _ = await _verify_code_for_admin(db, admin, body.code, request=request)
    if not ok:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Mã 2FA không đúng")

    await db.execute(delete(UserRecoveryCode).where(UserRecoveryCode.user_id == admin.id))
    plain_codes = generate_recovery_codes(10)
    for c in plain_codes:
        db.add(UserRecoveryCode(user_id=admin.id, code_hash=hash_recovery_code(c)))

    await write_audit_log(db, "recovery_codes_regenerated", user_id=admin.id, username=admin.username, request=request)
    await db.commit()
    return {"recovery_codes": plain_codes}


@router.post("/password/change")
async def change_password_v2(
    body: PasswordChangeRequest,
    request: Request,
    response: Response,
    current: Annotated[dict, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    response.headers["Cache-Control"] = "no-store"
    admin_id = uuid.UUID(current["sub"])
    res = await db.execute(select(Admin).where(Admin.id == admin_id))
    admin = res.scalar_one_or_none()
    if not admin or not verify_password(body.current_password, admin.hashed_password):
        await write_audit_log(db, "password_change_failed", user_id=admin_id, username=admin.username if admin else "", request=request, detail="wrong_current_password")
        await db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Mật khẩu hiện tại không đúng")

    if admin.totp_enabled:
        amr = current.get("amr") or []
        if "otp" not in amr:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Phiên đăng nhập chưa xác thực 2FA")
        ok, _ = await _verify_code_for_admin(db, admin, body.code or "", request=request)
        if not ok:
            await write_audit_log(db, "password_change_failed", user_id=admin.id, username=admin.username, request=request, detail="invalid_2fa_code")
            await db.commit()
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Mã 2FA hoặc mã khôi phục không đúng")

    policy_err = validate_new_password(body.new_password, admin.username, admin.hashed_password)
    if policy_err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=policy_err)

    admin.hashed_password = hash_password(body.new_password)
    admin.password_changed_at = datetime.now(timezone.utc)
    admin.must_change_password = False
    admin.token_version = (admin.token_version or 0) + 1
    await write_audit_log(db, "password_changed", user_id=admin.id, username=admin.username, request=request)
    await db.commit()
    await _invalidate_tv_cache(admin.id)

    new_token = _issue_full_token(admin, ["pwd", "otp"] if admin.totp_enabled else ["pwd"])
    return {"ok": True, "access_token": new_token}


@router.get("/me")
async def me(
    current: Annotated[dict, Depends(get_current_admin)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(select(Admin).where(Admin.id == uuid.UUID(current["sub"])))
    admin = result.scalar_one_or_none()
    if not admin:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Admin not found")
    return {
        "id": str(admin.id),
        "username": admin.username,
        "full_name": admin.full_name,
        "role": admin.role.value,
        "is_active": admin.is_active,
        "totp_enabled": admin.totp_enabled,
        "mfa_required": _is_mfa_required_role(admin.role),
        "must_change_password": admin.must_change_password,
        "password_changed_at": admin.password_changed_at,
    }


@router.post("/logout", status_code=204, response_model=None)
async def logout(current: Annotated[dict, Depends(get_current_admin)]):
    pass
