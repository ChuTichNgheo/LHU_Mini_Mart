"""Kiểm thử Wave 1.5: Shop Sinh viên LHU (Đăng ký, Duyệt Shop, Duyệt từng SP, Meetup 0đ 2 chiều)."""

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
def w15_settings(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    db_file = tmp_path / "w15_test.db"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_MODE", "SANDBOX")
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    monkeypatch.setenv("JWT_SECRET", "wave15-test-secret-key-with-minimum-32-characters!!")
    monkeypatch.setenv("RATE_LIMIT_DEFAULT_PER_MIN", "500")
    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MIN", "100")
    get_settings.cache_clear()
    return get_settings()


@pytest.fixture
async def w15_app(w15_settings: Settings) -> FastAPI:
    await redis_manager.memory_fallback.reset()
    app = create_app(w15_settings)
    async with app.router.lifespan_context(app):
        async with db_manager.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield app


@pytest.fixture
async def client(w15_app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=w15_app)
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


async def test_student_shop_apply_moderate_and_campus_meetup_flow(
    client: AsyncClient, w15_settings: Settings
) -> None:
    admin = _admin_headers(w15_settings)
    enable_res = await client.put(
        "/api/v1/ops/feature-flags",
        headers=admin,
        json={"enable_student_shop": True},
    )
    assert enable_res.status_code == 200
    await client.post("/api/v1/campuses/seed-default", headers=admin)
    await client.post("/api/v1/catalog/categories/seed-core", headers=admin)

    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    cs3_id = next(c["id"] for c in campuses if c["short_code"] == "3")
    cats = {
        c["slug"]: c["id"] for c in (await client.get("/api/v1/catalog/categories")).json()["data"]
    }
    assert "student-market" in cats

    slot_id = (
        await client.post(
            "/api/v1/allocation/slots",
            headers=admin,
            json={
                "code": "TRUA_W15",
                "label": "Đợt Trưa",
                "order_cutoff_at": "11:30",
                "collect_start_at": "11:45",
                "pickup_start_at": "12:15",
                "pickup_end_at": "13:00",
                "reminder_at": "12:50",
            },
        )
    ).json()["data"]["id"]

    # 1. Sinh viên dùng Gmail thường vẫn đăng ký mở Shop được -> PENDING_REVIEW
    seller_reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "lenmoc.k22@gmail.com",
            "password": "StrongPassword@2026!",
            "full_name": "Lê Thảo Nhi",
        },
    )
    seller_headers = {"Authorization": f"Bearer {seller_reg.json()['data']['access_token']}"}

    apply_res = await client.post(
        "/api/v1/student-shops/apply",
        headers=seller_headers,
        json={
            "name": "Tiệm Len Móc Thảo Nhi LHU",
            "short_name": "Len Thảo Nhi",
            "student_faculty": "Khoa Quản trị - K22",
            "story": "Chuyên móc hoa len tốt nghiệp, móc khóa thú bông tự làm 100%.",
            "campus_ids": [cs3_id],
            "supported_fulfillment": ["STATION_BATCH", "CAMPUS_MEETUP"],
        },
    )
    assert apply_res.status_code == 201
    shop = apply_res.json()["data"]
    assert shop["approval_status"] == "PENDING_REVIEW"
    assert shop["vendor_type"] == "STUDENT_SHOP"

    # Chưa duyệt -> không hiện ra public list
    public_vendors = (await client.get("/api/v1/vendors")).json()["data"]
    assert all(v["id"] != shop["id"] for v in public_vendors)

    # 2. Admin duyệt hồ sơ Shop với hoa hồng ưu đãi 0% tháng đầu
    pending_shops = (
        await client.get("/api/v1/student-shops/admin/pending-shops", headers=admin)
    ).json()["data"]
    assert len(pending_shops) == 1

    review_res = await client.patch(
        f"/api/v1/student-shops/admin/shops/{shop['id']}/review",
        headers=admin,
        json={
            "approval_status": "APPROVED",
            "approval_note": "Đã xác minh thẻ SV K22",
            "commission_rate": 0.0,
        },
    )
    assert review_res.status_code == 200
    assert review_res.json()["data"]["approval_status"] == "APPROVED"

    # Đăng nhập lại để nhận JWT role VENDOR mới sau khi được duyệt Shop
    seller_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "lenmoc.k22@gmail.com", "password": "StrongPassword@2026!"},
    )
    seller_headers = {"Authorization": f"Bearer {seller_login.json()['data']['access_token']}"}

    # 3. Sinh viên đăng sản phẩm handmade -> luôn vào PENDING_REVIEW & ẩn trên public
    sub_res = await client.post(
        "/api/v1/student-shops/products",
        headers=seller_headers,
        json={
            "category_id": cats["student-market"],
            "name": "Móc Khóa Gấu Len Handmade",
            "description": "Len milk cotton mềm mịn, nhận phối màu theo yêu cầu",
            "base_price": 35000,
            "origin_type": "HANDMADE",
            "stock_qty_simple": 5,
            "quick_notes": ["Màu nâu", "Màu kem", "Gói quà +5k"],
        },
    )
    assert sub_res.status_code == 201
    prod = sub_res.json()["data"]
    assert prod["moderation_status"] == "PENDING_REVIEW"
    assert prod["is_active"] is False

    public_before = (await client.get("/api/v1/catalog/products")).json()["data"]
    assert len(public_before) == 0

    # 4. Admin duyệt sản phẩm -> lên kệ public
    mod_res = await client.patch(
        f"/api/v1/student-shops/admin/products/{prod['id']}/moderate",
        headers=admin,
        json={"moderation_status": "APPROVED", "moderation_note": "Ảnh đẹp, đúng quy định"},
    )
    assert mod_res.status_code == 200
    assert mod_res.json()["data"]["is_active"] is True

    public_after = (await client.get("/api/v1/catalog/products")).json()["data"]
    assert len(public_after) == 1
    assert public_after[0]["origin_type"] == "HANDMADE"

    # 5. Khách đặt đơn theo chế độ CAMPUS_MEETUP (0đ ship) + xác nhận 2 chiều
    buyer_reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "buyer-w15@lhu.edu.vn",
            "password": "StrongPassword@2026!",
            "full_name": "Trần Gia Huy",
        },
    )
    buyer_headers = {"Authorization": f"Bearer {buyer_reg.json()['data']['access_token']}"}

    order_res = await client.post(
        "/api/v1/orders",
        headers=buyer_headers,
        json={
            "idempotency_key": f"meetup-{uuid.uuid4().hex}",
            "delivery_mode": "CAMPUS_MEETUP",
            "campus_id": cs3_id,
            "slot_id": slot_id,
            "payment_method": "COD",
            "items": [{"product_id": prod["id"], "qty": 2, "customer_note": "Màu kem"}],
        },
    )
    assert order_res.status_code == 201
    order = order_res.json()["data"]
    assert order["shipping_fee"] == 0
    assert order["total_amount"] == 70000
    vo_id = order["vendor_orders"][0]["id"]
    assert order["vendor_orders"][0]["fulfillment_mode"] == "CAMPUS_MEETUP"

    # Tồn kho đơn giản giảm từ 5 -> 3
    prod_after = (await client.get(f"/api/v1/catalog/products/{prod['id']}")).json()["data"]
    assert prod_after["stock_qty_simple"] == 3

    # Seller xem danh sách đơn hàng tới shop qua /me/orders
    seller_orders_res = await client.get("/api/v1/student-shops/me/orders", headers=seller_headers)
    assert seller_orders_res.status_code == 200
    seller_orders = seller_orders_res.json()["data"]
    assert len(seller_orders) == 1
    assert seller_orders[0]["id"] == vo_id

    # Đơn CAMPUS_MEETUP không dùng thẻ trạm ngăn A-F -> trả 404 TICKET_NOT_APPLICABLE
    meetup_ticket_res = await client.get(
        f"/api/v1/deliveries/orders/{order['id']}/ticket", headers=buyer_headers
    )
    assert meetup_ticket_res.status_code == 404

    # Xác nhận 2 chiều: Seller giao -> Buyer nhận -> Đơn COMPLETED & PAID
    h_res = await client.post(
        f"/api/v1/orders/vendor-orders/{vo_id}/meetup-handover", headers=seller_headers
    )
    assert h_res.status_code == 200
    assert h_res.json()["data"]["seller_handed_over_at"] is not None

    c_res = await client.post(
        f"/api/v1/orders/vendor-orders/{vo_id}/meetup-confirm", headers=buyer_headers
    )
    assert c_res.status_code == 200
    assert c_res.json()["data"]["buyer_confirmed_at"] is not None

    final_order = (await client.get(f"/api/v1/orders/{order['id']}", headers=buyer_headers)).json()[
        "data"
    ]
    assert final_order["order_status"] == "COMPLETED"
    assert final_order["payment_status"] == "PAID"

    # 6. Khách đặt đơn BATCH COD tại trạm -> tự lấy Boarding Pass B482 idempotent qua GET /ticket
    station_res = await client.post(
        "/api/v1/allocation/stations",
        headers=admin,
        json={
            "campus_id": cs3_id,
            "name": "Trạm Cổng Chính CS3",
            "compartments": ["A", "B", "C", "D", "E", "F"],
            "map_x": 106.7988,
            "map_y": 10.9612,
        },
    )
    assert station_res.status_code == 201
    station_id = station_res.json()["data"]["id"]

    batch_order_res = await client.post(
        "/api/v1/orders",
        headers=buyer_headers,
        json={
            "idempotency_key": f"batch-{uuid.uuid4().hex}",
            "delivery_mode": "BATCH",
            "campus_id": cs3_id,
            "station_id": station_id,
            "slot_id": slot_id,
            "payment_method": "COD",
            "items": [{"product_id": prod["id"], "qty": 1}],
        },
    )
    assert batch_order_res.status_code == 201
    batch_order_id = batch_order_res.json()["data"]["id"]

    ticket_1 = await client.get(
        f"/api/v1/deliveries/orders/{batch_order_id}/ticket", headers=buyer_headers
    )
    assert ticket_1.status_code == 200
    t_data = ticket_1.json()["data"]
    assert len(t_data["pickup_code"]) == 4
    assert len(t_data["verify_pin"]) == 4

    # Gọi lại trả cùng 1 thẻ (idempotent) và không đổi order_status sang AT_STATION
    ticket_2 = await client.get(
        f"/api/v1/deliveries/orders/{batch_order_id}/ticket", headers=buyer_headers
    )
    assert ticket_2.status_code == 200
    assert ticket_2.json()["data"]["pickup_code"] == t_data["pickup_code"]
