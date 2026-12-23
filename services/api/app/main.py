"""Điểm khởi chạy FastAPI Application cho LHU Mini Mart (Modular Monolith)."""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from app.core.config import Settings, get_settings
from app.core.database import db_manager
from app.core.errors import ApiErrorPayload, ApiResponse, AppError
from app.core.middleware import RequestIdMiddleware, SecurityHeadersMiddleware
from app.core.rate_limit import RateLimitMiddleware
from app.core.redis import redis_manager
from app.core.scheduler import ops_scheduler
from app.core.storage import _resolve_local_root
from app.modules.ai_assistant.router import router as ai_router
from app.modules.allocation.router import router as allocation_router
from app.modules.auth.router import router as auth_router
from app.modules.blog.router import router as blog_router
from app.modules.campuses.router import router as campuses_router
from app.modules.catalog.router import router as catalog_router
from app.modules.catalog.router import vendor_router as vendor_catalog_router
from app.modules.deliveries.router import router as deliveries_router
from app.modules.inventory.router import router as inventory_router
from app.modules.media.router import router as media_router
from app.modules.notifications.router import router as notifications_router
from app.modules.ops.router import config_router
from app.modules.ops.router import router as ops_router
from app.modules.orders.router import router as orders_router
from app.modules.payments.router import router as payments_router
from app.modules.promotions.router import router as promotions_router
from app.modules.reviews.router import router as reviews_router
from app.modules.student_shops.router import router as student_shops_router
from app.modules.vendors.router import router as vendors_router

logger = logging.getLogger("lhu_mini_mart.api")


class HealthCheckComponents(BaseModel):
    database: str
    redis: str


class HealthPayload(BaseModel):
    status: Literal["ok", "degraded"]
    service: str
    version: str
    environment: str
    app_mode: Literal["SANDBOX", "LIVE"]
    checks: HealthCheckComponents


def create_app(settings: Settings | None = None) -> FastAPI:
    """Factory tạo FastAPI instance với đầy đủ middleware, exception handlers & lifespan."""
    cfg = settings or get_settings()

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        db_manager.init(cfg)
        await redis_manager.init(cfg)
        if cfg.ADMIN_EMAIL.strip() and cfg.ADMIN_PASSWORD.strip():
            try:
                from app.modules.auth.bootstrap import ensure_admin_account

                admin_res = await ensure_admin_account(cfg)
                logger.info(
                    "Admin bootstrap check: status=%s email=%s",
                    admin_res["status"],
                    admin_res["email"],
                )
            except Exception as exc:  # noqa: BLE001
                logger.warning(
                    "Admin bootstrap check skipped/failed (%s): %s",
                    type(exc).__name__,
                    exc,
                )
        if cfg.APP_ENV != "test":
            try:
                from app.modules.campuses.service import ensure_default_campuses

                campus_res = await ensure_default_campuses(cfg)
                logger.info(
                    "Default campuses check: created=%s total=%s",
                    campus_res.campuses_created,
                    campus_res.total_campuses,
                )
            except Exception as exc:  # noqa: BLE001
                logger.warning(
                    "Default campuses check skipped/failed (%s): %s",
                    type(exc).__name__,
                    exc,
                )
            try:
                from app.modules.allocation.service import ensure_default_allocation

                alloc_res = await ensure_default_allocation(cfg)
                logger.info(
                    "Default allocation check: stations_created=%s slots_created=%s "
                    "total_stations=%s total_slots=%s",
                    alloc_res.stations_created,
                    alloc_res.slots_created,
                    alloc_res.total_stations,
                    alloc_res.total_slots,
                )
            except Exception as exc:  # noqa: BLE001
                logger.warning(
                    "Default allocation check skipped/failed (%s): %s",
                    type(exc).__name__,
                    exc,
                )
            try:
                from app.modules.catalog.service import ensure_default_categories

                cat_res = await ensure_default_categories(cfg)
                logger.info(
                    "Default categories check: created=%s total=%s",
                    cat_res.created,
                    cat_res.total,
                )
            except Exception as exc:  # noqa: BLE001
                logger.warning(
                    "Default categories check skipped/failed (%s): %s",
                    type(exc).__name__,
                    exc,
                )
        if cfg.ENABLE_BACKGROUND_SCHEDULER and cfg.APP_ENV != "test":
            ops_scheduler.start()
        try:
            yield
        finally:
            await ops_scheduler.stop()
            await redis_manager.close()
            await db_manager.close()

    app = FastAPI(
        title=cfg.APP_NAME,
        version=cfg.APP_VERSION,
        lifespan=lifespan,
        docs_url=None if cfg.is_production else "/docs",
        redoc_url=None if cfg.is_production else "/redoc",
        openapi_url=None if cfg.is_production else "/openapi.json",
    )

    # Thứ tự add_middleware trong Starlette chạy ngược (LIFO):
    # Request đi qua: RequestId -> SecurityHeaders -> CORS -> RateLimit -> Router
    app.add_middleware(RateLimitMiddleware, settings=cfg)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origin_list,
        allow_origin_regex=(
            r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$"
            if cfg.APP_ENV == "development"
            else None
        ),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID", "Idempotency-Key"],
        expose_headers=[
            "X-Request-ID",
            "X-RateLimit-Limit",
            "X-RateLimit-Remaining",
            "X-RateLimit-Reset",
            "Retry-After",
        ],
    )
    app.add_middleware(SecurityHeadersMiddleware, settings=cfg)
    app.add_middleware(RequestIdMiddleware)

    @app.exception_handler(AppError)
    async def handle_app_error(request: Request, exc: AppError) -> JSONResponse:
        request_id = getattr(request.state, "request_id", None)
        payload = ApiErrorPayload(
            code=exc.code,
            message=exc.message,
            details=exc.details,
            request_id=request_id,
        )
        return JSONResponse(
            status_code=exc.status_code,
            content=payload.model_dump(exclude_none=True),
            headers=exc.headers,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        request_id = getattr(request.state, "request_id", None)
        issues = [
            {
                "loc": [str(part) for part in err.get("loc", ())],
                "msg": err.get("msg", "Invalid value"),
                "type": err.get("type", "validation_error"),
            }
            for err in exc.errors()
        ]
        payload = ApiErrorPayload(
            code="VALIDATION_ERROR",
            message="Dữ liệu đầu vào không hợp lệ",
            details={"issues": issues},
            request_id=request_id,
        )
        return JSONResponse(
            status_code=422,
            content=payload.model_dump(exclude_none=True),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        request_id = getattr(request.state, "request_id", None)
        logger.exception("Unhandled error [request_id=%s]: %s", request_id, exc)
        payload = ApiErrorPayload(
            code="INTERNAL_SERVER_ERROR",
            message="Đã xảy ra lỗi hệ thống, vui lòng thử lại sau",
            request_id=request_id,
        )
        return JSONResponse(
            status_code=500,
            content=payload.model_dump(exclude_none=True),
        )

    async def _health_handler(request: Request) -> JSONResponse:
        db_ok, db_detail = await db_manager.check_health()
        redis_ok, redis_detail = await redis_manager.check_health()
        overall_ok = db_ok and redis_ok

        data = HealthPayload(
            status="ok" if overall_ok else "degraded",
            service=cfg.APP_NAME,
            version=cfg.APP_VERSION,
            environment=cfg.APP_ENV,
            app_mode=cfg.APP_MODE,
            checks=HealthCheckComponents(
                database=db_detail,
                redis=redis_detail,
            ),
        )
        body = ApiResponse[HealthPayload](
            data=data,
            request_id=getattr(request.state, "request_id", None),
        )
        return JSONResponse(
            status_code=200 if overall_ok else 503,
            content=body.model_dump(exclude_none=True),
        )

    app.add_api_route("/health", _health_handler, methods=["GET"], tags=["Health"])
    app.add_api_route("/api/v1/health", _health_handler, methods=["GET"], tags=["Health"])

    # Đăng ký toàn bộ module nghiệp vụ (Core + Wave 1 Production Commercial)
    app.include_router(auth_router)
    app.include_router(campuses_router)
    app.include_router(vendors_router)
    app.include_router(catalog_router)
    app.include_router(vendor_catalog_router)
    app.include_router(inventory_router)
    app.include_router(promotions_router)
    app.include_router(allocation_router)
    app.include_router(orders_router)
    app.include_router(deliveries_router)
    app.include_router(payments_router)
    app.include_router(blog_router)
    app.include_router(ai_router)
    app.include_router(notifications_router)
    app.include_router(media_router)
    app.include_router(reviews_router)
    app.include_router(student_shops_router)
    app.include_router(ops_router)
    app.include_router(config_router)

    if cfg.MEDIA_STORAGE_BACKEND == "local":
        media_root = _resolve_local_root(cfg)
        app.mount("/media", StaticFiles(directory=str(media_root)), name="media")

    return app


app = create_app()
