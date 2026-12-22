"""Kiểm thử tích hợp Wave 1: SEO Slugs, Media WebP, VietQR/SSE, Worker 10p, Reviews & Ops."""

from __future__ import annotations

import asyncio
import io
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from PIL import Image
from sqlalchemy import update

from app.core.config import Settings, get_settings
from app.core.database import Base, db_manager
from app.core.events import event_bus, payment_order_channel
from app.core.rbac import UserRole
from app.core.redis import redis_manager
from app.core.scheduler import release_expired_vietqr_orders
from app.core.security import create_access_token
from app.main import create_app
from app.modules.inventory.models import InventoryItem
from app.modules.orders.models import Order, OrderStatus


@pytest.fixture
def wave1_settings(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    db_file = tmp_path / "wave1_test.db"
    media_dir = tmp_path / "uploads"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_MODE", "SANDBOX")
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    monkeypatch.setenv("JWT_SECRET", "wave1-test-secret-key-with-minimum-32-characters!!")
    monkeypatch.setenv("SEPAY_WEBHOOK_SECRET", "wave1-sepay-secret")
    monkeypatch.setenv("MEDIA_STORAGE_BACKEND", "local")
    monkeypatch.setenv("MEDIA_LOCAL_DIR", media_dir.as_posix())
    monkeypatch.setenv("VIETQR_BANK_CODE", "MB")
    monkeypatch.setenv("VIETQR_ACCOUNT_NO", "0912345678")
    monkeypatch.setenv("RATE_LIMIT_DEFAULT_PER_MIN", "500")
    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MIN", "100")
    get_settings.cache_clear()
    return get_settings()


@pytest.fixture
async def wave1_app(wave1_settings: Settings) -> FastAPI:
    await redis_manager.memory_fallback.reset()
    app = create_app(wave1_settings)
    async with app.router.lifespan_context(app):
        async with db_manager.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield app


@pytest.fixture
async def client(wave1_app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=wave1_app)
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


def _make_png_bytes(width: int = 800, height: int = 600) -> bytes:
    img = Image.new("RGB", (width, height), color=(255, 90, 31))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


async def test_wave1_seo_slugs_media_upload_and_ops_console(
    client: AsyncClient, wave1_settings: Settings
) -> None:
    admin = _admin_headers(wave1_settings)

    await client.post("/api/v1/campuses/seed-default", headers=admin)
    await client.post("/api/v1/catalog/categories/seed-core", headers=admin)

    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    cs3_id = next(c["id"] for c in campuses if c["short_code"] == "3")
    cats = {
        c["slug"]: c["id"] for c in (await client.get("/api/v1/catalog/categories")).json()["data"]
    }

    # Tạo chủ quán & quán đối tác -> tự sinh slug chuẩn tiếng Việt
    owner_reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "coba@lhu.edu.vn",
            "password": "StrongPassword@2026!",
            "full_name": "Cô Ba Cơm Tấm",
        },
    )
    owner_id = owner_reg.json()["data"]["user"]["id"]

    v_res = await client.post(
        "/api/v1/vendors",
        headers=admin,
        json={
            "owner_user_id": owner_id,
            "name": "Cơm Tấm Cô Ba Cơ Sở 3",
            "short_name": "Cô Ba CS3",
            "story": "Nấu mới mỗi trưa, 0% đội giá cho sinh viên LHU",
            "vendor_type": "PARTNER",
            "campus_ids": [cs3_id],
            "map_x": 106.7985,
            "map_y": 10.9571,
        },
    )
    assert v_res.status_code == 201
    vendor = v_res.json()["data"]
    assert vendor["slug"] == "com-tam-co-ba-co-so-3"

    # Upload ảnh PNG -> tự nén WebP + thumbnail
    upload_res = await client.post(
        "/api/v1/media/upload?folder=products",
        headers=admin,
        files={"file": ("com-suon.png", _make_png_bytes(), "image/png")},
    )
    assert upload_res.status_code == 201
    media = upload_res.json()["data"]
    assert media["format"] == "webp"
    assert media["backend"] == "local"
    assert media["url"].endswith(".webp")
    assert media["thumbnail_url"].endswith("_thumb.webp")

    # Tạo sản phẩm với chip ghi chú 1 chạm & kiểm tra API by-slug
    p_res = await client.post(
        "/api/v1/catalog/products",
        headers=admin,
        json={
            "vendor_id": vendor["id"],
            "category_id": cats["food"],
            "source_type": "PARTNER_FOOD",
            "name": "Cơm Tấm Sườn Bì Chả Đặc Biệt",
            "description": "Sườn nướng mật ong kèm bì chả nóng hổi",
            "base_price": 28000,
            "capacity_units": 2,
            "image_url": media["url"],
            "quick_notes": ["Không hành", "Ít cơm", "Thêm ớt"],
            "tags": ["ban-chay", "com-trua"],
        },
    )
    assert p_res.status_code == 201
    prod = p_res.json()["data"]
    assert prod["slug"] == "com-tam-suon-bi-cha-dac-biet"
    assert prod["quick_notes"] == ["Không hành", "Ít cơm", "Thêm ớt"]

    detail_res = await client.get(f"/api/v1/catalog/products/by-slug/{prod['slug']}")
    assert detail_res.status_code == 200
    detail = detail_res.json()["data"]
    assert detail["vendor"]["slug"] == "com-tam-co-ba-co-so-3"
    assert detail["category"]["slug"] == "food"

    v_detail_res = await client.get(f"/api/v1/vendors/by-slug/{vendor['slug']}")
    assert v_detail_res.status_code == 200
    assert len(v_detail_res.json()["data"]["products"]) == 1

    # Site Settings, Public Flags, Telemetry & Telegram Test
    s_res = await client.put(
        "/api/v1/ops/settings/enable_weather_banner",
        headers=admin,
        json={
            "value_json": True,
            "category": "FEATURE_FLAG",
            "description": "Hiển thị banner thời tiết Biên Hòa",
            "is_public": True,
        },
    )
    assert s_res.status_code == 200

    flags = (await client.get("/api/v1/ops/public-flags")).json()["data"]
    assert flags["enable_weather_banner"] is True

    tel = (await client.get("/api/v1/ops/telemetry", headers=admin)).json()["data"]
    assert tel["total_products"] == 1
    assert tel["total_vendors"] == 1
    assert tel["media_storage_backend"] == "local"

    tg = (await client.post("/api/v1/ops/telegram/test", headers=admin)).json()["data"]
    assert tg["configured"] is False
    assert tg["sent"] is False


async def test_wave1_vietqr_sse_webhook_replay_expired_release_and_verified_reviews(
    client: AsyncClient, wave1_settings: Settings
) -> None:
    admin = _admin_headers(wave1_settings)

    await client.post("/api/v1/campuses/seed-default", headers=admin)
    await client.post("/api/v1/catalog/categories/seed-core", headers=admin)
    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    cs3_id = next(c["id"] for c in campuses if c["short_code"] == "3")
    cats = {
        c["slug"]: c["id"] for c in (await client.get("/api/v1/catalog/categories")).json()["data"]
    }

    slot_id = (
        await client.post(
            "/api/v1/allocation/slots",
            headers=admin,
            json={
                "code": "TRUA_W1",
                "label": "Đợt Trưa 11:30",
                "order_cutoff_at": "11:30",
                "collect_start_at": "11:45",
                "pickup_start_at": "12:15",
                "pickup_end_at": "13:00",
                "reminder_at": "12:50",
            },
        )
    ).json()["data"]["id"]

    # Tạo Kho LHU + 1 sản phẩm bán lẻ tồn kho 10
    kh_owner = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "kho-w1@lhu.edu.vn",
                "password": "StrongPassword@2026!",
                "full_name": "Kho LHU",
            },
        )
    ).json()["data"]["user"]["id"]

    vendor_id = (
        await client.post(
            "/api/v1/vendors",
            headers=admin,
            json={
                "owner_user_id": kh_owner,
                "name": "Kho LHU Mini Mart",
                "short_name": "Kho LHU",
                "vendor_type": "LHU_INTERNAL",
                "campus_ids": [cs3_id],
                "current_commission_rate": 0.0,
                "map_x": 106.798,
                "map_y": 10.957,
            },
        )
    ).json()["data"]["id"]

    prod_id = (
        await client.post(
            "/api/v1/catalog/products",
            headers=admin,
            json={
                "vendor_id": vendor_id,
                "category_id": cats["stationery"],
                "source_type": "LHU_RETAIL",
                "sku": "LHU-PEN-01",
                "name": "Bút Bi Thiên Long Xanh",
                "base_price": 5000,
                "capacity_units": 1,
            },
        )
    ).json()["data"]["id"]

    await client.put(
        f"/api/v1/inventory/retail/{prod_id}",
        headers=admin,
        json={"sku": "LHU-PEN-01", "stock_qty": 10, "cost_price": 3000},
    )

    # Khách hàng tạo đơn VietQR 1
    cust_reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "sv-wave1@gmail.com",
            "password": "StrongPassword@2026!",
            "full_name": "Nguyễn Minh Khoa",
            "phone": "0909123456",
        },
    )
    cust_headers = {"Authorization": f"Bearer {cust_reg.json()['data']['access_token']}"}

    order_res = await client.post(
        "/api/v1/orders",
        headers=cust_headers,
        json={
            "idempotency_key": f"wave1-order-{uuid.uuid4().hex}",
            "delivery_mode": "BATCH",
            "campus_id": cs3_id,
            "slot_id": slot_id,
            "payment_method": "VIETQR_SEPAY",
            "items": [{"product_id": prod_id, "qty": 2}],
        },
    )
    assert order_res.status_code == 201
    order = order_res.json()["data"]
    assert order["payment_expires_at"] is not None

    # Kiểm tra API sinh VietQR Napas động
    qr_res = await client.get(f"/api/v1/payments/orders/{order['id']}/vietqr", headers=cust_headers)
    assert qr_res.status_code == 200
    qr = qr_res.json()["data"]
    assert "img.vietqr.io/image/MB-0912345678" in qr["qr_image_url"]
    assert qr["remaining_seconds"] > 0

    # Nghe SSE thanh toán + bắn Webhook SePay -> phải lưu webhook_logs và bắn event
    sse_gen = event_bus.subscribe(payment_order_channel(order["id"]), max_events=1)
    sse_task = asyncio.create_task(anext(sse_gen))
    await asyncio.sleep(0)
    wh_res = await client.post(
        "/api/v1/payments/webhooks/sepay",
        headers={"X-Sepay-Webhook-Secret": "wave1-sepay-secret"},
        json={
            "external_tx_id": "SEPAY-W1-TX-001",
            "transfer_content": f"CK {order['transfer_content']}",
            "transfer_amount": order["total_amount"],
            "gateway_name": "MBBank",
            "transaction_date": datetime.now(UTC).isoformat(),
        },
    )
    assert wh_res.status_code == 200
    first_sse_chunk = await asyncio.wait_for(sse_task, timeout=3.0)
    assert "PAYMENT_VERIFIED" in first_sse_chunk

    # Kiểm tra Webhook Log & Replay (idempotent)
    logs = (await client.get("/api/v1/ops/webhooks", headers=admin)).json()["data"]
    assert len(logs) == 1
    assert logs[0]["process_status"] == "PROCESSED"

    replay_res = await client.post(
        f"/api/v1/ops/webhooks/{logs[0]['id']}/replay", headers=admin
    )
    assert replay_res.status_code == 200
    assert replay_res.json()["data"]["already_processed"] is True

    # Bật feature flag reviews để kiểm thử Verified Reviews
    enable_reviews = await client.put(
        "/api/v1/ops/feature-flags",
        headers=admin,
        json={"enable_reviews": True},
    )
    assert enable_reviews.status_code == 200

    # Chưa hoàn tất đơn -> không được đánh giá
    bad_rev = await client.post(
        "/api/v1/reviews",
        headers=cust_headers,
        json={"product_id": prod_id, "order_id": order["id"], "rating": 5, "comment": "Rất tốt"},
    )
    assert bad_rev.status_code == 400

    # Chuyển đơn sang COMPLETED -> đánh giá Verified Purchase thành công & cập nhật sao vàng
    async with db_manager.session_factory() as db:
        await db.execute(
            update(Order)
            .where(Order.id == uuid.UUID(order["id"]))
            .values(order_status=OrderStatus.COMPLETED.value)
        )
        await db.commit()

    rev_res = await client.post(
        "/api/v1/reviews",
        headers=cust_headers,
        json={
            "product_id": prod_id,
            "order_id": order["id"],
            "rating": 5,
            "comment": "Giao siêu nhanh!",
        },
    )
    assert rev_res.status_code == 201
    assert rev_res.json()["data"]["author_display_name"] == "Khoa N."

    summary = (await client.get(f"/api/v1/reviews/products/{prod_id}")).json()["data"]
    assert summary["rating_avg"] == 5.0
    assert summary["review_count"] == 1

    # Kiểm tra Worker nhả suất giữ chỗ cho đơn VietQR quá 10 phút
    order2_res = await client.post(
        "/api/v1/orders",
        headers=cust_headers,
        json={
            "idempotency_key": f"wave1-expired-{uuid.uuid4().hex}",
            "delivery_mode": "BATCH",
            "campus_id": cs3_id,
            "slot_id": slot_id,
            "payment_method": "VIETQR_SEPAY",
            "items": [{"product_id": prod_id, "qty": 3}],
        },
    )
    order2_id = uuid.UUID(order2_res.json()["data"]["id"])

    async with db_manager.session_factory() as db:
        inv_before = await db.get(InventoryItem, uuid.UUID(prod_id))
        assert inv_before is not None and inv_before.held_qty == 3
        await db.execute(
            update(Order)
            .where(Order.id == order2_id)
            .values(payment_expires_at=datetime.now(UTC) - timedelta(minutes=1))
        )
        await db.commit()

        released = await release_expired_vietqr_orders(db)
        assert released.released_order_count == 1
        inv_after = await db.get(InventoryItem, uuid.UUID(prod_id))
        assert inv_after is not None and inv_after.held_qty == 0
