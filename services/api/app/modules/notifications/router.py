"""API Router cho module Notifications (/api/v1/notifications)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.rbac import CurrentUser, UserRole, get_current_user, require_roles
from app.modules.notifications import service
from app.modules.notifications.service import NotificationOut, SendNotificationRequest

router = APIRouter(prefix="/api/v1/notifications", tags=["Notifications"])


@router.get("", response_model=ApiResponse[list[NotificationOut]])
async def get_my_notifications(
    request: Request,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[NotificationOut]]:
    data = await service.list_my_notifications(db, user.id)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/send",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[NotificationOut],
)
async def send_notification(
    request: Request,
    payload: SendNotificationRequest,
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN, UserRole.SHIPPER)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[NotificationOut]:
    data = await service.send_notification(db, payload)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.patch("/{notification_id}/read", response_model=ApiResponse[NotificationOut])
async def mark_read(
    request: Request,
    notification_id: uuid.UUID,
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[NotificationOut]:
    data = await service.mark_notification_read(db, notification_id, user)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))
