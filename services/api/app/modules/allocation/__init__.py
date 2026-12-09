"""Module Allocation — Trạm nhận hàng, Đợt giao, Shipper & Snapshot khóa cấu hình."""

from app.modules.allocation.models import (
    AllocationSnapshot,
    DeliverySlot,
    PickupStation,
    Shipper,
    ShipperStatus,
    StationStatus,
)
from app.modules.allocation.router import router

__all__ = [
    "AllocationSnapshot",
    "DeliverySlot",
    "PickupStation",
    "Shipper",
    "ShipperStatus",
    "StationStatus",
    "router",
]
