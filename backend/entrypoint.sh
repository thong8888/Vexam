#!/bin/sh
set -e

echo "[vExam] Waiting for database..."
until python -c "
import asyncio, asyncpg, os, sys
async def check():
    url = os.environ['DATABASE_URL'].replace('postgresql+asyncpg://', 'postgresql://')
    try:
        conn = await asyncpg.connect(url)
        await conn.close()
        return True
    except Exception as e:
        print(f'DB not ready: {e}', file=sys.stderr)
        return False
sys.exit(0 if asyncio.run(check()) else 1)
"; do
    sleep 2
done

echo "[vExam] Running Alembic migrations..."
alembic upgrade head

echo "[vExam] Starting application..."
exec "$@"
