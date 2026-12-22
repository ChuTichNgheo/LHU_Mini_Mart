"""FastMCP Server mini — 6 Tool đọc dữ liệu thật & Guardrail 4 lớp cho LHU Mini Mart."""

from __future__ import annotations

import re
import unicodedata
import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.ai_assistant.gemini_client import SiteKnowledgeSnapshot
from app.modules.ai_assistant.models import VendorDishMemory
from app.modules.ai_assistant.schemas import (
    AiMenuDraftItemOut,
    AiSuggestedItem,
    DetectedMenuDishInput,
    McpToolDescriptor,
)
from app.modules.allocation.models import DeliverySlot, PickupStation
from app.modules.blog.models import BlogPost, BlogPostStatus
from app.modules.campuses.models import Campus
from app.modules.catalog.models import Category, Product, ProductSourceType
from app.modules.orders.models import Order
from app.modules.promotions.models import DiscountType, Promotion
from app.modules.vendors.models import ApprovalStatus, Vendor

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
    stmt = (
        select(Product)
        .where(Product.is_active.is_(True), Product.moderation_status == "APPROVED")
        .order_by(Product.base_price)
    )
    if max_price_vnd is not None:
        stmt = stmt.where(Product.base_price <= max_price_vnd)
    if query and query.strip():
        stmt = stmt.where(Product.name.ilike(f"%{query.strip()}%"))
    rows = (await db.execute(stmt.limit(max(1, min(limit, 40))))).scalars().all()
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


async def tool_list_categories_summary(db: AsyncSession) -> list[dict[str, str]]:
    """Đọc danh mục ngành hàng thật trên web."""
    rows = (await db.execute(select(Category).order_by(Category.sort_order))).scalars().all()
    return [{"id": str(c.id), "slug": c.slug, "name": c.name} for c in rows]


async def tool_list_vendors_summary(db: AsyncSession) -> list[dict[str, str]]:
    """Đọc danh sách quán đối tác, Kho LHU và Shop Sinh viên đã duyệt."""
    rows = (
        (
            await db.execute(
                select(Vendor)
                .where(Vendor.approval_status == ApprovalStatus.APPROVED.value)
                .order_by(Vendor.name)
                .limit(30)
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": str(v.id),
            "name": v.name,
            "slug": v.slug or "",
            "vendor_type": v.vendor_type,
            "vendor_status": v.vendor_status,
        }
        for v in rows
    ]


async def tool_list_stations_summary(db: AsyncSession) -> list[dict[str, str]]:
    """Đọc danh sách Trạm Ngăn A–F đang cấu hình theo từng cơ sở."""
    campuses = (await db.execute(select(Campus))).scalars().all()
    campus_code_by_id = {c.id: c.short_code for c in campuses}
    stations = (await db.execute(select(PickupStation).limit(20))).scalars().all()
    return [
        {
            "name": st.name,
            "campus_code": campus_code_by_id.get(st.campus_id, "?"),
            "status": st.status,
            "compartments": ",".join(st.compartments or ["A", "B", "C", "D", "E", "F"]),
        }
        for st in stations
    ]


async def tool_list_active_promotions_summary(db: AsyncSession) -> list[dict[str, str]]:
    """Đọc các mã giảm giá sinh viên đang hoạt động tại thời điểm hiện tại."""
    now = datetime.now(UTC)
    promos = (
        (
            await db.execute(
                select(Promotion)
                .where(
                    Promotion.is_active.is_(True),
                    Promotion.starts_at <= now,
                    Promotion.ends_at >= now,
                )
                .order_by(Promotion.min_order_vnd)
                .limit(12)
            )
        )
        .scalars()
        .all()
    )
    results: list[dict[str, str]] = []
    for p in promos:
        if p.discount_type == DiscountType.PERCENTAGE.value:
            desc = f"giảm {p.discount_value}%"
            if p.max_discount_vnd:
                desc += f" tối đa {p.max_discount_vnd:,}".replace(",", ".") + "đ"
        else:
            desc = f"giảm {p.discount_value:,}".replace(",", ".") + "đ"
        min_fmt = f"{p.min_order_vnd:,}".replace(",", ".") + "đ"
        results.append(
            {
                "code": p.code,
                "title": p.title,
                "discount_desc": desc,
                "min_order_fmt": min_fmt,
            }
        )
    return results


async def build_site_knowledge_snapshot(
    db: AsyncSession, *, budget_vnd: int | None = None
) -> SiteKnowledgeSnapshot:
    """Tổng hợp toàn bộ tri thức sống của website LHU Mini Mart để nạp cho Gemini AQ."""
    categories = await tool_list_categories_summary(db)
    vendors = await tool_list_vendors_summary(db)
    campuses = await tool_list_campuses_summary(db)
    stations = await tool_list_stations_summary(db)
    slots = await tool_check_delivery_slot(db)
    promotions = await tool_list_active_promotions_summary(db)
    blog_posts = await tool_list_published_blog_summaries(db, limit=20)

    cat_name_by_id = {c["id"]: c["name"] for c in categories}
    vendor_name_by_id = {v["id"]: v["name"] for v in vendors}

    stmt = (
        select(Product)
        .where(Product.is_active.is_(True), Product.moderation_status == "APPROVED")
        .order_by(Product.sold_today.desc(), Product.base_price)
        .limit(40)
    )
    if budget_vnd is not None:
        stmt = stmt.where(Product.base_price <= budget_vnd)
    products = (await db.execute(stmt)).scalars().all()

    catalog_items = [
        AiSuggestedItem(
            product_id=p.id,
            name=p.name,
            source_type=p.source_type,
            base_price=p.base_price,
        )
        for p in products
    ]
    catalog_details = [
        {
            "product_id": str(p.id),
            "name": p.name,
            "price_fmt": f"{p.base_price:,}".replace(",", ".") + "đ",
            "source_type": p.source_type,
            "category": cat_name_by_id.get(str(p.category_id), "Khác"),
            "vendor": vendor_name_by_id.get(str(p.vendor_id), "LHU Mini Mart"),
            "description": (p.description or "")[:100].strip(),
            "tags": ", ".join(str(t) for t in (p.tags or [])[:4]),
        }
        for p in products
    ]

    return SiteKnowledgeSnapshot(
        catalog=catalog_items,
        catalog_details=catalog_details,
        categories=categories,
        vendors=vendors,
        campuses=campuses,
        stations=stations,
        slots=slots,
        promotions=promotions,
        blog_posts=blog_posts,
    )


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
        clean_name = dish.detected_name.strip() or "Món mới cần đặt tên"
        mem = await tool_lookup_vendor_dish_memory(
            db, vendor_id=vendor_id, dish_name=clean_name
        )
        if mem is not None and dish.confidence == "HIGH":
            suggested_price: int | None = mem.last_confirmed_price
            matched_memory_id: uuid.UUID | None = mem.id
            display_name = mem.display_name.strip() or clean_name
        else:
            suggested_price = None
            matched_memory_id = mem.id if mem is not None else None
            display_name = clean_name

        safe_url = dish.cropped_image_url.strip()
        if not (
            safe_url.startswith("https://")
            or safe_url.startswith("http://")
            or safe_url.startswith("/media/")
        ):
            safe_url = "https://placehold.co/400x400/EBF3FF/0A4396?text=Mon+Moi"

        drafts.append(
            AiMenuDraftItemOut(
                draft_id=uuid.uuid4(),
                vendor_id=vendor_id,
                status="DRAFT",
                detected_name=display_name,
                matched_memory_id=matched_memory_id,
                confidence=dish.confidence,
                suggested_price_vnd=suggested_price,
                cropped_image_url=safe_url,
                bounding_box=dish.bounding_box,
            )
        )
    return drafts
