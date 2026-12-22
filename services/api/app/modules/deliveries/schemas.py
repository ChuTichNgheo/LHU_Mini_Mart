"""Pydantic schemas cho module Deliveries khớp packages/shared-types/src/order.ts."""

from __future__ import annotations

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.deliveries.models import DeliveryTaskType, PickupTicketStatus


class ShipperCheckpointType(StrEnum):
    COLLECTING_AT_VENDOR = "COLLECTING_AT_VENDOR"
    COLLECTED_VENDOR = "COLLECTED_VENDOR"
    HEADING_TO_STATION = "HEADING_TO_STATION"
    AT_STATION = "AT_STATION"


class RecordShipperCheckpointRequest(BaseModel):
    shipper_id: uuid.UUID | None = None
    checkpoint_type: ShipperCheckpointType
    target_id: uuid.UUID
    slot_id: uuid.UUID | None = None
    basket_used_units: int | None = Field(default=None, ge=0, le=500)
    note: str | None = Field(default=None, max_length=160)


class ShipperCheckpointOut(BaseModel):
    shipper_id: uuid.UUID
    checkpoint_type: ShipperCheckpointType
    target_id: uuid.UUID
    target_kind: Literal["VENDOR", "STATION"]
    target_name: str
    label: str
    lat: float | None
    lng: float | None
    basket_used_units: int
    basket_capacity_units: int
    updated_at: datetime


class IssuePickupTicketRequest(BaseModel):
    order_id: uuid.UUID
    station_id: uuid.UUID
    preferred_compartment: Literal["A", "B", "C", "D", "E", "F"] | None = None


class HandoverTicketRequest(BaseModel):
    verify_pin: str = Field(..., pattern=r"^\d{4}$")


class FallbackDropRequest(BaseModel):
    fallback_photo_url: str = Field(..., min_length=10, max_length=500)

    @field_validator("fallback_photo_url")
    @classmethod
    def validate_safe_url(cls, value: str) -> str:
        cleaned = value.strip()
        if not (cleaned.startswith("https://") or cleaned.startswith("http://")):
            raise ValueError("URL ảnh xác nhận phải dùng giao thức http:// hoặc https://")
        return cleaned


class PickupTicketOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    order_id: uuid.UUID
    station_id: uuid.UUID
    slot_id: uuid.UUID
    compartment: str
    pickup_code: str
    verify_pin: str
    status: PickupTicketStatus
    fallback_photo_url: str | None
    handed_over_at: datetime | None


class CreateDeliveryTaskRequest(BaseModel):
    slot_id: uuid.UUID
    shipper_id: uuid.UUID
    task_type: DeliveryTaskType
    vendor_order_id: uuid.UUID


class CompleteDeliveryTaskRequest(BaseModel):
    verified_label_ok: bool = True


class DeliveryTaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slot_id: uuid.UUID
    shipper_id: uuid.UUID
    task_type: DeliveryTaskType
    vendor_order_id: uuid.UUID
    verified_label_ok: bool
    completed_at: datetime | None


class ShipperBasketStatusOut(BaseModel):
    shipper_id: uuid.UUID
    slot_id: uuid.UUID
    used_units: int
    max_units: int
    utilization_percent: float
    status: Literal["OK", "NEAR_FULL", "FULL"]
