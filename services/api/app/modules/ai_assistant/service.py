"""Nghiệp vụ AI Assistant: điều phối FastMCP tools, chat sinh viên & bản nháp menu quán."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.config import get_settings
from app.core.errors import ForbiddenError, NotFoundError
from app.core.rbac import CurrentUser, UserRole
from app.modules.ai_assistant.gemini_client import call_gemini_customer_assistant
from app.modules.ai_assistant.mcp_tools import (
    normalize_dish_name,
    tool_check_delivery_slot,
    tool_list_campuses_summary,
    tool_list_published_blog_summaries,
    tool_parse_daily_menu_photo,
    tool_search_products,
    tool_suggest_combo_by_budget,
)
from app.modules.ai_assistant.models import VendorDishMemory
from app.modules.ai_assistant.schemas import (
    AiChatRequest,
    AiChatResponse,
    AiMenuDraftItemOut,
    UpsertDishMemoryRequest,
    VendorDishMemoryOut,
    VendorMenuDraftRequest,
)
from app.modules.vendors.models import Vendor


def _ensure_vendor_owner_or_admin(vendor: Vendor, actor: CurrentUser) -> None:
    if actor.role == UserRole.ADMIN:
        return
    if actor.role == UserRole.VENDOR and vendor.owner_user_id == actor.id:
        return
    raise ForbiddenError(
        message="Bạn không có quyền truy cập trí nhớ món ăn của quán này",
        code="VENDOR_AI_ACCESS_DENIED",
    )


async def handle_customer_chat(db: AsyncSession, payload: AiChatRequest) -> AiChatResponse:
    """Trợ lý AI sinh viên: gọi Gemini API (nếu có key) bám sát dữ liệu thật từ FastMCP tools."""
    cfg = get_settings()
    tools_used: list[str] = []

    # 1. Đọc danh mục thật & khung giờ đợt giao từ PostgreSQL (chống AI bịa món/giá)
    if payload.budget_vnd is not None:
        tools_used.append("suggest_combo_by_budget")
        suggested = await tool_suggest_combo_by_budget(db, budget_vnd=payload.budget_vnd)
        catalog_for_llm = await tool_search_products(
            db, query=None, max_price_vnd=payload.budget_vnd, limit=24
        )
    else:
        tools_used.append("search_products")
        catalog_for_llm = await tool_search_products(
            db, query=None, max_price_vnd=None, limit=24
        )
        suggested = catalog_for_llm[:4]

    tools_used.append("check_delivery_slot")
    slots = await tool_check_delivery_slot(db)

    # 2. Gọi Gemini / Vertex Express kèm tri thức toàn bộ web khi đã cấu hình GEMINI_API_KEY
    blog_posts: list[dict[str, str]] = []
    if cfg.GEMINI_API_KEY.strip() and cfg.APP_ENV != "test":
        campuses = await tool_list_campuses_summary(db)
        blog_posts = await tool_list_published_blog_summaries(db, limit=20)
        gemini_result = await call_gemini_customer_assistant(
            settings=cfg,
            message=payload.message,
            history=payload.history,
            catalog=catalog_for_llm,
            slots=slots,
            campuses=campuses,
            blog_posts=blog_posts,
            budget_vnd=payload.budget_vnd,
            need_tag=payload.need_tag,
        )
        if gemini_result is not None:
            # Guardrail: chỉ giữ lại các product_id thật sự tồn tại trong danh mục DB
            catalog_by_id = {str(item.product_id): item for item in catalog_for_llm}
            verified_items = [
                catalog_by_id[pid]
                for pid in gemini_result.selected_product_ids
                if pid in catalog_by_id
            ]
            return AiChatResponse(
                reply=gemini_result.reply,
                mode="GEMINI_PROXY",
                tools_used=[*tools_used, f"gemini:{gemini_result.model_used}"],
                suggested_items=verified_items,
            )

    # 3. Fallback an toàn bám dữ liệu DB thật (hiểu chào hỏi, giới thiệu web & Cẩm nang)
    lowered_msg = payload.message.strip().lower()
    if any(k in lowered_msg for k in ("xin chào", "chào", "hello", "hi", "bạn là ai")):
        return AiChatResponse(
            reply=(
                "Chào bạn! Mình là Trợ lý AI của LHU Mini Mart — sàn thương mại nội bộ "
                "cho sinh viên ĐH Lạc Hồng. Bạn có thể hỏi về món ăn giá gốc 0% đội giá, "
                "combo phòng thi, trạm Ngăn A–F, Shop Sinh viên hoặc Cẩm nang LHU nhé!"
            ),
            mode="REAL_DB_TOOLS",
            tools_used=tools_used,
            suggested_items=[],
        )
    if any(k in lowered_msg for k in ("cẩm nang", "cam nang", "blog", "bài viết", "bai viet")):
        if not blog_posts:
            blog_posts = await tool_list_published_blog_summaries(db, limit=5)
        if blog_posts:
            titles = "; ".join(p["title"] for p in blog_posts[:3])
            reply = (
                f"Mục Cẩm nang (/blog) hiện có {len(blog_posts)} bài viết thực tế cho sinh viên "
                f"LHU (4 chủ đề: Ăn gì quanh LHU, Mùa thi & học tập, Đời sống KTX, Mẹo tiết kiệm). "
                f"Nổi bật: {titles}."
            )
        else:
            reply = (
                "Mục Cẩm nang (/blog) tổng hợp bài viết thực tế về ăn uống quanh 9 cơ sở LHU, "
                "kinh nghiệm phòng thi, đời sống KTX và mẹo tiết kiệm cho sinh viên."
            )
        return AiChatResponse(
            reply=reply,
            mode="REAL_DB_TOOLS",
            tools_used=tools_used,
            suggested_items=[],
        )
    if any(
        k in lowered_msg
        for k in ("web mình có gì", "web bạn có gì", "web có gì", "có những gì", "chức năng")
    ):
        return AiChatResponse(
            reply=(
                "LHU Mini Mart có 3 nguồn hàng thật (Kho LHU nước uống/ăn vặt/phòng thi, "
                "Quán đối tác 0% đội giá, Shop Sinh viên tự giao 0đ tại /ban-hang), "
                "ship đợt 3.000đ tới Trạm Ngăn A–F của 9 cơ sở LHU, VietQR/COD và 20 bài /blog."
            ),
            mode="REAL_DB_TOOLS",
            tools_used=tools_used,
            suggested_items=[],
        )
    if suggested:
        total = sum(i.base_price for i in suggested)
        names = ", ".join(
            f"{i.name} ({f'{i.base_price:,}'.replace(',', '.')}đ)" for i in suggested
        )
        total_fmt = f"{total:,}".replace(",", ".")
        reply = f"Gợi ý từ dữ liệu đang mở bán tại LHU Mini Mart: {names} — Tổng {total_fmt}đ."
    else:
        reply = "Hiện chưa có sản phẩm phù hợp với mức ngân sách bạn yêu cầu trong đợt này."

    if slots:
        slot_txt = ", ".join(f"{s['label']} (khóa đơn {s['order_cutoff_at']})" for s in slots[:2])
        reply = f"{reply} Khung giờ đang mở: {slot_txt}."

    return AiChatResponse(
        reply=reply,
        mode="REAL_DB_TOOLS",
        tools_used=tools_used,
        suggested_items=suggested,
    )


async def generate_vendor_menu_draft(
    db: AsyncSession, payload: VendorMenuDraftRequest, actor: CurrentUser
) -> list[AiMenuDraftItemOut]:
    vendor = await db.get(Vendor, payload.vendor_id)
    if vendor is None:
        raise NotFoundError(message="Không tìm thấy quán đối tác", code="VENDOR_NOT_FOUND")
    _ensure_vendor_owner_or_admin(vendor, actor)

    drafts = await tool_parse_daily_menu_photo(
        db,
        vendor_id=payload.vendor_id,
        detected_dishes=payload.detected_dishes,
    )
    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="AI_VENDOR_MENU_DRAFT_GENERATED",
        target_table="vendor_dish_memory",
        target_id=payload.vendor_id,
        payload_json={"draft_count": len(drafts)},
    )
    await db.commit()
    return drafts


async def upsert_vendor_dish_memory(
    db: AsyncSession,
    vendor_id: uuid.UUID,
    payload: UpsertDishMemoryRequest,
    actor: CurrentUser,
) -> VendorDishMemoryOut:
    """Lưu giá món đã được chủ quán xác nhận mở bán vào trí nhớ riêng của quán."""
    vendor = await db.get(Vendor, vendor_id)
    if vendor is None:
        raise NotFoundError(message="Không tìm thấy quán đối tác", code="VENDOR_NOT_FOUND")
    _ensure_vendor_owner_or_admin(vendor, actor)

    normalized = normalize_dish_name(payload.display_name)
    existing = (
        await db.execute(
            select(VendorDishMemory).where(
                VendorDishMemory.vendor_id == vendor_id,
                VendorDishMemory.dish_name_normalized == normalized,
            )
        )
    ).scalar_one_or_none()

    if existing is None:
        mem = VendorDishMemory(
            vendor_id=vendor_id,
            dish_name_normalized=normalized,
            display_name=payload.display_name.strip(),
            last_confirmed_price=payload.last_confirmed_price,
            sample_image_url=payload.sample_image_url,
        )
        db.add(mem)
    else:
        existing.display_name = payload.display_name.strip()
        existing.last_confirmed_price = payload.last_confirmed_price
        if payload.sample_image_url is not None:
            existing.sample_image_url = payload.sample_image_url
        mem = existing

    await db.commit()
    await db.refresh(mem)
    return VendorDishMemoryOut.model_validate(mem)
