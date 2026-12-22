"""Kiểm thử Soft-Lock Feature Flags (GET /config/flags, Admin PUT/PATCH, API Guards & Phase 1)."""

from __future__ import annotations

import asyncio
import json
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.core.audit import AuditLog
from app.core.config import Settings, get_settings
from app.core.database import Base, db_manager
from app.core.events import OPS_LIVE_CHANNEL, event_bus
from app.core.rbac import UserRole
from app.core.redis import redis_manager
from app.core.security import create_access_token
from app.main import create_app
from app.modules.ops.models import SiteSetting

EXPECTED_DEFAULT_FLAGS: dict[str, bool] = {
    "enable_student_shop": False,
    "enable_ai_assistant": True,
    "enable_blog_cms": True,
    "enable_express_delivery": False,
    "enable_reviews": True,
    "enable_admin_map_home": True,
    "enable_promotions": True,
}

EXPECTED_ALL_FALSE: dict[str, bool] = {k: False for k in EXPECTED_DEFAULT_FLAGS}


@pytest.fixture
def ff_settings(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    db_file = tmp_path / "feature_flags_test.db"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_MODE", "SANDBOX")
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    monkeypatch.setenv("JWT_SECRET", "feature-flags-test-secret-key-min-32-characters!!")
    monkeypatch.setenv("SEPAY_WEBHOOK_SECRET", "ff-sepay-secret-123")
    monkeypatch.setenv("RATE_LIMIT_DEFAULT_PER_MIN", "500")
    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MIN", "100")
    get_settings.cache_clear()
    return get_settings()


@pytest.fixture
async def ff_app(ff_settings: Settings) -> FastAPI:
    await redis_manager.memory_fallback.reset()
    app = create_app(ff_settings)
    async with app.router.lifespan_context(app):
        async with db_manager.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield app


@pytest.fixture
async def client(ff_app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=ff_app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


def _role_headers(settings: Settings, role: UserRole, email: str | None = None) -> dict[str, str]:
    token, _ = create_access_token(
        subject=uuid.uuid4(),
        role=role.value,
        email=email or f"{role.value.lower()}@lhu.edu.vn",
        settings=settings,
    )
    return {"Authorization": f"Bearer {token}"}


async def _bootstrap_core_catalog(client: AsyncClient, settings: Settings) -> dict[str, str]:
    admin = _role_headers(settings, UserRole.ADMIN)
    await client.post("/api/v1/campuses/seed-default", headers=admin)
    await client.post("/api/v1/catalog/categories/seed-core", headers=admin)

    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    cs3_id = next(c["id"] for c in campuses if c["short_code"] == "3")
    cats = {
        c["slug"]: c["id"] for c in (await client.get("/api/v1/catalog/categories")).json()["data"]
    }

    station_id = (
        await client.post(
            "/api/v1/allocation/stations",
            headers=admin,
            json={
                "campus_id": cs3_id,
                "name": "Trạm Cổng Chính CS3",
                "compartments": ["A", "B", "C", "D", "E", "F"],
                "map_x": 106.7988,
                "map_y": 10.9612,
                "is_pinned": True,
            },
        )
    ).json()["data"]["id"]

    slot_id = (
        await client.post(
            "/api/v1/allocation/slots",
            headers=admin,
            json={
                "code": "TRUA_FF",
                "label": "Đợt Trưa 12:00",
                "order_cutoff_at": "11:15",
                "collect_start_at": "11:30",
                "pickup_start_at": "12:00",
                "pickup_end_at": "12:30",
                "reminder_at": "12:20",
            },
        )
    ).json()["data"]["id"]

    owner_retail = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "kho-ff@lhu.edu.vn",
                "password": "StrongPassword@2026!",
                "full_name": "Kho LHU",
            },
        )
    ).json()["data"]["user"]["id"]
    owner_partner = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "quan-ff@gmail.com",
                "password": "StrongPassword@2026!",
                "full_name": "Quán Cơm Cô Ba",
            },
        )
    ).json()["data"]["user"]["id"]

    v_retail = (
        await client.post(
            "/api/v1/vendors",
            headers=admin,
            json={
                "owner_user_id": owner_retail,
                "name": "Kho LHU Mini Mart",
                "short_name": "Kho LHU",
                "vendor_type": "LHU_INTERNAL",
                "campus_ids": [cs3_id],
                "current_commission_rate": 0.0,
            },
        )
    ).json()["data"]["id"]

    v_partner = (
        await client.post(
            "/api/v1/vendors",
            headers=admin,
            json={
                "owner_user_id": owner_partner,
                "name": "Cơm Tấm Cô Ba",
                "short_name": "Cô Ba",
                "vendor_type": "PARTNER",
                "campus_ids": [cs3_id],
                "current_commission_rate": 0.05,
            },
        )
    ).json()["data"]["id"]

    p_retail = (
        await client.post(
            "/api/v1/catalog/products",
            headers=admin,
            json={
                "vendor_id": v_retail,
                "category_id": cats["stationery"],
                "source_type": "LHU_RETAIL",
                "sku": "FF-PEN-01",
                "name": "Bút bi Thiên Long",
                "base_price": 5000,
                "capacity_units": 1,
            },
        )
    ).json()["data"]["id"]
    await client.put(
        f"/api/v1/inventory/retail/{p_retail}",
        headers=admin,
        json={"sku": "FF-PEN-01", "stock_qty": 30, "cost_price": 3000},
    )

    p_partner = (
        await client.post(
            "/api/v1/catalog/products",
            headers=admin,
            json={
                "vendor_id": v_partner,
                "category_id": cats["food"],
                "source_type": "PARTNER_FOOD",
                "name": "Cơm sườn nướng",
                "base_price": 30000,
                "capacity_units": 2,
            },
        )
    ).json()["data"]["id"]

    cust_reg = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "sv-ff@lhu.edu.vn",
                "password": "StrongPassword@2026!",
                "full_name": "Nguyễn Văn An",
            },
        )
    ).json()["data"]

    return {
        "cs3_id": cs3_id,
        "station_id": station_id,
        "slot_id": slot_id,
        "v_retail": v_retail,
        "v_partner": v_partner,
        "p_retail": p_retail,
        "p_partner": p_partner,
        "cat_student": cats["student-market"],
        "cust_token": cust_reg["access_token"],
    }


async def test_public_config_flags_defaults_and_admin_update_rbac(
    client: AsyncClient, ff_settings: Settings
) -> None:
    """GET /config/flags hoạt động công khai (mặc định 5 True, 2 False), PUT/PATCH yêu cầu ADMIN."""
    # 1. Public GET không cần Authorization -> 5 flag mở, 2 flag khóa mềm
    res = await client.get("/api/v1/config/flags")
    assert res.status_code == 200
    assert res.json()["data"] == EXPECTED_DEFAULT_FLAGS

    # /api/v1/ops/public-flags cũng trả về feature_flags đã merge mặc định
    pub_res = await client.get("/api/v1/ops/public-flags")
    assert pub_res.status_code == 200
    assert pub_res.json()["data"]["feature_flags"] == EXPECTED_DEFAULT_FLAGS

    # 2. Chưa đăng nhập -> 401; Customer / Vendor -> 403
    unauth = await client.put("/api/v1/ops/feature-flags", json={"enable_reviews": False})
    assert unauth.status_code == 401

    cust_headers = _role_headers(ff_settings, UserRole.CUSTOMER)
    vendor_headers = _role_headers(ff_settings, UserRole.VENDOR)
    assert (
        await client.put(
            "/api/v1/ops/feature-flags", headers=cust_headers, json={"enable_reviews": False}
        )
    ).status_code == 403
    assert (
        await client.patch(
            "/api/v1/ops/feature-flags", headers=vendor_headers, json={"enable_blog_cms": False}
        )
    ).status_code == 403

    # 3. Admin cập nhật từng phần (PUT + PATCH) -> lưu DB, ghi audit_logs và bắn SSE
    admin = _role_headers(ff_settings, UserRole.ADMIN)
    sse_events: list[dict[str, object]] = []

    async def listen_sse() -> None:
        async for frame in event_bus.subscribe(
            OPS_LIVE_CHANNEL, heartbeat_seconds=2.0, max_events=1
        ):
            if "event: FEATURE_FLAGS_UPDATED" in frame:
                data_line = next(
                    line[len("data:") :].strip()
                    for line in frame.splitlines()
                    if line.startswith("data:")
                )
                sse_events.append(json.loads(data_line))

    listener = asyncio.create_task(listen_sse())
    await asyncio.sleep(0.05)

    put_res = await client.put(
        "/api/v1/ops/feature-flags",
        headers=admin,
        json={"enable_reviews": False, "enable_student_shop": True},
    )
    assert put_res.status_code == 200
    expected_after_put = {
        **EXPECTED_DEFAULT_FLAGS,
        "enable_reviews": False,
        "enable_student_shop": True,
    }
    assert put_res.json()["data"] == expected_after_put

    await asyncio.wait_for(listener, timeout=3.0)
    assert len(sse_events) == 1
    assert sse_events[0]["data"] == expected_after_put

    # PATCH cập nhật tiếp một flag khác mà không làm mất thay đổi trước đó
    patch_res = await client.patch(
        "/api/v1/ops/feature-flags",
        headers=admin,
        json={"enable_admin_map_home": False, "enable_reviews": True},
    )
    assert patch_res.status_code == 200
    expected_after_patch = {
        **EXPECTED_DEFAULT_FLAGS,
        "enable_student_shop": True,
        "enable_admin_map_home": False,
        "enable_reviews": True,
    }
    assert patch_res.json()["data"] == expected_after_patch

    # Đọc lại từ GET /api/v1/config/flags khớp hoàn toàn
    refetched = await client.get("/api/v1/config/flags")
    assert refetched.status_code == 200
    assert refetched.json()["data"] == expected_after_patch

    # Kiểm tra đã persist đúng schema trong site_settings và ghi audit_logs
    async with db_manager.session_factory() as db:
        row = await db.get(SiteSetting, "feature_flags")
        assert row is not None
        assert row.category == "FEATURE_FLAGS"
        assert row.is_public is True
        assert row.value_json == expected_after_patch

        audit_actions = set((await db.execute(select(AuditLog.action))).scalars().all())
        assert "FEATURE_FLAGS_UPDATED" in audit_actions


async def test_soft_lock_guards_block_when_disabled_and_unlock_when_enabled(
    client: AsyncClient, ff_settings: Settings
) -> None:
    """Toàn bộ API nâng cao trả 403 FEATURE_DISABLED khi tắt và mở ngay khi Admin bật flag."""
    admin = _role_headers(ff_settings, UserRole.ADMIN)
    ctx = await _bootstrap_core_catalog(client, ff_settings)
    cust_headers = {"Authorization": f"Bearer {ctx['cust_token']}"}

    # Tắt toàn bộ 7 flag để kiểm chứng soft-lock từng nhóm tính năng
    disable_all = await client.put(
        "/api/v1/ops/feature-flags", headers=admin, json=EXPECTED_ALL_FALSE
    )
    assert disable_all.status_code == 200
    assert disable_all.json()["data"] == EXPECTED_ALL_FALSE

    # --- 1. Student Shop bị khóa mềm ---
    apply_blocked = await client.post(
        "/api/v1/student-shops/apply",
        headers=cust_headers,
        json={
            "name": "Shop Len SV",
            "short_name": "Len SV",
            "student_faculty": "Khoa CNTT",
            "story": "Hàng handmade sinh viên tự làm tại cơ sở 3 LHU.",
            "campus_ids": [ctx["cs3_id"]],
            "supported_fulfillment": ["CAMPUS_MEETUP"],
        },
    )
    assert apply_blocked.status_code == 403
    assert apply_blocked.json()["code"] == "FEATURE_DISABLED"

    meetup_order_blocked = await client.post(
        "/api/v1/orders",
        headers=cust_headers,
        json={
            "idempotency_key": f"ff-meetup-{uuid.uuid4().hex}",
            "delivery_mode": "CAMPUS_MEETUP",
            "campus_id": ctx["cs3_id"],
            "slot_id": ctx["slot_id"],
            "payment_method": "COD",
            "items": [{"product_id": ctx["p_retail"], "qty": 1}],
        },
    )
    assert meetup_order_blocked.status_code == 403
    assert meetup_order_blocked.json()["code"] == "FEATURE_DISABLED"

    # Bật enable_student_shop -> mở khóa ngay
    await client.put(
        "/api/v1/ops/feature-flags", headers=admin, json={"enable_student_shop": True}
    )
    apply_ok = await client.post(
        "/api/v1/student-shops/apply",
        headers=cust_headers,
        json={
            "name": "Shop Len SV",
            "short_name": "Len SV",
            "student_faculty": "Khoa CNTT",
            "story": "Hàng handmade sinh viên tự làm tại cơ sở 3 LHU.",
            "campus_ids": [ctx["cs3_id"]],
            "supported_fulfillment": ["STATION_BATCH", "CAMPUS_MEETUP"],
        },
    )
    assert apply_ok.status_code == 201
    shop_id = apply_ok.json()["data"]["id"]

    # Duyệt shop & sản phẩm rồi tắt lại flag -> đặt hàng từ STUDENT_SHOP cũng bị chặn 403
    await client.patch(
        f"/api/v1/student-shops/admin/shops/{shop_id}/review",
        headers=admin,
        json={"approval_status": "APPROVED", "commission_rate": 0.0},
    )
    seller_login = (
        await client.post(
            "/api/v1/auth/login",
            json={"email": "sv-ff@lhu.edu.vn", "password": "StrongPassword@2026!"},
        )
    ).json()["data"]
    seller_headers = {"Authorization": f"Bearer {seller_login['access_token']}"}
    st_prod = (
        await client.post(
            "/api/v1/student-shops/products",
            headers=seller_headers,
            json={
                "category_id": ctx["cat_student"],
                "name": "Móc khóa len",
                "base_price": 25000,
                "origin_type": "HANDMADE",
                "stock_qty_simple": 5,
            },
        )
    ).json()["data"]
    await client.patch(
        f"/api/v1/student-shops/admin/products/{st_prod['id']}/moderate",
        headers=admin,
        json={"moderation_status": "APPROVED"},
    )

    # Tắt lại enable_student_shop -> đặt hàng BATCH chứa sản phẩm STUDENT_SHOP bị chặn 403
    await client.put(
        "/api/v1/ops/feature-flags", headers=admin, json={"enable_student_shop": False}
    )
    st_item_blocked = await client.post(
        "/api/v1/orders",
        headers=cust_headers,
        json={
            "idempotency_key": f"ff-stitem-{uuid.uuid4().hex}",
            "delivery_mode": "BATCH",
            "campus_id": ctx["cs3_id"],
            "station_id": ctx["station_id"],
            "slot_id": ctx["slot_id"],
            "payment_method": "COD",
            "items": [{"product_id": st_prod["id"], "qty": 1}],
        },
    )
    assert st_item_blocked.status_code == 403
    assert st_item_blocked.json()["code"] == "FEATURE_DISABLED"

    # --- 2. EXPRESS delivery bị khóa mềm ---
    express_blocked = await client.post(
        "/api/v1/orders",
        headers=cust_headers,
        json={
            "idempotency_key": f"ff-express-{uuid.uuid4().hex}",
            "delivery_mode": "EXPRESS",
            "campus_id": ctx["cs3_id"],
            "station_id": ctx["station_id"],
            "slot_id": ctx["slot_id"],
            "payment_method": "COD",
            "items": [{"product_id": ctx["p_retail"], "qty": 1}],
        },
    )
    assert express_blocked.status_code == 403
    assert express_blocked.json()["code"] == "FEATURE_DISABLED"

    # Bật enable_express_delivery -> qua feature flag (xuống slot fee_rules -> 400 EXPRESS_DISABLED)
    await client.put(
        "/api/v1/ops/feature-flags", headers=admin, json={"enable_express_delivery": True}
    )
    express_after_flag = await client.post(
        "/api/v1/orders",
        headers=cust_headers,
        json={
            "idempotency_key": f"ff-express-on-{uuid.uuid4().hex}",
            "delivery_mode": "EXPRESS",
            "campus_id": ctx["cs3_id"],
            "station_id": ctx["station_id"],
            "slot_id": ctx["slot_id"],
            "payment_method": "COD",
            "items": [{"product_id": ctx["p_retail"], "qty": 1}],
        },
    )
    assert express_after_flag.status_code == 400
    assert express_after_flag.json()["code"] == "EXPRESS_DISABLED"

    # --- 3. Promotions bị khóa mềm (list, apply & order promotion_code) ---
    now = datetime.now(UTC)
    promo_create = await client.post(
        "/api/v1/promotions",
        headers=admin,
        json={
            "code": "FFTEST5K",
            "title": "Giảm 5k test",
            "discount_type": "FIXED_VND",
            "discount_value": 5000,
            "min_order_vnd": 10000,
            "scope": "ALL",
            "require_lhu_verified": False,
            "starts_at": (now - timedelta(hours=1)).isoformat(),
            "ends_at": (now + timedelta(days=3)).isoformat(),
        },
    )
    assert promo_create.status_code == 201

    assert (await client.get("/api/v1/promotions")).status_code == 403
    apply_promo_blocked = await client.post(
        "/api/v1/promotions/apply",
        headers=cust_headers,
        json={"code": "FFTEST5K", "subtotal_vnd": 30000},
    )
    assert apply_promo_blocked.status_code == 403
    assert apply_promo_blocked.json()["code"] == "FEATURE_DISABLED"

    order_promo_blocked = await client.post(
        "/api/v1/orders",
        headers=cust_headers,
        json={
            "idempotency_key": f"ff-promo-{uuid.uuid4().hex}",
            "delivery_mode": "BATCH",
            "campus_id": ctx["cs3_id"],
            "station_id": ctx["station_id"],
            "slot_id": ctx["slot_id"],
            "payment_method": "COD",
            "promotion_code": "FFTEST5K",
            "items": [{"product_id": ctx["p_partner"], "qty": 1}],
        },
    )
    assert order_promo_blocked.status_code == 403
    assert order_promo_blocked.json()["code"] == "FEATURE_DISABLED"

    # Bật enable_promotions -> mở khóa ngay
    await client.put("/api/v1/ops/feature-flags", headers=admin, json={"enable_promotions": True})
    assert (await client.get("/api/v1/promotions")).status_code == 200
    apply_promo_ok = await client.post(
        "/api/v1/promotions/apply",
        headers=cust_headers,
        json={"code": "FFTEST5K", "subtotal_vnd": 30000},
    )
    assert apply_promo_ok.status_code == 200
    assert apply_promo_ok.json()["data"]["applied"] is True

    # --- 4. AI Assistant bị khóa mềm, Admin AI config vẫn mở ---
    ai_admin_cfg = await client.get("/api/v1/ai/admin/config", headers=admin)
    assert ai_admin_cfg.status_code == 200

    ai_chat_blocked = await client.post(
        "/api/v1/ai/chat", json={"message": "Trưa nay ăn gì dưới 30k?"}
    )
    assert ai_chat_blocked.status_code == 403
    assert ai_chat_blocked.json()["code"] == "FEATURE_DISABLED"

    ai_draft_blocked = await client.post(
        "/api/v1/ai/vendor-menu-draft",
        headers=admin,
        json={
            "vendor_id": ctx["v_partner"],
            "detected_dishes": [
                {
                    "detected_name": "Cơm sườn",
                    "confidence": "HIGH",
                    "cropped_image_url": "https://cdn.lhu.edu.vn/a.jpg",
                }
            ],
        },
    )
    assert ai_draft_blocked.status_code == 403
    assert ai_draft_blocked.json()["code"] == "FEATURE_DISABLED"

    await client.put(
        "/api/v1/ops/feature-flags", headers=admin, json={"enable_ai_assistant": True}
    )
    ai_chat_ok = await client.post("/api/v1/ai/chat", json={"message": "Gợi ý combo ăn trưa 30k"})
    assert ai_chat_ok.status_code == 200

    # --- 5. Blog CMS bị khóa mềm, Form liên hệ /api/v1/contact vẫn hoạt động ---
    blog_list_blocked = await client.get("/api/v1/blog/posts")
    assert blog_list_blocked.status_code == 403
    assert blog_list_blocked.json()["code"] == "FEATURE_DISABLED"

    blog_create_blocked = await client.post(
        "/api/v1/blog/posts",
        headers=admin,
        json={
            "slug": "bai-viet-test-ff",
            "title": "Bài viết kiểm thử Feature Flag Blog",
            "excerpt": "Đoạn tóm tắt ngắn gọn cho bài viết kiểm thử khóa mềm Blog CMS.",
            "content_markdown": "Nội dung kiểm thử đầy đủ dài hơn mức tối thiểu. " * 4,
            "category_slug": "an-gi-quanh-lhu",
            "cover_image_url": "https://cdn.lhu.edu.vn/blog/test.jpg",
            "cover_image_credit": "Ảnh tự chụp LHU Mini Mart",
            "meta_title": "Bài viết kiểm thử Blog",
            "meta_description": "Mô tả SEO kiểm thử khóa mềm Blog CMS tại LHU Mini Mart.",
            "status": "PUBLISHED",
        },
    )
    assert blog_create_blocked.status_code == 403
    assert blog_create_blocked.json()["code"] == "FEATURE_DISABLED"

    contact_ok = await client.post(
        "/api/v1/contact",
        json={
            "sender_name": "Nguyễn An",
            "sender_email": "an@lhu.edu.vn",
            "subject": "Liên hệ hợp tác quán ăn",
            "message": "Quán mình muốn đăng ký hợp tác bán trưa tại CS3.",
            "captcha_token": "valid-captcha-token-123456",
        },
    )
    assert contact_ok.status_code == 201

    await client.put("/api/v1/ops/feature-flags", headers=admin, json={"enable_blog_cms": True})
    assert (await client.get("/api/v1/blog/posts")).status_code == 200

    # --- 6. Reviews bị khóa mềm ---
    rev_list_blocked = await client.get(f"/api/v1/reviews/products/{ctx['p_retail']}")
    assert rev_list_blocked.status_code == 403
    assert rev_list_blocked.json()["code"] == "FEATURE_DISABLED"

    rev_post_blocked = await client.post(
        "/api/v1/reviews",
        headers=cust_headers,
        json={
            "product_id": ctx["p_retail"],
            "order_id": str(uuid.uuid4()),
            "rating": 5,
            "comment": "Tốt",
        },
    )
    assert rev_post_blocked.status_code == 403
    assert rev_post_blocked.json()["code"] == "FEATURE_DISABLED"

    await client.put("/api/v1/ops/feature-flags", headers=admin, json={"enable_reviews": True})
    rev_list_ok = await client.get(f"/api/v1/reviews/products/{ctx['p_retail']}")
    assert rev_list_ok.status_code == 200


async def test_phase1_core_order_flow_works_with_all_flags_false(
    client: AsyncClient, ff_settings: Settings
) -> None:
    """Luồng Phase 1 (Kho LHU + Quán đối tác + BATCH + COD & VietQR) chạy mượt khi 7 flag False."""
    admin = _role_headers(ff_settings, UserRole.ADMIN)
    ctx = await _bootstrap_core_catalog(client, ff_settings)
    cust_headers = {"Authorization": f"Bearer {ctx['cust_token']}"}

    # Xác nhận mặc định 5 flag True, 2 flag False
    default_flags = (await client.get("/api/v1/config/flags")).json()["data"]
    assert default_flags == EXPECTED_DEFAULT_FLAGS

    # Tắt toàn bộ 7 flag -> luồng đặt đơn lõi vẫn vận hành trơn tru
    await client.put("/api/v1/ops/feature-flags", headers=admin, json=EXPECTED_ALL_FALSE)
    flags = (await client.get("/api/v1/config/flags")).json()["data"]
    assert flags == EXPECTED_ALL_FALSE

    # 1. Đơn COD đa nguồn (LHU_RETAIL + PARTNER_FOOD, BATCH tại trạm)
    cod_res = await client.post(
        "/api/v1/orders",
        headers=cust_headers,
        json={
            "idempotency_key": f"phase1-cod-{uuid.uuid4().hex}",
            "delivery_mode": "BATCH",
            "campus_id": ctx["cs3_id"],
            "station_id": ctx["station_id"],
            "slot_id": ctx["slot_id"],
            "payment_method": "COD",
            "items": [
                {"product_id": ctx["p_retail"], "qty": 2},
                {"product_id": ctx["p_partner"], "qty": 1},
            ],
        },
    )
    assert cod_res.status_code == 201
    cod_order = cod_res.json()["data"]
    assert cod_order["items_subtotal"] == 40000
    assert cod_order["shipping_fee"] == 6000
    assert cod_order["total_amount"] == 46000
    assert cod_order["order_status"] == "CONFIRMED"
    assert len(cod_order["vendor_orders"]) == 2

    # 2. Đơn VietQR + Webhook SePay xác nhận thanh toán tự động
    qr_order_res = await client.post(
        "/api/v1/orders",
        headers=cust_headers,
        json={
            "idempotency_key": f"phase1-vietqr-{uuid.uuid4().hex}",
            "delivery_mode": "BATCH",
            "campus_id": ctx["cs3_id"],
            "station_id": ctx["station_id"],
            "slot_id": ctx["slot_id"],
            "payment_method": "VIETQR_SEPAY",
            "items": [{"product_id": ctx["p_partner"], "qty": 1}],
        },
    )
    assert qr_order_res.status_code == 201
    qr_order = qr_order_res.json()["data"]
    assert qr_order["payment_status"] == "PENDING"

    wh_res = await client.post(
        "/api/v1/payments/webhooks/sepay",
        headers={"X-Sepay-Webhook-Secret": "ff-sepay-secret-123"},
        json={
            "external_tx_id": f"SEPAY-P1-{uuid.uuid4().hex[:8]}",
            "transfer_content": f"CK {qr_order['transfer_content']}",
            "transfer_amount": qr_order["total_amount"],
            "gateway_name": "MBBank",
            "transaction_date": datetime.now(UTC).isoformat(),
        },
    )
    assert wh_res.status_code == 200
    assert wh_res.json()["data"]["processed"] is True
