"""Pydantic schemas cho module Campuses khớp packages/shared-types/src/campus.ts."""

from __future__ import annotations

import re
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.geo import MapPinUpdate, validate_wgs84_pair
from app.modules.campuses.models import (
    CampusShortCode,
    CampusStatus,
    PickupLocationType,
)

_ROOM_CODE_RE = re.compile(r"^[A-Za-z0-9._-]+$")
_TIME_HHMM_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


class TimeWindowBlock(BaseModel):
    start: str = Field(..., pattern=_TIME_HHMM_RE.pattern)
    end: str = Field(..., pattern=_TIME_HHMM_RE.pattern)
    reason: str | None = Field(default=None, min_length=1, max_length=120)

    @model_validator(mode="after")
    def validate_range(self) -> TimeWindowBlock:
        if self.end <= self.start:
            raise ValueError("Thời điểm kết thúc phải lớn hơn thời điểm bắt đầu")
        return self


class CampusCreate(BaseModel):
    short_code: CampusShortCode
    name: str = Field(..., min_length=2, max_length=120)
    status: CampusStatus = CampusStatus.LOCKED
    map_x: float | None = Field(default=None, ge=-180.0, le=180.0, allow_inf_nan=False)
    map_y: float | None = Field(default=None, ge=-90.0, le=90.0, allow_inf_nan=False)
    is_pinned: bool = False

    @model_validator(mode="after")
    def check_coords(self) -> CampusCreate:
        validate_wgs84_pair(self.map_x, self.map_y, is_pinned=self.is_pinned)
        return self


class CampusUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    status: CampusStatus | None = None
    map_x: float | None = Field(default=None, ge=-180.0, le=180.0, allow_inf_nan=False)
    map_y: float | None = Field(default=None, ge=-90.0, le=90.0, allow_inf_nan=False)
    is_pinned: bool | None = None


class CampusBulkStatusUpdate(BaseModel):
    campus_ids: list[uuid.UUID] = Field(..., min_length=1, max_length=50)
    status: CampusStatus


class CampusOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    short_code: CampusShortCode
    name: str
    status: CampusStatus
    map_x: float | None
    map_y: float | None
    is_pinned: bool


class PickupLocationCreate(BaseModel):
    building: str = Field(..., min_length=1, max_length=40)
    room_code: str = Field(..., min_length=1, max_length=20)
    location_type: PickupLocationType
    delivery_enabled: bool | None = None
    drop_spot_note: str | None = Field(default=None, max_length=200)
    blocked_time_windows: list[TimeWindowBlock] = Field(default_factory=list)

    @field_validator("room_code")
    @classmethod
    def check_room_code(cls, value: str) -> str:
        cleaned = value.strip()
        if not _ROOM_CODE_RE.match(cleaned):
            raise ValueError("Mã phòng không được chứa ký tự đặc biệt")
        return cleaned

    @model_validator(mode="after")
    def enforce_lab_default_locked(self) -> PickupLocationCreate:
        # Luật nghiệp vụ: phòng LAB mặc định khóa giao hàng trừ khi có ghi chú điểm đặt ngoài phòng
        if self.delivery_enabled is None:
            self.delivery_enabled = self.location_type != PickupLocationType.LAB
        if (
            self.location_type == PickupLocationType.LAB
            and self.delivery_enabled
            and not (self.drop_spot_note and self.drop_spot_note.strip())
        ):
            raise ValueError(
                "Phòng LAB mặc định khóa giao hàng; cần ghi rõ drop_spot_note "
                "(VD: bàn ngoài hành lang) nếu bật"
            )
        return self


class PickupLocationUpdate(BaseModel):
    building: str | None = Field(default=None, min_length=1, max_length=40)
    location_type: PickupLocationType | None = None
    delivery_enabled: bool | None = None
    drop_spot_note: str | None = Field(default=None, max_length=200)
    blocked_time_windows: list[TimeWindowBlock] | None = None


class PickupLocationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    campus_id: uuid.UUID
    building: str
    room_code: str
    location_type: PickupLocationType
    delivery_enabled: bool
    drop_spot_note: str | None
    blocked_time_windows: list[TimeWindowBlock]


class LocationEligibilityOut(BaseModel):
    eligible: bool
    campus_short_code: CampusShortCode
    campus_status: CampusStatus
    room_code: str
    reason: str | None = None


class SeedCampusesResult(BaseModel):
    campuses_created: int
    total_campuses: int


__all__ = [
    "CampusBulkStatusUpdate",
    "CampusCreate",
    "CampusOut",
    "CampusUpdate",
    "LocationEligibilityOut",
    "MapPinUpdate",
    "PickupLocationCreate",
    "PickupLocationOut",
    "PickupLocationUpdate",
    "SeedCampusesResult",
    "TimeWindowBlock",
]
