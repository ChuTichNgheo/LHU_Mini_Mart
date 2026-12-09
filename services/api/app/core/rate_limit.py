"""Middleware & Dependency giới hạn tốc độ (Rate-Limiting) chống brute-force / DoS."""

from __future__ import annotations

from collections.abc import Awaitable, Callable

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

from app.core.config import Settings, get_settings
from app.core.errors import ApiErrorPayload, TooManyRequestsError
from app.core.redis import RateLimitResult, redis_manager

_EXEMPT_PATHS = frozenset({"/health", "/api/v1/health"})


def get_client_ip(request: Request, trust_proxy_headers: bool = False) -> str:
    """Lấy IP client an toàn (chỉ tin X-Forwarded-For khi đứng sau reverse proxy tin cậy)."""
    if trust_proxy_headers:
        forwarded_for = request.headers.get("X-Forwarded-For")
        if forwarded_for:
            first_ip = forwarded_for.split(",")[0].strip()
            if first_ip:
                return first_ip
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def _apply_rate_limit_headers(response: Response, result: RateLimitResult) -> None:
    response.headers["X-RateLimit-Limit"] = str(result.limit)
    response.headers["X-RateLimit-Remaining"] = str(result.remaining)
    response.headers["X-RateLimit-Reset"] = str(result.reset_after_seconds)


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Middleware giới hạn tốc độ toàn cục theo IP cho toàn bộ API."""

    def __init__(self, app: ASGIApp, settings: Settings | None = None) -> None:
        super().__init__(app)
        self._settings = settings or get_settings()

    async def dispatch(
        self,
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        if request.url.path in _EXEMPT_PATHS or request.method == "OPTIONS":
            return await call_next(request)

        client_ip = get_client_ip(request, self._settings.TRUST_PROXY_HEADERS)
        key = f"rl:global:{client_ip}"
        result = await redis_manager.check_rate_limit(
            key=key,
            limit=self._settings.RATE_LIMIT_DEFAULT_PER_MIN,
            window_seconds=60,
        )

        if not result.allowed:
            request_id = getattr(request.state, "request_id", None)
            payload = ApiErrorPayload(
                code="RATE_LIMITED",
                message="Bạn đang gửi quá nhiều yêu cầu, vui lòng thử lại sau ít phút",
                details={"retry_after_seconds": result.reset_after_seconds},
                request_id=request_id,
            )
            response = JSONResponse(
                status_code=429,
                content=payload.model_dump(exclude_none=True),
                headers={"Retry-After": str(result.reset_after_seconds)},
            )
            _apply_rate_limit_headers(response, result)
            return response

        response = await call_next(request)
        _apply_rate_limit_headers(response, result)
        return response


def rate_limit_dependency(
    *,
    limit: int,
    window_seconds: int = 60,
    scope: str = "endpoint",
) -> Callable[[Request], Awaitable[RateLimitResult]]:
    """Tạo dependency rate-limit riêng cho các route nhạy cảm (login, contact, AI)."""

    async def _limiter(request: Request) -> RateLimitResult:
        cfg = get_settings()
        client_ip = get_client_ip(request, cfg.TRUST_PROXY_HEADERS)
        key = f"rl:{scope}:{client_ip}"
        result = await redis_manager.check_rate_limit(
            key=key,
            limit=limit,
            window_seconds=window_seconds,
        )
        if not result.allowed:
            raise TooManyRequestsError(retry_after_seconds=result.reset_after_seconds)
        return result

    return _limiter
