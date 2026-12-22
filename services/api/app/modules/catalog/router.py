"""API Router cho module Catalog (/api/v1/catalog)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.modules.catalog import service
from app.modules.catalog.models import BudgetFilterTier, ProductSourceType
from app.modules.catalog.schemas import (
    CategoryCreate,
    CategoryOut,
    ProductCreate,
    ProductDetailOut,
    ProductOut,
    ProductUpdate,
    SeedCategoriesResult,
)

router = APIRouter(prefix="/api/v1/catalog", tags=["Catalog"])


@router.get("/categories", response_model=ApiResponse[list[CategoryOut]])
async def get_categories(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[CategoryOut]]:
    data = await service.list_categories(db)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/categories",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[CategoryOut],
)
async def create_category(
    request: Request,
    payload: CategoryCreate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[CategoryOut]:
    data = await service.create_category(db, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/categories/seed-core", response_model=ApiResponse[SeedCategoriesResult])
async def seed_categories(
    request: Request,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[SeedCategoriesResult]:
    data = await service.seed_core_categories(db, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/products", response_model=ApiResponse[list[ProductOut]])
async def get_products(
    request: Request,
    category_slug: str | None = Query(default=None),
    source_type: ProductSourceType | None = Query(default=None),
    vendor_id: uuid.UUID | None = Query(default=None),
    campus_id: uuid.UUID | None = Query(default=None),
    budget_tier: BudgetFilterTier | None = Query(default=None),
    q: str | None = Query(default=None, max_length=100),
    include_inactive: bool = Query(default=False),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[ProductOut]]:
    data = await service.list_products(
        db,
        category_slug=category_slug,
        source_type=source_type,
        vendor_id=vendor_id,
        campus_id=campus_id,
        budget_tier=budget_tier,
        q=q,
        only_active=not include_inactive,
    )
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/products/by-slug/{slug}", response_model=ApiResponse[ProductDetailOut])
async def get_product_by_slug(
    request: Request,
    slug: str,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ProductDetailOut]:
    data = await service.get_product_by_slug(db, slug)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/products/{product_id}", response_model=ApiResponse[ProductOut])
async def get_product(
    request: Request,
    product_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ProductOut]:
    data = await service.get_product(db, product_id)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/products",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[ProductOut],
)
async def create_product(
    request: Request,
    payload: ProductCreate,
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ProductOut]:
    data = await service.create_product(db, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.patch("/products/{product_id}", response_model=ApiResponse[ProductOut])
async def update_product(
    request: Request,
    product_id: uuid.UUID,
    payload: ProductUpdate,
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ProductOut]:
    data = await service.update_product(db, product_id, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))
