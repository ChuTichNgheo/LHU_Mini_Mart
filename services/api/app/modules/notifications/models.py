"""ORM Model cho Thông báo nhắc nhận hàng & cảnh báo quán chậm phản hồi."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from enum import StrEnum

from sqlalchemy import Boolean, DateTime, ForeignKey, String, Text, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, UUIDPrimaryKeyMixin


class NotificationChannel(StrEnum):
    IN_APP = "IN_APP"
    WEB_PUSH = "WEB_PUSH"


class NotificationCategory(StrEnum):
    PICKUP_REMINDER = "PICKUP_REMINDER"
    VENDOR_DELAY_ALERT = "VENDOR_DELAY_ALERT"
    ORDER_STATUS = "ORDER_STATUS"
    SYSTEM = "SYSTEM"


class Notification(UUIDPrimaryKeyMixin, Base):
    """Bảng notifications — Lưu thông báo đẩy / in-app cho sinh viên, quán & shipper."""

    __tablename__ = "notifications"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    channel: Mapped[str] = mapped_column(
        String(16), default=NotificationChannel.IN_APP.value, nullable=False
    )
    category: Mapped[str] = mapped_column(
        String(24), default=NotificationCategory.ORDER_STATUS.value, nullable=False
    )
    title: Mapped[str] = mapped_column(String(140), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=func.now(),
        nullable=False,
    )
