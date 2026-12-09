"""Phân quyền RBAC 4 vai trò ở phía Server khớp @lhu-mini-mart/shared-types."""

from __future__ import annotations

import uuid
from collections.abc import Callable
from enum import StrEnum

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict

from app.core.errors import ForbiddenError, UnauthorizedError
from app.core.security import decode_access_token


class UserRole(StrEnum):
    """4 vai trò khóa cứng khớp USER_ROLES trong packages/shared-types/src/auth.ts."""

    CUSTOMER = "CUSTOMER"
    VENDOR = "VENDOR"
    SHIPPER = "SHIPPER"
    ADMIN = "ADMIN"


class CurrentUser(BaseModel):
    """Danh tính người dùng đã xác thực từ JWT (immutable)."""

    model_config = ConfigDict(frozen=True)

    id: uuid.UUID
    role: UserRole
    email: str | None = None


_bearer_scheme = HTTPBearer(auto_error=False)


def _extract_user_from_token(token: str) -> CurrentUser:
    payload = decode_access_token(token)
    try:
        user_id = uuid.UUID(str(payload["sub"]))
        role = UserRole(str(payload["role"]))
    except (ValueError, KeyError) as exc:
        raise UnauthorizedError(
            message="Thông tin phiên đăng nhập không hợp lệ",
            code="INVALID_TOKEN_CLAIMS",
        ) from exc

    email_raw = payload.get("email")
    email = str(email_raw) if isinstance(email_raw, str) else None
    return CurrentUser(id=user_id, role=role, email=email)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> CurrentUser:
    """Dependency bắt buộc đăng nhập — trả 401 nếu thiếu hoặc token không hợp lệ."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError(
            message="Yêu cầu xác thực Bearer token",
            code="MISSING_TOKEN",
        )
    return _extract_user_from_token(credentials.credentials)


async def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> CurrentUser | None:
    """Dependency tùy chọn đăng nhập (dùng cho route công khai có cá nhân hóa)."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        return None
    return _extract_user_from_token(credentials.credentials)


def require_roles(*allowed_roles: UserRole) -> Callable[..., CurrentUser]:
    """Tạo FastAPI dependency kiểm tra quyền RBAC ở server (trả 403 nếu không đúng vai trò)."""
    if not allowed_roles:
        raise ValueError("require_roles cần ít nhất 1 vai trò hợp lệ")

    allowed_set = frozenset(allowed_roles)

    async def _role_guard(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in allowed_set:
            raise ForbiddenError(
                message="Tài khoản của bạn không có quyền truy cập chức năng này",
                code="INSUFFICIENT_ROLE",
                details={"required_roles": sorted(r.value for r in allowed_set)},
            )
        return user

    return _role_guard
