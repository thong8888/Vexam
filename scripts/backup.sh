#!/usr/bin/env bash
# =============================================================================
# vExam — Backup Script (PostgreSQL + Uploads)
# Tác giả: Nguyễn Huy Thông
# Cách dùng:
#   ./scripts/backup.sh
#   BACKUP_DIR=/mnt/usb/vexam-backups ./scripts/backup.sh
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"
cd "$ROOT_DIR"

if [[ -f ".env" ]]; then
    set -a; source .env; set +a
fi

BACKUP_DIR="${BACKUP_DIR:-${ROOT_DIR}/backups}"
PG_CONTAINER="${PG_CONTAINER:-vexam-postgres-1}"
PG_USER="${POSTGRES_USER:-vexam}"
PG_DB="${POSTGRES_DB:-vexam}"
KEEP_RECENT="${KEEP_RECENT:-48}"
MIN_FREE_GB="${MIN_FREE_GB:-2}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"

mkdir -p "$BACKUP_DIR"

# Kiểm tra dung lượng đĩa trống (ngừng nếu < MIN_FREE_GB)
FREE_KB=$(df -Pk "$BACKUP_DIR" | awk 'NR==2 {print $4}')
MIN_FREE_KB=$((MIN_FREE_GB * 1024 * 1024))
if [[ "$FREE_KB" -lt "$MIN_FREE_KB" ]]; then
    echo "[ERROR] Ổ đĩa tại $BACKUP_DIR còn dưới ${MIN_FREE_GB}GB. Hủy sao lưu để tránh đầy đĩa." >&2
    exit 1
fi

DB_FILE="${BACKUP_DIR}/db_${TIMESTAMP}.sql.gz"
echo "[INFO] Đang sao lưu PostgreSQL ($PG_DB) -> $DB_FILE"
docker exec "$PG_CONTAINER" pg_dump -U "$PG_USER" "$PG_DB" | gzip -c > "$DB_FILE"

if [[ ! -s "$DB_FILE" ]]; then
    rm -f "$DB_FILE"
    echo "[ERROR] File dump rỗng, sao lưu thất bại." >&2
    exit 1
fi

# Sao lưu thư mục uploads nếu có dữ liệu
if [[ -d "${ROOT_DIR}/backend/uploads" ]] && [[ -n "$(ls -A "${ROOT_DIR}/backend/uploads" 2>/dev/null)" ]]; then
    UP_FILE="${BACKUP_DIR}/uploads_${TIMESTAMP}.tar.gz"
    tar -czf "$UP_FILE" -C "${ROOT_DIR}/backend" uploads
    echo "[OK]   Đã sao lưu uploads -> $UP_FILE"
fi

# Xoay vòng bản cũ: giữ KEEP_RECENT bản db_*.sql.gz mới nhất
ls -1t "${BACKUP_DIR}"/db_*.sql.gz 2>/dev/null | tail -n +$((KEEP_RECENT + 1)) | xargs -r rm -f
ls -1t "${BACKUP_DIR}"/uploads_*.tar.gz 2>/dev/null | tail -n +$((KEEP_RECENT + 1)) | xargs -r rm -f

echo "[OK]   Sao lưu hoàn tất: $DB_FILE ($(du -h "$DB_FILE" | cut -f1))"
