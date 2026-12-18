"""Bộ kiểm thử tích hợp cho Task T07 (Blog SEO, Contact, FastMCP AI Guardrail & Notifications)."""

from __future__ import annotations

import uuid
from pathlib import Path

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from app.core.config import Settings, get_settings
from app.core.database import Base, db_manager
from app.core.rbac import UserRole
from app.core.redis import redis_manager
from app.core.security import create_access_token
from app.main import create_app


@pytest.fixture
def t07_settings(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    db_file = tmp_path / "t07_test.db"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_MODE", "SANDBOX")
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    monkeypatch.setenv("JWT_SECRET", "t07-test-secret-key-with-minimum-32-characters!!")
    monkeypatch.setenv("RATE_LIMIT_DEFAULT_PER_MIN", "300")
    get_settings.cache_clear()
    return get_settings()


@pytest.fixture
async def t07_app(t07_settings: Settings) -> FastAPI:
    await redis_manager.memory_fallback.reset()
    app = create_app(t07_settings)
    async with app.router.lifespan_context(app):
        async with db_manager.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield app


@pytest.fixture
async def client(t07_app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=t07_app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


def _admin_headers(settings: Settings) -> dict[str, str]:
    token, _ = create_access_token(
        subject=uuid.uuid4(),
        role=UserRole.ADMIN.value,
        email="admin@lhu.edu.vn",
        settings=settings,
    )
    return {"Authorization": f"Bearer {token}"}


async def test_blog_seo_related_posts_and_contact_anti_spam(
    client: AsyncClient, t07_settings: Settings
) -> None:
    admin = _admin_headers(t07_settings)
    long_md = "## Trải nghiệm ăn trưa quanh Cơ sở 3 LHU\n\n" + (
        "Nội dung kiểm chứng thực tế tại LHU. " * 6
    )

    # Tạo 2 bài PUBLISHED cùng chuyên mục + 1 bài DRAFT
    p1 = await client.post(
        "/api/v1/blog/posts",
        headers=admin,
        json={
            "slug": "top-5-quan-com-trua-cs3-lhu",
            "title": "Top 5 quán cơm trưa ngon bổ rẻ quanh Cơ sở 3 LHU",
            "excerpt": "Tổng hợp 5 quán cơm sinh viên giá từ 25k gần Cơ sở 3 Đại học Lạc Hồng.",
            "content_markdown": long_md,
            "category_slug": "an-gi-quanh-lhu",
            "cover_image_url": "https://cdn.lhu.edu.vn/blog/com-cs3.jpg",
            "cover_image_credit": "Ảnh nhóm LHU Mini Mart tự chụp",
            "meta_title": "Top 5 quán cơm trưa ngon quanh Cơ sở 3 LHU",
            "meta_description": (
                "Khám phá 5 quán cơm trưa giá gốc sinh viên quanh Cơ sở 3 Đại học Lạc Hồng."
            ),
            "tags": ["an-trua", "co-so-3"],
            "status": "PUBLISHED",
            "reading_time_minutes": 4,
        },
    )
    assert p1.status_code == 201

    p2 = await client.post(
        "/api/v1/blog/posts",
        headers=admin,
        json={
            "slug": "banh-mi-buoi-sang-ktx-lhu",
            "title": "Bánh mì buổi sáng tiện lợi gần Ký túc xá LHU",
            "excerpt": "Điểm danh các xe bánh mì sạch sẽ mở sớm từ 6h sáng gần KTX LHU.",
            "content_markdown": long_md,
            "category_slug": "an-gi-quanh-lhu",
            "cover_image_url": "https://cdn.lhu.edu.vn/blog/banh-mi.jpg",
            "cover_image_credit": "Ảnh nhóm LHU Mini Mart tự chụp",
            "meta_title": "Bánh mì buổi sáng gần KTX LHU",
            "meta_description": (
                "Gợi ý các tiệm bánh mì sáng nhanh gọn dành cho sinh viên ở Ký túc xá LHU."
            ),
            "tags": ["an-sang", "ktx"],
            "status": "PUBLISHED",
            "reading_time_minutes": 3,
        },
    )
    assert p2.status_code == 201

    # Chi tiết bài 1 tự động kèm bài liên quan (bài 2)
    detail = await client.get("/api/v1/blog/posts/top-5-quan-com-trua-cs3-lhu")
    assert detail.status_code == 200
    assert len(detail.json()["data"]["related_posts"]) == 1
    assert detail.json()["data"]["related_posts"][0]["slug"] == "banh-mi-buoi-sang-ktx-lhu"

    # Tìm kiếm theo từ khóa
    search = await client.get("/api/v1/blog/posts", params={"q": "Bánh mì"})
    assert len(search.json()["data"]) == 1

    # Form liên hệ: honeypot bị chặn SPAM_DETECTED; hợp lệ -> 201
    spam = await client.post(
        "/api/v1/contact",
        json={
            "sender_name": "Bot Spam",
            "sender_email": "bot@spam.com",
            "subject": "Quảng cáo tự động",
            "message": "Nội dung spam gửi tự động vào hệ thống.",
            "captcha_token": "valid-captcha-token-123456",
            "website_honeypot": "http://spam.example",
        },
    )
    assert spam.status_code == 400
    assert spam.json()["code"] == "SPAM_DETECTED"

    ok_contact = await client.post(
        "/api/v1/contact",
        json={
            "sender_name": "Nguyễn Thị Mai",
            "sender_email": "mai.sv@lhu.edu.vn",
            "sender_phone": "0912345678",
            "subject": "Đăng ký quán đối tác gần CS3",
            "message": "Quán mình bán bún thịt nướng gần cổng CS3 muốn tham gia LHU Mini Mart.",
            "captcha_token": "valid-captcha-token-123456",
        },
    )
    assert ok_contact.status_code == 201


async def test_fastmcp_ai_chat_and_vendor_menu_guardrail_isolation(
    client: AsyncClient, t07_settings: Settings
) -> None:
    admin = _admin_headers(t07_settings)

    # Kiểm tra danh sách 6 FastMCP tools (READ_ONLY / DRAFT_ONLY)
    tools = (await client.get("/api/v1/ai/mcp/tools")).json()["data"]
    assert len(tools) == 6
    assert all(t["access_mode"] in ("READ_ONLY", "DRAFT_ONLY") for t in tools)

    # Tạo 2 quán đối tác A & B để kiểm chứng cách ly vendor_dish_memory
    await client.post("/api/v1/campuses/seed-default", headers=admin)
    zones = (await client.get("/api/v1/campuses/zones")).json()["data"]
    zone_a_id = next(z["id"] for z in zones if z["code"] == "ZONE_A")

    owner_a = (
        await client.post(
            "/api/v1/auth/register",
            json={"email": "quana@gmail.com", "password": "QuanA@2026!", "full_name": "Quán A"},
        )
    ).json()["data"]["user"]["id"]
    owner_b = (
        await client.post(
            "/api/v1/auth/register",
            json={"email": "quanb@gmail.com", "password": "QuanB@2026!", "full_name": "Quán B"},
        )
    ).json()["data"]["user"]["id"]

    vendor_a = (
        await client.post(
            "/api/v1/vendors",
            headers=admin,
            json={
                "owner_user_id": owner_a,
                "name": "Quán Cơm A",
                "short_name": "Quán A",
                "vendor_type": "PARTNER",
                "zone_id": zone_a_id,
                "map_x": 106.799,
                "map_y": 10.961,
            },
        )
    ).json()["data"]["id"]
    vendor_b = (
        await client.post(
            "/api/v1/vendors",
            headers=admin,
            json={
                "owner_user_id": owner_b,
                "name": "Quán Cơm B",
                "short_name": "Quán B",
                "vendor_type": "PARTNER",
                "zone_id": zone_a_id,
                "map_x": 106.799,
                "map_y": 10.962,
            },
        )
    ).json()["data"]["id"]

    # Quán A lưu trí nhớ món "Cơm sườn nướng" = 30.000đ
    await client.put(
        f"/api/v1/ai/vendors/{vendor_a}/dish-memory",
        headers=admin,
        json={"display_name": "Cơm sườn nướng", "last_confirmed_price": 30000},
    )

    # Quán A chụp khay 2 món (1 quen HIGH, 1 phân vân LOW) -> luôn ra DRAFT!
    draft_a = await client.post(
        "/api/v1/ai/vendor-menu-draft",
        headers=admin,
        json={
            "vendor_id": vendor_a,
            "detected_dishes": [
                {
                    "detected_name": "Com suon nuong",
                    "confidence": "HIGH",
                    "cropped_image_url": "https://cdn.lhu.edu.vn/crops/a1.jpg",
                    "bounding_box": [100, 100, 500, 500],
                },
                {
                    "detected_name": "Canh chua cá lóc",
                    "confidence": "LOW",
                    "cropped_image_url": "https://cdn.lhu.edu.vn/crops/a2.jpg",
                },
            ],
        },
    )
    assert draft_a.status_code == 200
    items_a = draft_a.json()["data"]
    assert all(item["status"] == "DRAFT" for item in items_a)
    assert items_a[0]["suggested_price_vnd"] == 30000
    assert items_a[1]["suggested_price_vnd"] is None

    # Quán B chụp cùng tên "Cơm sườn nướng" -> KHÔNG thấy giá của Quán A (cách ly tuyệt đối!)
    draft_b = await client.post(
        "/api/v1/ai/vendor-menu-draft",
        headers=admin,
        json={
            "vendor_id": vendor_b,
            "detected_dishes": [
                {
                    "detected_name": "Cơm sườn nướng",
                    "confidence": "HIGH",
                    "cropped_image_url": "https://cdn.lhu.edu.vn/crops/b1.jpg",
                }
            ],
        },
    )
    assert draft_b.status_code == 200
    assert draft_b.json()["data"][0]["suggested_price_vnd"] is None
    assert draft_b.json()["data"][0]["status"] == "DRAFT"

    # Chat AI sinh viên & Notifications
    chat_res = await client.post(
        "/api/v1/ai/chat",
        json={"message": "Gợi ý combo ăn trưa dưới 40k", "budget_vnd": 40000},
    )
    assert chat_res.status_code == 200
    assert "suggest_combo_by_budget" in chat_res.json()["data"]["tools_used"]

    # Gửi thông báo nhắc nhận hàng & đánh dấu đã đọc
    notif_res = await client.post(
        "/api/v1/notifications/send",
        headers=admin,
        json={
            "user_id": owner_a,
            "channel": "WEB_PUSH",
            "category": "PICKUP_REMINDER",
            "title": "Sắp đến giờ đóng trạm 12:30",
            "body": "Đơn mã B482 đang chờ tại Ngăn B - Trạm CS3.",
        },
    )
    assert notif_res.status_code == 201
    notif_id = notif_res.json()["data"]["id"]

    owner_login = (
        await client.post(
            "/api/v1/auth/login", json={"email": "quana@gmail.com", "password": "QuanA@2026!"}
        )
    ).json()["data"]
    owner_headers = {"Authorization": f"Bearer {owner_login['access_token']}"}
    read_res = await client.patch(f"/api/v1/notifications/{notif_id}/read", headers=owner_headers)
    assert read_res.status_code == 200
    assert read_res.json()["data"]["is_read"] is True


async def test_gemini_json_extraction_and_hallucination_guardrail(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Đảm bảo Gemini client parse JSON an toàn và service lọc bỏ product_id bịa đặt."""
    import uuid

    from app.modules.ai_assistant import service as ai_service
    from app.modules.ai_assistant.gemini_client import (
        GeminiChatResult,
        _build_request_body,
        _extract_json_payload,
        _resolve_endpoints,
    )
    from app.modules.ai_assistant.schemas import AiChatRequest, AiSuggestedItem

    assert [name for name, _ in _resolve_endpoints("AQ.Ab8RN6I_sample")] == [
        "vertex_v1",
        "vertex_v1beta1",
        "genai_dev",
    ]
    assert _resolve_endpoints("AIzaSy_sample")[0][0] == "genai_dev"

    body_25 = _build_request_body(
        system_instruction="test",
        contents=[{"role": "user", "parts": [{"text": "hi"}]}],
        model_name="gemini-2.5-flash",
        structured=True,
    )
    gen_cfg = body_25["generationConfig"]
    assert isinstance(gen_cfg, dict)
    assert gen_cfg["maxOutputTokens"] == 1024
    assert gen_cfg["thinkingConfig"] == {"thinkingBudget": 0}

    real_id = uuid.uuid4()
    fake_id = str(uuid.uuid4())

    extracted = _extract_json_payload(
        {
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {"thought": True, "text": "suy luan noi bo khong duoc gop vao json"},
                            {
                                "text": (
                                    '```json\n{"reply": "Gợi ý Cơm tấm 28.000đ nhé!", '
                                    f'"selected_product_ids": ["{real_id}", "{fake_id}"]}}\n```'
                                )
                            },
                        ]
                    }
                }
            ]
        }
    )
    assert extracted is not None
    reply_text, ids = extracted
    assert "28.000đ" in reply_text
    assert ids == [str(real_id), fake_id]

    fake_cfg = Settings(
        APP_ENV="development",
        GEMINI_API_KEY="AQ.test-key-for-unit-test",
        DATABASE_URL="sqlite+aiosqlite:///:memory:",
    )
    real_item = AiSuggestedItem(
        product_id=real_id,
        name="Cơm tấm sườn bì chả Cô A",
        source_type="PARTNER_FOOD",
        base_price=28000,
    )

    async def _fake_search(*_args: object, **_kwargs: object) -> list[AiSuggestedItem]:
        return [real_item]

    async def _fake_slots(*_args: object, **_kwargs: object) -> list[dict[str, str]]:
        return [{"label": "Đợt Trưa", "order_cutoff_at": "11:30", "pickup_window": "12:00-12:30"}]

    async def _fake_campuses(*_args: object, **_kwargs: object) -> list[dict[str, str]]:
        return [{"code": "3", "name": "Cơ sở 3 (Khu Bửu Long)", "status": "ACTIVE"}]

    async def _fake_blogs(*_args: object, **_kwargs: object) -> list[dict[str, str]]:
        return [{"slug": "com-trua-cs3", "title": "Cơm trưa CS3", "category": "an-gi-quanh-lhu"}]

    async def _fake_gemini(*_args: object, **_kwargs: object) -> GeminiChatResult:
        return GeminiChatResult(
            reply="Trưa nay thử Cơm tấm sườn bì chả 28.000đ giao trạm Ngăn A–F nhé!",
            selected_product_ids=[str(real_id), fake_id],
            model_used="vertex_express:gemini-2.5-flash",
        )

    monkeypatch.setattr(ai_service, "get_settings", lambda: fake_cfg)
    monkeypatch.setattr(ai_service, "tool_search_products", _fake_search)
    monkeypatch.setattr(ai_service, "tool_check_delivery_slot", _fake_slots)
    monkeypatch.setattr(ai_service, "tool_list_campuses_summary", _fake_campuses)
    monkeypatch.setattr(ai_service, "tool_list_published_blog_summaries", _fake_blogs)
    monkeypatch.setattr(ai_service, "call_gemini_customer_assistant", _fake_gemini)

    result = await ai_service.handle_customer_chat(
        None,  # type: ignore[arg-type]
        AiChatRequest(message="Trưa nay ăn gì ngon ở cơ sở 3?"),
    )
    assert result.mode == "GEMINI_PROXY"
    assert "gemini:vertex_express:gemini-2.5-flash" in result.tools_used
    assert len(result.suggested_items) == 1
    assert result.suggested_items[0].product_id == real_id
