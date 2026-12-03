#!/usr/bin/env bash
# =============================================================================
# vExam — Safe Update Script
# Tác giả: Nguyễn Huy Thông
# Cách dùng:
#   ./scripts/update.sh
#   ./scripts/update.sh --force
# =============================================================================
set -euo pipefail

FORCE="${1:-}"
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

# 1. Từ chối cập nhật nếu đang có thí sinh làm bài (trừ khi --force)
if [[ "$FORCE" != "--force" ]]; then
    ACTIVE_COUNT=$(docker exec "$PG_CONTAINER" psql -U "$PG_USER" -d "$PG_DB" -tAc \
        "SELECT COUNT(*) FROM exam_attempts WHERE status = 'in_progress';" 2>/dev/null || echo "0")
    if [[ "${ACTIVE_COUNT:-0}" -gt 0 ]]; then
        echo "[ERROR] Đang có ${ACTIVE_COUNT} thí sinh làm bài! Từ chối cập nhật. Dùng --force nếu chắc chắn." >&2
        exit 1
    fi
fi

# 2. Sao lưu DB tự động trước khi cập nhật
echo "[INFO] Sao lưu database trước khi cập nhật..."
bash "${SCRIPT_DIR}/backup.sh"

# 3. Kéo code mới & build lại
echo "[INFO] Kéo mã nguồn mới..."
git pull --ff-only

echo "[INFO] Build và khởi động lại containers..."
docker compose up -d --build

# 4. Chạy migration
echo "[INFO] Chạy database migration..."
sleep 5
docker exec "$BACKEND_CONTAINER" python3 -m alembic upgrade head

echo "[OK]   Cập nhật hoàn tất!"
