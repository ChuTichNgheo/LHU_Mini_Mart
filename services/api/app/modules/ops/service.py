"""Nghiệp vụ Admin Ops & Dev Console: Telemetry, Settings, Webhook Replay & Telegram."""

from __future__ import annotations

import uuid
from datetime import date
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import AuditLog, record_audit_log
from app.core.cache_sync import trigger_customer_revalidate
from app.core.config import get_settings
from app.core.database import db_manager
from app.core.events import OPS_LIVE_CHANNEL, event_bus
from app.core.feature_flags import (
    FEATURE_FLAGS_SETTING_KEY,
    invalidate_feature_flags_cache,
    parse_feature_flags,
)
from app.core.rbac import CurrentUser
from app.core.redis import redis_manager
from app.core.scheduler import ops_scheduler, release_expired_vietqr_orders
from app.core.telegram import send_telegram_alert
from app.modules.catalog.models import Product
from app.modules.ops.models import SiteSetting, WebhookLog, WebhookProcessStatus
from app.modules.ops.schemas import (
    AuditLogOut,
    OpsTelemetryOut,
    ReleaseExpiredResultOut,
    SiteSettingOut,
    SiteSettingUpsert,
    TelegramTestResultOut,
    WebhookLogOut,
)
from app.modules.orders.models import Order, OrderStatus, PaymentMethod, PaymentStatus
from app.modules.payments.schemas import SepayWebhookPayload, SepayWebhookResult
from app.modules.payments.service import handle_sepay_webhook
from app.modules.reviews.models import ProductReview, ReviewStatus
from app.modules.vendors.models import Vendor


async def get_ops_telemetry(db: AsyncSession) -> OpsTelemetryOut:
    cfg = get_settings()
    _, db_detail = await db_manager.check_health()
    _, redis_detail = await redis_manager.check_health()
    today = date.today()

    total_products = int((await db.execute(select(func.count(Product.id)))).scalar_one() or 0)
    total_vendors = int((await db.execute(select(func.count(Vendor.id)))).scalar_one() or 0)
    total_orders_today = int(
        (
            await db.execute(select(func.count(Order.id)).where(Order.service_date == today))
        ).scalar_one()
        or 0
    )
    pending_vietqr_orders = int(
        (
            await db.execute(
                select(func.count(Order.id)).where(
                    Order.payment_method == PaymentMethod.VIETQR_SEPAY.value,
                    Order.payment_status == PaymentStatus.PENDING.value,
                    Order.order_status == OrderStatus.PENDING_PAYMENT.value,
                )
            )
        ).scalar_one()
        or 0
    )
    published_reviews = int(
        (
            await db.execute(
                select(func.count(ProductReview.id)).where(
                    ProductReview.status == ReviewStatus.PUBLISHED.value
                )
            )
        ).scalar_one()
        or 0
    )
    failed_webhooks_count = int(
        (
            await db.execute(
                select(func.count(WebhookLog.id)).where(
                    WebhookLog.process_status == WebhookProcessStatus.FAILED.value
                )
            )
        ).scalar_one()
        or 0
    )

    return OpsTelemetryOut(
        environment=cfg.APP_ENV,
        app_mode=cfg.APP_MODE,
        database_status=db_detail,
        redis_status=redis_detail,
        media_storage_backend=cfg.MEDIA_STORAGE_BACKEND,
        scheduler_running=ops_scheduler.is_running,
        telegram_configured=bool(cfg.TELEGRAM_BOT_TOKEN.strip() and cfg.TELEGRAM_CHAT_ID.strip()),
        active_sse_subscribers=event_bus.active_subscriber_count,
        total_products=total_products,
        total_vendors=total_vendors,
        total_orders_today=total_orders_today,
        pending_vietqr_orders=pending_vietqr_orders,
        published_reviews=published_reviews,
        failed_webhooks_count=failed_webhooks_count,
    )


async def list_site_settings(db: AsyncSession) -> list[SiteSettingOut]:
    rows = (
        (await db.execute(select(SiteSetting).order_by(SiteSetting.category, SiteSetting.key)))
        .scalars()
        .all()
    )
    return [SiteSettingOut.model_validate(r) for r in rows]


async def list_public_flags(db: AsyncSession) -> dict[str, Any]:
    rows = (
        (await db.execute(select(SiteSetting).where(SiteSetting.is_public.is_(True))))
        .scalars()
        .all()
    )
    flags_map: dict[str, Any] = {r.key: r.value_json for r in rows}
    flags_map[FEATURE_FLAGS_SETTING_KEY] = parse_feature_flags(
        flags_map.get(FEATURE_FLAGS_SETTING_KEY)
    ).model_dump()
    return flags_map


async def upsert_site_setting(
    db: AsyncSession, key: str, payload: SiteSettingUpsert, admin: CurrentUser
) -> SiteSettingOut:
    cleaned_key = key.strip().lower()
    row = await db.get(SiteSetting, cleaned_key)
    if row is None:
        row = SiteSetting(
            key=cleaned_key,
            value_json=payload.value_json,
            category=payload.category.strip().upper(),
            description=payload.description,
            is_public=payload.is_public,
            updated_by=admin.id,
        )
        db.add(row)
    else:
        row.value_json = payload.value_json
        row.category = payload.category.strip().upper()
        if payload.description is not None:
            row.description = payload.description
        row.is_public = payload.is_public
        row.updated_by = admin.id

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="SITE_SETTING_UPDATED",
        target_table="site_settings",
        target_id=cleaned_key,
        payload_json={"category": row.category, "is_public": row.is_public},
    )
    await db.commit()
    await db.refresh(row)
    if cleaned_key == FEATURE_FLAGS_SETTING_KEY:
        await invalidate_feature_flags_cache()
        normalized_flags = parse_feature_flags(row.value_json).model_dump()
        await event_bus.publish(
            OPS_LIVE_CHANNEL,
            "FEATURE_FLAGS_UPDATED",
            normalized_flags,
        )
        await trigger_customer_revalidate(
            ["/", "/ban-hang", "/blog", "/checkout", "/orders"],
            tags=["feature-flags"],
        )
    await event_bus.publish(
        OPS_LIVE_CHANNEL,
        "SETTING_UPDATED",
        {"key": row.key, "category": row.category, "is_public": row.is_public},
    )
    return SiteSettingOut.model_validate(row)


async def list_webhook_logs(
    db: AsyncSession, *, status_filter: WebhookProcessStatus | None = None, limit: int = 50
) -> list[WebhookLogOut]:
    stmt = select(WebhookLog).order_by(WebhookLog.created_at.desc()).limit(limit)
    if status_filter is not None:
        stmt = stmt.where(WebhookLog.process_status == status_filter.value)
    rows = (await db.execute(stmt)).scalars().all()
    return [WebhookLogOut.model_validate(r) for r in rows]


async def replay_webhook_log(
    db: AsyncSession, log_id: uuid.UUID, admin: CurrentUser
) -> SepayWebhookResult:
    from app.core.errors import NotFoundError

    log_row = await db.get(WebhookLog, log_id)
    if log_row is None:
        raise NotFoundError(message="Không tìm thấy nhật ký webhook", code="WEBHOOK_LOG_NOT_FOUND")

    payload = SepayWebhookPayload.model_validate(log_row.payload_json)
    cfg = get_settings()
    result = await handle_sepay_webhook(
        db,
        payload,
        webhook_secret_header=cfg.SEPAY_WEBHOOK_SECRET or None,
        skip_log_creation=True,
    )

    log_row.replayed_count += 1
    log_row.process_status = (
        WebhookProcessStatus.DUPLICATE.value
        if result.already_processed
        else WebhookProcessStatus.PROCESSED.value
    )
    log_row.error_detail = None
    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="WEBHOOK_REPLAYED",
        target_table="webhook_logs",
        target_id=log_row.id,
        payload_json={"replayed_count": log_row.replayed_count, "order_id": str(result.order_id)},
    )
    await db.commit()
    return result


async def list_recent_audit_logs(
    db: AsyncSession, *, action: str | None = None, limit: int = 50
) -> list[AuditLogOut]:
    stmt = select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)
    if action:
        stmt = stmt.where(AuditLog.action == action.strip())
    rows = (await db.execute(stmt)).scalars().all()
    return [AuditLogOut.model_validate(r) for r in rows]


async def trigger_telegram_test(admin: CurrentUser) -> TelegramTestResultOut:
    res = await send_telegram_alert(
        "Kiểm tra kết nối Ops Bot",
        f"Admin <code>{admin.email}</code> vừa gửi tín hiệu kiểm tra từ Admin Command Center.",
        severity="SUCCESS",
    )
    return TelegramTestResultOut(sent=res.sent, configured=res.configured, detail=res.detail)


async def trigger_release_expired(db: AsyncSession) -> ReleaseExpiredResultOut:
    summary = await release_expired_vietqr_orders(db)
    return ReleaseExpiredResultOut(
        released_order_count=summary.released_order_count,
        released_order_ids=summary.released_order_ids,
    )
