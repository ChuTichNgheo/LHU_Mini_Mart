"""Pydantic schemas cho Admin Ops & Dev Console (/api/v1/ops)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.modules.ops.models import WebhookProcessStatus


class SiteSettingUpsert(BaseModel):
    value_json: Any = None
    category: str = Field(default="GENERAL", min_length=2, max_length=32)
    description: str | None = Field(default=None, max_length=240)
    is_public: bool = False


class SiteSettingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    key: str
    value_json: Any
    category: str
    description: str | None
    is_public: bool
    updated_by: uuid.UUID | None
    updated_at: datetime


class WebhookLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    provider: str
    external_tx_id: str | None
    headers_redacted: dict[str, Any]
    payload_json: dict[str, Any]
    signature_valid: bool
    process_status: WebhookProcessStatus
    error_detail: str | None
    replayed_count: int
    created_at: datetime


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    actor_id: uuid.UUID | None
    actor_role: str
    action: str
    target_table: str
    target_id: str
    payload_json: dict[str, Any] | None
    created_at: datetime


class OpsTelemetryOut(BaseModel):
    environment: str
    app_mode: str
    database_status: str
    redis_status: str
    media_storage_backend: str
    scheduler_running: bool
    telegram_configured: bool
    active_sse_subscribers: int
    total_products: int
    total_vendors: int
    total_orders_today: int
    pending_vietqr_orders: int
    published_reviews: int
    failed_webhooks_count: int


class TelegramTestResultOut(BaseModel):
    sent: bool
    configured: bool
    detail: str


class ReleaseExpiredResultOut(BaseModel):
    released_order_count: int
    released_order_ids: list[str]
