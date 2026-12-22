"""Script idempotent tạo/cập nhật đúng 1 tài khoản Super Admin từ biến môi trường.

Đọc 3 biến môi trường (CẤM ghi mật khẩu thật vào mã nguồn/docs/log):
    - ADMIN_EMAIL
    - ADMIN_PASSWORD (bắt buộc đạt chính sách mật khẩu mạnh, băm bằng Argon2id)
    - ADMIN_FULL_NAME

Cách chạy thủ công (từ thư mục services/api):
    .venv/Scripts/python.exe scripts/seed_admin.py
"""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
API_ROOT = SCRIPT_DIR.parent
if str(API_ROOT) not in sys.path:
    sys.path.insert(0, str(API_ROOT))

import app.modules.auth.models  # noqa: E402, F401
from app.core.config import get_settings  # noqa: E402
from app.core.database import db_manager  # noqa: E402
from app.modules.auth.bootstrap import ensure_admin_account  # noqa: E402


async def _main() -> int:
    cfg = get_settings()
    db_manager.init(cfg)
    try:
        result = await ensure_admin_account(cfg)
        print(
            "[seed_admin] DONE: "
            f"status={result['status']}, email={result['email']}, "
            f"user_id={result['user_id']}, reason={result['reason']}"
        )
        return 0
    finally:
        await db_manager.close()


if __name__ == "__main__":
    try:
        raise SystemExit(asyncio.run(_main()))
    except Exception as exc:  # noqa: BLE001
        print(f"[seed_admin] FAILED: {type(exc).__name__}: {exc}", file=sys.stderr)
        raise SystemExit(1) from exc
