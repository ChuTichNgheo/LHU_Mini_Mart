"""Script nạp idempotent cấu hình sẵn sàng thuyết trình (Feature Flags + Promotions mặc định).

Cách chạy (từ thư mục services/api):
    .venv/Scripts/python.exe scripts/seed_presentation_ready.py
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
import app.modules.catalog.models  # noqa: E402, F401
import app.modules.vendors.models  # noqa: E402, F401
from app.core.config import get_settings  # noqa: E402
from app.core.database import db_manager  # noqa: E402
from app.core.feature_flags import (  # noqa: E402
    FEATURE_FLAGS_CATEGORY,
    FEATURE_FLAGS_REDIS_KEY,
    FEATURE_FLAGS_SETTING_KEY,
    FeatureFlagsConfig,
)
from app.core.redis import redis_manager  # noqa: E402
from app.modules.ops.models import SiteSetting  # noqa: E402
from app.modules.promotions.service import seed_default_promotions  # noqa: E402

PRESENTATION_FLAGS = FeatureFlagsConfig(
    enable_student_shop=False,
    enable_express_delivery=False,
    enable_ai_assistant=True,
    enable_blog_cms=True,
    enable_reviews=True,
    enable_admin_map_home=True,
    enable_promotions=True,
).model_dump()


async def seed_presentation_ready() -> None:
    cfg = get_settings()
    db_manager.init(cfg)
    try:
        async with db_manager.session_factory() as session:
            # 1. Upsert site_settings["feature_flags"]
            row = await session.get(SiteSetting, FEATURE_FLAGS_SETTING_KEY)
            if row is None:
                row = SiteSetting(
                    key=FEATURE_FLAGS_SETTING_KEY,
                    value_json=PRESENTATION_FLAGS,
                    category=FEATURE_FLAGS_CATEGORY,
                    description="Cấu hình bật/tắt tính năng toàn sàn (Feature Flags)",
                    is_public=True,
                )
                session.add(row)
                ff_action = "created"
            else:
                row.value_json = PRESENTATION_FLAGS
                row.category = FEATURE_FLAGS_CATEGORY
                row.is_public = True
                ff_action = "updated"
            await session.commit()

            # 2. Seed mã giảm giá mặc định (LHU10K, SINHVIEN)
            promo_result = await seed_default_promotions(session)

        # 3. Xóa cache Redis nếu Redis đang hoạt động
        redis_cleared = False
        try:
            await redis_manager.init(cfg)
            if redis_manager.client is not None:
                await redis_manager.client.delete(FEATURE_FLAGS_REDIS_KEY)
                redis_cleared = True
        except Exception as exc:  # noqa: BLE001
            print(f"[seed_presentation_ready] Redis cache clear skipped: {type(exc).__name__}")
        finally:
            await redis_manager.close()

        print(
            "[seed_presentation_ready] DONE: "
            f"feature_flags={ff_action} ({PRESENTATION_FLAGS}), "
            f"promotions={promo_result}, redis_cleared={redis_cleared}"
        )
    finally:
        await db_manager.close()


if __name__ == "__main__":
    try:
        asyncio.run(seed_presentation_ready())
    except Exception as exc:  # noqa: BLE001
        print(f"[seed_presentation_ready] FAILED: {type(exc).__name__}: {exc}")
        sys.exit(1)
