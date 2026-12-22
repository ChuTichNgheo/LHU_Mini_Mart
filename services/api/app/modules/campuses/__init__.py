"""Module Campuses — 9 địa điểm LHU (Campus-First), ghim bản đồ & phòng giao dự phòng."""

from app.modules.campuses.models import (
    Campus,
    CampusShortCode,
    CampusStatus,
    PickupLocation,
    PickupLocationType,
)
from app.modules.campuses.router import router

__all__ = [
    "Campus",
    "CampusShortCode",
    "CampusStatus",
    "PickupLocation",
    "PickupLocationType",
    "router",
]
