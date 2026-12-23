"""API Router cho module Allocation (/api/v1/allocation)."""

from __future__ import annotations

import uuid
from datetime import date

from fastapi import APIRouter, Depends, Query, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache_sync import apply_no_store_headers
from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.geo import MapPinUpdate
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.modules.allocation import service
from app.modules.allocation.schemas import (
    AllocationSnapshotOut,
    CampusPreset,
    CampusPresetsUpdate,
    DeliverySlotCreate,
    DeliverySlotOut,
    LockSnapshotRequest,
    MapBoundsConfig,
    PickupStationCreate,
    PickupStationOut,
    SeedAllocationResult,
    ShipperCampusesUpdate,
    ShipperCreate,
    ShipperOut,
)

router = APIRouter(prefix="/api/v1/allocation", tags=["Allocation"])


@router.post("/seed-default", response_model=ApiResponse[SeedAllocationResult])
async def seed_default_allocation(
    request: Request,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[SeedAllocationResult]:
    return ApiResponse(
        data=await service.seed_default_allocation(db, admin),
        request_id=getattr(request.state, "request_id", None),
    )


@router.get("/stations", response_model=ApiResponse[list[PickupStationOut]])
async def get_stations(
    request: Request,
    response: Response,
    campus_id: uuid.UUID | None = Query(default=None),
    is_pinned: bool | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[PickupStationOut]]:
    apply_no_store_headers(response)
    return ApiResponse(
        data=await service.list_stations(db, campus_id=campus_id, is_pinned=is_pinned),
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


@router.patch("/stations/{station_id}/pin", response_model=ApiResponse[PickupStationOut])
async def pin_station(
    request: Request,
    station_id: uuid.UUID,
    payload: MapPinUpdate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[PickupStationOut]:
    return ApiResponse(
        data=await service.update_station_pin(db, station_id, payload, admin),
        request_id=getattr(request.state, "request_id", None),
    )


@router.get("/slots", response_model=ApiResponse[list[DeliverySlotOut]])
async def get_slots(
    request: Request, response: Response, db: AsyncSession = Depends(get_db)
) -> ApiResponse[list[DeliverySlotOut]]:
    apply_no_store_headers(response)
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
    response: Response,
    campus_id: uuid.UUID | None = Query(default=None),
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN, UserRole.SHIPPER)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[ShipperOut]]:
    apply_no_store_headers(response)
    return ApiResponse(
        data=await service.list_shippers(db, campus_id=campus_id),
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


@router.put("/shippers/{shipper_id}/campuses", response_model=ApiResponse[ShipperOut])
async def update_shipper_campuses(
    request: Request,
    shipper_id: uuid.UUID,
    payload: ShipperCampusesUpdate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ShipperOut]:
    return ApiResponse(
        data=await service.update_shipper_campuses(db, shipper_id, payload, admin),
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


@router.get("/map-bounds", response_model=ApiResponse[MapBoundsConfig])
async def get_map_bounds(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[MapBoundsConfig]:
    return ApiResponse(
        data=await service.get_map_bounds(db),
        request_id=getattr(request.state, "request_id", None),
    )


@router.put("/map-bounds", response_model=ApiResponse[MapBoundsConfig])
async def put_map_bounds(
    request: Request,
    payload: MapBoundsConfig,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[MapBoundsConfig]:
    return ApiResponse(
        data=await service.update_map_bounds(db, payload, admin),
        request_id=getattr(request.state, "request_id", None),
    )


@router.get("/campus-presets", response_model=ApiResponse[list[CampusPreset]])
async def get_campus_presets(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[CampusPreset]]:
    return ApiResponse(
        data=await service.list_campus_presets(db),
        request_id=getattr(request.state, "request_id", None),
    )


@router.put("/campus-presets", response_model=ApiResponse[list[CampusPreset]])
async def put_campus_presets(
    request: Request,
    payload: CampusPresetsUpdate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[CampusPreset]]:
    return ApiResponse(
        data=await service.update_campus_presets(db, payload, admin),
        request_id=getattr(request.state, "request_id", None),
    )
