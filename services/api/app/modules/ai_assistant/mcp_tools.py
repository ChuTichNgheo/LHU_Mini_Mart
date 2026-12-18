"""FastMCP Server mini — 6 Tool đọc dữ liệu thật & Guardrail 4 lớp cho LHU Mini Mart."""

from __future__ import annotations

import re
import unicodedata
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.ai_assistant.models import VendorDishMemory
from app.modules.ai_assistant.schemas import (
    AiMenuDraftItemOut,
    AiSuggestedItem,
    DetectedMenuDishInput,
    McpToolDescriptor,
)
from app.modules.allocation.models import DeliverySlot
from app.modules.blog.models import BlogPost, BlogPostStatus
from app.modules.campuses.models import Campus
from app.modules.catalog.models import Product, ProductSourceType
from app.modules.orders.models import Order

MCP_TOOL_DESCRIPTORS: list[McpToolDescriptor] = [
    McpToolDescriptor(
        name="search_products",
        audience="CUSTOMER",
        access_mode="READ_ONLY",
        description="Tìm sản phẩm đang bán từ Kho LHU và Quán đối tác theo từ khóa & ngân sách.",
    ),
    McpToolDescriptor(
        name="suggest_combo_by_budget",
        audience="CUSTOMER",
        access_mode="READ_ONLY",
        description="Gợi ý combo đa ngành (Plugin C) theo ngân sách sinh viên từ dữ liệu thật.",
    ),
    McpToolDescriptor(
        name="check_delivery_slot",
        audience="CUSTOMER",
        access_mode="READ_ONLY",
        description="Kiểm tra các khung giờ giao hàng đang mở và giờ khóa chuyến.",
    ),
    McpToolDescriptor(
        name="track_order",
        audience="CUSTOMER",
        access_mode="READ_ONLY",
        description="Tra cứu trạng thái đơn hàng của chính khách hàng đang đăng nhập.",
    ),
    McpToolDescriptor(
        name="lookup_vendor_dish_memory",
        audience="VENDOR",
        access_mode="READ_ONLY",
        description="Tra lịch sử tên món & giá đã xác nhận của RIÊNG quán đó (cấm lộ liên quán).",
    ),
    McpToolDescriptor(
        name="parse_daily_menu_photo",
        audience="VENDOR",
        access_mode="DRAFT_ONLY",
        description="Phân tích ảnh món/khay ăn + tra trí nhớ quán -> CHỈ trả về DRAFT chờ duyệt.",
    ),
]


def normalize_dish_name(name: str) -> str:
    """Chuẩn hóa tên món tiếng Việt (bỏ dấu, thường hóa, gom khoảng trắng) để tra memory."""
    decomposed = unicodedata.normalize("NFD", name.strip().lower())
    without_marks = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    without_marks = without_marks.replace("đ", "d")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", without_marks)).strip()


async def tool_search_products(
    db: AsyncSession,
    *,
    query: str | None = None,
    max_price_vnd: int | None = None,
    limit: int = 6,
) -> list[AiSuggestedItem]:
    stmt = select(Product).where(Product.is_active.is_(True)).order_by(Product.base_price)
    if max_price_vnd is not None:
        stmt = stmt.where(Product.base_price <= max_price_vnd)
    if query and query.strip():
        stmt = stmt.where(Product.name.ilike(f"%{query.strip()}%"))
    rows = (await db.execute(stmt.limit(max(1, min(limit, 30))))).scalars().all()
    return [
        AiSuggestedItem(
            product_id=p.id, name=p.name, source_type=p.source_type, base_price=p.base_price
        )
        for p in rows
    ]


async def tool_suggest_combo_by_budget(
    db: AsyncSession, *, budget_vnd: int
) -> list[AiSuggestedItem]:
    """Ghép combo đa ngành thật (1 món Quán đối tác + 1 sản phẩm Kho LHU) trong ngân sách."""
    foods = (
        (
            await db.execute(
                select(Product)
                .where(
                    Product.is_active.is_(True),
                    Product.source_type == ProductSourceType.PARTNER_FOOD.value,
                    Product.base_price <= budget_vnd,
                )
                .order_by(Product.base_price)
                .limit(3)
            )
        )
        .scalars()
        .all()
    )
    retails = (
        (
            await db.execute(
                select(Product)
                .where(
                    Product.is_active.is_(True),
                    Product.source_type == ProductSourceType.LHU_RETAIL.value,
                    Product.base_price <= budget_vnd,
                )
                .order_by(Product.base_price)
                .limit(3)
            )
        )
        .scalars()
        .all()
    )

    picked: list[Product] = []
    remaining = budget_vnd
    if foods:
        picked.append(foods[0])
        remaining -= foods[0].base_price
    for r in retails:
        if r.base_price <= remaining:
            picked.append(r)
            remaining -= r.base_price
            break

    return [
        AiSuggestedItem(
            product_id=p.id, name=p.name, source_type=p.source_type, base_price=p.base_price
        )
        for p in picked
    ]


async def tool_check_delivery_slot(db: AsyncSession) -> list[dict[str, str]]:
    slots = (
        (
            await db.execute(
                select(DeliverySlot)
                .where(DeliverySlot.is_active.is_(True))
                .order_by(DeliverySlot.order_cutoff_at)
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "code": s.code,
            "label": s.label,
            "order_cutoff_at": s.order_cutoff_at,
            "pickup_window": f"{s.pickup_start_at}-{s.pickup_end_at}",
        }
        for s in slots
    ]


async def tool_list_published_blog_summaries(
    db: AsyncSession, *, limit: int = 20
) -> list[dict[str, str]]:
    """Đọc danh sách tiêu đề & tóm tắt các bài Cẩm nang SEO đã xuất bản để AI hiểu toàn web."""
    posts = (
        (
            await db.execute(
                select(BlogPost)
                .where(BlogPost.status == BlogPostStatus.PUBLISHED.value)
                .order_by(BlogPost.published_at.desc())
                .limit(limit)
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "slug": p.slug,
            "title": p.title,
            "category": p.category_slug,
            "excerpt": p.excerpt[:140],
        }
        for p in posts
    ]


async def tool_list_campuses_summary(db: AsyncSession) -> list[dict[str, str]]:
    """Đọc danh sách cơ sở LHU & trạng thái thực tế để AI trả lời chuẩn địa bàn."""
    campuses = (
        (await db.execute(select(Campus).order_by(Campus.short_code))).scalars().all()
    )
    return [
        {
            "code": c.short_code,
            "name": c.name,
            "status": c.status,
        }
        for c in campuses
    ]


async def tool_track_order(
    db: AsyncSession, *, order_id: uuid.UUID, customer_id: uuid.UUID
) -> dict[str, str] | None:
    order = await db.get(Order, order_id)
    if order is None or order.customer_id != customer_id:
        return None
    return {
        "short_code": order.short_code,
        "order_status": order.order_status,
        "payment_status": order.payment_status,
    }


async def tool_lookup_vendor_dish_memory(
    db: AsyncSession, *, vendor_id: uuid.UUID, dish_name: str
) -> VendorDishMemory | None:
    """Guardrail Lớp 1: Chỉ tra trí nhớ món của ĐÚNG vendor_id, tuyệt đối không lộ liên quán."""
    normalized = normalize_dish_name(dish_name)
    if not normalized:
        return None
    return (
        await db.execute(
            select(VendorDishMemory).where(
                VendorDishMemory.vendor_id == vendor_id,
                VendorDishMemory.dish_name_normalized == normalized,
            )
        )
    ).scalar_one_or_none()


async def tool_parse_daily_menu_photo(
    db: AsyncSession,
    *,
    vendor_id: uuid.UUID,
    detected_dishes: list[DetectedMenuDishInput],
) -> list[AiMenuDraftItemOut]:
    """
    Guardrail 4 lớp cho tính năng Quán chụp ảnh menu:
    - Lớp 1: Chỉ tra vendor_dish_memory của chính vendor_id đó.
    - Lớp 2: Món quen (HIGH + khớp memory) điền sẵn giá cũ; món mới/LOW để giá = None buộc chọn.
    - Lớp 3: Mọi bản ghi sinh ra BẮT BUỘC ở trạng thái `DRAFT`, không bao giờ tự mở bán.
    - Lớp 4: Endpoint bọc rate-limit riêng chống lạm dụng API key.
    """
    drafts: list[AiMenuDraftItemOut] = []
    for dish in detected_dishes:
        mem = await tool_lookup_vendor_dish_memory(
            db, vendor_id=vendor_id, dish_name=dish.detected_name
        )
        if mem is not None and dish.confidence == "HIGH":
            suggested_price: int | None = mem.last_confirmed_price
            matched_memory_id: uuid.UUID | None = mem.id
            display_name = mem.display_name
        else:
            suggested_price = None
            matched_memory_id = mem.id if mem is not None else None
            display_name = dish.detected_name.strip()

        drafts.append(
            AiMenuDraftItemOut(
                draft_id=uuid.uuid4(),
                vendor_id=vendor_id,
                status="DRAFT",
                detected_name=display_name,
                matched_memory_id=matched_memory_id,
                confidence=dish.confidence,
                suggested_price_vnd=suggested_price,
                cropped_image_url=dish.cropped_image_url,
                bounding_box=dish.bounding_box,
            )
        )
    return drafts
