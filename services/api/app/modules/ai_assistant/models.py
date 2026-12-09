"""ORM Model cho trí nhớ tên món & giá cũ riêng từng quán (vendor_dish_memory)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, UniqueConstraint, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, UUIDPrimaryKeyMixin


class VendorDishMemory(UUIDPrimaryKeyMixin, Base):
    """Trí nhớ món ăn riêng biệt của từng quán (cấm dùng chung liên quán)."""

    __tablename__ = "vendor_dish_memory"
    __table_args__ = (
        UniqueConstraint("vendor_id", "dish_name_normalized", name="uq_vendor_dish_memory_name"),
    )

    vendor_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("vendors.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    dish_name_normalized: Mapped[str] = mapped_column(String(120), nullable=False)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    last_confirmed_price: Mapped[int] = mapped_column(Integer, nullable=False)
    sample_image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
        server_default=func.now(),
        nullable=False,
    )
