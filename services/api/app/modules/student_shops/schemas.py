"""Pydantic schemas cho Góc Sinh Viên LHU (STUDENT_SHOP) & kiểm duyệt 2 tầng."""

from __future__ import annotations

import uuid

from pydantic import BaseModel, Field, model_validator

from app.core.geo import validate_wgs84_pair
from app.modules.catalog.models import ProductOriginType
from app.modules.catalog.schemas import ProductOut
from app.modules.vendors.models import ApprovalStatus, FulfillmentMode
from app.modules.vendors.schemas import VendorOut


class StudentShopApplyRequest(BaseModel):
    name: str = Field(..., min_length=3, max_length=120)
    short_name: str = Field(..., min_length=2, max_length=32)
    student_faculty: str = Field(..., min_length=2, max_length=100)
    story: str = Field(..., min_length=10, max_length=600)
    student_card_photo_url: str | None = Field(default=None, max_length=500)
    cover_image_url: str | None = Field(default=None, max_length=500)
    campus_ids: list[uuid.UUID] = Field(..., min_length=1, max_length=20)
    supported_fulfillment: list[FulfillmentMode] = Field(
        default_factory=lambda: [FulfillmentMode.STATION_BATCH, FulfillmentMode.CAMPUS_MEETUP],
        min_length=1,
        max_length=2,
    )
    map_x: float | None = Field(default=None, ge=-180.0, le=180.0, allow_inf_nan=False)
    map_y: float | None = Field(default=None, ge=-90.0, le=90.0, allow_inf_nan=False)
    is_pinned: bool = False

    @model_validator(mode="after")
    def check_coords(self) -> StudentShopApplyRequest:
        validate_wgs84_pair(self.map_x, self.map_y, is_pinned=self.is_pinned)
        return self


class AdminReviewShopRequest(BaseModel):
    approval_status: ApprovalStatus
    approval_note: str | None = Field(default=None, max_length=300)
    commission_rate: float | None = Field(default=None, ge=0.0, le=0.3)


class StudentProductSubmitRequest(BaseModel):
    category_id: uuid.UUID
    name: str = Field(..., min_length=2, max_length=140)
    description: str | None = Field(default=None, max_length=500)
    base_price: int = Field(..., ge=1000, le=50_000_000)
    origin_type: ProductOriginType = ProductOriginType.HANDMADE
    stock_qty_simple: int = Field(default=10, ge=1, le=500)
    capacity_units: int = Field(default=1, ge=1, le=10)
    image_url: str | None = Field(default=None, max_length=500)
    gallery_urls: list[str] = Field(default_factory=list, max_length=8)
    quick_notes: list[str] = Field(default_factory=list, max_length=10)
    tags: list[str] = Field(default_factory=list, max_length=10)


class AdminModerateProductRequest(BaseModel):
    moderation_status: ApprovalStatus
    moderation_note: str | None = Field(default=None, max_length=300)


class MyStudentShopOut(BaseModel):
    shop: VendorOut | None
    products: list[ProductOut]
    pending_product_count: int
    approved_product_count: int
