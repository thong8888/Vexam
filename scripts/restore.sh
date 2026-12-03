#!/usr/bin/env bash
# =============================================================================
# vExam — Restore Script
# Tác giả: Nguyễn Huy Thông
# Cách dùng:
#   ./scripts/restore.sh backups/db_20261203_080000.sql.gz
#   ./scripts/restore.sh backups/db_20261203_080000.sql.gz --force
# =============================================================================
set -euo pipefail

if [[ $# -lt 1 ]]; then
    echo "Cách dùng: $0 <file_backup.sql.gz> [--force]" >&2
    exit 1
fi

DUMP_FILE="$1"
FORCE="${2:-}"

if [[ ! -f "$DUMP_FILE" ]]; then
    echo "[ERROR] Không tìm thấy file: $DUMP_FILE" >&2
    exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"
cd "$ROOT_DIR"

if [[ -f ".env" ]]; then
    set -a; source .env; set +a
fi

PG_CONTAINER="${PG_CONTAINER:-vexam-postgres-1}"
BACKEND_CONTAINER="${BACKEND_CONTAINER:-vexam-backend-1}"
PG_USER="${POSTGRES_USER:-vexam}"
PG_DB="${POSTGRES_DB:-vexam}"

# Chặn khôi phục nếu đang có thí sinh làm bài (trừ khi có --force)
if [[ "$FORCE" != "--force" ]]; then
    ACTIVE_COUNT=$(docker exec "$PG_CONTAINER" psql -U "$PG_USER" -d "$PG_DB" -tAc \
        "SELECT COUNT(*) FROM exam_attempts WHERE status = 'in_progress';" 2>/dev/null || echo "0")
    if [[ "${ACTIVE_COUNT:-0}" -gt 0 ]]; then
        echo "[ERROR] Đang có ${ACTIVE_COUNT} thí sinh làm bài! Từ chối khôi phục. Dùng --force nếu chắc chắn." >&2
        exit 1
    fi
fi

echo "[INFO] Dừng backend..."
docker stop "$BACKEND_CONTAINER" >/dev/null

echo "[INFO] Khôi phục database $PG_DB từ $DUMP_FILE..."
docker exec "$PG_CONTAINER" psql -U "$PG_USER" -d postgres -c "DROP DATABASE IF EXISTS \"${PG_DB}\";"
docker exec "$PG_CONTAINER" psql -U "$PG_USER" -d postgres -c "CREATE DATABASE \"${PG_DB}\" OWNER \"${PG_USER}\";"
gunzip -c "$DUMP_FILE" | docker exec -i "$PG_CONTAINER" psql -U "$PG_USER" -d "$PG_DB" >/dev/null

echo "[INFO] Khởi động lại backend..."
docker start "$BACKEND_CONTAINER" >/dev/null

echo "[OK]   Khôi phục hoàn tất!"
