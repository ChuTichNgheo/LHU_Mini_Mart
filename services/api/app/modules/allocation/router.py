"""API Router cho module Allocation (/api/v1/allocation)."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.modules.allocation import service
from app.modules.allocation.schemas import (
    AllocationSnapshotOut,
    DeliverySlotCreate,
    DeliverySlotOut,
    LockSnapshotRequest,
    PickupStationCreate,
    PickupStationOut,
    ShipperCreate,
    ShipperOut,
)

router = APIRouter(prefix="/api/v1/allocation", tags=["Allocation"])


@router.get("/stations", response_model=ApiResponse[list[PickupStationOut]])
async def get_stations(
    request: Request, db: AsyncSession = Depends(get_db)
) -> ApiResponse[list[PickupStationOut]]:
    return ApiResponse(
        data=await service.list_stations(db),
        request_id=getattr(request.state, "request_id", None),
    )


@router.post(
    "/stations",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[PickupStationOut],
)
async def create_station(
    request: Request,
    payload: PickupStationCreate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[PickupStationOut]:
    return ApiResponse(
        data=await service.create_station(db, payload, admin),
        request_id=getattr(request.state, "request_id", None),
    )


@router.get("/slots", response_model=ApiResponse[list[DeliverySlotOut]])
async def get_slots(
    request: Request, db: AsyncSession = Depends(get_db)
) -> ApiResponse[list[DeliverySlotOut]]:
    return ApiResponse(
        data=await service.list_slots(db),
        request_id=getattr(request.state, "request_id", None),
    )


@router.post(
    "/slots",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[DeliverySlotOut],
)
async def create_slot(
    request: Request,
    payload: DeliverySlotCreate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[DeliverySlotOut]:
    return ApiResponse(
        data=await service.create_slot(db, payload, admin),
        request_id=getattr(request.state, "request_id", None),
    )


@router.get("/shippers", response_model=ApiResponse[list[ShipperOut]])
async def get_shippers(
    request: Request,
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN, UserRole.SHIPPER)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[ShipperOut]]:
    return ApiResponse(
        data=await service.list_shippers(db),
        request_id=getattr(request.state, "request_id", None),
    )


@router.post(
    "/shippers",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[ShipperOut],
)
async def create_shipper(
    request: Request,
    payload: ShipperCreate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ShipperOut]:
    return ApiResponse(
        data=await service.create_shipper(db, payload, admin),
        request_id=getattr(request.state, "request_id", None),
    )


@router.post(
    "/snapshots/lock",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[AllocationSnapshotOut],
)
async def lock_snapshot(
    request: Request,
    payload: LockSnapshotRequest,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[AllocationSnapshotOut]:
    return ApiResponse(
        data=await service.lock_allocation_snapshot(db, payload, admin),
        request_id=getattr(request.state, "request_id", None),
    )


@router.get("/snapshots", response_model=ApiResponse[list[AllocationSnapshotOut]])
async def get_snapshots(
    request: Request,
    service_date: date | None = Query(default=None),
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[AllocationSnapshotOut]]:
    return ApiResponse(
        data=await service.list_snapshots(db, service_date=service_date),
        request_id=getattr(request.state, "request_id", None),
    )
