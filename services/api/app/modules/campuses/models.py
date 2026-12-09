"""ORM Models cho phân vùng giao hàng, 9 địa điểm LHU & phòng dự phòng."""

from __future__ import annotations

import uuid
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    Float,
    ForeignKey,
    String,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin, UUIDPrimaryKeyMixin


class CampusShortCode(StrEnum):
    """9 địa điểm chuẩn hóa của Đại học Lạc Hồng."""

    CS1 = "1"
    CS2 = "2"
    CS3 = "3"
    CS4 = "4"
    CS5 = "5"
    CS6 = "6"
    DUOC = "D"
    KTX = "K"
    GDTC = "T"


class CampusStatus(StrEnum):
    """Lớp trạng thái 1 — Trạng thái cơ sở (tách biệt trạng thái quán)."""

    ACTIVE = "ACTIVE"
    LOCKED = "LOCKED"
    COMING_SOON = "COMING_SOON"


class PickupLocationType(StrEnum):
    CLASSROOM = "CLASSROOM"
    LAB = "LAB"
    LIBRARY = "LIBRARY"
    DORM = "DORM"


class DeliveryZone(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng delivery_zones — Vùng giao hàng thử nghiệm & mở rộng (ZONE_A, ZONE_B...)."""

    __tablename__ = "delivery_zones"

    code: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class Campus(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng campuses — 9 địa điểm LHU (1-6, D, K, T) kèm tọa độ bản đồ MapLibre."""

    __tablename__ = "campuses"

    short_code: Mapped[str] = mapped_column(String(4), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    zone_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("delivery_zones.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(20), default=CampusStatus.LOCKED.value, nullable=False
    )
    map_x: Mapped[float] = mapped_column(Float, nullable=False)
    map_y: Mapped[float] = mapped_column(Float, nullable=False)


class PickupLocation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng pickup_locations — Phòng học, Thư viện, KTX, Lab (điểm giao dự phòng)."""

    __tablename__ = "pickup_locations"
    __table_args__ = (
        UniqueConstraint("campus_id", "building", "room_code", name="uq_pickup_location_room"),
    )

    campus_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("campuses.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    building: Mapped[str] = mapped_column(String(40), nullable=False)
    room_code: Mapped[str] = mapped_column(String(20), nullable=False)
    location_type: Mapped[str] = mapped_column(String(20), nullable=False)
    delivery_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    drop_spot_note: Mapped[str | None] = mapped_column(String(200), nullable=True)
    blocked_time_windows: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON, default=list, nullable=False
    )
