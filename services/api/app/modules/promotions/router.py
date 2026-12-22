"""API Router cho module Promotions (/api/v1/promotions)."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.feature_flags import require_feature_flag
from app.core.rbac import CurrentUser, UserRole, get_current_user, require_roles
from app.modules.promotions import service
from app.modules.promotions.schemas import (
    ApplyPromotionRequest,
    ApplyPromotionResult,
    PromotionCreate,
    PromotionOut,
    PromotionUpdate,
)

router = APIRouter(prefix="/api/v1/promotions", tags=["Promotions"])

_require_promotions = require_feature_flag("enable_promotions")


@router.get(
    "",
    response_model=ApiResponse[list[PromotionOut]],
    dependencies=[Depends(_require_promotions)],
)
async def get_promotions(
    request: Request,
    include_inactive: bool = Query(default=False),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[PromotionOut]]:
    data = await service.list_promotions(db, include_inactive=include_inactive)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[PromotionOut],
)
async def create_promotion(
    request: Request,
    payload: PromotionCreate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[PromotionOut]:
    data = await service.create_promotion(db, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/seed-default",
    response_model=ApiResponse[dict[str, Any]],
)
async def seed_default_promotions(
    request: Request,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[dict[str, Any]]:
    data = await service.seed_default_promotions(db, admin=admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.patch("/{promotion_id}", response_model=ApiResponse[PromotionOut])
async def update_promotion(
    request: Request,
    promotion_id: uuid.UUID,
    payload: PromotionUpdate,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[PromotionOut]:
    data = await service.update_promotion(db, promotion_id, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/apply",
    response_model=ApiResponse[ApplyPromotionResult],
    dependencies=[Depends(_require_promotions)],
)
async def apply_promotion(
    request: Request,
    payload: ApplyPromotionRequest,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[ApplyPromotionResult]:
    result, _promo = await service.evaluate_promotion(db, user_id=user.id, payload=payload)
    return ApiResponse(data=result, request_id=getattr(request.state, "request_id", None))
