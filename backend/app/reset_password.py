"""CLI đặt lại mật khẩu tài khoản quản trị/giám thị.

Cách dùng trong container:
    docker exec -it vexam-backend-1 python3 -m app.reset_password <username> <new_password>
"""
from __future__ import annotations

import asyncio
import sys

from sqlalchemy import select

from app.core.mfa import write_audit_log
from app.core.redis import get_redis
from app.core.security import hash_password
from app.database import AsyncSessionLocal
from app.models import Admin


async def main() -> int:
    if len(sys.argv) != 3:
        print("Cách dùng: python3 -m app.reset_password <username> <new_password>")
        return 1

    username, new_password = sys.argv[1], sys.argv[2]
    if len(new_password) < 8:
        print("Lỗi: Mật khẩu mới phải có ít nhất 8 ký tự.")
        return 1

    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Admin).where(Admin.username == username))
        admin = result.scalar_one_or_none()
        if not admin:
            print(f"Không tìm thấy tài khoản: {username}")
            return 1

        admin.hashed_password = hash_password(new_password)
        admin.must_change_password = True
        admin.token_version = (admin.token_version or 0) + 1
        admin.failed_login_count = 0
        admin.locked_until = None
        await write_audit_log(db, "password_reset_cli", user_id=admin.id, username=admin.username)
        await db.commit()
        try:
            r = await get_redis()
            await r.delete(f"tv_cache:{admin.id}")
        except Exception:
            pass
        print(f"Đã đặt lại mật khẩu cho '{username}' (role={admin.role.value}).")
        return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
