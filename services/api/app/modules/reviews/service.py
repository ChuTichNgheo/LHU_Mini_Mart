"""Nghiệp vụ Verified Reviews: chỉ khách đã nhận đơn mới chấm sao & tự đồng bộ sao vàng SEO."""

from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.errors import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.core.rbac import CurrentUser
from app.modules.auth.models import User
from app.modules.catalog.models import Product
from app.modules.orders.models import Order, OrderItem, OrderStatus, VendorOrder
from app.modules.reviews.models import ProductReview, ReviewStatus
from app.modules.reviews.schemas import (
    CreateReviewRequest,
    ProductReviewSummaryOut,
    ReviewOut,
    ReviewStatusUpdate,
)

_ELIGIBLE_ORDER_STATUSES = {
    OrderStatus.AT_STATION.value,
    OrderStatus.COMPLETED.value,
    OrderStatus.FALLBACK_DROPPED.value,
}


def _anonymize_author_name(full_name: str) -> str:
    """Hiển thị tên thân thiện mà vẫn bảo vệ quyền riêng tư (VD: Nguyễn Minh Khoa -> Minh K.)."""
    parts = [p for p in full_name.strip().split() if p]
    if not parts:
        return "Sinh viên LHU"
    if len(parts) == 1:
        return parts[0][:40]
    return f"{parts[-1]} {parts[0][0].upper()}."


async def _recompute_product_rating(db: AsyncSession, product_id: uuid.UUID) -> None:
    row = (
        await db.execute(
            select(
                func.count(ProductReview.id),
                func.avg(ProductReview.rating),
            ).where(
                ProductReview.product_id == product_id,
                ProductReview.status == ReviewStatus.PUBLISHED.value,
            )
        )
    ).one()
    count = int(row[0] or 0)
    avg = round(float(row[1]), 2) if row[1] is not None else 0.0

    product = await db.get(Product, product_id)
    if product is not None:
        product.review_count = count
        product.rating_avg = avg


async def list_product_reviews(
    db: AsyncSession, product_id: uuid.UUID, *, limit: int = 30
) -> ProductReviewSummaryOut:
    product = await db.get(Product, product_id)
    if product is None:
        raise NotFoundError(message="Không tìm thấy sản phẩm", code="PRODUCT_NOT_FOUND")

    rows = (
        (
            await db.execute(
                select(ProductReview)
                .where(
                    ProductReview.product_id == product_id,
                    ProductReview.status == ReviewStatus.PUBLISHED.value,
                )
                .order_by(ProductReview.created_at.desc())
                .limit(limit)
            )
        )
        .scalars()
        .all()
    )

    breakdown = {"5": 0, "4": 0, "3": 0, "2": 0, "1": 0}
    for r in rows:
        key = str(r.rating)
        if key in breakdown:
            breakdown[key] += 1

    return ProductReviewSummaryOut(
        product_id=product_id,
        rating_avg=product.rating_avg,
        review_count=product.review_count,
        breakdown=breakdown,
        reviews=[ReviewOut.model_validate(r) for r in rows],
    )


async def create_verified_review(
    db: AsyncSession, payload: CreateReviewRequest, customer: CurrentUser
) -> ReviewOut:
    order = await db.get(Order, payload.order_id)
    if order is None:
        raise NotFoundError(message="Không tìm thấy đơn hàng", code="ORDER_NOT_FOUND")
    if order.customer_id != customer.id:
        raise ForbiddenError(
            message="Bạn chỉ có thể đánh giá món thuộc đơn hàng của chính mình",
            code="REVIEW_ORDER_FORBIDDEN",
        )
    if order.order_status not in _ELIGIBLE_ORDER_STATUSES:
        raise BadRequestError(
            message="Chỉ có thể đánh giá sau khi đơn đã tới trạm hoặc hoàn tất nhận hàng",
            code="ORDER_NOT_ELIGIBLE_FOR_REVIEW",
        )

    # Kiểm tra sản phẩm thực sự có trong đơn hàng này
    has_item = (
        await db.execute(
            select(OrderItem.id)
            .join(VendorOrder, VendorOrder.id == OrderItem.vendor_order_id)
            .where(
                VendorOrder.order_id == order.id,
                OrderItem.product_id == payload.product_id,
            )
            .limit(1)
        )
    ).scalar_one_or_none()
    if has_item is None:
        raise BadRequestError(
            message="Sản phẩm này không nằm trong đơn hàng đã chọn",
            code="PRODUCT_NOT_IN_ORDER",
        )

    dup = (
        await db.execute(
            select(ProductReview.id).where(
                ProductReview.order_id == payload.order_id,
                ProductReview.product_id == payload.product_id,
            )
        )
    ).scalar_one_or_none()
    if dup is not None:
        raise ConflictError(
            message="Bạn đã đánh giá món này cho đơn hàng này rồi",
            code="REVIEW_ALREADY_EXISTS",
        )

    user = await db.get(User, customer.id)
    display_name = _anonymize_author_name(user.full_name if user else "Sinh viên LHU")

    review = ProductReview(
        product_id=payload.product_id,
        order_id=payload.order_id,
        user_id=customer.id,
        author_display_name=display_name,
        rating=payload.rating,
        comment=payload.comment.strip() if payload.comment else None,
        photo_urls=payload.photo_urls,
        is_verified_purchase=True,
        status=ReviewStatus.PUBLISHED.value,
    )
    db.add(review)
    await db.flush()
    await _recompute_product_rating(db, payload.product_id)

    await record_audit_log(
        db,
        actor_id=customer.id,
        actor_role=customer.role.value,
        action="PRODUCT_REVIEW_CREATED",
        target_table="product_reviews",
        target_id=review.id,
        payload_json={"product_id": str(payload.product_id), "rating": payload.rating},
    )
    await db.commit()
    await db.refresh(review)
    return ReviewOut.model_validate(review)


async def list_reviews_admin(
    db: AsyncSession, *, status_filter: ReviewStatus | None = None, limit: int = 50
) -> list[ReviewOut]:
    stmt = select(ProductReview).order_by(ProductReview.created_at.desc()).limit(limit)
    if status_filter is not None:
        stmt = stmt.where(ProductReview.status == status_filter.value)
    rows = (await db.execute(stmt)).scalars().all()
    return [ReviewOut.model_validate(r) for r in rows]


async def update_review_status(
    db: AsyncSession,
    review_id: uuid.UUID,
    payload: ReviewStatusUpdate,
    admin: CurrentUser,
) -> ReviewOut:
    review = await db.get(ProductReview, review_id)
    if review is None:
        raise NotFoundError(message="Không tìm thấy đánh giá", code="REVIEW_NOT_FOUND")

    review.status = payload.status.value
    await db.flush()
    await _recompute_product_rating(db, review.product_id)
    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="PRODUCT_REVIEW_STATUS_UPDATED",
        target_table="product_reviews",
        target_id=review.id,
        payload_json={"status": review.status},
    )
    await db.commit()
    await db.refresh(review)
    return ReviewOut.model_validate(review)
