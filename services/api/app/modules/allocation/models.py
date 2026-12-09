"""ORM Models cho trạm nhận hàng, khung giờ đợt giao, Shipper & Allocation Snapshot."""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin, UUIDPrimaryKeyMixin


class StationStatus(StrEnum):
    OPEN = "OPEN"
    PAUSED = "PAUSED"
    CLOSED = "CLOSED"


class ShipperStatus(StrEnum):
    AVAILABLE = "AVAILABLE"
    ON_DUTY = "ON_DUTY"
    OFFLINE = "OFFLINE"


class PickupStation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng pickup_stations — Trạm nhận hàng sân trường phân ngăn A-F."""

    __tablename__ = "pickup_stations"

    zone_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("delivery_zones.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    campus_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("campuses.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    compartments: Mapped[list[str]] = mapped_column(
        JSON, default=lambda: ["A", "B", "C", "D", "E", "F"], nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(20), default=StationStatus.OPEN.value, nullable=False
    )
    map_x: Mapped[float] = mapped_column(Float, nullable=False)
    map_y: Mapped[float] = mapped_column(Float, nullable=False)


class DeliverySlot(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng delivery_slots — Khung giờ / đợt giao hàng trong ngày."""

    __tablename__ = "delivery_slots"

    code: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    label: Mapped[str] = mapped_column(String(60), nullable=False)
    order_cutoff_at: Mapped[str] = mapped_column(String(5), nullable=False)
    collect_start_at: Mapped[str] = mapped_column(String(5), nullable=False)
    pickup_start_at: Mapped[str] = mapped_column(String(5), nullable=False)
    pickup_end_at: Mapped[str] = mapped_column(String(5), nullable=False)
    reminder_at: Mapped[str] = mapped_column(String(5), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Shipper(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng shippers — Nhân sự thu gom & giao nhận theo vùng và sức chứa giỏ xe."""

    __tablename__ = "shippers"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        unique=True,
        nullable=False,
    )
    zone_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("delivery_zones.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    basket_capacity_units: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), default=ShipperStatus.AVAILABLE.value, nullable=False
    )


class AllocationSnapshot(UUIDPrimaryKeyMixin, Base):
    """Bảng allocation_snapshots — Khóa cấu hình vận hành & biểu phí cho từng đợt giao."""

    __tablename__ = "allocation_snapshots"
    __table_args__ = (UniqueConstraint("slot_id", "service_date", name="uq_snapshot_slot_date"),)

    slot_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("delivery_slots.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    service_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    zone_config_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    station_config_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    shipper_assignment_json: Mapped[dict[str, Any]] = mapped_column(
        JSON, default=dict, nullable=False
    )
    fee_rules_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    locked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        server_default=func.now(),
        nullable=False,
    )
