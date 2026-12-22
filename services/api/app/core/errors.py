"""Chuẩn hóa phản hồi API & hệ thống ngoại lệ khớp @lhu-mini-mart/shared-types."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class ApiErrorPayload(BaseModel):
    """Khớp ApiErrorSchema trong packages/shared-types/src/common.ts."""

    code: str = Field(..., min_length=1, max_length=64)
    message: str = Field(..., min_length=1, max_length=500)
    details: dict[str, Any] | None = None
    request_id: str | None = Field(default=None, max_length=64)


class ApiResponse[T](BaseModel):
    """Khớp createApiResponseSchema trong packages/shared-types/src/common.ts."""

    success: Literal[True] = True
    data: T
    request_id: str | None = Field(default=None, max_length=64)


class PaginationMeta(BaseModel):
    """Khớp PaginationMetaSchema trong packages/shared-types/src/common.ts."""

    page: int = Field(..., ge=1)
    page_size: int = Field(..., ge=1, le=100)
    total_items: int = Field(..., ge=0)
    total_pages: int = Field(..., ge=0)


class PaginatedResponse[T](BaseModel):
    """Khớp createPaginatedResponseSchema trong packages/shared-types/src/common.ts."""

    success: Literal[True] = True
    data: list[T]
    meta: PaginationMeta
    request_id: str | None = Field(default=None, max_length=64)


class AppError(Exception):
    """Ngoại lệ nền tảng cho toàn bộ nghiệp vụ API."""

    def __init__(
        self,
        *,
        status_code: int,
        code: str,
        message: str,
        details: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details
        self.headers = headers or {}


class BadRequestError(AppError):
    def __init__(
        self,
        message: str = "Yêu cầu không hợp lệ",
        code: str = "BAD_REQUEST",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(status_code=400, code=code, message=message, details=details)


class UnauthorizedError(AppError):
    def __init__(
        self,
        message: str = "Chưa xác thực hoặc phiên đăng nhập đã hết hạn",
        code: str = "UNAUTHORIZED",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(
            status_code=401,
            code=code,
            message=message,
            details=details,
            headers={"WWW-Authenticate": "Bearer"},
        )


class ForbiddenError(AppError):
    def __init__(
        self,
        message: str = "Bạn không có quyền thực hiện thao tác này",
        code: str = "FORBIDDEN",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(status_code=403, code=code, message=message, details=details)


class NotFoundError(AppError):
    def __init__(
        self,
        message: str = "Không tìm thấy tài nguyên yêu cầu",
        code: str = "NOT_FOUND",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(status_code=404, code=code, message=message, details=details)


class ConflictError(AppError):
    def __init__(
        self,
        message: str = "Dữ liệu bị xung đột hoặc đã tồn tại",
        code: str = "CONFLICT",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(status_code=409, code=code, message=message, details=details)


class TooManyRequestsError(AppError):
    def __init__(
        self,
        retry_after_seconds: int,
        message: str = "Quá nhiều yêu cầu, vui lòng thử lại sau",
        code: str = "RATE_LIMITED",
        details: dict[str, Any] | None = None,
    ) -> None:
        merged_details: dict[str, Any] = {"retry_after_seconds": retry_after_seconds}
        if details:
            merged_details.update(details)
        super().__init__(
            status_code=429,
            code=code,
            message=message,
            details=merged_details,
            headers={"Retry-After": str(retry_after_seconds)},
        )


class ServiceUnavailableError(AppError):
    def __init__(
        self,
        message: str = "Dịch vụ tạm thời không khả dụng",
        code: str = "SERVICE_UNAVAILABLE",
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(status_code=503, code=code, message=message, details=details)
