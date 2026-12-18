"""Nghiệp vụ AI Assistant: điều phối tri thức toàn web, Gemini AQ, quota động & menu quán."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.config import get_settings
from app.core.errors import ForbiddenError, NotFoundError
from app.core.rbac import CurrentUser, UserRole
from app.modules.ai_assistant.gemini_client import (
    SiteKnowledgeSnapshot,
    call_gemini_customer_assistant,
    inspect_google_aq_key,
    resolve_candidate_models,
    test_gemini_aq_connection,
)
from app.modules.ai_assistant.mcp_tools import (
    build_site_knowledge_snapshot,
    normalize_dish_name,
    tool_check_delivery_slot,
    tool_list_campuses_summary,
    tool_list_published_blog_summaries,
    tool_parse_daily_menu_photo,
    tool_search_products,
    tool_suggest_combo_by_budget,
)
from app.modules.ai_assistant.models import VendorDishMemory
from app.modules.ai_assistant.quota import (
    enforce_and_consume_ai_quota,
    get_ai_quota_usage,
    load_ai_quota_policy,
    save_ai_quota_policy,
)
from app.modules.ai_assistant.schemas import (
    AiChatRequest,
    AiChatResponse,
    AiConnectionTestOut,
    AiMenuDraftItemOut,
    AiQuotaConfigOut,
    UpdateAiQuotaConfigRequest,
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


async def handle_customer_chat(
    db: AsyncSession,
    payload: AiChatRequest,
    *,
    client_key: str = "anonymous",
) -> AiChatResponse:
    """Trợ lý AI hiểu toàn web: kiểm tra quota phút/ngày -> nạp tri thức sống -> gọi Gemini AQ."""
    cfg = get_settings()
    tools_used: list[str] = []

    # 1. Kiểm tra hạn mức phút/ngày động do Admin cấu hình (trước khi chạm Google API)
    await enforce_and_consume_ai_quota(db, client_key=client_key)

    # 2. Tổng hợp dữ liệu sống từ PostgreSQL
    if payload.budget_vnd is not None:
        tools_used.append("suggest_combo_by_budget")
        suggested = await tool_suggest_combo_by_budget(db, budget_vnd=payload.budget_vnd)
    else:
        tools_used.append("search_products")
        suggested = []

    tools_used.append("check_delivery_slot")

    if db is not None:
        knowledge = await build_site_knowledge_snapshot(db, budget_vnd=payload.budget_vnd)
        if not suggested:
            suggested = knowledge.catalog[:4]
    else:
        # Hỗ trợ unit test mock trực tiếp các tool lẻ mà không cần AsyncSession thật
        catalog_items = await tool_search_products(
            db, query=None, max_price_vnd=payload.budget_vnd, limit=24
        )
        slots = await tool_check_delivery_slot(db)
        campuses = await tool_list_campuses_summary(db)
        blogs = await tool_list_published_blog_summaries(db, limit=20)
        if not suggested:
            suggested = catalog_items[:4]
        knowledge = SiteKnowledgeSnapshot(
            catalog=catalog_items,
            slots=slots,
            campuses=campuses,
            blog_posts=blogs,
        )

    # 3. Gọi Google Gemini Developer API bằng Auth Key chuẩn `AQ.`
    key_status, _ = inspect_google_aq_key(cfg.GEMINI_API_KEY)
    if key_status == "CONFIGURED_AQ" and cfg.APP_ENV != "test":
        gemini_result = await call_gemini_customer_assistant(
            settings=cfg,
            message=payload.message,
            history=payload.history,
            knowledge=knowledge,
            budget_vnd=payload.budget_vnd,
            need_tag=payload.need_tag,
        )
        if gemini_result is not None:
            catalog_by_id = {str(item.product_id): item for item in knowledge.catalog}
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

    # 4. Fallback an toàn khi offline / môi trường test (tránh lặp câu mẫu cứng vô nghĩa)
    lowered_msg = payload.message.strip().lower()
    if any(k in lowered_msg for k in ("xin chào", "chào", "hello", "hi", "bạn là ai")):
        return AiChatResponse(
            reply=(
                "Chào bạn! Mình là Trợ lý AI của LHU Mini Mart — sàn thương mại nội bộ "
                "cho sinh viên ĐH Lạc Hồng. Bạn có thể hỏi về món ăn giá gốc 0% đội giá, "
                "đồ phòng thi, Shop Sinh viên (/ban-hang), trạm Ngăn A–F hoặc Cẩm nang (/blog) nhé!"
            ),
            mode="REAL_DB_TOOLS",
            tools_used=tools_used,
            suggested_items=[],
        )
    if any(k in lowered_msg for k in ("cẩm nang", "cam nang", "blog", "bài viết", "bai viet")):
        if knowledge.blog_posts:
            titles = "; ".join(p["title"] for p in knowledge.blog_posts[:3])
            reply = (
                f"Mục Cẩm nang (/blog) hiện có {len(knowledge.blog_posts)} bài viết thực tế cho "
                f"sinh viên LHU. Nổi bật: {titles}."
            )
        else:
            reply = (
                "Mục Cẩm nang (/blog) tổng hợp kinh nghiệm ăn uống quanh 9 cơ sở LHU, "
                "mẹo phòng thi, đời sống KTX và cách tiết kiệm cho sinh viên."
            )
        return AiChatResponse(
            reply=reply,
            mode="REAL_DB_TOOLS",
            tools_used=tools_used,
            suggested_items=[],
        )
    if any(k in lowered_msg for k in ("shop sinh viên", "mở shop", "bán hàng", "ban-hang")):
        return AiChatResponse(
            reply=(
                "Bạn có thể đăng ký mở Shop Sinh viên LHU ngay tại /ban-hang để bán đồ handmade, "
                "đồ ăn nhà làm hoặc giáo trình cũ. Admin sẽ duyệt hồ sơ Shop và từng sản phẩm; "
                "bạn được chọn giao qua Trạm Ngăn A–F (3.000đ) hoặc tự giao sân trường 0đ ship."
            ),
            mode="REAL_DB_TOOLS",
            tools_used=tools_used,
            suggested_items=[],
        )
    if any(k in lowered_msg for k in ("ship", "phí giao", "trạm", "ngăn", "giao hàng")):
        return AiChatResponse(
            reply=(
                "LHU Mini Mart giao theo đợt về Trạm Ngăn A–F tại 9 cơ sở với phí chỉ 3.000đ "
                "đơn đầu (+2.000đ đơn thêm cùng nguồn, +3.000đ khác nguồn). Nhận hàng bằng mã vé "
                "4 ký tự (VD: B482) trên thẻ Boarding Pass tại /orders."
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
        reply = f"Một vài sản phẩm đang mở bán tại LHU Mini Mart: {names} — Tổng {total_fmt}đ."
        if knowledge.slots:
            slot_txt = ", ".join(
                f"{s['label']} (khóa đơn {s['order_cutoff_at']})" for s in knowledge.slots[:2]
            )
            reply = f"{reply} Khung giờ đang mở: {slot_txt}."
    else:
        reply = (
            "Hiện Trợ lý AI tạm bận hoặc thực đơn đợt này đang được cập nhật trên hệ thống. "
            "Bạn có thể nhấn 'Xem tất cả món đang mở' ở Trang chủ (/), xem Bản đồ 9 cơ sở (/map) "
            "hoặc đọc Cẩm nang LHU (/blog) rồi nhắn lại cho mình sau vài giây nhé!"
        )

    return AiChatResponse(
        reply=reply,
        mode="REAL_DB_TOOLS",
        tools_used=tools_used,
        suggested_items=suggested,
    )


async def get_admin_ai_config(db: AsyncSession) -> AiQuotaConfigOut:
    """Trả về cấu hình hạn mức AI động, trạng thái khóa AQ. và bộ đếm thực tế cho Admin."""
    cfg = get_settings()
    policy = await load_ai_quota_policy(db)
    usage = await get_ai_quota_usage()
    key_status, key_preview = inspect_google_aq_key(cfg.GEMINI_API_KEY)
    models = resolve_candidate_models(cfg.GEMINI_MODEL)

    return AiQuotaConfigOut(
        enabled=policy.enabled,
        per_minute_per_user=policy.per_minute_per_user,
        per_day_per_user=policy.per_day_per_user,
        per_minute_global=policy.per_minute_global,
        per_day_global=policy.per_day_global,
        key_status=key_status,
        key_preview=key_preview,
        active_model=models[0],
        fallback_models=models[1:],
        used_this_minute_global=usage.used_this_minute_global,
        used_today_global=usage.used_today_global,
        minute_reset_after_seconds=usage.minute_reset_after_seconds,
        day_reset_after_seconds=usage.day_reset_after_seconds,
        updated_at=policy.updated_at,
    )


async def update_admin_ai_config(
    db: AsyncSession, payload: UpdateAiQuotaConfigRequest, admin: CurrentUser
) -> AiQuotaConfigOut:
    """Admin cập nhật hạn mức lượt gọi AI theo phút & ngày, có hiệu lực ngay lập tức."""
    await save_ai_quota_policy(
        db,
        enabled=payload.enabled,
        per_minute_per_user=payload.per_minute_per_user,
        per_day_per_user=payload.per_day_per_user,
        per_minute_global=payload.per_minute_global,
        per_day_global=payload.per_day_global,
        admin=admin,
    )
    return await get_admin_ai_config(db)


async def run_admin_ai_connection_test() -> AiConnectionTestOut:
    """Admin bấm 1 chạm kiểm tra kết nối Google Gemini bằng khóa AQ."""
    res = await test_gemini_aq_connection(get_settings())
    return AiConnectionTestOut(
        ok=res.ok,
        key_status=res.key_status,
        model_used=res.model_used,
        latency_ms=res.latency_ms,
        detail=res.detail,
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
