"""Nghiệp vụ Promotions: CRUD, kiểm tra điều kiện áp mã & ghi nhận lượt dùng nguyên tử."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.errors import ConflictError, NotFoundError
from app.core.rbac import CurrentUser
from app.modules.auth.models import LhuVerifiedStatus, User
from app.modules.catalog.models import ProductSourceType
from app.modules.promotions.models import (
    DiscountType,
    Promotion,
    PromotionRedemption,
    PromotionScope,
)
from app.modules.promotions.schemas import (
    ApplyPromotionRequest,
    ApplyPromotionResult,
    PromotionCreate,
    PromotionOut,
    PromotionUpdate,
)


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


async def list_promotions(
    db: AsyncSession, *, include_inactive: bool = False
) -> list[PromotionOut]:
    stmt = select(Promotion).order_by(Promotion.created_at.desc())
    if not include_inactive:
        now = datetime.now(UTC)
        stmt = stmt.where(
            Promotion.is_active.is_(True),
            Promotion.starts_at <= now,
            Promotion.ends_at >= now,
        )
    rows = (await db.execute(stmt)).scalars().all()
    return [PromotionOut.model_validate(r) for r in rows]


async def create_promotion(
    db: AsyncSession, payload: PromotionCreate, admin: CurrentUser
) -> PromotionOut:
    existing = await db.execute(select(Promotion).where(Promotion.code == payload.code))
    if existing.scalar_one_or_none() is not None:
        raise ConflictError(
            message=f"Mã giảm giá '{payload.code}' đã tồn tại",
            code="PROMOTION_EXISTS",
        )

    promo = Promotion(
        code=payload.code,
        title=payload.title.strip(),
        discount_type=payload.discount_type.value,
        discount_value=payload.discount_value,
        max_discount_vnd=payload.max_discount_vnd,
        min_order_vnd=payload.min_order_vnd,
        scope=payload.scope.value,
        target_category_id=payload.target_category_id,
        target_product_id=payload.target_product_id,
        require_lhu_verified=payload.require_lhu_verified,
        usage_limit_total=payload.usage_limit_total,
        usage_limit_per_user=payload.usage_limit_per_user,
        starts_at=_as_utc(payload.starts_at),
        ends_at=_as_utc(payload.ends_at),
        is_active=payload.is_active,
    )
    db.add(promo)
    await db.flush()
    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="PROMOTION_CREATED",
        target_table="promotions",
        target_id=promo.id,
        payload_json={"code": promo.code, "discount_type": promo.discount_type},
    )
    await db.commit()
    await db.refresh(promo)
    return PromotionOut.model_validate(promo)


async def update_promotion(
    db: AsyncSession, promotion_id: uuid.UUID, payload: PromotionUpdate, admin: CurrentUser
) -> PromotionOut:
    promo = await db.get(Promotion, promotion_id)
    if promo is None:
        raise NotFoundError(message="Không tìm thấy mã giảm giá", code="PROMOTION_NOT_FOUND")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "ends_at" and value is not None:
            setattr(promo, field, _as_utc(value))
        else:
            setattr(promo, field, value)

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="PROMOTION_UPDATED",
        target_table="promotions",
        target_id=promo.id,
        payload_json={"is_active": promo.is_active},
    )
    await db.commit()
    await db.refresh(promo)
    return PromotionOut.model_validate(promo)


def _reject(code: str, subtotal_vnd: int, reason: str) -> ApplyPromotionResult:
    return ApplyPromotionResult(
        code=code,
        applied=False,
        discount_vnd=0,
        final_subtotal_vnd=subtotal_vnd,
        reason=reason,
    )


async def evaluate_promotion(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    payload: ApplyPromotionRequest,
) -> tuple[ApplyPromotionResult, Promotion | None]:
    """Đánh giá đầy đủ điều kiện áp mã giảm giá cho giỏ hàng hiện tại."""
    promo = (
        await db.execute(select(Promotion).where(Promotion.code == payload.code))
    ).scalar_one_or_none()

    if promo is None or not promo.is_active:
        return _reject(
            payload.code, payload.subtotal_vnd, "Mã giảm giá không tồn tại hoặc đã tắt"
        ), None

    now = datetime.now(UTC)
    if now < _as_utc(promo.starts_at):
        return _reject(
            payload.code, payload.subtotal_vnd, "Mã giảm giá chưa đến thời gian áp dụng"
        ), None
    if now > _as_utc(promo.ends_at):
        return _reject(payload.code, payload.subtotal_vnd, "Mã giảm giá đã hết hạn"), None

    if promo.require_lhu_verified:
        user = await db.get(User, user_id)
        if user is None or user.lhu_verified_status != LhuVerifiedStatus.VERIFIED.value:
            return (
                _reject(
                    payload.code,
                    payload.subtotal_vnd,
                    "Mã ưu đãi chỉ áp dụng cho thành viên LHU đã xác minh",
                ),
                None,
            )

    if payload.subtotal_vnd < promo.min_order_vnd:
        return (
            _reject(
                payload.code,
                payload.subtotal_vnd,
                f"Đơn hàng cần tối thiểu {promo.min_order_vnd:,}đ để áp dụng mã này",
            ),
            None,
        )

    if promo.usage_limit_total is not None and promo.used_count >= promo.usage_limit_total:
        return _reject(payload.code, payload.subtotal_vnd, "Mã giảm giá đã hết lượt sử dụng"), None

    user_used = (
        await db.execute(
            select(func.count(PromotionRedemption.id)).where(
                PromotionRedemption.promotion_id == promo.id,
                PromotionRedemption.user_id == user_id,
            )
        )
    ).scalar_one()
    if int(user_used) >= promo.usage_limit_per_user:
        return (
            _reject(
                payload.code,
                payload.subtotal_vnd,
                "Bạn đã sử dụng hết số lượt cho phép của mã này",
            ),
            None,
        )

    # Kiểm tra phạm vi áp dụng nếu client có gửi ngữ cảnh giỏ hàng
    scope = PromotionScope(promo.scope)
    if scope == PromotionScope.LHU_RETAIL and payload.source_types:
        if ProductSourceType.LHU_RETAIL not in payload.source_types:
            return _reject(
                payload.code, payload.subtotal_vnd, "Mã chỉ áp dụng cho hàng Kho LHU"
            ), None
    elif scope == PromotionScope.PARTNER_FOOD and payload.source_types:
        if ProductSourceType.PARTNER_FOOD not in payload.source_types:
            return (
                _reject(payload.code, payload.subtotal_vnd, "Mã chỉ áp dụng cho món Quán đối tác"),
                None,
            )
    elif scope == PromotionScope.CATEGORY and payload.category_ids:
        if promo.target_category_id not in payload.category_ids:
            return (
                _reject(
                    payload.code, payload.subtotal_vnd, "Mã không áp dụng cho danh mục đã chọn"
                ),
                None,
            )
    elif (
        scope == PromotionScope.PRODUCT
        and payload.product_ids
        and promo.target_product_id not in payload.product_ids
    ):
        return (
            _reject(payload.code, payload.subtotal_vnd, "Mã không áp dụng cho sản phẩm đã chọn"),
            None,
        )

    # Tính số tiền giảm (làm tròn nguyên VNĐ, không vượt quá subtotal_vnd)
    if promo.discount_type == DiscountType.FIXED_VND.value:
        discount = min(promo.discount_value, payload.subtotal_vnd)
    else:
        discount = (payload.subtotal_vnd * promo.discount_value) // 100
        if promo.max_discount_vnd is not None:
            discount = min(discount, promo.max_discount_vnd)
        discount = min(discount, payload.subtotal_vnd)

    result = ApplyPromotionResult(
        code=promo.code,
        applied=True,
        discount_vnd=discount,
        final_subtotal_vnd=max(0, payload.subtotal_vnd - discount),
        reason=None,
    )
    return result, promo


async def redeem_promotion(
    db: AsyncSession,
    *,
    promotion_id: uuid.UUID,
    user_id: uuid.UUID,
    discount_vnd: int,
    order_id: uuid.UUID | None = None,
) -> PromotionRedemption:
    """Ghi nhận lượt dùng mã giảm giá nguyên tử (dùng trong transaction checkout ở T06)."""
    stmt = (
        update(Promotion)
        .where(
            Promotion.id == promotion_id,
            Promotion.is_active.is_(True),
            (Promotion.usage_limit_total.is_(None))
            | (Promotion.used_count < Promotion.usage_limit_total),
        )
        .values(used_count=Promotion.used_count + 1)
    )
    res = await db.execute(stmt)
    if res.rowcount == 0:
        raise ConflictError(
            message="Mã giảm giá đã hết lượt sử dụng",
            code="PROMOTION_EXHAUSTED",
        )

    redemption = PromotionRedemption(
        promotion_id=promotion_id,
        user_id=user_id,
        order_id=order_id,
        discount_vnd=discount_vnd,
    )
    db.add(redemption)
    return redemption


DEFAULT_PROMOTIONS: tuple[dict[str, Any], ...] = (
    {
        "code": "LHU10K",
        "title": "Giảm 10.000đ đơn từ 30k — Chào mừng Sinh viên LHU",
        "discount_type": DiscountType.FIXED_VND,
        "discount_value": 10000,
        "max_discount_vnd": None,
        "min_order_vnd": 30000,
        "scope": PromotionScope.ALL,
        "require_lhu_verified": False,
        "usage_limit_total": 500,
        "usage_limit_per_user": 10,
        "is_active": True,
    },
    {
        "code": "SINHVIEN",
        "title": "Giảm 15% (tối đa 15.000đ) ưu đãi Sinh viên",
        "discount_type": DiscountType.PERCENTAGE,
        "discount_value": 15,
        "max_discount_vnd": 15000,
        "min_order_vnd": 20000,
        "scope": PromotionScope.ALL,
        "require_lhu_verified": False,
        "usage_limit_total": 500,
        "usage_limit_per_user": 10,
        "is_active": True,
    },
)


async def seed_default_promotions(
    db: AsyncSession, admin: CurrentUser | None = None
) -> dict[str, Any]:
    """Khởi tạo idempotent 2 mã giảm giá mặc định (LHU10K, SINHVIEN) đang hoạt động."""
    now = datetime.now(UTC)
    starts_at = now - timedelta(hours=1)
    ends_at = now + timedelta(days=365)

    created = 0
    updated = 0
    codes: list[str] = []

    for spec in DEFAULT_PROMOTIONS:
        code = str(spec["code"])
        codes.append(code)
        existing = (
            await db.execute(select(Promotion).where(Promotion.code == code))
        ).scalar_one_or_none()

        if existing is None:
            promo = Promotion(
                code=code,
                title=str(spec["title"]),
                discount_type=spec["discount_type"].value,
                discount_value=int(spec["discount_value"]),
                max_discount_vnd=spec["max_discount_vnd"],
                min_order_vnd=int(spec["min_order_vnd"]),
                scope=spec["scope"].value,
                require_lhu_verified=bool(spec["require_lhu_verified"]),
                usage_limit_total=int(spec["usage_limit_total"]),
                usage_limit_per_user=int(spec["usage_limit_per_user"]),
                starts_at=starts_at,
                ends_at=ends_at,
                is_active=bool(spec["is_active"]),
            )
            db.add(promo)
            created += 1
        else:
            existing.title = str(spec["title"])
            existing.discount_type = spec["discount_type"].value
            existing.discount_value = int(spec["discount_value"])
            existing.max_discount_vnd = spec["max_discount_vnd"]
            existing.min_order_vnd = int(spec["min_order_vnd"])
            existing.scope = spec["scope"].value
            existing.require_lhu_verified = bool(spec["require_lhu_verified"])
            existing.usage_limit_total = int(spec["usage_limit_total"])
            existing.usage_limit_per_user = int(spec["usage_limit_per_user"])
            existing.is_active = True
            if _as_utc(existing.starts_at) > now:
                existing.starts_at = starts_at
            if _as_utc(existing.ends_at) < now + timedelta(days=30):
                existing.ends_at = ends_at
            updated += 1

    await db.flush()
    if admin is not None:
        await record_audit_log(
            db,
            actor_id=admin.id,
            actor_role=admin.role.value,
            action="PROMOTIONS_DEFAULT_SEEDED",
            target_table="promotions",
            target_id="default",
            payload_json={"created": created, "updated": updated, "codes": codes},
        )
    await db.commit()
    return {"created": created, "updated": updated, "codes": codes}
