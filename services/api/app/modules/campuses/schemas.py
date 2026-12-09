"""Pydantic schemas cho module Campuses khớp packages/shared-types/src/campus.ts."""

from __future__ import annotations

import re
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.modules.campuses.models import (
    CampusShortCode,
    CampusStatus,
    PickupLocationType,
)

_ZONE_CODE_RE = re.compile(r"^ZONE_[A-Z0-9_]{1,20}$")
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


class DeliveryZoneCreate(BaseModel):
    code: str = Field(..., min_length=6, max_length=25)
    name: str = Field(..., min_length=2, max_length=100)
    is_active: bool = True

    @field_validator("code")
    @classmethod
    def check_zone_code(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if not _ZONE_CODE_RE.match(cleaned):
            raise ValueError("Mã vùng phải theo dạng ZONE_A, ZONE_B...")
        return cleaned


class DeliveryZoneOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    name: str
    is_active: bool


class CampusCreate(BaseModel):
    short_code: CampusShortCode
    name: str = Field(..., min_length=2, max_length=120)
    zone_id: uuid.UUID | None = None
    status: CampusStatus = CampusStatus.LOCKED
    map_x: float
    map_y: float


class CampusUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    zone_id: uuid.UUID | None = None
    status: CampusStatus | None = None
    map_x: float | None = None
    map_y: float | None = None


class CampusOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    short_code: CampusShortCode
    name: str
    zone_id: uuid.UUID | None
    status: CampusStatus
    map_x: float
    map_y: float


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
    zones_created: int
    campuses_created: int
    total_campuses: int
