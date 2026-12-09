"""ORM Models cho Thẻ nhận hàng trạm phân ngăn A-F (B482) & Nhiệm vụ Shipper."""

from __future__ import annotations

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import Boolean, DateTime, ForeignKey, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin, UUIDPrimaryKeyMixin


class PickupTicketStatus(StrEnum):
    WAITING_AT_STATION = "WAITING_AT_STATION"
    REMINDED = "REMINDED"
    RECEIVED = "RECEIVED"
    DROPPED_OFF_FALLBACK = "DROPPED_OFF_FALLBACK"
    UNDELIVERABLE = "UNDELIVERABLE"


class DeliveryTaskType(StrEnum):
    COLLECT = "COLLECT"
    STATION_HANDOVER = "STATION_HANDOVER"
    FALLBACK_DROP = "FALLBACK_DROP"


class PickupTicket(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng pickup_tickets — Mã nhận hàng 4 ký tự <A-F><3 số> (VD: B482) không trùng."""

    __tablename__ = "pickup_tickets"
    __table_args__ = (
        UniqueConstraint(
            "station_id", "slot_id", "pickup_code", name="uq_ticket_station_slot_code"
        ),
    )

    order_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("orders.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    station_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("pickup_stations.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    slot_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("delivery_slots.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    compartment: Mapped[str] = mapped_column(String(1), nullable=False)
    pickup_code: Mapped[str] = mapped_column(String(4), nullable=False)
    verify_pin: Mapped[str] = mapped_column(String(4), nullable=False)
    status: Mapped[str] = mapped_column(
        String(24), default=PickupTicketStatus.WAITING_AT_STATION.value, nullable=False
    )
    fallback_photo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    handed_over_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class DeliveryTask(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng delivery_tasks — Nhiệm vụ thu gom / bàn giao trạm / giao dự phòng của Shipper."""

    __tablename__ = "delivery_tasks"

    slot_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("delivery_slots.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    shipper_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("shippers.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    task_type: Mapped[str] = mapped_column(String(24), nullable=False)
    vendor_order_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("vendor_orders.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    verified_label_ok: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
