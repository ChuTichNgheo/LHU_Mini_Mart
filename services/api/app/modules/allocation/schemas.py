"""Pydantic schemas cho module Allocation khớp packages/shared-types/src/campus.ts."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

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
    zone_id: uuid.UUID
    campus_id: uuid.UUID
    name: str = Field(..., min_length=2, max_length=120)
    compartments: list[CompartmentCode] = Field(
        default=["A", "B", "C", "D", "E", "F"], min_length=1, max_length=6
    )
    status: StationStatus = StationStatus.OPEN
    map_x: float
    map_y: float


class PickupStationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    zone_id: uuid.UUID
    campus_id: uuid.UUID
    name: str
    compartments: list[CompartmentCode]
    status: StationStatus
    map_x: float
    map_y: float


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
    zone_id: uuid.UUID
    basket_capacity_units: int = Field(default=30, ge=1, le=200)
    status: ShipperStatus = ShipperStatus.AVAILABLE


class ShipperOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    zone_id: uuid.UUID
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
    zone_config_json: dict[str, Any]
    station_config_json: dict[str, Any]
    shipper_assignment_json: dict[str, Any]
    fee_rules_json: dict[str, Any]
    locked_at: datetime
