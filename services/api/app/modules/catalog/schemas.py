"""Pydantic schemas cho module Catalog khớp packages/shared-types/src/catalog.ts."""

from __future__ import annotations

import re
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.modules.catalog.models import ProductSourceType

_SLUG_RE = re.compile(r"^[a-z0-9-]+$")


def _validate_safe_url(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if not (cleaned.startswith("https://") or cleaned.startswith("http://")):
        raise ValueError("image_url chỉ chấp nhận giao thức http:// hoặc https://")
    return cleaned


class CategoryCreate(BaseModel):
    slug: str = Field(..., min_length=2, max_length=64)
    name: str = Field(..., min_length=2, max_length=80)
    color_token: str = Field(..., min_length=2, max_length=32)
    icon_name: str = Field(..., min_length=2, max_length=40)
    sort_order: int = Field(default=0, ge=0, le=1000)
    is_core: bool = False

    @field_validator("slug")
    @classmethod
    def check_slug(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not _SLUG_RE.match(cleaned):
            raise ValueError("Slug danh mục chỉ gồm chữ thường, số và dấu gạch ngang")
        return cleaned


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slug: str
    name: str
    color_token: str
    icon_name: str
    sort_order: int
    is_core: bool


class ProductCreate(BaseModel):
    vendor_id: uuid.UUID
    category_id: uuid.UUID
    source_type: ProductSourceType
    sku: str | None = Field(default=None, min_length=2, max_length=48)
    name: str = Field(..., min_length=2, max_length=140)
    description: str | None = Field(default=None, max_length=500)
    base_price: int = Field(..., ge=0, le=100_000_000)
    capacity_units: int = Field(default=1, ge=1, le=20)
    image_url: str | None = Field(default=None, max_length=500)
    is_active: bool = True

    @field_validator("image_url")
    @classmethod
    def check_image_url(cls, value: str | None) -> str | None:
        return _validate_safe_url(value)

    @model_validator(mode="after")
    def validate_sku_for_retail(self) -> ProductCreate:
        if self.source_type == ProductSourceType.LHU_RETAIL and not self.sku:
            raise ValueError("Sản phẩm Kho bán lẻ (LHU_RETAIL) bắt buộc có mã SKU")
        return self


class ProductUpdate(BaseModel):
    category_id: uuid.UUID | None = None
    name: str | None = Field(default=None, min_length=2, max_length=140)
    description: str | None = Field(default=None, max_length=500)
    base_price: int | None = Field(default=None, ge=0, le=100_000_000)
    capacity_units: int | None = Field(default=None, ge=1, le=20)
    image_url: str | None = Field(default=None, max_length=500)
    is_active: bool | None = None

    @field_validator("image_url")
    @classmethod
    def check_image_url(cls, value: str | None) -> str | None:
        return _validate_safe_url(value)


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    vendor_id: uuid.UUID
    category_id: uuid.UUID
    source_type: ProductSourceType
    sku: str | None
    name: str
    description: str | None
    base_price: int
    capacity_units: int
    image_url: str | None
    is_active: bool


class SeedCategoriesResult(BaseModel):
    created: int
    total: int
