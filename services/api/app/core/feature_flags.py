"""Cấu hình & Soft-Lock Feature Flags lưu trong site_settings + Redis cache (TTL 60s)."""

from __future__ import annotations

import json
import logging
from collections.abc import Callable, Coroutine
from typing import Any

from fastapi import Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.cache_sync import trigger_customer_revalidate
from app.core.config import get_settings
from app.core.database import get_db
from app.core.errors import AppError
from app.core.events import OPS_LIVE_CHANNEL, event_bus
from app.core.rbac import CurrentUser
from app.core.redis import redis_manager
from app.modules.ops.models import SiteSetting

logger = logging.getLogger("lhu_mini_mart.feature_flags")

FEATURE_FLAGS_SETTING_KEY = "feature_flags"
FEATURE_FLAGS_CATEGORY = "FEATURE_FLAGS"
FEATURE_FLAGS_REDIS_KEY = "lhu:config:feature_flags"
FEATURE_FLAGS_CACHE_TTL_SECONDS = 60

_DEFAULT_DISABLED_MESSAGES: dict[str, str] = {
    "enable_student_shop": "Tính năng Shop Sinh viên LHU hiện đang tạm tắt.",
    "enable_ai_assistant": "Tính năng Trợ lý AI hiện đang tạm tắt.",
    "enable_blog_cms": "Tính năng Cẩm nang / Blog hiện đang tạm tắt.",
    "enable_express_delivery": "Tính năng Giao liền (EXPRESS) hiện đang tạm tắt.",
    "enable_reviews": "Tính năng Đánh giá sản phẩm hiện đang tạm tắt.",
    "enable_admin_map_home": "Tính năng Bản đồ Admin trang chủ hiện đang tạm tắt.",
    "enable_promotions": "Tính năng Mã giảm giá & Khuyến mãi hiện đang tạm tắt.",
}


class FeatureFlagsConfig(BaseModel):
    """Bộ 7 Feature Flags toàn sàn (mặc định mở 5 tính năng chính, khóa mềm 2 cờ nâng cao)."""

    enable_student_shop: bool = False
    enable_ai_assistant: bool = True
    enable_blog_cms: bool = True
    enable_express_delivery: bool = False
    enable_reviews: bool = True
    enable_admin_map_home: bool = True
    enable_promotions: bool = True


class FeatureFlagsUpdate(BaseModel):
    """Payload cập nhật từng phần (partial update) cho 7 Feature Flags."""

    enable_student_shop: bool | None = None
    enable_ai_assistant: bool | None = None
    enable_blog_cms: bool | None = None
    enable_express_delivery: bool | None = None
    enable_reviews: bool | None = None
    enable_admin_map_home: bool | None = None
    enable_promotions: bool | None = None


def parse_feature_flags(raw: Any) -> FeatureFlagsConfig:
    """Chuẩn hóa JSON thô từ DB/Redis về FeatureFlagsConfig hợp lệ theo mặc định từng flag."""
    if not isinstance(raw, dict):
        return FeatureFlagsConfig()
    normalized: dict[str, bool] = {}
    for field_name, field_info in FeatureFlagsConfig.model_fields.items():
        val = raw.get(field_name)
        normalized[field_name] = val if isinstance(val, bool) else bool(field_info.default)
    return FeatureFlagsConfig(**normalized)


def _should_use_redis_cache() -> bool:
    return redis_manager.client is not None and get_settings().APP_ENV != "test"


async def invalidate_feature_flags_cache() -> None:
    """Xóa cache Feature Flags trên Redis một cách an toàn."""
    client = redis_manager.client
    if client is None:
        return
    try:
        await client.delete(FEATURE_FLAGS_REDIS_KEY)
    except Exception as exc:  # pragma: no cover - phòng lỗi mạng Redis
        logger.warning("Không thể xóa cache Redis feature_flags: %s", exc)


async def get_feature_flags(db: AsyncSession) -> FeatureFlagsConfig:
    """Đọc Feature Flags từ Redis cache (TTL 60s), fallback DB site_settings."""
    if _should_use_redis_cache() and redis_manager.client is not None:
        try:
            cached = await redis_manager.client.get(FEATURE_FLAGS_REDIS_KEY)
            if cached:
                return parse_feature_flags(json.loads(cached))
        except Exception as exc:  # pragma: no cover - fallback an toàn sang DB
            logger.warning("Lỗi đọc cache Redis feature_flags, fallback DB: %s", exc)

    row = await db.get(SiteSetting, FEATURE_FLAGS_SETTING_KEY)
    flags = parse_feature_flags(row.value_json if row is not None else None)

    if _should_use_redis_cache() and redis_manager.client is not None:
        try:
            await redis_manager.client.set(
                FEATURE_FLAGS_REDIS_KEY,
                flags.model_dump_json(),
                ex=FEATURE_FLAGS_CACHE_TTL_SECONDS,
            )
        except Exception as exc:  # pragma: no cover - không chặn luồng chính
            logger.warning("Không thể ghi cache Redis feature_flags: %s", exc)

    return flags


async def update_feature_flags(
    db: AsyncSession,
    patch: FeatureFlagsUpdate,
    admin: CurrentUser,
) -> FeatureFlagsConfig:
    """Cập nhật một phần Feature Flags trong site_settings, ghi audit_logs, xóa cache & phát SSE."""
    row = await db.get(SiteSetting, FEATURE_FLAGS_SETTING_KEY)
    current = parse_feature_flags(row.value_json if row is not None else None)
    changes = patch.model_dump(exclude_none=True)
    merged = current.model_copy(update=changes)
    merged_dict = merged.model_dump()

    if row is None:
        row = SiteSetting(
            key=FEATURE_FLAGS_SETTING_KEY,
            value_json=merged_dict,
            category=FEATURE_FLAGS_CATEGORY,
            description="Cấu hình bật/tắt tính năng toàn sàn (Feature Flags)",
            is_public=True,
            updated_by=admin.id,
        )
        db.add(row)
    else:
        row.value_json = merged_dict
        row.category = FEATURE_FLAGS_CATEGORY
        row.is_public = True
        row.updated_by = admin.id

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="FEATURE_FLAGS_UPDATED",
        target_table="site_settings",
        target_id=FEATURE_FLAGS_SETTING_KEY,
        payload_json={"changes": changes, "flags": merged_dict},
    )
    await db.commit()
    await invalidate_feature_flags_cache()
    await event_bus.publish(
        OPS_LIVE_CHANNEL,
        "FEATURE_FLAGS_UPDATED",
        merged_dict,
    )
    await trigger_customer_revalidate(
        ["/", "/ban-hang", "/blog", "/checkout", "/orders"],
        tags=["feature-flags"],
    )
    return merged


async def ensure_feature_enabled(
    db: AsyncSession,
    flag_name: str,
    detail_message: str | None = None,
) -> None:
    """Kiểm tra Feature Flag ở tầng service; ném 403 FEATURE_DISABLED nếu đang tắt."""
    if flag_name not in FeatureFlagsConfig.model_fields:
        raise ValueError(f"Unknown feature flag: {flag_name}")
    flags = await get_feature_flags(db)
    if not bool(getattr(flags, flag_name, False)):
        fallback_msg = _DEFAULT_DISABLED_MESSAGES.get(
            flag_name,
            f"Tính năng '{flag_name}' hiện đang tạm tắt.",
        )
        raise AppError(
            status_code=403,
            code="FEATURE_DISABLED",
            message=detail_message or fallback_msg,
            details={"flag": flag_name},
        )


def require_feature_flag(
    flag_name: str,
    detail_message: str | None = None,
) -> Callable[..., Coroutine[Any, Any, None]]:
    """FastAPI Dependency khóa mềm endpoint theo Feature Flag (403 FEATURE_DISABLED)."""
    if flag_name not in FeatureFlagsConfig.model_fields:
        raise ValueError(f"Unknown feature flag: {flag_name}")

    async def _guard(db: AsyncSession = Depends(get_db)) -> None:
        await ensure_feature_enabled(db, flag_name, detail_message)

    return _guard
