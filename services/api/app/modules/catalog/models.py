"""ORM Models cho danh mục 4 ngành hàng & sản phẩm đa nguồn (Kho LHU vs Quán đối tác)."""

from __future__ import annotations

import uuid
from enum import StrEnum

from sqlalchemy import Boolean, ForeignKey, Integer, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin, UUIDPrimaryKeyMixin


class ProductSourceType(StrEnum):
    """Tách rõ 2 nguồn hàng theo quy tắc nghiệp vụ."""

    LHU_RETAIL = "LHU_RETAIL"
    PARTNER_FOOD = "PARTNER_FOOD"


class BudgetFilterTier(StrEnum):
    """3 mức lọc nhanh theo túi tiền sinh viên trên Customer PWA."""

    UNDER_20K = "UNDER_20K"
    FROM_20K_TO_35K = "FROM_20K_TO_35K"
    END_OF_MONTH = "END_OF_MONTH"


class Category(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng categories — 4 ngành cốt lõi (food, drinks, snacks, stationery) + mở rộng."""

    __tablename__ = "categories"

    slug: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    color_token: Mapped[str] = mapped_column(String(32), nullable=False)
    icon_name: Mapped[str] = mapped_column(String(40), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_core: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class Product(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng products — Giá gốc 0% tăng giá (Quán đối tác) hoặc giá bán lẻ Kho LHU."""

    __tablename__ = "products"

    vendor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("vendors.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    category_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("categories.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    source_type: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    sku: Mapped[str | None] = mapped_column(String(48), unique=True, index=True, nullable=True)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    base_price: Mapped[int] = mapped_column(Integer, nullable=False)
    capacity_units: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
