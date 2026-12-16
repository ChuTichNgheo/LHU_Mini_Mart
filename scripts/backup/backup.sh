#!/usr/bin/env bash
# ==============================================================================
# LHU Mini Mart — PostgreSQL Backup Script (Linux / VPS / Docker)
# Tiêu chí 8: Sao lưu tự động có kiểm toàn vẹn SHA-256 & xoay vòng lưu giữ.
# TUYỆT ĐỐI KHÔNG hardcode mật khẩu DB trong script — đọc từ DATABASE_URL.
# ==============================================================================
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
DOCKER_PG_SERVICE="${DOCKER_PG_SERVICE:-}"
TIMESTAMP="$(date -u +%Y%m%d_%H%M%S)"
DUMP_FILE="${BACKUP_DIR}/lhu_mini_mart_${TIMESTAMP}.dump"
CHECKSUM_FILE="${DUMP_FILE}.sha256"

if [[ -z "${DATABASE_URL:-}" && -z "${DOCKER_PG_SERVICE}" ]]; then
  echo "[ERROR] Cần đặt biến môi trường DATABASE_URL (hoặc DOCKER_PG_SERVICE=postgres)." >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

# Chuẩn hóa URL từ sqlalchemy (postgresql+asyncpg:// -> postgresql://)
PG_URI="${DATABASE_URL:-}"
PG_URI="${PG_URI/postgresql+asyncpg:\/\//postgresql:\/\/}"
PG_URI="${PG_URI/postgresql+psycopg:\/\//postgresql:\/\/}"

echo "[INFO] Bắt đầu sao lưu PostgreSQL -> ${DUMP_FILE}"
if [[ -n "${DOCKER_PG_SERVICE}" ]]; then
  PG_USER="${POSTGRES_USER:-postgres}"
  PG_DB="${POSTGRES_DB:-lhu_mini_mart}"
  docker compose exec -T "${DOCKER_PG_SERVICE}" \
    pg_dump -U "${PG_USER}" -d "${PG_DB}" \
    --format=custom --compress=9 --no-owner --no-acl > "${DUMP_FILE}"
else
  pg_dump "${PG_URI}" \
    --format=custom --compress=9 --no-owner --no-acl \
    --file="${DUMP_FILE}"
fi

if [[ ! -s "${DUMP_FILE}" ]]; then
  echo "[ERROR] File backup rỗng, sao lưu thất bại!" >&2
  rm -f "${DUMP_FILE}"
  exit 1
fi

if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "${DUMP_FILE}" > "${CHECKSUM_FILE}"
elif command -v shasum >/dev/null 2>&1; then
  shasum -a 256 "${DUMP_FILE}" > "${CHECKSUM_FILE}"
fi

# Dọn bản sao lưu cũ vượt quá RETENTION_DAYS
find "${BACKUP_DIR}" -type f \( -name "lhu_mini_mart_*.dump" -o -name "lhu_mini_mart_*.dump.sha256" \) \
  -mtime +"${RETENTION_DAYS}" -delete

SIZE_BYTES="$(wc -c < "${DUMP_FILE}")"
echo "[OK] Sao lưu hoàn tất: ${DUMP_FILE} (${SIZE_BYTES} bytes)"
if [[ -f "${CHECKSUM_FILE}" ]]; then
  echo "[OK] Checksum SHA-256: $(cat "${CHECKSUM_FILE}")"
fi
