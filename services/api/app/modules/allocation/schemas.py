"""Pydantic schemas cho module Allocation khớp packages/shared-types/src/campus.ts."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.geo import MapPinUpdate, validate_wgs84_pair
from app.modules.allocation.models import ShipperStatus, StationStatus

CompartmentCode = Literal["A", "B", "C", "D", "E", "F"]
_TIME_PATTERN = r"^([01]\d|2[0-3]):[0-5]\d$"


class DeliveryFeeRules(BaseModel):
    batch_base_fee_vnd: int = Field(default=3000, ge=0, le=100_000)
    batch_same_vendor_extra_vnd: int = Field(default=2000, ge=0, le=100_000)
    batch_different_vendor_extra_vnd: int = Field(default=3000, ge=0, le=100_000)
    express_enabled: bool = False
    express_base_km: float = Field(default=2.0, gt=0)
    express_base_fee_vnd: int = Field(default=12000, ge=0, le=500_000)
    express_extra_per_km_vnd: int = Field(default=3000, ge=0, le=100_000)


class PickupStationCreate(BaseModel):
    campus_id: uuid.UUID
    name: str = Field(..., min_length=2, max_length=120)
    compartments: list[CompartmentCode] = Field(
        default=["A", "B", "C", "D", "E", "F"], min_length=1, max_length=6
    )
    status: StationStatus = StationStatus.OPEN
    map_x: float | None = Field(default=None, ge=-180.0, le=180.0, allow_inf_nan=False)
    map_y: float | None = Field(default=None, ge=-90.0, le=90.0, allow_inf_nan=False)
    is_pinned: bool = False

    @model_validator(mode="after")
    def check_coords(self) -> PickupStationCreate:
        validate_wgs84_pair(self.map_x, self.map_y, is_pinned=self.is_pinned)
        return self


class PickupStationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    campus_id: uuid.UUID
    name: str
    compartments: list[CompartmentCode]
    status: StationStatus
    map_x: float | None
    map_y: float | None
    is_pinned: bool


class DeliverySlotCreate(BaseModel):
    code: str = Field(..., min_length=2, max_length=32)
    label: str = Field(..., min_length=2, max_length=60)
    order_cutoff_at: str = Field(..., pattern=_TIME_PATTERN)
    collect_start_at: str = Field(..., pattern=_TIME_PATTERN)
    pickup_start_at: str = Field(..., pattern=_TIME_PATTERN)
    pickup_end_at: str = Field(..., pattern=_TIME_PATTERN)
    reminder_at: str = Field(..., pattern=_TIME_PATTERN)
    is_active: bool = True


class DeliverySlotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    label: str
    order_cutoff_at: str
    collect_start_at: str
    pickup_start_at: str
    pickup_end_at: str
    reminder_at: str
    is_active: bool


class ShipperCreate(BaseModel):
    user_id: uuid.UUID
    campus_ids: list[uuid.UUID] = Field(default_factory=list, max_length=50)
    basket_capacity_units: int = Field(default=30, ge=1, le=200)
    status: ShipperStatus = ShipperStatus.AVAILABLE


class ShipperCampusesUpdate(BaseModel):
    campus_ids: list[uuid.UUID] = Field(default_factory=list, max_length=50)


class ShipperOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    campus_ids: list[uuid.UUID] = Field(default_factory=list)
    basket_capacity_units: int
    status: ShipperStatus


class LockSnapshotRequest(BaseModel):
    slot_id: uuid.UUID
    service_date: date
    fee_rules: DeliveryFeeRules = Field(default_factory=DeliveryFeeRules)


class AllocationSnapshotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slot_id: uuid.UUID
    service_date: date
    campus_routes_json: dict[str, Any]
    station_config_json: dict[str, Any]
    shipper_assignment_json: dict[str, Any]
    fee_rules_json: dict[str, Any]
    locked_at: datetime


class MapBoundsConfig(BaseModel):
    """Cấu hình khung/đa giác bản đồ LHU lưu trong site_settings (key='map_bounds')."""

    center_lng: float = Field(default=106.8015, ge=-180.0, le=180.0, allow_inf_nan=False)
    center_lat: float = Field(default=10.9585, ge=-90.0, le=90.0, allow_inf_nan=False)
    zoom: float = Field(default=15.0, ge=1.0, le=22.0, allow_inf_nan=False)
    min_zoom: float | None = Field(default=12.0, ge=1.0, le=22.0, allow_inf_nan=False)
    max_zoom: float | None = Field(default=20.0, ge=1.0, le=22.0, allow_inf_nan=False)
    bounds: tuple[tuple[float, float], tuple[float, float]] | None = None
    polygon: list[tuple[float, float]] = Field(default_factory=list, max_length=200)

    @model_validator(mode="after")
    def validate_geometry(self) -> MapBoundsConfig:
        if (
            self.min_zoom is not None
            and self.max_zoom is not None
            and self.min_zoom > self.max_zoom
        ):
            raise ValueError("min_zoom không được lớn hơn max_zoom")
        if self.bounds is not None:
            (sw_lng, sw_lat), (ne_lng, ne_lat) = self.bounds
            validate_wgs84_pair(sw_lng, sw_lat)
            validate_wgs84_pair(ne_lng, ne_lat)
            if sw_lng >= ne_lng or sw_lat >= ne_lat:
                raise ValueError("Khung bounds phải theo thứ tự [Tây Nam, Đông Bắc]")
        for lng, lat in self.polygon:
            validate_wgs84_pair(lng, lat)
        return self


class CampusPreset(BaseModel):
    """Nhóm cơ sở lưu nhanh do Admin tự đặt tên (VD: 'Cụm chính', 'Tối KTX')."""

    id: str = Field(..., min_length=1, max_length=64)
    name: str = Field(..., min_length=1, max_length=80)
    campus_ids: list[uuid.UUID] = Field(..., min_length=1, max_length=50)
    description: str | None = Field(default=None, max_length=200)


class CampusPresetsUpdate(BaseModel):
    presets: list[CampusPreset] = Field(default_factory=list, max_length=30)


class SeedAllocationResult(BaseModel):
    stations_created: int = Field(..., ge=0)
    slots_created: int = Field(..., ge=0)
    total_stations: int = Field(..., ge=0)
    total_slots: int = Field(..., ge=0)


__all__ = [
    "AllocationSnapshotOut",
    "CampusPreset",
    "CampusPresetsUpdate",
    "CompartmentCode",
    "DeliveryFeeRules",
    "DeliverySlotCreate",
    "DeliverySlotOut",
    "LockSnapshotRequest",
    "MapBoundsConfig",
    "MapPinUpdate",
    "PickupStationCreate",
    "PickupStationOut",
    "SeedAllocationResult",
    "ShipperCampusesUpdate",
    "ShipperCreate",
    "ShipperOut",
]
