"""ORM Models cho Site Settings / Feature Flags & Webhook Logs (Admin Dev Console)."""

from __future__ import annotations

import uuid
from enum import StrEnum

from sqlalchemy import JSON, Boolean, Integer, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin, UUIDPrimaryKeyMixin


class WebhookProcessStatus(StrEnum):
    RECEIVED = "RECEIVED"
    PROCESSED = "PROCESSED"
    DUPLICATE = "DUPLICATE"
    FAILED = "FAILED"


class SiteSetting(TimestampMixin, Base):
    """Bảng site_settings — Cấu hình động & Feature Flags chỉnh trực tiếp trên Admin."""

    __tablename__ = "site_settings"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value_json: Mapped[dict | list | str | int | float | bool | None] = mapped_column(
        JSON, nullable=True
    )
    category: Mapped[str] = mapped_column(String(32), default="GENERAL", nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(String(240), nullable=True)
    is_public: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    updated_by: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), nullable=True)


class WebhookLog(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng webhook_logs — Nhật ký Webhook SePay hỗ trợ kiểm tra & replay 1 chạm."""

    __tablename__ = "webhook_logs"

    provider: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    external_tx_id: Mapped[str | None] = mapped_column(String(128), index=True, nullable=True)
    headers_redacted: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    payload_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    signature_valid: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    process_status: Mapped[str] = mapped_column(
        String(24), default=WebhookProcessStatus.RECEIVED.value, nullable=False, index=True
    )
    error_detail: Mapped[str | None] = mapped_column(String(500), nullable=True)
    replayed_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
