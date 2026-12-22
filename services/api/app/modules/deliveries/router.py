"""API Router cho module Deliveries (/api/v1/deliveries)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.modules.deliveries import service
from app.modules.deliveries.schemas import (
    CompleteDeliveryTaskRequest,
    CreateDeliveryTaskRequest,
    DeliveryTaskOut,
    FallbackDropRequest,
    HandoverTicketRequest,
    IssuePickupTicketRequest,
    PickupTicketOut,
    RecordShipperCheckpointRequest,
    ShipperBasketStatusOut,
    ShipperCheckpointOut,
)

router = APIRouter(prefix="/api/v1/deliveries", tags=["Deliveries"])


@router.post(
    "/tickets",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[PickupTicketOut],
)
async def issue_ticket(
    request: Request,
    payload: IssuePickupTicketRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.SHIPPER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[PickupTicketOut]:
    data = await service.issue_pickup_ticket(db, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/orders/{order_id}/ticket", response_model=ApiResponse[PickupTicketOut])
async def get_customer_order_ticket(
    request: Request,
    order_id: uuid.UUID,
    actor: CurrentUser = Depends(
        require_roles(UserRole.CUSTOMER, UserRole.VENDOR, UserRole.SHIPPER, UserRole.ADMIN)
    ),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[PickupTicketOut]:
    data = await service.get_or_issue_customer_ticket(db, order_id, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/tickets/{ticket_id}/handover", response_model=ApiResponse[PickupTicketOut])
async def handover_ticket(
    request: Request,
    ticket_id: uuid.UUID,
    payload: HandoverTicketRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.SHIPPER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[PickupTicketOut]:
    data = await service.handover_pickup_ticket(db, ticket_id, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/tickets/{ticket_id}/fallback-drop", response_model=ApiResponse[PickupTicketOut])
async def fallback_drop(
    request: Request,
    ticket_id: uuid.UUID,
    payload: FallbackDropRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.SHIPPER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[PickupTicketOut]:
    data = await service.fallback_drop_ticket(db, ticket_id, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/tasks",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[DeliveryTaskOut],
)
async def create_task(
    request: Request,
    payload: CreateDeliveryTaskRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.SHIPPER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[DeliveryTaskOut]:
    data = await service.create_delivery_task(db, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/tasks/{task_id}/complete", response_model=ApiResponse[DeliveryTaskOut])
async def complete_task(
    request: Request,
    task_id: uuid.UUID,
    payload: CompleteDeliveryTaskRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.SHIPPER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[DeliveryTaskOut]:
    data = await service.complete_delivery_task(db, task_id, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get(
    "/shippers/{shipper_id}/slots/{slot_id}/basket",
    response_model=ApiResponse[ShipperBasketStatusOut],
)
async def get_basket_status(
    request: Request,
    shipper_id: uuid.UUID,
    slot_id: uuid.UUID,
    _actor: CurrentUser = Depends(require_roles(UserRole.SHIPPER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ShipperBasketStatusOut]:
    data = await service.get_shipper_basket_status(db, shipper_id, slot_id)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/checkpoints", response_model=ApiResponse[list[ShipperCheckpointOut]])
async def list_checkpoints(
    request: Request,
    _actor: CurrentUser = Depends(require_roles(UserRole.SHIPPER, UserRole.ADMIN)),
) -> ApiResponse[list[ShipperCheckpointOut]]:
    data = service.list_shipper_checkpoints()
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/checkpoints", response_model=ApiResponse[ShipperCheckpointOut])
async def record_checkpoint(
    request: Request,
    payload: RecordShipperCheckpointRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.SHIPPER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ShipperCheckpointOut]:
    data = await service.record_shipper_checkpoint(db, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))
