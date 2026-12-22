"""Bộ kiểm thử tích hợp end-to-end cho Task T06 (Orders, Payments, Deliveries, Allocation)."""

from __future__ import annotations

import re
import uuid
from datetime import UTC, datetime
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
def t06_settings(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    db_file = tmp_path / "t06_test.db"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_MODE", "SANDBOX")
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    monkeypatch.setenv("JWT_SECRET", "t06-test-secret-key-with-minimum-32-characters!!")
    monkeypatch.setenv("SEPAY_WEBHOOK_SECRET", "sepay-sandbox-secret-123")
    monkeypatch.setenv("RATE_LIMIT_DEFAULT_PER_MIN", "500")
    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MIN", "100")
    get_settings.cache_clear()
    return get_settings()


@pytest.fixture
async def t06_app(t06_settings: Settings) -> FastAPI:
    await redis_manager.memory_fallback.reset()
    app = create_app(t06_settings)
    async with app.router.lifespan_context(app):
        async with db_manager.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield app


@pytest.fixture
async def client(t06_app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=t06_app)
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


async def test_full_checkout_sepay_webhook_b482_and_95_5_settlement(
    client: AsyncClient, t06_settings: Settings
) -> None:
    admin = _admin_headers(t06_settings)

    # 1. Dựng hạ tầng: 9 cơ sở, danh mục, trạm A-F, đợt trưa, shipper & khóa Snapshot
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
                "name": "Trạm Sân Trường CS3",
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
                "code": "LUNCH_1200",
                "label": "Trưa 12:00–12:30",
                "order_cutoff_at": "11:15",
                "collect_start_at": "11:30",
                "pickup_start_at": "12:00",
                "pickup_end_at": "12:30",
                "reminder_at": "12:20",
            },
        )
    ).json()["data"]["id"]

    shipper_user_id = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "shipper01@lhu.edu.vn",
                "password": "Shipper@2026!",
                "full_name": "Shipper Cụm CS3",
            },
        )
    ).json()["data"]["user"]["id"]

    shipper_id = (
        await client.post(
            "/api/v1/allocation/shippers",
            headers=admin,
            json={"user_id": shipper_user_id, "campus_ids": [cs3_id], "basket_capacity_units": 30},
        )
    ).json()["data"]["id"]

    # Khóa Allocation Snapshot (lần 2 bị chặn 409)
    snap_1 = await client.post(
        "/api/v1/allocation/snapshots/lock",
        headers=admin,
        json={"slot_id": slot_id, "service_date": "2026-12-09"},
    )
    assert snap_1.status_code == 201
    snap_data = snap_1.json()["data"]
    assert cs3_id in snap_data["campus_routes_json"]
    assert shipper_id in snap_data["campus_routes_json"][cs3_id]["shipper_ids"]
    assert station_id in snap_data["campus_routes_json"][cs3_id]["station_ids"]
    snap_2 = await client.post(
        "/api/v1/allocation/snapshots/lock",
        headers=admin,
        json={"slot_id": slot_id, "service_date": "2026-12-09"},
    )
    assert snap_2.status_code == 409

    # 2. Tạo 2 nhà bán (Kho LHU + Quán đối tác 5%) và 2 sản phẩm
    owner_kho = (
        await client.post(
            "/api/v1/auth/register",
            json={"email": "kho@lhu.edu.vn", "password": "KhoPass@2026!", "full_name": "Kho LHU"},
        )
    ).json()["data"]["user"]["id"]
    owner_quan = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "quan@gmail.com",
                "password": "QuanPass@2026!",
                "full_name": "Quán Cơm Ba LHU",
            },
        )
    ).json()["data"]["user"]["id"]

    v_kho = (
        await client.post(
            "/api/v1/vendors",
            headers=admin,
            json={
                "owner_user_id": owner_kho,
                "name": "Kho LHU Mini Mart",
                "short_name": "Kho LHU",
                "vendor_type": "LHU_INTERNAL",
                "campus_ids": [cs3_id],
                "current_commission_rate": 0.0,
                "map_x": 106.7989,
                "map_y": 10.9612,
            },
        )
    ).json()["data"]["id"]

    v_quan = (
        await client.post(
            "/api/v1/vendors",
            headers=admin,
            json={
                "owner_user_id": owner_quan,
                "name": "Cơm Tấm Ba LHU",
                "short_name": "Cơm Ba",
                "vendor_type": "PARTNER",
                "campus_ids": [cs3_id],
                "current_commission_rate": 0.05,
                "map_x": 106.7991,
                "map_y": 10.9615,
            },
        )
    ).json()["data"]["id"]

    p_drink = (
        await client.post(
            "/api/v1/catalog/products",
            headers=admin,
            json={
                "vendor_id": v_kho,
                "category_id": cats["drinks"],
                "source_type": "LHU_RETAIL",
                "sku": "DRK-TRAXANH-01",
                "name": "Trà xanh Không Độ",
                "base_price": 10000,
                "capacity_units": 1,
            },
        )
    ).json()["data"]["id"]
    await client.put(
        f"/api/v1/inventory/retail/{p_drink}",
        headers=admin,
        json={"sku": "DRK-TRAXANH-01", "stock_qty": 20, "cost_price": 7500},
    )

    p_food = (
        await client.post(
            "/api/v1/catalog/products",
            headers=admin,
            json={
                "vendor_id": v_quan,
                "category_id": cats["food"],
                "source_type": "PARTNER_FOOD",
                "name": "Cơm sườn trứng",
                "base_price": 40000,
                "capacity_units": 2,
            },
        )
    ).json()["data"]["id"]
    await client.put(
        "/api/v1/inventory/slot-caps",
        headers=admin,
        json={
            "slot_id": slot_id,
            "service_date": "2026-12-09",
            "product_id": p_food,
            "max_portions": 20,
        },
    )

    # 3. Sinh viên đặt giỏ đa nguồn (1 cơm 40k + 1 nước 10k -> 2 vendor_orders, phí ship 3k+3k=6k)
    sv_reg = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "sv.order@lhu.edu.vn",
                "password": "SvOrder@2026!",
                "full_name": "Phạm Hoàng Nam",
                "member_code": "122005555",
            },
        )
    ).json()["data"]
    sv_headers = {"Authorization": f"Bearer {sv_reg['access_token']}"}

    order_payload = {
        "idempotency_key": "order-t06-idemp-key-0001",
        "delivery_mode": "BATCH",
        "campus_id": cs3_id,
        "station_id": station_id,
        "slot_id": slot_id,
        "service_date": "2026-12-09",
        "payment_method": "VIETQR_SEPAY",
        "items": [
            {"product_id": p_food, "qty": 1, "customer_note": "Ít cay"},
            {"product_id": p_drink, "qty": 1},
        ],
    }
    o_res = await client.post("/api/v1/orders", headers=sv_headers, json=order_payload)
    assert o_res.status_code == 201
    order = o_res.json()["data"]
    assert order["items_subtotal"] == 50000
    assert order["shipping_fee"] == 6000
    assert order["total_amount"] == 56000
    assert len(order["vendor_orders"]) == 2
    assert order["payment_status"] == "PENDING"

    # Kiểm tra Tem giấy 4 ô không chứa bất kỳ PII (MSSV/SĐT/tên)
    partner_vo = next(vo for vo in order["vendor_orders"] if vo["vendor_id"] == v_quan)
    assert partner_vo["commission_rate_snapshot"] == 0.05
    assert partner_vo["commission_amount"] == 2000
    assert partner_vo["net_vendor_amount"] == 38000
    assert set(partner_vo["paper_labels"][0].keys()) == {
        "campus_short_code",
        "room_code",
        "order_short_code",
        "package_index",
        "package_total",
    }

    # Gọi lại cùng idempotency_key -> trả đúng đơn cũ không tạo trùng
    o_retry = await client.post("/api/v1/orders", headers=sv_headers, json=order_payload)
    assert o_retry.status_code == 201
    assert o_retry.json()["data"]["id"] == order["id"]

    # 4. Webhook SePay Sandbox: sai secret -> 401; đúng secret -> PAID; gọi trùng -> idempotent
    wh_body = {
        "external_tx_id": "SEPAY-TX-20261209-001",
        "transfer_content": f"CK {order['transfer_content']}",
        "transfer_amount": 56000,
        "gateway_name": "MBBank",
        "transaction_date": datetime.now(UTC).isoformat(),
    }
    bad_wh = await client.post(
        "/api/v1/payments/webhooks/sepay",
        headers={"X-Sepay-Webhook-Secret": "wrong-secret"},
        json=wh_body,
    )
    assert bad_wh.status_code == 401

    ok_wh = await client.post(
        "/api/v1/payments/webhooks/sepay",
        headers={"X-Sepay-Webhook-Secret": "sepay-sandbox-secret-123"},
        json=wh_body,
    )
    assert ok_wh.status_code == 200
    assert ok_wh.json()["data"]["already_processed"] is False

    dup_wh = await client.post(
        "/api/v1/payments/webhooks/sepay",
        headers={"X-Sepay-Webhook-Secret": "sepay-sandbox-secret-123"},
        json=wh_body,
    )
    assert dup_wh.status_code == 200
    assert dup_wh.json()["data"]["already_processed"] is True

    # Kiểm tra tồn kho SKU đã trừ thật (20 -> 19, held=0)
    sku_after = (await client.get(f"/api/v1/inventory/retail/{p_drink}")).json()["data"]
    assert sku_after["stock_qty"] == 19
    assert sku_after["held_qty"] == 0

    # 5. Hybrid Confirm chống xác nhận trùng + Sinh mã nhận hàng B482 + Bàn giao PIN
    c1 = await client.post(
        f"/api/v1/orders/vendor-orders/{partner_vo['id']}/confirm", headers=admin
    )
    assert c1.status_code == 200
    assert c1.json()["data"]["confirm_mode"] == "LHU_ASSISTED"

    c2 = await client.post(
        f"/api/v1/orders/vendor-orders/{partner_vo['id']}/confirm", headers=admin
    )
    assert c2.status_code == 409
    assert c2.json()["code"] == "ALREADY_CONFIRMED"

    await client.post(
        "/api/v1/deliveries/tasks",
        headers=admin,
        json={
            "slot_id": slot_id,
            "shipper_id": shipper_id,
            "task_type": "COLLECT",
            "vendor_order_id": partner_vo["id"],
        },
    )
    basket = (
        await client.get(
            f"/api/v1/deliveries/shippers/{shipper_id}/slots/{slot_id}/basket", headers=admin
        )
    ).json()["data"]
    assert basket["used_units"] == 2
    assert basket["status"] == "OK"

    ticket_res = await client.post(
        "/api/v1/deliveries/tickets",
        headers=admin,
        json={"order_id": order["id"], "station_id": station_id, "preferred_compartment": "B"},
    )
    assert ticket_res.status_code == 201
    ticket = ticket_res.json()["data"]
    assert re.match(r"^B\d{3}$", ticket["pickup_code"])

    handover = await client.post(
        f"/api/v1/deliveries/tickets/{ticket['id']}/handover",
        headers=admin,
        json={"verify_pin": ticket["verify_pin"]},
    )
    assert handover.status_code == 200
    assert handover.json()["data"]["status"] == "RECEIVED"

    # 6. Đối soát 95%/5% cuối đợt & khóa chống chi trả 2 lần
    stl_res = await client.post(
        "/api/v1/payments/settlements/batches",
        headers=admin,
        json={"slot_id": slot_id, "service_date": "2026-12-09"},
    )
    assert stl_res.status_code == 201
    batch = stl_res.json()["data"]
    assert len(batch["vendor_settlements"]) == 1
    vs = batch["vendor_settlements"][0]
    assert vs["gross_completed_amount"] == 40000
    assert vs["commission_deducted"] == 2000
    assert vs["net_payable_amount"] == 38000

    await client.post(f"/api/v1/payments/settlements/vendors/{vs['id']}/approve", headers=admin)
    pay1 = await client.post(
        f"/api/v1/payments/settlements/vendors/{vs['id']}/pay",
        headers=admin,
        json={
            "payout_idempotency_key": "payout-key-20261209-001",
            "payout_tx_ref": "BANK-REF-8888",
        },
    )
    assert pay1.status_code == 200
    assert pay1.json()["data"]["payout_status"] == "PAID"

    # Chặn chi trả lần 2 với key khác!
    pay2 = await client.post(
        f"/api/v1/payments/settlements/vendors/{vs['id']}/pay",
        headers=admin,
        json={
            "payout_idempotency_key": "payout-key-20261209-002",
            "payout_tx_ref": "BANK-REF-9999",
        },
    )
    assert pay2.status_code == 409
    assert pay2.json()["code"] == "DOUBLE_PAYOUT_BLOCKED"
