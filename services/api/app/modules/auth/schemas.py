"""Pydantic schemas cho module Auth khớp packages/shared-types/src/auth.ts."""

from __future__ import annotations

import re
import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.rbac import UserRole
from app.modules.auth.models import LhuVerifiedStatus

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_MEMBER_CODE_RE = re.compile(r"^[A-Za-z0-9]{5,20}$")
_VN_PHONE_RE = re.compile(r"^0[35789]\d{8}$")


def _normalize_email(value: str) -> str:
    cleaned = value.strip().lower()
    if not _EMAIL_RE.match(cleaned) or len(cleaned) > 254:
        raise ValueError("Địa chỉ email không hợp lệ")
    return cleaned


def _validate_member_code(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if not _MEMBER_CODE_RE.match(cleaned):
        raise ValueError("Mã MSSV/MGV chỉ gồm 5-20 ký tự chữ/số")
    return cleaned


def _validate_vn_phone(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if not _VN_PHONE_RE.match(cleaned):
        raise ValueError("Số điện thoại Việt Nam không hợp lệ (10 số, bắt đầu 03/05/07/08/09)")
    return cleaned


class RegisterRequest(BaseModel):
    email: str = Field(..., max_length=254)
    password: str = Field(..., min_length=1, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=120)
    member_code: str | None = Field(default=None, max_length=20)
    phone: str | None = Field(default=None, max_length=15)
    default_campus_id: uuid.UUID | None = None

    @field_validator("email")
    @classmethod
    def check_email(cls, value: str) -> str:
        return _normalize_email(value)

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Họ tên phải có ít nhất 2 ký tự")
        return cleaned

    @field_validator("member_code")
    @classmethod
    def check_member_code(cls, value: str | None) -> str | None:
        return _validate_member_code(value)

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        return _validate_vn_phone(value)


class PasswordLoginRequest(BaseModel):
    email: str = Field(..., max_length=254)
    password: str = Field(..., min_length=1, max_length=128)
    captcha_token: str | None = Field(default=None, min_length=1, max_length=2048)

    @field_validator("email")
    @classmethod
    def check_email(cls, value: str) -> str:
        return _normalize_email(value)


class GoogleOAuthLoginRequest(BaseModel):
    id_token: str = Field(..., min_length=20, max_length=4096)


class UpdateProfileRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    member_code: str | None = Field(default=None, max_length=20)
    phone: str | None = Field(default=None, max_length=15)
    default_campus_id: uuid.UUID | None = None
    default_location_id: uuid.UUID | None = None

    @field_validator("member_code")
    @classmethod
    def check_member_code(cls, value: str | None) -> str | None:
        return _validate_member_code(value)

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        return _validate_vn_phone(value)


class VerifyMemberRequest(BaseModel):
    lhu_verified_status: Literal[LhuVerifiedStatus.VERIFIED, LhuVerifiedStatus.REJECTED]
    note: str | None = Field(default=None, max_length=200)


class UserProfileOut(BaseModel):
    """Khớp UserProfileSchema trong packages/shared-types/src/auth.ts."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    full_name: str
    member_code: str | None
    phone: str | None
    role: UserRole
    lhu_verified_status: LhuVerifiedStatus
    default_campus_id: uuid.UUID | None
    default_location_id: uuid.UUID | None
    created_at: datetime


class PublicUserSummaryOut(BaseModel):
    """Khớp PublicUserSummarySchema (Privacy-by-Design — cấm lộ MSSV/SĐT/họ tên đầy đủ)."""

    id: uuid.UUID
    display_name: str
    role: UserRole


class AuthTokenResponse(BaseModel):
    """Khớp AuthTokenResponseSchema trong packages/shared-types/src/auth.ts."""

    access_token: str
    token_type: Literal["Bearer"] = "Bearer"
    expires_in_seconds: int
    user: UserProfileOut


class AuthPublicConfigOut(BaseModel):
    """Khớp AuthPublicConfigSchema trong packages/shared-types/src/auth.ts."""

    google_oauth_enabled: bool
    google_client_id: str | None = None
    captcha_provider: str
    captcha_required_after_failures: int
    max_failed_login_attempts: int
    account_lockout_minutes: int


class AdminUserAccountOut(BaseModel):
    """Thông tin tài khoản vận hành dành cho Admin (không bao giờ trả password_hash)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    full_name: str
    phone: str | None
    role: UserRole
    lhu_verified_status: LhuVerifiedStatus
    is_active: bool
    failed_login_attempts: int
    locked_until: datetime | None
    created_at: datetime


class AdminCreateStaffUserRequest(BaseModel):
    """Admin tạo tài khoản VENDOR hoặc SHIPPER thật (không cho tạo thêm ADMIN qua API)."""

    email: str = Field(..., max_length=254)
    full_name: str = Field(..., min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=15)
    role: Literal[UserRole.VENDOR, UserRole.SHIPPER]
    password: str | None = Field(default=None, min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def check_email(cls, value: str) -> str:
        return _normalize_email(value)

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Họ tên phải có ít nhất 2 ký tự")
        return cleaned

    @field_validator("phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        return _validate_vn_phone(value)


class AdminCreateStaffUserOut(BaseModel):
    account: AdminUserAccountOut
    issued_password: str


class AdminUpdateUserStatusRequest(BaseModel):
    is_active: bool
    reason: str | None = Field(default=None, max_length=200)


class AdminResetUserPasswordRequest(BaseModel):
    new_password: str | None = Field(default=None, min_length=8, max_length=128)
    reason: str | None = Field(default=None, max_length=200)


class AdminResetUserPasswordOut(BaseModel):
    user_id: uuid.UUID
    email: str
    issued_password: str
    unlocked_account: bool
