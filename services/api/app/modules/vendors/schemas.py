"""Pydantic schemas cho module Vendors khớp packages/shared-types/src/vendor.ts."""

from __future__ import annotations

import re
import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.geo import MapPinUpdate, validate_wgs84_pair
from app.modules.vendors.models import (
    ComplianceStatus,
    VendorConfirmationMode,
    VendorStatus,
    VendorType,
)

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_VN_PHONE_RE = re.compile(r"^0[35789]\d{8}$")


def mask_bank_account(raw_account: str | None) -> str | None:
    """Che số tài khoản nhận tiền trước khi trả về client (VD: 1900123456 -> ****3456)."""
    if not raw_account:
        return None
    cleaned = raw_account.strip()
    if len(cleaned) <= 4:
        return "****"
    return f"****{cleaned[-4:]}"


class VendorCreate(BaseModel):
    owner_user_id: uuid.UUID
    name: str = Field(..., min_length=2, max_length=120)
    short_name: str = Field(..., min_length=2, max_length=32)
    slug: str | None = Field(default=None, min_length=2, max_length=140)
    cover_image_url: str | None = Field(default=None, max_length=500)
    story: str | None = Field(default=None, max_length=600)
    vendor_type: VendorType = VendorType.PARTNER
    campus_ids: list[uuid.UUID] = Field(..., min_length=1, max_length=50)
    confirmation_mode: VendorConfirmationMode = VendorConfirmationMode.SELF_MANAGED
    vendor_status: VendorStatus = VendorStatus.OPEN
    total_portions_per_slot: int = Field(default=50, ge=0, le=5000)
    current_commission_rate: float = Field(default=0.05, ge=0.0, le=0.5)
    map_x: float | None = Field(default=None, ge=-180.0, le=180.0, allow_inf_nan=False)
    map_y: float | None = Field(default=None, ge=-90.0, le=90.0, allow_inf_nan=False)
    is_pinned: bool = False

    @field_validator("campus_ids")
    @classmethod
    def check_campus_ids_non_empty(cls, value: list[uuid.UUID]) -> list[uuid.UUID]:
        if not value:
            raise ValueError("Vui lòng chọn ít nhất 1 cơ sở phục vụ")
        return value

    @model_validator(mode="after")
    def check_coords(self) -> VendorCreate:
        validate_wgs84_pair(self.map_x, self.map_y, is_pinned=self.is_pinned)
        return self


class VendorCampusesUpdate(BaseModel):
    campus_ids: list[uuid.UUID] = Field(..., min_length=1, max_length=50)

    @field_validator("campus_ids")
    @classmethod
    def check_campus_ids_non_empty(cls, value: list[uuid.UUID]) -> list[uuid.UUID]:
        if not value:
            raise ValueError("Vui lòng chọn ít nhất 1 cơ sở phục vụ")
        return value


class VendorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    owner_user_id: uuid.UUID
    name: str
    short_name: str
    slug: str | None = None
    cover_image_url: str | None = None
    story: str | None = None
    vendor_type: VendorType
    campus_ids: list[uuid.UUID] = Field(default_factory=list)
    confirmation_mode: VendorConfirmationMode
    vendor_status: VendorStatus
    total_portions_per_slot: int
    current_commission_rate: float
    map_x: float | None = None
    map_y: float | None = None
    is_pinned: bool = False
    student_faculty: str | None = None
    approval_status: str = "APPROVED"
    approval_note: str | None = None
    supported_fulfillment: list[str] = Field(default_factory=lambda: ["STATION_BATCH"])


class VendorPublicDetailOut(BaseModel):
    vendor: VendorOut
    food_safety_status: ComplianceStatus
    is_verified_partner: bool
    products: list[dict]


class VendorStatusUpdate(BaseModel):
    vendor_status: VendorStatus
    reason: str | None = Field(default=None, max_length=200)


class VendorHybridModeUpdate(BaseModel):
    confirmation_mode: VendorConfirmationMode
    reason: str = Field(..., min_length=3, max_length=200)


class VendorCommissionUpdate(BaseModel):
    rate: float = Field(..., ge=0.0, le=0.5)
    reason: str = Field(..., min_length=3, max_length=200)


class VendorCommissionHistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    vendor_id: uuid.UUID
    rate: float
    effective_from: datetime
    effective_to: datetime | None


class VendorComplianceUpdate(BaseModel):
    ekyc_status: ComplianceStatus
    legal_entity_info: str | None = Field(default=None, max_length=300)
    food_safety_status: ComplianceStatus
    contract_signed_at: datetime | None = None
    payout_bank_code: str | None = Field(default=None, min_length=2, max_length=32)
    payout_bank_account: str | None = Field(default=None, min_length=6, max_length=40)


class VendorComplianceOut(BaseModel):
    """Khớp VendorComplianceSchema trong packages/shared-types/src/vendor.ts."""

    vendor_id: uuid.UUID
    ekyc_status: ComplianceStatus
    legal_entity_info: str | None
    food_safety_status: ComplianceStatus
    contract_signed_at: datetime | None
    payout_bank_code: str | None
    payout_bank_account_masked: str | None
    is_eligible: bool


class VendorAccountProvisionRequest(BaseModel):
    """Admin tạo quán đối tác & cấp tài khoản đăng nhập (User role=VENDOR) trong 1 bước."""

    owner_full_name: str = Field(..., min_length=2, max_length=120)
    owner_email: str = Field(..., max_length=254)
    owner_phone: str | None = Field(default=None, max_length=15)
    initial_password: str | None = Field(default=None, min_length=8, max_length=128)
    name: str = Field(..., min_length=2, max_length=120)
    short_name: str = Field(..., min_length=2, max_length=32)
    vendor_type: VendorType = VendorType.PARTNER
    campus_ids: list[uuid.UUID] = Field(..., min_length=1, max_length=50)
    confirmation_mode: VendorConfirmationMode = VendorConfirmationMode.SELF_MANAGED
    total_portions_per_slot: int = Field(default=50, ge=0, le=5000)
    current_commission_rate: float = Field(default=0.05, ge=0.0, le=0.5)
    map_x: float | None = Field(default=None, ge=-180.0, le=180.0, allow_inf_nan=False)
    map_y: float | None = Field(default=None, ge=-90.0, le=90.0, allow_inf_nan=False)
    is_pinned: bool = False

    @field_validator("campus_ids")
    @classmethod
    def check_campus_ids_non_empty(cls, value: list[uuid.UUID]) -> list[uuid.UUID]:
        if not value:
            raise ValueError("Vui lòng chọn ít nhất 1 cơ sở phục vụ")
        return value

    @model_validator(mode="after")
    def check_coords(self) -> VendorAccountProvisionRequest:
        validate_wgs84_pair(self.map_x, self.map_y, is_pinned=self.is_pinned)
        return self

    @field_validator("owner_email")
    @classmethod
    def check_owner_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not _EMAIL_RE.match(cleaned) or len(cleaned) > 254:
            raise ValueError("Địa chỉ email tài khoản quán không hợp lệ")
        return cleaned

    @field_validator("owner_phone")
    @classmethod
    def check_owner_phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        if not _VN_PHONE_RE.match(cleaned):
            raise ValueError("Số điện thoại Việt Nam không hợp lệ (10 số, bắt đầu 03/05/07/08/09)")
        return cleaned


class VendorOwnerAccountOut(BaseModel):
    user_id: uuid.UUID
    email: str
    full_name: str
    phone: str | None
    is_active: bool
    locked_until: datetime | None
    created_at: datetime


class AdminVendorAccountOut(BaseModel):
    vendor: VendorOut
    account: VendorOwnerAccountOut
    compliance: VendorComplianceOut | None = None


class VendorAccountProvisionOut(BaseModel):
    vendor: VendorOut
    account: VendorOwnerAccountOut
    issued_password: str


class VendorAccountStatusUpdate(BaseModel):
    is_active: bool
    pause_vendor_when_locking: bool = True
    reason: str | None = Field(default=None, max_length=200)


class VendorPasswordResetRequest(BaseModel):
    new_password: str | None = Field(default=None, min_length=8, max_length=128)
    reason: str | None = Field(default=None, max_length=200)


class VendorPasswordResetOut(BaseModel):
    vendor_id: uuid.UUID
    owner_email: str
    issued_password: str
    unlocked_account: bool


__all__ = [
    "AdminVendorAccountOut",
    "MapPinUpdate",
    "VendorAccountProvisionOut",
    "VendorAccountProvisionRequest",
    "VendorAccountStatusUpdate",
    "VendorCampusesUpdate",
    "VendorCommissionHistoryOut",
    "VendorCommissionUpdate",
    "VendorComplianceOut",
    "VendorComplianceUpdate",
    "VendorCreate",
    "VendorHybridModeUpdate",
    "VendorOut",
    "VendorOwnerAccountOut",
    "VendorPasswordResetOut",
    "VendorPasswordResetRequest",
    "VendorPublicDetailOut",
    "VendorStatusUpdate",
    "mask_bank_account",
]
