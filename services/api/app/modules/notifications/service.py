"""Pydantic schemas & service cho module Notifications."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ForbiddenError, NotFoundError
from app.core.rbac import CurrentUser, UserRole
from app.modules.auth.models import User
from app.modules.notifications.models import (
    Notification,
    NotificationCategory,
    NotificationChannel,
)


class SendNotificationRequest(BaseModel):
    user_id: uuid.UUID
    channel: NotificationChannel = NotificationChannel.IN_APP
    category: NotificationCategory = NotificationCategory.ORDER_STATUS
    title: str = Field(..., min_length=2, max_length=140)
    body: str = Field(..., min_length=2, max_length=1000)


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    channel: NotificationChannel
    category: NotificationCategory
    title: str
    body: str
    is_read: bool
    read_at: datetime | None
    created_at: datetime


async def send_notification(db: AsyncSession, payload: SendNotificationRequest) -> NotificationOut:
    if await db.get(User, payload.user_id) is None:
        raise NotFoundError(message="Không tìm thấy người nhận thông báo", code="USER_NOT_FOUND")
    item = Notification(
        user_id=payload.user_id,
        channel=payload.channel.value,
        category=payload.category.value,
        title=payload.title.strip(),
        body=payload.body.strip(),
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return NotificationOut.model_validate(item)


async def list_my_notifications(db: AsyncSession, user_id: uuid.UUID) -> list[NotificationOut]:
    rows = (
        (
            await db.execute(
                select(Notification)
                .where(Notification.user_id == user_id)
                .order_by(Notification.created_at.desc())
                .limit(50)
            )
        )
        .scalars()
        .all()
    )
    return [NotificationOut.model_validate(r) for r in rows]


async def mark_notification_read(
    db: AsyncSession, notification_id: uuid.UUID, actor: CurrentUser
) -> NotificationOut:
    item = await db.get(Notification, notification_id)
    if item is None:
        raise NotFoundError(message="Không tìm thấy thông báo", code="NOTIFICATION_NOT_FOUND")
    if actor.role != UserRole.ADMIN and item.user_id != actor.id:
        raise ForbiddenError(message="Không có quyền thao tác thông báo này", code="FORBIDDEN")
    item.is_read = True
    item.read_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(item)
    return NotificationOut.model_validate(item)
