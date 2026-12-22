"""API Router cho module Orders (/api/v1/orders)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.feature_flags import require_feature_flag
from app.core.rbac import CurrentUser, UserRole, get_current_user, require_roles
from app.modules.orders import service
from app.modules.orders.schemas import (
    CreateOrderRequest,
    OrderItemOut,
    OrderOut,
    ShortageReportRequest,
    VendorOrderFeedItemOut,
    VendorOrderOut,
)

router = APIRouter(prefix="/api/v1/orders", tags=["Orders"])

_require_student_shop = require_feature_flag("enable_student_shop")


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[OrderOut],
)
async def create_order(
    request: Request,
    payload: CreateOrderRequest,
    customer: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[OrderOut]:
    data = await service.create_order(db, payload, customer)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("", response_model=ApiResponse[list[OrderOut]])
async def list_orders(
    request: Request,
    actor: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[OrderOut]]:
    data = await service.list_orders(db, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/vendor-orders/mine", response_model=ApiResponse[list[VendorOrderFeedItemOut]])
async def list_my_vendor_orders(
    request: Request,
    vendor_id: uuid.UUID | None = Query(default=None),
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[VendorOrderFeedItemOut]]:
    data = await service.list_my_vendor_orders(db, actor, vendor_id=vendor_id)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/{order_id}", response_model=ApiResponse[OrderOut])
async def get_order(
    request: Request,
    order_id: uuid.UUID,
    actor: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[OrderOut]:
    data = await service.get_order(db, order_id, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/vendor-orders/{vendor_order_id}/confirm",
    response_model=ApiResponse[VendorOrderOut],
)
async def confirm_vendor_order(
    request: Request,
    vendor_order_id: uuid.UUID,
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorOrderOut]:
    data = await service.confirm_vendor_order(db, vendor_order_id, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/vendor-orders/{vendor_order_id}/ready",
    response_model=ApiResponse[VendorOrderOut],
)
async def ready_vendor_order(
    request: Request,
    vendor_order_id: uuid.UUID,
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorOrderOut]:
    data = await service.mark_vendor_order_ready(db, vendor_order_id, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/vendor-orders/{vendor_order_id}/meetup-handover",
    response_model=ApiResponse[VendorOrderOut],
    dependencies=[Depends(_require_student_shop)],
)
async def meetup_handover(
    request: Request,
    vendor_order_id: uuid.UUID,
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorOrderOut]:
    data = await service.mark_meetup_handover(db, vendor_order_id, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/vendor-orders/{vendor_order_id}/meetup-confirm",
    response_model=ApiResponse[VendorOrderOut],
    dependencies=[Depends(_require_student_shop)],
)
async def meetup_confirm(
    request: Request,
    vendor_order_id: uuid.UUID,
    actor: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorOrderOut]:
    data = await service.confirm_meetup_received(db, vendor_order_id, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/order-items/{order_item_id}/shortage",
    response_model=ApiResponse[OrderItemOut],
)
async def report_shortage(
    request: Request,
    order_item_id: uuid.UUID,
    payload: ShortageReportRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[OrderItemOut]:
    data = await service.report_item_shortage(db, order_item_id, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))
