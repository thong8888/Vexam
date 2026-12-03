"""CLI đặt lại mật khẩu tài khoản quản trị/giám thị.

Cách dùng trong container:
    docker exec -it vexam-backend-1 python3 -m app.reset_password <username> <new_password>
"""
from __future__ import annotations

import asyncio
import sys

from sqlalchemy import select

from app.core.security import get_password_hash
from app.database import AsyncSessionLocal
from app.models import User


async def main() -> int:
    if len(sys.argv) != 3:
        print("Cách dùng: python3 -m app.reset_password <username> <new_password>")
        return 1

    username, new_password = sys.argv[1], sys.argv[2]
    if len(new_password) < 8:
        print("Lỗi: Mật khẩu mới phải có ít nhất 8 ký tự.")
        return 1

    async with AsyncSessionLocal() as db:
        result = await db.execute(select(User).where(User.username == username))
        user = result.scalar_one_or_none()
        if not user:
            print(f"Không tìm thấy tài khoản: {username}")
            return 1

        user.hashed_password = get_password_hash(new_password)
        await db.commit()
        print(f"Đã đặt lại mật khẩu cho '{username}' (role={user.role}).")
        return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
