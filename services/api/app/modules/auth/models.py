"""ORM Model cho người dùng & xác thực thành viên LHU."""

from __future__ import annotations

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import Boolean, DateTime, Integer, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.core.rbac import UserRole


class LhuVerifiedStatus(StrEnum):
    """Khớp LHU_VERIFIED_STATUSES trong packages/shared-types/src/auth.ts."""

    UNVERIFIED = "UNVERIFIED"
    PENDING = "PENDING"
    VERIFIED = "VERIFIED"
    REJECTED = "REJECTED"


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng users — tài khoản chung cho 4 vai trò (CUSTOMER/VENDOR/SHIPPER/ADMIN)."""

    __tablename__ = "users"

    google_sub: Mapped[str | None] = mapped_column(
        String(128), unique=True, index=True, nullable=True
    )
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True, nullable=False)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    member_code: Mapped[str | None] = mapped_column(String(20), index=True, nullable=True)
    phone: Mapped[str | None] = mapped_column(String(15), nullable=True)
    role: Mapped[str] = mapped_column(String(20), default=UserRole.CUSTOMER.value, nullable=False)
    lhu_verified_status: Mapped[str] = mapped_column(
        String(20), default=LhuVerifiedStatus.UNVERIFIED.value, nullable=False
    )
    default_campus_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), nullable=True)
    default_location_id: Mapped[uuid.UUID | None] = mapped_column(Uuid(as_uuid=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    failed_login_attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
