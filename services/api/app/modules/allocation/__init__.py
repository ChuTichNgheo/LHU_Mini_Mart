"""Module Allocation — Trạm nhận hàng, Đợt giao, Shipper (Campus-First) & Snapshot."""

from app.modules.allocation.models import (
    AllocationSnapshot,
    DeliverySlot,
    PickupStation,
    Shipper,
    ShipperCampus,
    ShipperStatus,
    StationStatus,
)
from app.modules.allocation.router import router

__all__ = [
    "AllocationSnapshot",
    "DeliverySlot",
    "PickupStation",
    "Shipper",
    "ShipperCampus",
    "ShipperStatus",
    "StationStatus",
    "router",
]
