"""Bộ kiểm thử tích hợp cho Task T05 (Catalog 4 ngành, Inventory chống oversell & Promotions)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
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
from app.modules.promotions.service import redeem_promotion


@pytest.fixture
def t05_settings(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    db_file = tmp_path / "t05_test.db"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_MODE", "SANDBOX")
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    monkeypatch.setenv("JWT_SECRET", "t05-test-secret-key-with-minimum-32-characters!!")
    monkeypatch.setenv("RATE_LIMIT_DEFAULT_PER_MIN", "300")
    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MIN", "100")
    get_settings.cache_clear()
    return get_settings()


@pytest.fixture
async def t05_app(t05_settings: Settings) -> FastAPI:
    await redis_manager.memory_fallback.reset()
    app = create_app(t05_settings)
    async with app.router.lifespan_context(app):
        async with db_manager.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield app


@pytest.fixture
async def client(t05_app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=t05_app)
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


async def _bootstrap_vendors_and_categories(
    client: AsyncClient, settings: Settings
) -> dict[str, str]:
    admin = _admin_headers(settings)
    await client.post("/api/v1/campuses/seed-default", headers=admin)
    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    cs3_id = next(c["id"] for c in campuses if c["short_code"] == "3")

    await client.post("/api/v1/catalog/categories/seed-core", headers=admin)
    cats = {
        c["slug"]: c["id"] for c in (await client.get("/api/v1/catalog/categories")).json()["data"]
    }

    owner_retail = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "kho.lhu@lhu.edu.vn",
                "password": "KhoLhu@2026!",
                "full_name": "Kho LHU Mini Mart",
            },
        )
    ).json()["data"]["user"]["id"]

    owner_food = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "quan.com@gmail.com",
                "password": "QuanCom@2026!",
                "full_name": "Quán Cơm Sinh Viên",
            },
        )
    ).json()["data"]["user"]["id"]

    v_retail = (
        await client.post(
            "/api/v1/vendors",
            headers=admin,
            json={
                "owner_user_id": owner_retail,
                "name": "Kho LHU Mini Mart - CS3",
                "short_name": "Kho LHU",
                "vendor_type": "LHU_INTERNAL",
                "campus_ids": [cs3_id],
                "current_commission_rate": 0.0,
                "map_x": 106.7989,
                "map_y": 10.9613,
            },
        )
    ).json()["data"]["id"]

    v_food = (
        await client.post(
            "/api/v1/vendors",
            headers=admin,
            json={
                "owner_user_id": owner_food,
                "name": "Cơm Tấm Sinh Viên LHU",
                "short_name": "Cơm SV",
                "vendor_type": "PARTNER",
                "campus_ids": [cs3_id],
                "current_commission_rate": 0.05,
                "map_x": 106.7992,
                "map_y": 10.9616,
            },
        )
    ).json()["data"]["id"]

    return {
        "cs3_id": cs3_id,
        "v_retail": v_retail,
        "v_food": v_food,
        "cat_food": cats["food"],
        "cat_stationery": cats["stationery"],
    }


async def test_catalog_dual_sources_and_budget_filter(
    client: AsyncClient, t05_settings: Settings
) -> None:
    admin = _admin_headers(t05_settings)
    ctx = await _bootstrap_vendors_and_categories(client, t05_settings)

    # 1. Tạo sản phẩm Kho LHU (VPP dưới 20k)
    pen_res = await client.post(
        "/api/v1/catalog/products",
        headers=admin,
        json={
            "vendor_id": ctx["v_retail"],
            "category_id": ctx["cat_stationery"],
            "source_type": "LHU_RETAIL",
            "sku": "VPP-BUTBI-01",
            "name": "Bút bi Thiên Long TL-027",
            "base_price": 5000,
            "capacity_units": 1,
        },
    )
    assert pen_res.status_code == 201

    # 2. Tạo món Quán đối tác (25k)
    rice_res = await client.post(
        "/api/v1/catalog/products",
        headers=admin,
        json={
            "vendor_id": ctx["v_food"],
            "category_id": ctx["cat_food"],
            "source_type": "PARTNER_FOOD",
            "name": "Cơm sườn bì chả",
            "base_price": 28000,
            "capacity_units": 2,
        },
    )
    assert rice_res.status_code == 201

    # 3. Chặn tạo PARTNER_FOOD dưới vendor LHU_INTERNAL
    mismatch = await client.post(
        "/api/v1/catalog/products",
        headers=admin,
        json={
            "vendor_id": ctx["v_retail"],
            "category_id": ctx["cat_food"],
            "source_type": "PARTNER_FOOD",
            "name": "Cơm lỗi nguồn",
            "base_price": 25000,
            "capacity_units": 2,
        },
    )
    assert mismatch.status_code == 400
    assert mismatch.json()["code"] == "SOURCE_VENDOR_MISMATCH"

    # 4. Lọc theo mức túi tiền UNDER_20K & FROM_20K_TO_35K
    under_20k = (
        await client.get("/api/v1/catalog/products", params={"budget_tier": "UNDER_20K"})
    ).json()["data"]
    assert [p["name"] for p in under_20k] == ["Bút bi Thiên Long TL-027"]

    mid_tier = (
        await client.get("/api/v1/catalog/products", params={"budget_tier": "FROM_20K_TO_35K"})
    ).json()["data"]
    assert [p["name"] for p in mid_tier] == ["Cơm sườn bì chả"]


async def test_inventory_anti_oversell_retail_and_slot_cap_no_reset(
    client: AsyncClient, t05_settings: Settings
) -> None:
    admin = _admin_headers(t05_settings)
    ctx = await _bootstrap_vendors_and_categories(client, t05_settings)

    # Tạo 1 sản phẩm Kho LHU và 1 món Quán đối tác
    sku_prod_id = (
        await client.post(
            "/api/v1/catalog/products",
            headers=admin,
            json={
                "vendor_id": ctx["v_retail"],
                "category_id": ctx["cat_stationery"],
                "source_type": "LHU_RETAIL",
                "sku": "VPP-GIAYKT-01",
                "name": "Tập giấy kiểm tra LHU (10 tờ)",
                "base_price": 6000,
                "capacity_units": 1,
            },
        )
    ).json()["data"]["id"]

    food_prod_id = (
        await client.post(
            "/api/v1/catalog/products",
            headers=admin,
            json={
                "vendor_id": ctx["v_food"],
                "category_id": ctx["cat_food"],
                "source_type": "PARTNER_FOOD",
                "name": "Cơm gà xối mỡ",
                "base_price": 30000,
                "capacity_units": 2,
            },
        )
    ).json()["data"]["id"]

    # --- A. Kho LHU SKU: tồn 5 -> hold 3 -> hold 3 nữa bị chặn -> release 1 -> commit 2 ---
    await client.put(
        f"/api/v1/inventory/retail/{sku_prod_id}",
        headers=admin,
        json={"sku": "VPP-GIAYKT-01", "stock_qty": 5, "cost_price": 4000},
    )
    h1 = await client.post(
        f"/api/v1/inventory/retail/{sku_prod_id}/hold", headers=admin, json={"qty": 3}
    )
    assert h1.status_code == 200
    assert h1.json()["data"]["held_qty"] == 3

    h2 = await client.post(
        f"/api/v1/inventory/retail/{sku_prod_id}/hold", headers=admin, json={"qty": 3}
    )
    assert h2.status_code == 409
    assert h2.json()["code"] == "OUT_OF_STOCK"

    await client.post(
        f"/api/v1/inventory/retail/{sku_prod_id}/release", headers=admin, json={"qty": 1}
    )
    committed = await client.post(
        f"/api/v1/inventory/retail/{sku_prod_id}/commit", headers=admin, json={"qty": 2}
    )
    assert committed.status_code == 200
    assert committed.json()["data"]["stock_qty"] == 3
    assert committed.json()["data"]["held_qty"] == 0

    # --- B. Suất Quán theo đợt: mở thêm suất KHÔNG reset sold_portions về 0 ---
    slot_id = str(uuid.uuid4())
    cap_res = await client.put(
        "/api/v1/inventory/slot-caps",
        headers=admin,
        json={
            "slot_id": slot_id,
            "service_date": "2026-12-09",
            "product_id": food_prod_id,
            "max_portions": 10,
        },
    )
    assert cap_res.status_code == 200
    cap_id = cap_res.json()["data"]["id"]

    await client.post(f"/api/v1/inventory/slot-caps/{cap_id}/hold", headers=admin, json={"qty": 6})
    await client.post(
        f"/api/v1/inventory/slot-caps/{cap_id}/commit", headers=admin, json={"qty": 6}
    )

    over = await client.post(
        f"/api/v1/inventory/slot-caps/{cap_id}/hold", headers=admin, json={"qty": 5}
    )
    assert over.status_code == 409
    assert over.json()["code"] == "SLOT_CAP_EXCEEDED"

    # Quán mở thêm lên 15 suất -> sold_portions vẫn phải giữ nguyên là 6!
    expanded = await client.put(
        "/api/v1/inventory/slot-caps",
        headers=admin,
        json={
            "slot_id": slot_id,
            "service_date": "2026-12-09",
            "product_id": food_prod_id,
            "max_portions": 15,
        },
    )
    assert expanded.status_code == 200
    assert expanded.json()["data"]["max_portions"] == 15
    assert expanded.json()["data"]["sold_portions"] == 6

    now_ok = await client.post(
        f"/api/v1/inventory/slot-caps/{cap_id}/hold", headers=admin, json={"qty": 5}
    )
    assert now_ok.status_code == 200
    assert now_ok.json()["data"]["held_portions"] == 5


async def test_promotions_verify_lhu_cap_and_redemption_limit(
    client: AsyncClient, t05_settings: Settings
) -> None:
    admin = _admin_headers(t05_settings)
    enable_res = await client.put(
        "/api/v1/ops/feature-flags",
        headers=admin,
        json={"enable_promotions": True},
    )
    assert enable_res.status_code == 200
    now = datetime.now(UTC)

    # Tạo mã giảm 20% tối đa 10k cho đơn >= 30k, yêu cầu thành viên LHU đã xác minh
    promo_res = await client.post(
        "/api/v1/promotions",
        headers=admin,
        json={
            "code": "LHU20K",
            "title": "Ưu đãi sinh viên LHU 20%",
            "discount_type": "PERCENTAGE",
            "discount_value": 20,
            "max_discount_vnd": 10000,
            "min_order_vnd": 30000,
            "scope": "ALL",
            "require_lhu_verified": True,
            "usage_limit_total": 50,
            "usage_limit_per_user": 1,
            "starts_at": (now - timedelta(hours=1)).isoformat(),
            "ends_at": (now + timedelta(days=7)).isoformat(),
        },
    )
    assert promo_res.status_code == 201
    promo_id = uuid.UUID(promo_res.json()["data"]["id"])

    # Sinh viên chưa xác minh -> không được áp mã
    sv_reg = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "sv.promo@lhu.edu.vn",
                "password": "SvPromo@2026!",
                "full_name": "Lê Minh Tuấn",
                "member_code": "122009999",
            },
        )
    ).json()["data"]
    sv_id = uuid.UUID(sv_reg["user"]["id"])
    sv_headers = {"Authorization": f"Bearer {sv_reg['access_token']}"}

    unverified_apply = await client.post(
        "/api/v1/promotions/apply",
        headers=sv_headers,
        json={"code": "lhu20k", "subtotal_vnd": 80000},
    )
    assert unverified_apply.status_code == 200
    assert unverified_apply.json()["data"]["applied"] is False

    # Admin xác minh thành viên LHU -> áp mã thành công (20% của 80k = 16k -> trần 10k)
    await client.patch(
        f"/api/v1/auth/users/{sv_id}/verify",
        headers=admin,
        json={"lhu_verified_status": "VERIFIED"},
    )
    ok_apply = await client.post(
        "/api/v1/promotions/apply",
        headers=sv_headers,
        json={"code": "LHU20K", "subtotal_vnd": 80000},
    )
    assert ok_apply.status_code == 200
    data = ok_apply.json()["data"]
    assert data["applied"] is True
    assert data["discount_vnd"] == 10000
    assert data["final_subtotal_vnd"] == 70000

    # Sau khi ghi nhận 1 lượt dùng -> lần thứ 2 bị từ chối do usage_limit_per_user = 1
    async with db_manager.session_factory() as session:
        await redeem_promotion(session, promotion_id=promo_id, user_id=sv_id, discount_vnd=10000)
        await session.commit()

    second_apply = await client.post(
        "/api/v1/promotions/apply",
        headers=sv_headers,
        json={"code": "LHU20K", "subtotal_vnd": 80000},
    )
    assert second_apply.status_code == 200
    assert second_apply.json()["data"]["applied"] is False


async def test_ensure_default_categories_idempotent_preserves_custom_name(
    t05_settings: Settings, client: AsyncClient
) -> None:
    from sqlalchemy import select

    from app.modules.catalog.models import Category
    from app.modules.catalog.service import ensure_default_categories

    async with db_manager.session_factory() as session:
        first = await ensure_default_categories(t05_settings, session=session)
        assert first.created == 6
        assert first.total == 6

        # Chỉnh sửa tên 1 danh mục để đảm bảo lần chạy sau không ghi đè
        food_cat = (
            await session.execute(select(Category).where(Category.slug == "food"))
        ).scalar_one()
        food_cat.name = "Món ăn Quán LHU"
        await session.commit()

        second = await ensure_default_categories(t05_settings, session=session)
        assert second.created == 0
        assert second.total == 6

    cats = (await client.get("/api/v1/catalog/categories")).json()["data"]
    assert len(cats) == 6
    food_out = next(c for c in cats if c["slug"] == "food")
    assert food_out["name"] == "Món ăn Quán LHU"
