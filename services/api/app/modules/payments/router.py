"""API Router cho module Payments & Đối soát 95%/5% (/api/v1/payments)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Header, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.modules.payments import service
from app.modules.payments.schemas import (
    CreateSettlementBatchRequest,
    PaymentOut,
    PayVendorSettlementRequest,
    SepayWebhookPayload,
    SepayWebhookResult,
    SettlementBatchOut,
    VendorSettlementOut,
)

router = APIRouter(prefix="/api/v1/payments", tags=["Payments & Finance"])


@router.post("/webhooks/sepay", response_model=ApiResponse[SepayWebhookResult])
async def sepay_webhook(
    request: Request,
    payload: SepayWebhookPayload,
    x_sepay_webhook_secret: str | None = Header(default=None, alias="X-Sepay-Webhook-Secret"),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[SepayWebhookResult]:
    data = await service.handle_sepay_webhook(
        db, payload, webhook_secret_header=x_sepay_webhook_secret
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
