"""API Router cho Admin Ops, SSE Live Stream & Dev Console (/api/v1/ops)."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache_sync import apply_no_store_headers
from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.events import OPS_LIVE_CHANNEL, event_bus
from app.core.feature_flags import (
    FeatureFlagsConfig,
    FeatureFlagsUpdate,
    get_feature_flags,
    update_feature_flags,
)
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.modules.ops import service
from app.modules.ops.models import WebhookProcessStatus
from app.modules.ops.schemas import (
    AuditLogOut,
    OpsTelemetryOut,
    ReleaseExpiredResultOut,
    SiteSettingOut,
    SiteSettingUpsert,
    TelegramTestResultOut,
    WebhookLogOut,
)
from app.modules.payments.schemas import SepayWebhookResult

router = APIRouter(prefix="/api/v1/ops", tags=["Admin Ops & Dev Console"])
config_router = APIRouter(prefix="/api/v1/config", tags=["Public Config"])


@config_router.get("/flags", response_model=ApiResponse[FeatureFlagsConfig])
async def get_public_feature_flags(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[FeatureFlagsConfig]:
    """Đọc 7 Feature Flags công khai toàn sàn (Redis cache 60s, xóa ngay khi Admin đổi)."""
    apply_no_store_headers(response)
    data = await get_feature_flags(db)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.put("/feature-flags", response_model=ApiResponse[FeatureFlagsConfig])
async def put_feature_flags(
    request: Request,
    payload: FeatureFlagsUpdate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[FeatureFlagsConfig]:
    data = await update_feature_flags(db, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.patch("/feature-flags", response_model=ApiResponse[FeatureFlagsConfig])
async def patch_feature_flags(
    request: Request,
    payload: FeatureFlagsUpdate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[FeatureFlagsConfig]:
    data = await update_feature_flags(db, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/public-flags", response_model=ApiResponse[dict[str, Any]])
async def get_public_flags(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[dict[str, Any]]:
    apply_no_store_headers(response)
    data = await service.list_public_flags(db)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/stream")
async def stream_ops_events(
    _actor: CurrentUser = Depends(require_roles(UserRole.ADMIN, UserRole.VENDOR, UserRole.SHIPPER)),
) -> StreamingResponse:
    """Luồng SSE realtime cho Admin Command Center, Bản đồ công nghệ, Quán & Shipper."""
    return StreamingResponse(
        event_bus.subscribe(OPS_LIVE_CHANNEL, heartbeat_seconds=15.0),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/telemetry", response_model=ApiResponse[OpsTelemetryOut])
async def get_telemetry(
    request: Request,
    response: Response,
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[OpsTelemetryOut]:
    apply_no_store_headers(response)
    data = await service.get_ops_telemetry(db)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/settings", response_model=ApiResponse[list[SiteSettingOut]])
async def get_settings_list(
    request: Request,
    response: Response,
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[SiteSettingOut]]:
    apply_no_store_headers(response)
    data = await service.list_site_settings(db)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.put("/settings/{key}", response_model=ApiResponse[SiteSettingOut])
async def put_setting(
    request: Request,
    key: str,
    payload: SiteSettingUpsert,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[SiteSettingOut]:
    data = await service.upsert_site_setting(db, key, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/webhooks", response_model=ApiResponse[list[WebhookLogOut]])
async def get_webhooks(
    request: Request,
    status_filter: WebhookProcessStatus | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[WebhookLogOut]]:
    data = await service.list_webhook_logs(db, status_filter=status_filter, limit=limit)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/webhooks/{log_id}/replay", response_model=ApiResponse[SepayWebhookResult])
async def replay_webhook(
    request: Request,
    log_id: uuid.UUID,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[SepayWebhookResult]:
    data = await service.replay_webhook_log(db, log_id, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/audit-logs", response_model=ApiResponse[list[AuditLogOut]])
async def get_audit_logs(
    request: Request,
    action: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[AuditLogOut]]:
    data = await service.list_recent_audit_logs(db, action=action, limit=limit)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/telegram/test", response_model=ApiResponse[TelegramTestResultOut])
async def post_telegram_test(
    request: Request,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
) -> ApiResponse[TelegramTestResultOut]:
    data = await service.trigger_telegram_test(admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/maintenance/release-expired", response_model=ApiResponse[ReleaseExpiredResultOut])
async def post_release_expired(
    request: Request,
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ReleaseExpiredResultOut]:
    data = await service.trigger_release_expired(db)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))
