"""Pydantic schemas cho module Promotions khớp packages/shared-types/src/promotion.ts."""

from __future__ import annotations

import re
import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.modules.catalog.models import ProductSourceType
from app.modules.promotions.models import DiscountType, PromotionScope

_PROMO_CODE_RE = re.compile(r"^[A-Z0-9_-]{3,32}$")


def _normalize_promo_code(value: str) -> str:
    cleaned = value.strip().upper()
    if not _PROMO_CODE_RE.match(cleaned):
        raise ValueError("Mã giảm giá gồm 3-32 ký tự chữ hoa, số, gạch dưới hoặc gạch ngang")
    return cleaned


class PromotionCreate(BaseModel):
    code: str = Field(..., min_length=3, max_length=32)
    title: str = Field(..., min_length=2, max_length=120)
    discount_type: DiscountType
    discount_value: int = Field(..., gt=0, le=100_000_000)
    max_discount_vnd: int | None = Field(default=None, ge=0, le=100_000_000)
    min_order_vnd: int = Field(default=0, ge=0, le=100_000_000)
    scope: PromotionScope = PromotionScope.ALL
    target_category_id: uuid.UUID | None = None
    target_product_id: uuid.UUID | None = None
    require_lhu_verified: bool = True
    usage_limit_total: int | None = Field(default=None, gt=0)
    usage_limit_per_user: int = Field(default=1, gt=0, le=100)
    starts_at: datetime
    ends_at: datetime
    is_active: bool = True

    @field_validator("code")
    @classmethod
    def check_code(cls, value: str) -> str:
        return _normalize_promo_code(value)

    @model_validator(mode="after")
    def validate_business_rules(self) -> PromotionCreate:
        if self.discount_type == DiscountType.PERCENTAGE and self.discount_value > 100:
            raise ValueError("Mức giảm theo phần trăm không được vượt quá 100%")
        if self.ends_at <= self.starts_at:
            raise ValueError("Thời điểm hết hạn phải lớn hơn thời điểm bắt đầu")
        if self.scope == PromotionScope.CATEGORY and self.target_category_id is None:
            raise ValueError("Mã phạm vi CATEGORY cần chọn target_category_id")
        if self.scope == PromotionScope.PRODUCT and self.target_product_id is None:
            raise ValueError("Mã phạm vi PRODUCT cần chọn target_product_id")
        return self


class PromotionUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=120)
    max_discount_vnd: int | None = Field(default=None, ge=0, le=100_000_000)
    min_order_vnd: int | None = Field(default=None, ge=0, le=100_000_000)
    usage_limit_total: int | None = Field(default=None, gt=0)
    usage_limit_per_user: int | None = Field(default=None, gt=0, le=100)
    ends_at: datetime | None = None
    is_active: bool | None = None


class PromotionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    title: str
    discount_type: DiscountType
    discount_value: int
    max_discount_vnd: int | None
    min_order_vnd: int
    scope: PromotionScope
    target_category_id: uuid.UUID | None
    target_product_id: uuid.UUID | None
    require_lhu_verified: bool
    usage_limit_total: int | None
    usage_limit_per_user: int
    used_count: int
    starts_at: datetime
    ends_at: datetime
    is_active: bool


class ApplyPromotionRequest(BaseModel):
    code: str = Field(..., min_length=3, max_length=32)
    subtotal_vnd: int = Field(..., ge=0, le=100_000_000)
    source_types: list[ProductSourceType] = Field(default_factory=list)
    category_ids: list[uuid.UUID] = Field(default_factory=list)
    product_ids: list[uuid.UUID] = Field(default_factory=list)

    @field_validator("code")
    @classmethod
    def check_code(cls, value: str) -> str:
        return _normalize_promo_code(value)


class ApplyPromotionResult(BaseModel):
    """Khớp ApplyPromotionResultSchema trong packages/shared-types/src/promotion.ts."""

    code: str
    applied: bool
    discount_vnd: int
    final_subtotal_vnd: int
    reason: str | None = None
