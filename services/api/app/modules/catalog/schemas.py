"""Pydantic schemas cho module Catalog khớp packages/shared-types/src/catalog.ts."""

from __future__ import annotations

import re
import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.modules.catalog.models import ProductOriginType, ProductSourceType

_SLUG_RE = re.compile(r"^[a-z0-9-]+$")


def _validate_safe_url(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if not (
        cleaned.startswith("https://")
        or cleaned.startswith("http://")
        or cleaned.startswith("/")
    ):
        raise ValueError("URL ảnh chỉ chấp nhận giao thức http://, https:// hoặc đường dẫn /")
    return cleaned


def _validate_safe_url_list(values: list[str] | None) -> list[str] | None:
    if values is None:
        return None
    cleaned_list: list[str] = []
    for raw in values:
        safe = _validate_safe_url(raw)
        if safe and safe not in cleaned_list:
            cleaned_list.append(safe)
    return cleaned_list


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
    slug: str | None = Field(default=None, min_length=2, max_length=160)
    name: str = Field(..., min_length=2, max_length=140)
    description: str | None = Field(default=None, max_length=500)
    base_price: int = Field(..., ge=0, le=100_000_000)
    capacity_units: int = Field(default=1, ge=1, le=20)
    image_url: str | None = Field(default=None, max_length=500)
    gallery_urls: list[str] = Field(default_factory=list, max_length=8)
    seo_title: str | None = Field(default=None, max_length=160)
    seo_description: str | None = Field(default=None, max_length=320)
    quick_notes: list[str] = Field(default_factory=list, max_length=12)
    tags: list[str] = Field(default_factory=list, max_length=12)
    is_active: bool = True

    @field_validator("image_url")
    @classmethod
    def check_image_url(cls, value: str | None) -> str | None:
        return _validate_safe_url(value)

    @field_validator("gallery_urls")
    @classmethod
    def check_gallery_urls(cls, value: list[str]) -> list[str]:
        return _validate_safe_url_list(value) or []

    @model_validator(mode="after")
    def validate_sku_for_retail(self) -> ProductCreate:
        if self.source_type == ProductSourceType.LHU_RETAIL and not self.sku:
            raise ValueError("Sản phẩm Kho bán lẻ (LHU_RETAIL) bắt buộc có mã SKU")
        return self


class ProductUpdate(BaseModel):
    category_id: uuid.UUID | None = None
    slug: str | None = Field(default=None, min_length=2, max_length=160)
    name: str | None = Field(default=None, min_length=2, max_length=140)
    description: str | None = Field(default=None, max_length=500)
    base_price: int | None = Field(default=None, ge=0, le=100_000_000)
    capacity_units: int | None = Field(default=None, ge=1, le=20)
    image_url: str | None = Field(default=None, max_length=500)
    gallery_urls: list[str] | None = Field(default=None, max_length=8)
    seo_title: str | None = Field(default=None, max_length=160)
    seo_description: str | None = Field(default=None, max_length=320)
    quick_notes: list[str] | None = Field(default=None, max_length=12)
    tags: list[str] | None = Field(default=None, max_length=12)
    is_active: bool | None = None

    @field_validator("image_url")
    @classmethod
    def check_image_url(cls, value: str | None) -> str | None:
        return _validate_safe_url(value)

    @field_validator("gallery_urls")
    @classmethod
    def check_gallery_urls(cls, value: list[str] | None) -> list[str] | None:
        return _validate_safe_url_list(value)


class VendorProductCreate(BaseModel):
    """Payload gọn cho Quán đối tác / Admin tạo món qua /api/v1/vendor/products."""

    vendor_id: uuid.UUID | None = None
    category_id: uuid.UUID
    sku: str | None = Field(default=None, min_length=2, max_length=48)
    slug: str | None = Field(default=None, min_length=2, max_length=160)
    name: str = Field(..., min_length=2, max_length=140)
    description: str | None = Field(default=None, max_length=500)
    base_price: int = Field(..., ge=0, le=100_000_000)
    capacity_units: int = Field(default=1, ge=1, le=20)
    max_portions: int | None = Field(default=None, ge=0, le=5000)
    image_url: str | None = Field(default=None, max_length=500)
    gallery_urls: list[str] = Field(default_factory=list, max_length=8)
    quick_notes: list[str] = Field(default_factory=list, max_length=12)
    tags: list[str] = Field(default_factory=list, max_length=12)
    is_active: bool = True

    @field_validator("image_url")
    @classmethod
    def check_image_url(cls, value: str | None) -> str | None:
        return _validate_safe_url(value)

    @field_validator("gallery_urls")
    @classmethod
    def check_gallery_urls(cls, value: list[str]) -> list[str]:
        return _validate_safe_url_list(value) or []


class VendorProductUpdate(BaseModel):
    """Payload cho Quán đối tác / Admin cập nhật món qua /api/v1/vendor/products/{id}."""

    category_id: uuid.UUID | None = None
    slug: str | None = Field(default=None, min_length=2, max_length=160)
    name: str | None = Field(default=None, min_length=2, max_length=140)
    description: str | None = Field(default=None, max_length=500)
    base_price: int | None = Field(default=None, ge=0, le=100_000_000)
    capacity_units: int | None = Field(default=None, ge=1, le=20)
    max_portions: int | None = Field(default=None, ge=0, le=5000)
    image_url: str | None = Field(default=None, max_length=500)
    gallery_urls: list[str] | None = Field(default=None, max_length=8)
    quick_notes: list[str] | None = Field(default=None, max_length=12)
    tags: list[str] | None = Field(default=None, max_length=12)
    is_active: bool | None = None

    @field_validator("image_url")
    @classmethod
    def check_image_url(cls, value: str | None) -> str | None:
        return _validate_safe_url(value)

    @field_validator("gallery_urls")
    @classmethod
    def check_gallery_urls(cls, value: list[str] | None) -> list[str] | None:
        return _validate_safe_url_list(value)


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    vendor_id: uuid.UUID
    category_id: uuid.UUID
    source_type: ProductSourceType
    sku: str | None
    slug: str | None = None
    name: str
    description: str | None
    base_price: int
    capacity_units: int
    image_url: str | None
    gallery_urls: list[str] = Field(default_factory=list)
    seo_title: str | None = None
    seo_description: str | None = None
    quick_notes: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    rating_avg: float = 0.0
    review_count: int = 0
    sold_today: int = 0
    moderation_status: str = "APPROVED"
    moderation_note: str | None = None
    origin_type: ProductOriginType = ProductOriginType.STANDARD
    stock_qty_simple: int | None = None
    max_portions: int | None = None
    is_active: bool
    deleted_at: datetime | None = None


class ProductVendorSummary(BaseModel):
    id: uuid.UUID
    slug: str | None
    name: str
    short_name: str
    vendor_type: str
    vendor_status: str
    cover_image_url: str | None = None
    story: str | None = None


class ProductDetailOut(BaseModel):
    product: ProductOut
    category: CategoryOut
    vendor: ProductVendorSummary
    related_products: list[ProductOut]


class SeedCategoriesResult(BaseModel):
    created: int
    total: int
