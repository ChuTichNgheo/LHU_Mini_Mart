"""Module Campuses — Phân vùng, 9 địa điểm LHU & phòng giao dự phòng."""

from app.modules.campuses.models import (
    Campus,
    CampusShortCode,
    CampusStatus,
    DeliveryZone,
    PickupLocation,
    PickupLocationType,
)
from app.modules.campuses.router import router

__all__ = [
    "Campus",
    "CampusShortCode",
    "CampusStatus",
    "DeliveryZone",
    "PickupLocation",
    "PickupLocationType",
    "router",
]
