"""CLI khôi phục 2FA khi mất thiết bị và recovery code.

Cách dùng trong container:
    docker exec -it vexam-backend-1 python3 -m app.reset_2fa <username>
"""
from __future__ import annotations

import asyncio
import sys

from sqlalchemy import delete, select

from app.core.mfa import write_audit_log
from app.core.redis import get_redis
from app.database import AsyncSessionLocal
from app.models import Admin, UserRecoveryCode


async def main() -> int:
    if len(sys.argv) != 2:
        print("Cách dùng: python3 -m app.reset_2fa <username>")
        return 1

    username = sys.argv[1]
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Admin).where(Admin.username == username))
        admin = result.scalar_one_or_none()
        if not admin:
            print(f"Không tìm thấy tài khoản: {username}")
            return 1

        admin.totp_secret_enc = None
        admin.totp_enabled = False
        admin.totp_confirmed_at = None
        admin.totp_last_step = None
        admin.token_version = (admin.token_version or 0) + 1
        await db.execute(delete(UserRecoveryCode).where(UserRecoveryCode.user_id == admin.id))
        await write_audit_log(db, "2fa_reset_cli", user_id=admin.id, username=admin.username)
        await db.commit()
        try:
            r = await get_redis()
            await r.delete(f"tv_cache:{admin.id}")
        except Exception:
            pass
        print(f"Đã xoá 2FA cho '{username}'. Tài khoản sẽ phải thiết lập lại 2FA ở lần đăng nhập tới.")
        return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
