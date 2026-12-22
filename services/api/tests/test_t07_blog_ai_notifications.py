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
    enable_res = await client.put(
        "/api/v1/ops/feature-flags",
        headers=admin,
        json={"enable_blog_cms": True},
    )
    assert enable_res.status_code == 200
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
    enable_res = await client.put(
        "/api/v1/ops/feature-flags",
        headers=admin,
        json={"enable_ai_assistant": True},
    )
    assert enable_res.status_code == 200

    # Kiểm tra danh sách 6 FastMCP tools (READ_ONLY / DRAFT_ONLY)
    tools = (await client.get("/api/v1/ai/mcp/tools")).json()["data"]
    assert len(tools) == 6
    assert all(t["access_mode"] in ("READ_ONLY", "DRAFT_ONLY") for t in tools)

    # Tạo 2 quán đối tác A & B để kiểm chứng cách ly vendor_dish_memory
    await client.post("/api/v1/campuses/seed-default", headers=admin)
    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    cs3_id = next(c["id"] for c in campuses if c["short_code"] == "3")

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
                "campus_ids": [cs3_id],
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
                "campus_ids": [cs3_id],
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
    """Chấp nhận cả khóa AIza... lẫn AQ., ưu tiên model thực tế và lọc UUID bịa đặt."""
    import uuid

    import httpx

    from app.modules.ai_assistant import gemini_client as gc
    from app.modules.ai_assistant import service as ai_service
    from app.modules.ai_assistant.gemini_client import (
        GeminiChatResult,
        SiteKnowledgeSnapshot,
        _build_request_body,
        _build_system_instruction,
        _extract_json_payload,
        inspect_google_aq_key,
        resolve_candidate_models,
    )
    from app.modules.ai_assistant.schemas import AiChatRequest, AiSuggestedItem

    await redis_manager.memory_fallback.reset()

    sample_aq_key = "AQ." + "sample_valid_unit_test_key"
    sample_aiza_key = "AIzaSy" + "unit_test_valid_studio_key_12345"
    assert inspect_google_aq_key(sample_aq_key)[0] == "CONFIGURED_AQ"
    assert inspect_google_aq_key(sample_aiza_key)[0] == "CONFIGURED_AQ"
    assert inspect_google_aq_key("")[0] == "MISSING"
    assert inspect_google_aq_key("legacy_bad_key_01234567890123456789")[0] == "INVALID_PREFIX"

    # Model cũ đã ngừng phục vụ tự chuyển sang danh sách 3.x đang sống; env GEMINI_MODEL ưu tiên
    gc.reset_model_health_cache()
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    resolved_stale = resolve_candidate_models("gemini-2.5-flash")
    assert resolved_stale[0] == "gemini-3.1-flash-lite"
    assert "gemini-3.5-flash-lite" in resolved_stale
    assert "gemini-flash-lite-latest" in resolved_stale
    assert "gemini-2.0-flash" not in resolved_stale

    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    resolved_env = resolve_candidate_models("gemini-3.1-flash-lite")
    assert resolved_env[0] == "gemini-3.5-flash-lite"
    monkeypatch.delenv("GEMINI_MODEL", raising=False)

    # Test timeout từng model tự failover qua toàn bộ fallback rồi mới trả TIMEOUT gọn
    async def _timeout_post(self: object, *_args: object, **_kwargs: object) -> httpx.Response:
        raise httpx.ReadTimeout("simulated timeout")

    monkeypatch.setattr(httpx.AsyncClient, "post", _timeout_post)
    timeout_outcome = await gc.call_gemini_customer_assistant_with_outcome(
        settings=Settings(
            APP_ENV="development",
            GEMINI_API_KEY=sample_aiza_key,
            DATABASE_URL="sqlite+aiosqlite:///:memory:",
        ),
        message="Gợi ý món ăn trưa",
        history=[],
        knowledge=SiteKnowledgeSnapshot(),
    )
    assert timeout_outcome.result is None
    assert timeout_outcome.error_reason == "TIMEOUT"
    assert "15 giây" in (timeout_outcome.error_detail or "")
    gc.reset_model_health_cache()

    # Test connection test không lộ API key trong thông điệp lỗi
    conn_res = await gc.test_gemini_aq_connection(
        Settings(
            APP_ENV="development",
            GEMINI_API_KEY=sample_aiza_key,
            DATABASE_URL="sqlite+aiosqlite:///:memory:",
        )
    )
    assert conn_res.ok is False
    assert conn_res.key_status == "CONFIGURED_AQ"
    assert sample_aiza_key not in conn_res.detail
    assert "15 giây" in conn_res.detail
    gc.reset_model_health_cache()

    # Test tự chữa lành: 404 toàn bộ fallback -> tự gọi GET /v1beta/models tìm model sống
    post_models_seen: list[str] = []

    async def _discovery_post(
        self: object, url: str, *_args: object, **_kwargs: object
    ) -> httpx.Response:
        model_id = str(url).split("/models/")[1].split(":")[0]
        post_models_seen.append(model_id)
        if model_id == "gemini-9.9-flash-lite":
            return httpx.Response(
                200,
                json={
                    "candidates": [
                        {
                            "content": {
                                "parts": [
                                    {
                                        "text": (
                                            '{"reply":"Hôm nay có cơm sườn ngon lắm bạn ơi!",'
                                            '"selected_product_ids":[]}'
                                        )
                                    }
                                ]
                            }
                        }
                    ]
                },
            )
        return httpx.Response(
            404, json={"error": {"status": "NOT_FOUND", "message": "model retired"}}
        )

    async def _discovery_get(
        self: object, url: str, *_args: object, **_kwargs: object
    ) -> httpx.Response:
        assert "/v1beta/models" in str(url)
        return httpx.Response(
            200,
            json={
                "models": [
                    {
                        "name": "models/gemini-9.9-flash-lite-tts",
                        "supportedGenerationMethods": ["generateContent"],
                    },
                    {
                        "name": "models/gemini-9.9-flash-lite",
                        "supportedGenerationMethods": ["generateContent"],
                    },
                ]
            },
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", _discovery_post)
    monkeypatch.setattr(httpx.AsyncClient, "get", _discovery_get)
    discovered_outcome = await gc.call_gemini_customer_assistant_with_outcome(
        settings=Settings(
            APP_ENV="development",
            GEMINI_API_KEY=sample_aiza_key,
            DATABASE_URL="sqlite+aiosqlite:///:memory:",
        ),
        message="nay có món gì ngon bạn nhỉ",
        history=[],
        knowledge=SiteKnowledgeSnapshot(),
    )
    assert discovered_outcome.result is not None
    assert discovered_outcome.result.model_used == "gemini-9.9-flash-lite"
    assert "gemini-9.9-flash-lite" in post_models_seen
    assert "gemini-9.9-flash-lite-tts" not in post_models_seen
    gc.reset_model_health_cache()

    # Test failover khi model đầu timeout/503 -> chuyển ngay sang model kế tiếp
    failover_calls: list[str] = []

    async def _failover_post(
        self: object, url: str, *_args: object, **_kwargs: object
    ) -> httpx.Response:
        model_id = str(url).split("/models/")[1].split(":")[0]
        failover_calls.append(model_id)
        if model_id == "gemini-3.1-flash-lite":
            return httpx.Response(
                503, json={"error": {"status": "UNAVAILABLE", "message": "high demand"}}
            )
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": (
                                        '{"reply":"Trưa nay ăn cơm tấm Cô A nhé!",'
                                        '"selected_product_ids":[]}'
                                    )
                                }
                            ]
                        }
                    }
                ]
            },
        )

    monkeypatch.setattr(httpx.AsyncClient, "post", _failover_post)
    fo_outcome = await gc.call_gemini_customer_assistant_with_outcome(
        settings=Settings(
            APP_ENV="development",
            GEMINI_API_KEY=sample_aiza_key,
            DATABASE_URL="sqlite+aiosqlite:///:memory:",
        ),
        message="ăn gì trưa nay",
        history=[],
        knowledge=SiteKnowledgeSnapshot(),
    )
    assert fo_outcome.result is not None
    assert fo_outcome.result.model_used == "gemini-3.5-flash-lite"
    assert failover_calls[:2] == ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite"]
    # Lượt sau phải ưu tiên thẳng model khỏe gần nhất, không tốn gọi lại model 503
    assert resolve_candidate_models("gemini-3.1-flash-lite")[0] == "gemini-3.5-flash-lite"
    gc.reset_model_health_cache()

    body_structured = _build_request_body(
        system_instruction="test",
        contents=[{"role": "user", "parts": [{"text": "hi"}]}],
        structured=True,
    )
    gen_cfg = body_structured["generationConfig"]
    assert isinstance(gen_cfg, dict)
    assert gen_cfg["maxOutputTokens"] == 1024
    assert gen_cfg["responseMimeType"] == "application/json"

    real_id = uuid.uuid4()
    fake_id = str(uuid.uuid4())

    prompt_txt = _build_system_instruction(
        knowledge=SiteKnowledgeSnapshot(
            categories=[{"id": "c1", "slug": "do-an", "name": "Đồ ăn"}],
            vendors=[
                {
                    "id": "v1",
                    "name": "Cơm Tấm Cô A",
                    "slug": "com-tam-co-a",
                    "vendor_type": "PARTNER",
                    "vendor_status": "OPEN",
                }
            ],
            campuses=[{"code": "3", "name": "Cơ sở 3", "status": "ACTIVE"}],
            stations=[
                {
                    "name": "Trạm CS3",
                    "campus_code": "3",
                    "status": "OPEN",
                    "compartments": "A,B,C,D,E,F",
                }
            ],
            promotions=[
                {
                    "code": "SVLHU5K",
                    "title": "Giảm 5k sinh viên",
                    "discount_desc": "giảm 5.000đ",
                    "min_order_fmt": "25.000đ",
                }
            ],
            blog_posts=[
                {
                    "slug": "com-trua-cs3",
                    "title": "Top quán cơm trưa CS3",
                    "category": "an-gi-quanh-lhu",
                    "excerpt": "Ăn ngon giá gốc",
                }
            ],
        ),
        budget_vnd=35000,
        need_tag="LUNCH",
    )
    assert "SVLHU5K" in prompt_txt
    assert "/ban-hang" in prompt_txt
    assert "Top quán cơm trưa CS3" in prompt_txt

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
        GEMINI_API_KEY="AQ." + "unit_test_placeholder_key",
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
            model_used="gemini-2.5-flash",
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
        client_key="unit:tester",
    )
    assert result.mode == "GEMINI_PROXY"
    assert "gemini:gemini-2.5-flash" in result.tools_used
    assert len(result.suggested_items) == 1
    assert result.suggested_items[0].product_id == real_id


async def test_admin_dynamic_ai_quota_minute_day_and_toggle(
    client: AsyncClient, t07_settings: Settings
) -> None:
    """Admin chỉnh hạn mức gọi AI theo phút & ngày động và có hiệu lực ngay lập tức."""
    admin = _admin_headers(t07_settings)

    # 1. Khách chưa đăng nhập không được đọc/sửa cấu hình AI Admin
    unauth = await client.get("/api/v1/ai/admin/config")
    assert unauth.status_code == 401

    # 2. Admin đọc cấu hình mặc định
    cfg_res = await client.get("/api/v1/ai/admin/config", headers=admin)
    assert cfg_res.status_code == 200
    cfg_data = cfg_res.json()["data"]
    assert cfg_data["enabled"] is True
    assert cfg_data["active_model"] == "gemini-3.1-flash-lite"
    assert cfg_data["used_this_minute_global"] == 0
    assert cfg_data["used_today_global"] == 0

    # 3. Validation chặn cấu hình bất hợp lý (ngày < phút)
    invalid_res = await client.put(
        "/api/v1/ai/admin/config",
        headers=admin,
        json={
            "enabled": True,
            "per_minute_per_user": 10,
            "per_day_per_user": 5,
            "per_minute_global": 20,
            "per_day_global": 100,
        },
    )
    assert invalid_res.status_code == 422

    # 4. Admin siết hạn mức còn 2 lượt/phút và 3 lượt/ngày cho mỗi khách
    tight_res = await client.put(
        "/api/v1/ai/admin/config",
        headers=admin,
        json={
            "enabled": True,
            "per_minute_per_user": 2,
            "per_day_per_user": 3,
            "per_minute_global": 10,
            "per_day_global": 20,
        },
    )
    assert tight_res.status_code == 200
    assert tight_res.json()["data"]["per_minute_per_user"] == 2
    assert tight_res.json()["data"]["per_day_per_user"] == 3

    # Bật feature flag AI để kiểm thử luồng chat & hạn mức động
    enable_ai = await client.put(
        "/api/v1/ops/feature-flags",
        headers=admin,
        json={"enable_ai_assistant": True},
    )
    assert enable_ai.status_code == 200

    # Gọi 2 lượt thành công -> lượt thứ 3 bị chặn AI_RATE_LIMIT_MINUTE
    r1 = await client.post("/api/v1/ai/chat", json={"message": "Xin chào LHU Mini Mart"})
    r2 = await client.post("/api/v1/ai/chat", json={"message": "Phí ship trạm bao nhiêu?"})
    r3 = await client.post("/api/v1/ai/chat", json={"message": "Cách mở Shop Sinh viên?"})
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r3.status_code == 429
    assert r3.json()["code"] == "AI_RATE_LIMIT_MINUTE"

    # Telemetry phản ánh chính xác 2 lượt đã dùng (lượt bị chặn không bị cộng thêm!)
    after_cfg = (await client.get("/api/v1/ai/admin/config", headers=admin)).json()["data"]
    assert after_cfg["used_this_minute_global"] == 2
    assert after_cfg["used_today_global"] == 2

    # 5. Nới hạn mức phút lên 3 (= ngày 3) -> lượt 3 qua, lượt 4 chặn AI_RATE_LIMIT_DAY
    raise_min = await client.put(
        "/api/v1/ai/admin/config",
        headers=admin,
        json={
            "enabled": True,
            "per_minute_per_user": 3,
            "per_day_per_user": 3,
            "per_minute_global": 10,
            "per_day_global": 20,
        },
    )
    assert raise_min.status_code == 200

    r4 = await client.post("/api/v1/ai/chat", json={"message": "Cẩm nang có bài gì hay?"})
    r5 = await client.post("/api/v1/ai/chat", json={"message": "Hỏi thêm câu thứ 4 trong ngày"})
    assert r4.status_code == 200
    assert r5.status_code == 429
    assert r5.json()["code"] == "AI_RATE_LIMIT_DAY"

    # 6. Admin tắt công tắc AI toàn sàn -> trả 503 AI_DISABLED ngay lập tức
    disable_res = await client.put(
        "/api/v1/ai/admin/config",
        headers=admin,
        json={
            "enabled": False,
            "per_minute_per_user": 5,
            "per_day_per_user": 30,
            "per_minute_global": 30,
            "per_day_global": 500,
        },
    )
    assert disable_res.status_code == 200
    blocked = await client.post("/api/v1/ai/chat", json={"message": "Xin chào"})
    assert blocked.status_code == 503
    assert blocked.json()["code"] == "AI_DISABLED"


async def test_ai_chat_missing_key_vision_fallback_and_publish_to_products(
    client: AsyncClient, t07_settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Thiếu key/lỗi Vision luôn trả gọn không 500; mở bán DRAFT lưu thật vào bảng products."""
    admin = _admin_headers(t07_settings)
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("APP_ENV", "development")
    get_settings.cache_clear()

    await client.put(
        "/api/v1/ops/feature-flags",
        headers=admin,
        json={"enable_ai_assistant": True},
    )
    await client.post("/api/v1/campuses/seed-default", headers=admin)
    seed_cat = await client.post("/api/v1/catalog/categories/seed-core", headers=admin)
    assert seed_cat.status_code == 200

    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    cs3_id = next(c["id"] for c in campuses if c["short_code"] == "3")
    categories = (await client.get("/api/v1/catalog/categories")).json()["data"]
    cat_id = categories[0]["id"]

    # 1. Admin Test AI khi thiếu key -> trả 200 ok=False kèm lý do tiếng Việt
    test_res = await client.post("/api/v1/ai/admin/test", headers=admin)
    assert test_res.status_code == 200
    assert test_res.json()["data"]["ok"] is False
    assert test_res.json()["data"]["key_status"] == "MISSING"

    # 2. Chatbot khi thiếu key -> trả 200 tiếng Việt gọn gàng, không 500
    chat_res = await client.post("/api/v1/ai/chat", json={"message": "Hôm nay có gì ngon?"})
    assert chat_res.status_code == 200
    assert chat_res.json()["data"]["mode"] == "REAL_DB_TOOLS"
    assert chat_res.json()["data"]["reply"].strip()

    # 3. Tạo quán đối tác và gọi endpoint Vision khi không có key / ảnh mờ
    owner_id = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "quanvision@gmail.com",
                "password": "QuanVision@2026!",
                "full_name": "Quán Vision",
            },
        )
    ).json()["data"]["user"]["id"]
    vendor_id = (
        await client.post(
            "/api/v1/vendors",
            headers=admin,
            json={
                "owner_user_id": owner_id,
                "name": "Quán Cơm Vision",
                "short_name": "Vision",
                "vendor_type": "PARTNER",
                "campus_ids": [cs3_id],
                "map_x": 106.799,
                "map_y": 10.961,
            },
        )
    ).json()["data"]["id"]

    vision_res = await client.post(
        "/api/v1/ai/vendor-menu-draft/vision",
        headers=admin,
        data={
            "vendor_id": vendor_id,
            "image_url": "http://localhost:8000/media/products/sample.webp",
        },
        files={"file": ("IMG_20261222.jpg", b"\xff\xd8\xff\xe0fakejpeg", "image/jpeg")},
    )
    assert vision_res.status_code == 200
    drafts = vision_res.json()["data"]
    assert len(drafts) == 1
    assert drafts[0]["status"] == "DRAFT"
    assert drafts[0]["confidence"] == "LOW"
    assert drafts[0]["cropped_image_url"] == "http://localhost:8000/media/products/sample.webp"
    assert drafts[0]["suggested_price_vnd"] is None
    assert "IMG_20261222" not in drafts[0]["detected_name"]

    # 4. Mở bán từ bản nháp -> lưu thật vào bảng products kèm image_url & vendor_id
    create_prod = await client.post(
        "/api/v1/vendor/products",
        headers=admin,
        json={
            "vendor_id": vendor_id,
            "category_id": cat_id,
            "name": "Cơm gà nướng mật ong",
            "base_price": 32000,
            "max_portions": 25,
            "image_url": drafts[0]["cropped_image_url"],
            "gallery_urls": [drafts[0]["cropped_image_url"]],
            "is_active": True,
        },
    )
    assert create_prod.status_code == 201
    prod = create_prod.json()["data"]
    assert prod["vendor_id"] == vendor_id
    assert prod["image_url"] == "http://localhost:8000/media/products/sample.webp"

    vendor_menu = await client.get(
        "/api/v1/vendor/products", headers=admin, params={"vendor_id": vendor_id}
    )
    assert vendor_menu.status_code == 200
    assert any(p["name"] == "Cơm gà nướng mật ong" for p in vendor_menu.json()["data"])

    public_catalog = await client.get("/api/v1/catalog/products", params={"vendor_id": vendor_id})
    assert public_catalog.status_code == 200
    assert any(p["name"] == "Cơm gà nướng mật ong" for p in public_catalog.json()["data"])

    get_settings.cache_clear()
