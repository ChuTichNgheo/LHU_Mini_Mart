"""Pydantic schemas cho module Vendors khớp packages/shared-types/src/vendor.ts."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.modules.vendors.models import (
    ComplianceStatus,
    VendorConfirmationMode,
    VendorStatus,
    VendorType,
)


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
    zone_id: uuid.UUID
    confirmation_mode: VendorConfirmationMode = VendorConfirmationMode.SELF_MANAGED
    vendor_status: VendorStatus = VendorStatus.OPEN
    total_portions_per_slot: int = Field(default=50, ge=0, le=5000)
    current_commission_rate: float = Field(default=0.05, ge=0.0, le=0.5)
    map_x: float
    map_y: float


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
    zone_id: uuid.UUID
    confirmation_mode: VendorConfirmationMode
    vendor_status: VendorStatus
    total_portions_per_slot: int
    current_commission_rate: float
    map_x: float
    map_y: float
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
