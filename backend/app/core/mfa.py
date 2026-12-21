from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import time
import uuid
from datetime import datetime, timezone

import pyotp
from cryptography.fernet import Fernet, InvalidToken
from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import hash_password, verify_password
from app.models.audit import AuditLog

WEAK_PASSWORDS = {
    "admin123",
    "admin@2026",
    "password",
    "password123",
    "12345678",
    "123456789",
    "1234567890",
    "qwerty123",
    "letmein123",
    "vexam123",
    "superadmin",
}

DUMMY_BCRYPT_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEe.6X7q0xP7zK0Y1y1r5d6p6n8z9y0x1u2"


def get_fernet() -> Fernet:
    key = get_settings().mfa_enc_key.strip()
    if not key:
        raise RuntimeError("MFA_ENC_KEY is missing. Refusing to start without MFA encryption key.")
    try:
        return Fernet(key.encode() if isinstance(key, str) else key)
    except Exception as exc:
        raise RuntimeError("MFA_ENC_KEY is invalid Fernet key.") from exc


def encrypt_totp_secret(secret: str) -> str:
    return get_fernet().encrypt(secret.encode("utf-8")).decode("utf-8")


def decrypt_totp_secret(token: str) -> str:
    try:
        return get_fernet().decrypt(token.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Invalid encrypted TOTP secret") from exc


def generate_totp_secret() -> str:
    # 32 base32 chars = 160 bits of entropy
    return pyotp.random_base32(length=32)


def build_otpauth_uri(secret: str, username: str) -> str:
    totp = pyotp.TOTP(secret, digits=6, interval=30, digest=hashlib.sha1)
    return totp.provisioning_uri(name=username, issuer_name="vExam")


def verify_totp_code(secret: str, code: str, last_step: int | None = None) -> tuple[bool, int | None]:
    """Verify 6-digit TOTP with +-1 step window and anti-replay."""
    cleaned = (code or "").strip().replace(" ", "")
    if not cleaned.isdigit() or len(cleaned) != 6:
        return False, None

    totp = pyotp.TOTP(secret, digits=6, interval=30, digest=hashlib.sha1)
    now = int(time.time())
    current_step = now // 30

    for offset in (-1, 0, 1):
        step = current_step + offset
        expected = totp.at(step * 30)
        if hmac.compare_digest(expected, cleaned):
            if last_step is not None and step <= last_step:
                return False, None
            return True, step
    return False, None


def generate_recovery_codes(count: int = 10) -> list[str]:
    """Generate `count` recovery codes, each 10 base32 chars (50 bits entropy), formatted XXXXX-XXXXX."""
    alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
    codes: list[str] = []
    for _ in range(count):
        raw = "".join(secrets.choice(alphabet) for _ in range(10))
        codes.append(f"{raw[:5]}-{raw[5:]}")
    return codes


def normalize_recovery_code(code: str) -> str:
    return (code or "").strip().upper().replace("-", "").replace(" ", "")


def hash_recovery_code(code: str) -> str:
    return hash_password(normalize_recovery_code(code))


def verify_recovery_code(code: str, code_hash: str) -> bool:
    norm = normalize_recovery_code(code)
    if len(norm) < 8:
        return False
    return verify_password(norm, code_hash)


def validate_new_password(new_password: str, username: str, current_hashed_password: str | None = None) -> str | None:
    """Return Vietnamese error message if invalid, else None."""
    if len(new_password) < 12 or len(new_password) > 64:
        return "Mật khẩu mới phải có độ dài từ 12 đến 64 ký tự."
    if len(new_password.encode("utf-8")) > 72:
        return "Mật khẩu mới vượt quá 72 byte."
    low = new_password.lower()
    uname = (username or "").strip().lower()
    if uname and (low == uname or uname in low):
        return "Mật khẩu mới không được trùng hoặc chứa tên đăng nhập."
    if low in WEAK_PASSWORDS:
        return "Mật khẩu mới quá yếu hoặc nằm trong danh sách mật khẩu mặc định."
    if current_hashed_password and verify_password(new_password, current_hashed_password):
        return "Mật khẩu mới không được trùng với mật khẩu hiện tại."
    return None


def extract_client_ip(request: Request | None) -> str:
    if not request:
        return "cli"
    x_real_ip = request.headers.get("x-real-ip", "").strip()
    xff = request.headers.get("x-forwarded-for", "")
    return (
        x_real_ip
        or (xff.split(",")[0].strip() if xff else "")
        or (request.client.host if request.client else "unknown")
    )


async def write_audit_log(
    db: AsyncSession,
    action: str,
    user_id: uuid.UUID | None = None,
    username: str = "",
    request: Request | None = None,
    detail: str = "",
) -> None:
    ip = extract_client_ip(request)
    ua = request.headers.get("user-agent", "")[:500] if request else "cli"
    db.add(
        AuditLog(
            user_id=user_id,
            username=username,
            action=action,
            ip_address=ip,
            user_agent=ua,
            detail=detail[:500],
        )
    )
    await db.flush()
