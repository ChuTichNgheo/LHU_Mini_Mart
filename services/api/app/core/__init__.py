"""Tầng hạ tầng dùng chung (Config, DB, Redis, Security, RBAC, Rate-Limit, Audit)."""

from app.core.audit import AuditLog, record_audit_log
from app.core.config import Settings, get_settings
from app.core.database import Base, TimestampMixin, UUIDPrimaryKeyMixin, db_manager, get_db
from app.core.errors import (
    ApiErrorPayload,
    ApiResponse,
    AppError,
    BadRequestError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
    PaginatedResponse,
    PaginationMeta,
    ServiceUnavailableError,
    TooManyRequestsError,
    UnauthorizedError,
)
from app.core.rate_limit import RateLimitMiddleware, rate_limit_dependency
from app.core.rbac import (
    CurrentUser,
    UserRole,
    get_current_user,
    get_optional_user,
    require_roles,
)
from app.core.redis import redis_manager
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    validate_strong_password,
    verify_password,
)

__all__ = [
    "ApiErrorPayload",
    "ApiResponse",
    "AppError",
    "AuditLog",
    "BadRequestError",
    "Base",
    "ConflictError",
    "CurrentUser",
    "ForbiddenError",
    "NotFoundError",
    "PaginatedResponse",
    "PaginationMeta",
    "RateLimitMiddleware",
    "ServiceUnavailableError",
    "Settings",
    "TimestampMixin",
    "TooManyRequestsError",
    "UUIDPrimaryKeyMixin",
    "UnauthorizedError",
    "UserRole",
    "create_access_token",
    "db_manager",
    "decode_access_token",
    "get_current_user",
    "get_db",
    "get_optional_user",
    "get_settings",
    "hash_password",
    "rate_limit_dependency",
    "record_audit_log",
    "redis_manager",
    "require_roles",
    "validate_strong_password",
    "verify_password",
]
