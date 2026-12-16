"""API Router cho module Payments & Đối soát 95%/5% (/api/v1/payments)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Header, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.events import event_bus, payment_order_channel
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.modules.payments import service
from app.modules.payments.schemas import (
    CreateSettlementBatchRequest,
    OrderVietQrOut,
    PaymentOut,
    PayVendorSettlementRequest,
    SepayWebhookPayload,
    SepayWebhookResult,
    SettlementBatchOut,
    VendorSettlementOut,
)

router = APIRouter(prefix="/api/v1/payments", tags=["Payments & Finance"])


@router.get("/orders/{order_id}/vietqr", response_model=ApiResponse[OrderVietQrOut])
async def get_vietqr_for_order(
    request: Request,
    order_id: uuid.UUID,
    actor: CurrentUser = Depends(require_roles(UserRole.CUSTOMER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[OrderVietQrOut]:
    data = await service.get_order_vietqr(db, order_id, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/orders/{order_id}/stream")
async def stream_order_payment_status(
    order_id: uuid.UUID,
    actor: CurrentUser = Depends(require_roles(UserRole.CUSTOMER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> StreamingResponse:
    """SSE realtime chờ xác nhận thanh toán VietQR cho 1 đơn hàng cụ thể."""
    await service.get_order_vietqr(db, order_id, actor)
    return StreamingResponse(
        event_bus.subscribe(payment_order_channel(str(order_id)), heartbeat_seconds=15.0),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/webhooks/sepay", response_model=ApiResponse[SepayWebhookResult])
async def sepay_webhook(
    request: Request,
    payload: SepayWebhookPayload,
    x_sepay_webhook_secret: str | None = Header(default=None, alias="X-Sepay-Webhook-Secret"),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[SepayWebhookResult]:
    data = await service.handle_sepay_webhook(
        db,
        payload,
        webhook_secret_header=x_sepay_webhook_secret,
        raw_headers=dict(request.headers),
    )
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/{payment_id}/cod-confirm", response_model=ApiResponse[PaymentOut])
async def confirm_cod(
    request: Request,
    payment_id: uuid.UUID,
    actor: CurrentUser = Depends(require_roles(UserRole.SHIPPER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[PaymentOut]:
    data = await service.confirm_cod_payment(db, payment_id, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/settlements/batches",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[SettlementBatchOut],
)
async def create_settlement_batch(
    request: Request,
    payload: CreateSettlementBatchRequest,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[SettlementBatchOut]:
    data = await service.create_settlement_batch(db, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/settlements/vendors/{settlement_id}/approve",
    response_model=ApiResponse[VendorSettlementOut],
)
async def approve_settlement(
    request: Request,
    settlement_id: uuid.UUID,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorSettlementOut]:
    data = await service.approve_vendor_settlement(db, settlement_id, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/settlements/vendors/{settlement_id}/pay",
    response_model=ApiResponse[VendorSettlementOut],
)
async def pay_settlement(
    request: Request,
    settlement_id: uuid.UUID,
    payload: PayVendorSettlementRequest,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorSettlementOut]:
    data = await service.pay_vendor_settlement(db, settlement_id, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))
