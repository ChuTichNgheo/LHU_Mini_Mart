"""Quản lý hạn mức gọi AI động (theo phút & theo ngày) cấu hình trực tiếp bởi Admin.

- Lưu cấu hình động vào bảng `site_settings` (category = "AI_QUOTA") để có hiệu lực ngay lập tức
  mà không cần restart server hay chạy migration DB mới.
- Đếm lượt gọi thực tế trên Redis (fallback in-memory ở dev/test) theo múi giờ Việt Nam (UTC+7):
  + Giới hạn mỗi khách / 1 phút và mỗi khách / 1 ngày
  + Giới hạn toàn sàn / 1 phút và toàn sàn / 1 ngày
  + Công tắc bật/tắt Trợ lý AI toàn sàn
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.config import get_settings
from app.core.errors import ServiceUnavailableError, TooManyRequestsError
from app.core.events import OPS_LIVE_CHANNEL, event_bus
from app.core.rbac import CurrentUser
from app.core.redis import redis_manager
from app.modules.ops.models import SiteSetting

_VN_TZ = timezone(timedelta(hours=7))

KEY_AI_ENABLED = "ai_enabled"
KEY_PER_MIN_USER = "ai_rate_limit_per_min_user"
KEY_PER_DAY_USER = "ai_rate_limit_per_day_user"
KEY_PER_MIN_GLOBAL = "ai_rate_limit_per_min_global"
KEY_PER_DAY_GLOBAL = "ai_rate_limit_per_day_global"

ALL_AI_QUOTA_KEYS = (
    KEY_AI_ENABLED,
    KEY_PER_MIN_USER,
    KEY_PER_DAY_USER,
    KEY_PER_MIN_GLOBAL,
    KEY_PER_DAY_GLOBAL,
)

_SETTING_DESCRIPTIONS: dict[str, str] = {
    KEY_AI_ENABLED: "Bật/tắt Trợ lý AI toàn sàn LHU Mini Mart",
    KEY_PER_MIN_USER: "Số lượt gọi AI tối đa của mỗi khách trong 1 phút",
    KEY_PER_DAY_USER: "Số lượt gọi AI tối đa của mỗi khách trong 1 ngày (giờ VN)",
    KEY_PER_MIN_GLOBAL: "Tổng số lượt gọi AI tối đa toàn sàn trong 1 phút",
    KEY_PER_DAY_GLOBAL: "Tổng số lượt gọi AI tối đa toàn sàn trong 1 ngày (giờ VN)",
}


@dataclass(frozen=True, slots=True)
class AiQuotaPolicy:
    enabled: bool
    per_minute_per_user: int
    per_day_per_user: int
    per_minute_global: int
    per_day_global: int
    updated_at: datetime | None = None


@dataclass(frozen=True, slots=True)
class AiQuotaUsage:
    used_this_minute_global: int
    used_today_global: int
    minute_reset_after_seconds: int
    day_reset_after_seconds: int


def _vn_now() -> datetime:
    return datetime.now(_VN_TZ)


def _current_bucket_info(now: datetime | None = None) -> tuple[str, str, int, int]:
    """Trả về (min_bucket, day_bucket, seconds_to_next_min, seconds_to_next_day) theo giờ VN."""
    current = now or _vn_now()
    min_bucket = current.strftime("%Y%m%d%H%M")
    day_bucket = current.strftime("%Y%m%d")
    sec_to_min = max(1, 60 - current.second)
    next_midnight = (current + timedelta(days=1)).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    sec_to_day = max(60, int((next_midnight - current).total_seconds()))
    return min_bucket, day_bucket, sec_to_min, sec_to_day


def _as_bool(raw: Any, default: bool) -> bool:
    if isinstance(raw, bool):
        return raw
    if isinstance(raw, str):
        lowered = raw.strip().lower()
        if lowered in ("true", "1", "yes", "on"):
            return True
        if lowered in ("false", "0", "no", "off"):
            return False
    return default


def _as_int(raw: Any, default: int, *, minimum: int, maximum: int) -> int:
    try:
        val = int(raw)
    except (TypeError, ValueError):
        return default
    return max(minimum, min(val, maximum))


def _normalize_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


async def load_ai_quota_policy(db: AsyncSession | None) -> AiQuotaPolicy:
    """Đọc chính sách hạn mức AI hiện hành (ưu tiên giá trị Admin lưu trong site_settings)."""
    cfg = get_settings()
    defaults = AiQuotaPolicy(
        enabled=True,
        per_minute_per_user=cfg.AI_RATE_LIMIT_PER_MIN_USER,
        per_day_per_user=cfg.AI_RATE_LIMIT_PER_DAY_USER,
        per_minute_global=cfg.AI_RATE_LIMIT_PER_MIN_GLOBAL,
        per_day_global=cfg.AI_RATE_LIMIT_PER_DAY_GLOBAL,
        updated_at=None,
    )
    if db is None:
        return defaults

    rows = (
        (await db.execute(select(SiteSetting).where(SiteSetting.key.in_(ALL_AI_QUOTA_KEYS))))
        .scalars()
        .all()
    )
    if not rows:
        return defaults

    by_key = {r.key: r for r in rows}
    latest_updated = max(
        (_normalize_utc(r.updated_at) for r in rows if r.updated_at is not None),
        default=None,
    )
    return AiQuotaPolicy(
        enabled=_as_bool(
            by_key[KEY_AI_ENABLED].value_json if KEY_AI_ENABLED in by_key else None,
            defaults.enabled,
        ),
        per_minute_per_user=_as_int(
            by_key[KEY_PER_MIN_USER].value_json if KEY_PER_MIN_USER in by_key else None,
            defaults.per_minute_per_user,
            minimum=1,
            maximum=120,
        ),
        per_day_per_user=_as_int(
            by_key[KEY_PER_DAY_USER].value_json if KEY_PER_DAY_USER in by_key else None,
            defaults.per_day_per_user,
            minimum=1,
            maximum=2000,
        ),
        per_minute_global=_as_int(
            by_key[KEY_PER_MIN_GLOBAL].value_json if KEY_PER_MIN_GLOBAL in by_key else None,
            defaults.per_minute_global,
            minimum=1,
            maximum=1000,
        ),
        per_day_global=_as_int(
            by_key[KEY_PER_DAY_GLOBAL].value_json if KEY_PER_DAY_GLOBAL in by_key else None,
            defaults.per_day_global,
            minimum=1,
            maximum=50000,
        ),
        updated_at=latest_updated,
    )


async def save_ai_quota_policy(
    db: AsyncSession,
    *,
    enabled: bool,
    per_minute_per_user: int,
    per_day_per_user: int,
    per_minute_global: int,
    per_day_global: int,
    admin: CurrentUser,
) -> AiQuotaPolicy:
    """Lưu cấu hình hạn mức AI mới từ Admin, ghi Audit Log & phát sự kiện SSE."""
    updates: dict[str, Any] = {
        KEY_AI_ENABLED: enabled,
        KEY_PER_MIN_USER: per_minute_per_user,
        KEY_PER_DAY_USER: per_day_per_user,
        KEY_PER_MIN_GLOBAL: per_minute_global,
        KEY_PER_DAY_GLOBAL: per_day_global,
    }
    for key, val in updates.items():
        row = await db.get(SiteSetting, key)
        if row is None:
            db.add(
                SiteSetting(
                    key=key,
                    value_json=val,
                    category="AI_QUOTA",
                    description=_SETTING_DESCRIPTIONS[key],
                    is_public=False,
                    updated_by=admin.id,
                )
            )
        else:
            row.value_json = val
            row.category = "AI_QUOTA"
            row.description = _SETTING_DESCRIPTIONS[key]
            row.is_public = False
            row.updated_by = admin.id

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="AI_QUOTA_CONFIG_UPDATED",
        target_table="site_settings",
        target_id="ai_quota",
        payload_json=updates,
    )
    await db.commit()
    await event_bus.publish(OPS_LIVE_CHANNEL, "AI_QUOTA_UPDATED", updates)
    return await load_ai_quota_policy(db)


async def get_ai_quota_usage() -> AiQuotaUsage:
    """Đọc số lượt gọi AI toàn sàn hiện tại trong phút này và hôm nay (UTC+7)."""
    min_bucket, day_bucket, sec_to_min, sec_to_day = _current_bucket_info()
    used_min, _ = await redis_manager.peek_rate_limit(
        f"ai:quota:global:min:{min_bucket}", default_window_seconds=sec_to_min
    )
    used_day, _ = await redis_manager.peek_rate_limit(
        f"ai:quota:global:day:{day_bucket}", default_window_seconds=sec_to_day
    )
    return AiQuotaUsage(
        used_this_minute_global=used_min,
        used_today_global=used_day,
        minute_reset_after_seconds=sec_to_min,
        day_reset_after_seconds=sec_to_day,
    )


async def enforce_and_consume_ai_quota(
    db: AsyncSession | None, *, client_key: str
) -> AiQuotaPolicy:
    """Kiểm tra đủ 4 tầng hạn mức (khách/toàn sàn × phút/ngày) trước khi gọi Gemini.

    Peek trước khi tăng để nếu bị chặn ở hạn mức phút thì không bị trừ oan lượt ngày.
    """
    policy = await load_ai_quota_policy(db)
    if not policy.enabled:
        raise ServiceUnavailableError(
            code="AI_DISABLED",
            message=(
                "Trợ lý AI đang tạm nghỉ theo cài đặt của quản trị viên. "
                "Bạn vẫn có thể xem thực đơn, tìm món và đặt hàng bình thường nhé!"
            ),
        )

    min_bucket, day_bucket, sec_to_min, sec_to_day = _current_bucket_info()
    safe_client = client_key.strip() or "anonymous"

    k_user_min = f"ai:quota:user:{safe_client}:min:{min_bucket}"
    k_global_min = f"ai:quota:global:min:{min_bucket}"
    k_user_day = f"ai:quota:user:{safe_client}:day:{day_bucket}"
    k_global_day = f"ai:quota:global:day:{day_bucket}"

    user_day_used, _ = await redis_manager.peek_rate_limit(k_user_day, sec_to_day)
    if user_day_used >= policy.per_day_per_user:
        raise TooManyRequestsError(
            retry_after_seconds=sec_to_day,
            code="AI_RATE_LIMIT_DAY",
            message=(
                f"Bạn đã dùng hết {policy.per_day_per_user} lượt hỏi AI trong hôm nay. "
                "Hạn mức sẽ tự làm mới vào 00:00 ngày mai nhé!"
            ),
        )

    global_day_used, _ = await redis_manager.peek_rate_limit(k_global_day, sec_to_day)
    if global_day_used >= policy.per_day_global:
        raise TooManyRequestsError(
            retry_after_seconds=sec_to_day,
            code="AI_GLOBAL_DAY_LIMIT",
            message=(
                "Trợ lý AI đã đạt hạn mức phục vụ trong hôm nay. "
                "Hạn mức sẽ tự mở lại vào 00:00 ngày mai nhé!"
            ),
        )

    user_min_used, _ = await redis_manager.peek_rate_limit(k_user_min, sec_to_min)
    if user_min_used >= policy.per_minute_per_user:
        raise TooManyRequestsError(
            retry_after_seconds=sec_to_min,
            code="AI_RATE_LIMIT_MINUTE",
            message=(
                f"Bạn đã dùng hết {policy.per_minute_per_user} lượt hỏi AI trong 1 phút. "
                f"Vui lòng đợi {sec_to_min} giây rồi nhắn tiếp nhé!"
            ),
        )

    global_min_used, _ = await redis_manager.peek_rate_limit(k_global_min, sec_to_min)
    if global_min_used >= policy.per_minute_global:
        raise TooManyRequestsError(
            retry_after_seconds=sec_to_min,
            code="AI_GLOBAL_MINUTE_LIMIT",
            message=(
                f"Trợ lý AI đang có nhiều sinh viên hỏi cùng lúc (giới hạn "
                f"{policy.per_minute_global} lượt/phút). "
                f"Vui lòng thử lại sau {sec_to_min} giây nhé!"
            ),
        )

    # Đều hợp lệ -> cộng đồng thời 4 bộ đếm
    min_ttl = sec_to_min + 5
    day_ttl = sec_to_day + 60
    await redis_manager.check_rate_limit(k_user_min, policy.per_minute_per_user, min_ttl)
    await redis_manager.check_rate_limit(k_global_min, policy.per_minute_global, min_ttl)
    await redis_manager.check_rate_limit(k_user_day, policy.per_day_per_user, day_ttl)
    await redis_manager.check_rate_limit(k_global_day, policy.per_day_global, day_ttl)

    return policy
