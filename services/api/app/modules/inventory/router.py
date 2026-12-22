"""API Router cho module Inventory (/api/v1/inventory)."""

from __future__ import annotations

import uuid
from datetime import date

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache_sync import apply_no_store_headers
from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.rbac import CurrentUser, UserRole, get_current_user, require_roles
from app.modules.inventory import service
from app.modules.inventory.schemas import (
    InventoryItemOut,
    InventoryUpsertRequest,
    SlotCapUpsertRequest,
    SlotItemCapOut,
    StockQuantityRequest,
)

router = APIRouter(prefix="/api/v1/inventory", tags=["Inventory"])


@router.get("/retail/{product_id}", response_model=ApiResponse[InventoryItemOut])
async def get_retail_stock(
    request: Request,
    response: Response,
    product_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[InventoryItemOut]:
    apply_no_store_headers(response)
    data = await service.get_retail_inventory(db, product_id)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.put("/retail/{product_id}", response_model=ApiResponse[InventoryItemOut])
async def upsert_retail_stock(
    request: Request,
    product_id: uuid.UUID,
    payload: InventoryUpsertRequest,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[InventoryItemOut]:
    data = await service.upsert_retail_inventory(db, product_id, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/retail/{product_id}/hold", response_model=ApiResponse[InventoryItemOut])
async def hold_retail(
    request: Request,
    product_id: uuid.UUID,
    payload: StockQuantityRequest,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[InventoryItemOut]:
    data = await service.hold_retail_stock(db, product_id, payload.qty)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/retail/{product_id}/release", response_model=ApiResponse[InventoryItemOut])
async def release_retail(
    request: Request,
    product_id: uuid.UUID,
    payload: StockQuantityRequest,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[InventoryItemOut]:
    data = await service.release_retail_hold(db, product_id, payload.qty)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/retail/{product_id}/commit", response_model=ApiResponse[InventoryItemOut])
async def commit_retail(
    request: Request,
    product_id: uuid.UUID,
    payload: StockQuantityRequest,
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[InventoryItemOut]:
    data = await service.commit_retail_hold(db, product_id, payload.qty)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/slot-caps", response_model=ApiResponse[list[SlotItemCapOut]])
async def get_slot_caps(
    request: Request,
    response: Response,
    service_date: date | None = Query(default=None),
    slot_id: uuid.UUID | None = Query(default=None),
    vendor_id: uuid.UUID | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[SlotItemCapOut]]:
    apply_no_store_headers(response)
    data = await service.list_slot_caps(
        db, service_date=service_date, slot_id=slot_id, vendor_id=vendor_id
    )
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.put("/slot-caps", response_model=ApiResponse[SlotItemCapOut])
async def upsert_slot_cap(
    request: Request,
    payload: SlotCapUpsertRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[SlotItemCapOut]:
    data = await service.upsert_slot_cap(db, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/slot-caps/{cap_id}/hold", response_model=ApiResponse[SlotItemCapOut])
async def hold_slot_cap(
    request: Request,
    cap_id: uuid.UUID,
    payload: StockQuantityRequest,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[SlotItemCapOut]:
    data = await service.hold_slot_portions(db, cap_id, payload.qty)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/slot-caps/{cap_id}/release", response_model=ApiResponse[SlotItemCapOut])
async def release_slot_cap(
    request: Request,
    cap_id: uuid.UUID,
    payload: StockQuantityRequest,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[SlotItemCapOut]:
    data = await service.release_slot_hold(db, cap_id, payload.qty)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/slot-caps/{cap_id}/commit", response_model=ApiResponse[SlotItemCapOut])
async def commit_slot_cap(
    request: Request,
    cap_id: uuid.UUID,
    payload: StockQuantityRequest,
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[SlotItemCapOut]:
    data = await service.commit_slot_hold(db, cap_id, payload.qty)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))
