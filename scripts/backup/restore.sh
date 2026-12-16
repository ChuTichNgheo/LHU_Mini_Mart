#!/usr/bin/env bash
# ==============================================================================
# LHU Mini Mart — PostgreSQL Restore & Verification Script (Linux / VPS / Docker)
# Hỗ trợ:
#   --verify-only       : Khôi phục vào DB tạm để kiểm chứng bản sao lưu, sau đó xóa DB tạm.
#   --confirm-overwrite : Khôi phục đè trực tiếp vào DB đích (bắt buộc xác nhận tường minh).
# ==============================================================================
set -euo pipefail

MODE=""
DUMP_FILE=""
DOCKER_PG_SERVICE="${DOCKER_PG_SERVICE:-}"

for arg in "$@"; do
  case "${arg}" in
    --verify-only) MODE="verify" ;;
    --confirm-overwrite) MODE="overwrite" ;;
    -h|--help)
      echo "Cách dùng: $0 [--verify-only | --confirm-overwrite] <path/to/file.dump>"
      exit 0
      ;;
    *) DUMP_FILE="${arg}" ;;
  esac
done

if [[ -z "${MODE}" || -z "${DUMP_FILE}" ]]; then
  echo "[ERROR] Thiếu cờ chế độ (--verify-only hoặc --confirm-overwrite) hoặc đường dẫn file .dump" >&2
  echo "Ví dụ kiểm chứng an toàn: $0 --verify-only backups/lhu_mini_mart_20261209.dump" >&2
  exit 1
fi

if [[ ! -f "${DUMP_FILE}" ]]; then
  echo "[ERROR] Không tìm thấy file sao lưu: ${DUMP_FILE}" >&2
  exit 1
fi

# Kiểm tra toàn vẹn SHA-256 nếu có file .sha256 đi kèm
CHECKSUM_FILE="${DUMP_FILE}.sha256"
if [[ -f "${CHECKSUM_FILE}" ]]; then
  echo "[INFO] Đang kiểm tra checksum SHA-256..."
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum -c "${CHECKSUM_FILE}"
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 -c "${CHECKSUM_FILE}"
  fi
fi

PG_URI="${DATABASE_URL:-}"
PG_URI="${PG_URI/postgresql+asyncpg:\/\//postgresql:\/\/}"
PG_URI="${PG_URI/postgresql+psycopg:\/\//postgresql:\/\/}"

if [[ "${MODE}" == "verify" ]]; then
  TEMP_DB="lhu_restore_verify_$(date -u +%Y%m%d%H%M%S)"
  echo "[INFO] Chế độ --verify-only: kiểm chứng khôi phục vào DB tạm '${TEMP_DB}'..."
  if [[ -n "${DOCKER_PG_SERVICE}" ]]; then
    PG_USER="${POSTGRES_USER:-postgres}"
    docker compose exec -T "${DOCKER_PG_SERVICE}" psql -U "${PG_USER}" -d postgres -c "CREATE DATABASE \"${TEMP_DB}\";"
    trap 'docker compose exec -T "${DOCKER_PG_SERVICE}" psql -U "${PG_USER}" -d postgres -c "DROP DATABASE IF EXISTS \"${TEMP_DB}\";" >/dev/null 2>&1 || true' EXIT
    docker compose exec -T "${DOCKER_PG_SERVICE}" pg_restore -U "${PG_USER}" -d "${TEMP_DB}" --no-owner --no-acl --exit-on-error < "${DUMP_FILE}"
    TABLE_COUNT="$(docker compose exec -T "${DOCKER_PG_SERVICE}" psql -U "${PG_USER}" -d "${TEMP_DB}" -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';")"
  else
    if [[ -z "${PG_URI}" ]]; then
      echo "[ERROR] Cần đặt DATABASE_URL hoặc DOCKER_PG_SERVICE=postgres." >&2
      exit 1
    fi
    BASE_URI="${PG_URI%/*}"
    psql "${BASE_URI}/postgres" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"${TEMP_DB}\";"
    trap 'psql "${BASE_URI}/postgres" -c "DROP DATABASE IF EXISTS \"${TEMP_DB}\";" >/dev/null 2>&1 || true' EXIT
    pg_restore --dbname="${BASE_URI}/${TEMP_DB}" --no-owner --no-acl --exit-on-error "${DUMP_FILE}"
    TABLE_COUNT="$(psql "${BASE_URI}/${TEMP_DB}" -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';")"
  fi
  echo "[OK] Kiểm chứng pg_restore THÀNH CÔNG! Số bảng public khôi phục được: ${TABLE_COUNT}"
  exit 0
fi

# Chế độ ghi đè trực tiếp DB đích
echo "[WARN] Đang khôi phục đè dữ liệu từ ${DUMP_FILE}..."
if [[ -n "${DOCKER_PG_SERVICE}" ]]; then
  PG_USER="${POSTGRES_USER:-postgres}"
  PG_DB="${POSTGRES_DB:-lhu_mini_mart}"
  docker compose exec -T "${DOCKER_PG_SERVICE}" \
    pg_restore -U "${PG_USER}" -d "${PG_DB}" \
    --clean --if-exists --no-owner --no-acl --exit-on-error < "${DUMP_FILE}"
else
  if [[ -z "${PG_URI}" ]]; then
    echo "[ERROR] Cần đặt DATABASE_URL hoặc DOCKER_PG_SERVICE=postgres." >&2
    exit 1
  fi
  pg_restore --dbname="${PG_URI}" \
    --clean --if-exists --no-owner --no-acl --exit-on-error "${DUMP_FILE}"
fi
echo "[OK] Khôi phục dữ liệu hoàn tất!"
