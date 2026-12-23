"""Kiểm thử Đợt 1: Kiến trúc Campus-First, Gắn ghim WGS84, Map Bounds/Presets & Migration 0008."""

from __future__ import annotations

import asyncio
import json
import uuid
from datetime import date
from pathlib import Path

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.config import Config as AlembicConfig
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
from app.modules.deliveries.service import clear_shipper_checkpoints_cache


@pytest.fixture
def cf_settings(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Settings:
    db_file = tmp_path / "campus_first_test.db"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("APP_MODE", "SANDBOX")
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("REDIS_URL", "redis://127.0.0.1:6399/15")
    monkeypatch.setenv("JWT_SECRET", "campus-first-test-secret-key-min-32-characters!!")
    monkeypatch.setenv("RATE_LIMIT_DEFAULT_PER_MIN", "500")
    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MIN", "100")
    get_settings.cache_clear()
    return get_settings()


@pytest.fixture
async def cf_app(cf_settings: Settings) -> FastAPI:
    await redis_manager.memory_fallback.reset()
    app = create_app(cf_settings)
    async with app.router.lifespan_context(app):
        async with db_manager.engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        yield app


@pytest.fixture
async def client(cf_app: FastAPI) -> AsyncClient:
    transport = ASGITransport(app=cf_app)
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


async def test_bulk_campus_status_and_map_pinning_for_campus_station_vendor(
    client: AsyncClient, cf_settings: Settings
) -> None:
    admin = _admin_headers(cf_settings)
    await client.post("/api/v1/campuses/seed-default", headers=admin)
    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    by_code = {c["short_code"]: c for c in campuses}

    # Mặc định sau seed: chưa gắn ghim (is_pinned=False, map_x/map_y=None)
    assert all(c["is_pinned"] is False for c in campuses)
    assert all(c["map_x"] is None and c["map_y"] is None for c in campuses)

    # 1. PATCH /api/v1/campuses/bulk-status
    bulk_res = await client.patch(
        "/api/v1/campuses/bulk-status",
        headers=admin,
        json={
            "campus_ids": [by_code["4"]["id"], by_code["5"]["id"]],
            "status": "ACTIVE",
        },
    )
    assert bulk_res.status_code == 200
    bulk_data = bulk_res.json()["data"]
    assert len(bulk_data) == 2
    assert all(c["status"] == "ACTIVE" for c in bulk_data)

    # 2. Gắn ghim tọa độ WGS84 cho Cơ sở 3 + kiểm tra validate tọa độ sai
    cs3_id = by_code["3"]["id"]
    bad_pin = await client.patch(
        f"/api/v1/campuses/{cs3_id}/pin",
        headers=admin,
        json={"map_x": 195.0, "map_y": 10.96, "is_pinned": True},
    )
    assert bad_pin.status_code == 422

    null_pin = await client.patch(
        f"/api/v1/campuses/{cs3_id}/pin",
        headers=admin,
        json={"map_x": None, "map_y": None, "is_pinned": True},
    )
    assert null_pin.status_code == 422

    ok_pin = await client.patch(
        f"/api/v1/campuses/{cs3_id}/pin",
        headers=admin,
        json={"map_x": 106.7988, "map_y": 10.9612, "is_pinned": True},
    )
    assert ok_pin.status_code == 200
    assert ok_pin.json()["data"]["is_pinned"] is True
    assert ok_pin.json()["data"]["map_x"] == 106.7988

    # Lọc chỉ các cơ sở đã gắn ghim
    pinned_campuses = (await client.get("/api/v1/campuses", params={"is_pinned": True})).json()[
        "data"
    ]
    assert [c["id"] for c in pinned_campuses] == [cs3_id]

    # 3. Tạo Trạm nhận hàng chưa ghim -> gắn ghim qua endpoint /allocation/stations/{id}/pin
    st_res = await client.post(
        "/api/v1/allocation/stations",
        headers=admin,
        json={"campus_id": cs3_id, "name": "Trạm Sân Trường CS3"},
    )
    assert st_res.status_code == 201
    station_id = st_res.json()["data"]["id"]
    assert st_res.json()["data"]["is_pinned"] is False

    st_pin = await client.patch(
        f"/api/v1/allocation/stations/{station_id}/pin",
        headers=admin,
        json={"map_x": 106.799, "map_y": 10.9615, "is_pinned": True},
    )
    assert st_pin.status_code == 200
    assert st_pin.json()["data"]["is_pinned"] is True

    # 4. Tạo Quán chưa ghim -> gắn ghim & gỡ ghim qua /vendors/{id}/pin
    owner = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "pin-vendor@lhu.edu.vn",
                "password": "StrongPassword@2026!",
                "full_name": "Chủ Quán Pin",
            },
        )
    ).json()["data"]["user"]["id"]
    v_res = await client.post(
        "/api/v1/vendors",
        headers=admin,
        json={
            "owner_user_id": owner,
            "name": "Quán Bún Đậu CS3",
            "short_name": "Bún Đậu",
            "campus_ids": [cs3_id],
        },
    )
    assert v_res.status_code == 201
    vendor_id = v_res.json()["data"]["id"]
    assert v_res.json()["data"]["is_pinned"] is False

    v_pin = await client.patch(
        f"/api/v1/vendors/{vendor_id}/pin",
        headers=admin,
        json={"map_x": 106.7995, "map_y": 10.9618, "is_pinned": True},
    )
    assert v_pin.status_code == 200
    assert v_pin.json()["data"]["is_pinned"] is True

    v_unpin = await client.patch(
        f"/api/v1/vendors/{vendor_id}/pin",
        headers=admin,
        json={"map_x": None, "map_y": None, "is_pinned": False},
    )
    assert v_unpin.status_code == 200
    assert v_unpin.json()["data"]["is_pinned"] is False
    assert v_unpin.json()["data"]["map_x"] is None

    # 5. Kiểm tra audit_logs đã ghi đủ các sự kiện bulk-status & pin
    async with db_manager.session_factory() as db:
        actions = set((await db.execute(select(AuditLog.action))).scalars().all())
    assert {
        "CAMPUS_BULK_STATUS_UPDATED",
        "CAMPUS_PIN_UPDATED",
        "PICKUP_STATION_PIN_UPDATED",
        "VENDOR_PIN_UPDATED",
    }.issubset(actions)


async def test_vendor_campus_filtering_shipper_assignment_and_map_settings(
    client: AsyncClient, cf_settings: Settings
) -> None:
    admin = _admin_headers(cf_settings)
    await client.post("/api/v1/campuses/seed-default", headers=admin)
    await client.post("/api/v1/catalog/categories/seed-core", headers=admin)

    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    by_code = {c["short_code"]: c["id"] for c in campuses}
    cs1_id, cs2_id, cs3_id, ktx_id = by_code["1"], by_code["2"], by_code["3"], by_code["K"]
    cats = {
        c["slug"]: c["id"] for c in (await client.get("/api/v1/catalog/categories")).json()["data"]
    }

    # Tạo 2 quán phục vụ các cơ sở khác nhau
    u1 = (
        await client.post(
            "/api/v1/auth/register",
            json={"email": "v1@lhu.edu.vn", "password": "StrongPassword@2026!", "full_name": "V1"},
        )
    ).json()["data"]["user"]["id"]
    u2 = (
        await client.post(
            "/api/v1/auth/register",
            json={"email": "v2@lhu.edu.vn", "password": "StrongPassword@2026!", "full_name": "V2"},
        )
    ).json()["data"]["user"]["id"]

    v1 = (
        await client.post(
            "/api/v1/vendors",
            headers=admin,
            json={
                "owner_user_id": u1,
                "name": "Quán Cụm CS1-2",
                "short_name": "Quán 1-2",
                "campus_ids": [cs1_id, cs2_id],
            },
        )
    ).json()["data"]
    v2 = (
        await client.post(
            "/api/v1/vendors",
            headers=admin,
            json={
                "owner_user_id": u2,
                "name": "Quán Cụm CS3-KTX",
                "short_name": "Quán 3-K",
                "campus_ids": [cs3_id, ktx_id],
            },
        )
    ).json()["data"]

    # Tạo sản phẩm cho 2 quán và lọc sản phẩm theo campus_id
    p1 = (
        await client.post(
            "/api/v1/catalog/products",
            headers=admin,
            json={
                "vendor_id": v1["id"],
                "category_id": cats["food"],
                "source_type": "PARTNER_FOOD",
                "name": "Bún bò CS1",
                "base_price": 30000,
            },
        )
    ).json()["data"]
    p2 = (
        await client.post(
            "/api/v1/catalog/products",
            headers=admin,
            json={
                "vendor_id": v2["id"],
                "category_id": cats["food"],
                "source_type": "PARTNER_FOOD",
                "name": "Cơm gà KTX",
                "base_price": 28000,
            },
        )
    ).json()["data"]

    vendors_cs3 = (await client.get("/api/v1/vendors", params={"campus_id": cs3_id})).json()["data"]
    assert [v["id"] for v in vendors_cs3] == [v2["id"]]

    prods_cs1 = (
        await client.get("/api/v1/catalog/products", params={"campus_id": cs1_id})
    ).json()["data"]
    assert [p["id"] for p in prods_cs1] == [p1["id"]]

    # Mở rộng Quán 1 phục vụ thêm CS3 -> lọc sản phẩm CS3 ra cả 2 món
    upd_v1 = await client.put(
        f"/api/v1/vendors/{v1['id']}/campuses",
        headers=admin,
        json={"campus_ids": [cs1_id, cs3_id]},
    )
    assert upd_v1.status_code == 200
    assert set(upd_v1.json()["data"]["campus_ids"]) == {cs1_id, cs3_id}

    prods_cs3 = (
        await client.get("/api/v1/catalog/products", params={"campus_id": cs3_id})
    ).json()["data"]
    assert {p["id"] for p in prods_cs3} == {p1["id"], p2["id"]}

    # Gán nhanh 1 Shipper cho nhiều cơ sở + khóa snapshot
    sh_user = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "shipper-multi@lhu.edu.vn",
                "password": "StrongPassword@2026!",
                "full_name": "Shipper Đa Cơ Sở",
            },
        )
    ).json()["data"]["user"]["id"]
    sh = (
        await client.post(
            "/api/v1/allocation/shippers",
            headers=admin,
            json={"user_id": sh_user, "campus_ids": [cs1_id]},
        )
    ).json()["data"]
    assert sh["campus_ids"] == [cs1_id]

    sh_upd = await client.put(
        f"/api/v1/allocation/shippers/{sh['id']}/campuses",
        headers=admin,
        json={"campus_ids": [cs1_id, cs2_id, cs3_id]},
    )
    assert sh_upd.status_code == 200
    assert set(sh_upd.json()["data"]["campus_ids"]) == {cs1_id, cs2_id, cs3_id}

    shippers_at_cs3 = (
        await client.get("/api/v1/allocation/shippers", headers=admin, params={"campus_id": cs3_id})
    ).json()["data"]
    assert [s["id"] for s in shippers_at_cs3] == [sh["id"]]

    # Lưu/đọc cấu hình map_bounds và campus_presets trong site_settings
    mb_put = await client.put(
        "/api/v1/allocation/map-bounds",
        headers=admin,
        json={
            "center_lng": 106.8012,
            "center_lat": 10.9589,
            "zoom": 15.5,
            "min_zoom": 13,
            "max_zoom": 19,
            "bounds": [[106.79, 10.95], [106.815, 10.97]],
            "polygon": [
                [106.795, 10.952],
                [106.81, 10.952],
                [106.81, 10.966],
                [106.795, 10.966],
            ],
        },
    )
    assert mb_put.status_code == 200
    mb_get = (await client.get("/api/v1/allocation/map-bounds")).json()["data"]
    assert mb_get["zoom"] == 15.5
    assert len(mb_get["polygon"]) == 4

    presets_put = await client.put(
        "/api/v1/allocation/campus-presets",
        headers=admin,
        json={
            "presets": [
                {
                    "id": "cum-chinh",
                    "name": "Cụm chính",
                    "campus_ids": [cs1_id, cs2_id, cs3_id],
                    "description": "Các cơ sở học ban ngày",
                },
                {
                    "id": "toi-ktx",
                    "name": "Tối KTX",
                    "campus_ids": [ktx_id],
                },
            ]
        },
    )
    assert presets_put.status_code == 200
    presets_get = (await client.get("/api/v1/allocation/campus-presets")).json()["data"]
    assert [p["name"] for p in presets_get] == ["Cụm chính", "Tối KTX"]


def test_alembic_0008_clean_upgrade_and_data_migration(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Chạy Alembic sạch từ DB trống 0001->0007, nạp dữ liệu Zone cũ, rồi upgrade 0008."""
    db_file = tmp_path / "alembic_0008_test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_file.as_posix()}")
    get_settings.cache_clear()

    api_root = Path(__file__).resolve().parents[1]
    alembic_cfg = AlembicConfig(str(api_root / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(api_root / "alembic"))

    # Upgrade tới 0007 (trước Campus-First)
    command.upgrade(alembic_cfg, "0007_student_shops_moderation")

    # Nạp dữ liệu mẫu cũ gắn với delivery_zones (Zone A)
    sync_engine = sa.create_engine(f"sqlite:///{db_file.as_posix()}")
    zone_id = uuid.uuid4().hex
    campus_id = uuid.uuid4().hex
    owner_id = uuid.uuid4().hex
    shipper_user_id = uuid.uuid4().hex
    vendor_id = uuid.uuid4().hex
    shipper_id = uuid.uuid4().hex
    slot_id = uuid.uuid4().hex
    snap_id = uuid.uuid4().hex

    with sync_engine.begin() as conn:
        conn.execute(
            sa.text(
                "INSERT INTO delivery_zones (id, code, name, is_active) "
                "VALUES (:id, 'ZONE_A', 'Vùng A', 1)"
            ),
            {"id": zone_id},
        )
        conn.execute(
            sa.text(
                "INSERT INTO campuses (id, short_code, name, zone_id, status, map_x, map_y) "
                "VALUES (:id, '3', 'Cơ sở 3', :zone_id, 'ACTIVE', 106.7988, 10.9612)"
            ),
            {"id": campus_id, "zone_id": zone_id},
        )
        conn.execute(
            sa.text(
                "INSERT INTO users (id, email, full_name, role, lhu_verified_status, "
                "is_active, failed_login_attempts) "
                "VALUES (:id, 'v@lhu.edu.vn', 'Vendor', 'VENDOR', 'VERIFIED', 1, 0)"
            ),
            {"id": owner_id},
        )
        conn.execute(
            sa.text(
                "INSERT INTO users (id, email, full_name, role, lhu_verified_status, "
                "is_active, failed_login_attempts) "
                "VALUES (:id, 's@lhu.edu.vn', 'Shipper', 'SHIPPER', 'VERIFIED', 1, 0)"
            ),
            {"id": shipper_user_id},
        )
        conn.execute(
            sa.text(
                "INSERT INTO vendors (id, owner_user_id, name, short_name, vendor_type, zone_id, "
                "confirmation_mode, vendor_status, total_portions_per_slot, "
                "current_commission_rate, map_x, map_y, approval_status, supported_fulfillment) "
                "VALUES (:id, :owner_id, 'Cơm Cô A', 'Cô A', 'PARTNER', :zone_id, 'SELF_MANAGED', "
                "'OPEN', 50, 0.05, 106.799, 10.961, 'APPROVED', '[\"STATION_BATCH\"]')"
            ),
            {"id": vendor_id, "owner_id": owner_id, "zone_id": zone_id},
        )
        conn.execute(
            sa.text(
                "INSERT INTO shippers (id, user_id, zone_id, basket_capacity_units, status) "
                "VALUES (:id, :uid, :zone_id, 30, 'AVAILABLE')"
            ),
            {"id": shipper_id, "uid": shipper_user_id, "zone_id": zone_id},
        )
        conn.execute(
            sa.text(
                "INSERT INTO delivery_slots (id, code, label, order_cutoff_at, collect_start_at, "
                "pickup_start_at, pickup_end_at, reminder_at, is_active) "
                "VALUES (:id, 'TRUA', 'Trưa', '11:15', '11:30', '12:00', '12:30', '12:20', 1)"
            ),
            {"id": slot_id},
        )
        conn.execute(
            sa.text(
                "INSERT INTO allocation_snapshots (id, slot_id, service_date, zone_config_json, "
                "station_config_json, shipper_assignment_json, fee_rules_json) "
                "VALUES (:id, :slot_id, :sdate, '{\"ZONE_A\": true}', '{}', '{}', '{}')"
            ),
            {"id": snap_id, "slot_id": slot_id, "sdate": date(2026, 12, 20)},
        )

    # Upgrade lên head (0008_campus_first_dispatch)
    command.upgrade(alembic_cfg, "head")

    with sync_engine.connect() as conn:
        inspector = sa.inspect(conn)
        tables = set(inspector.get_table_names())
        assert "delivery_zones" not in tables
        assert "vendor_campuses" in tables
        assert "shipper_campuses" in tables

        vc_rows = conn.execute(sa.text("SELECT vendor_id, campus_id FROM vendor_campuses")).all()
        assert len(vc_rows) == 1
        assert vc_rows[0] == (vendor_id, campus_id)

        sc_rows = conn.execute(sa.text("SELECT shipper_id, campus_id FROM shipper_campuses")).all()
        assert len(sc_rows) == 1
        assert sc_rows[0] == (shipper_id, campus_id)

        campus_cols = {c["name"] for c in inspector.get_columns("campuses")}
        assert "zone_id" not in campus_cols
        assert "is_pinned" in campus_cols

        snap_cols = {c["name"] for c in inspector.get_columns("allocation_snapshots")}
        assert "zone_config_json" not in snap_cols
        assert "campus_routes_json" in snap_cols

    sync_engine.dispose()


async def test_shipper_checkpoint_sse_broadcast_and_ownership(
    client: AsyncClient, cf_settings: Settings
) -> None:
    """Kiểm thử Đợt 4: Shipper bấm 4 mốc thật -> API bắn SSE SHIPPER_CHECKPOINT chuẩn payload."""
    clear_shipper_checkpoints_cache()
    admin = _admin_headers(cf_settings)
    await client.post("/api/v1/campuses/seed-default", headers=admin)
    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    cs3_id = next(c["id"] for c in campuses if c["short_code"] == "3")

    # Gắn ghim CS3, Trạm CS3 và Quán Cô A
    await client.patch(
        f"/api/v1/campuses/{cs3_id}/pin",
        headers=admin,
        json={"map_x": 106.7955, "map_y": 10.9554, "is_pinned": True},
    )
    station = (
        await client.post(
            "/api/v1/allocation/stations",
            headers=admin,
            json={"campus_id": cs3_id, "name": "Trạm Cổng Chính CS 3"},
        )
    ).json()["data"]
    await client.patch(
        f"/api/v1/allocation/stations/{station['id']}/pin",
        headers=admin,
        json={"map_x": 106.7956, "map_y": 10.9555, "is_pinned": True},
    )

    owner_id = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "cp-vendor@lhu.edu.vn",
                "password": "StrongPassword@2026!",
                "full_name": "Chủ Quán CP",
            },
        )
    ).json()["data"]["user"]["id"]
    vendor = (
        await client.post(
            "/api/v1/vendors",
            headers=admin,
            json={
                "owner_user_id": owner_id,
                "name": "Cơm Tấm Cô A",
                "short_name": "Cơm Cô A",
                "campus_ids": [cs3_id],
            },
        )
    ).json()["data"]
    await client.patch(
        f"/api/v1/vendors/{vendor['id']}/pin",
        headers=admin,
        json={"map_x": 106.7948, "map_y": 10.9559, "is_pinned": True},
    )

    # Tạo 2 Shipper để kiểm tra RBAC ownership
    sh1_user = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "shipper-cp-1@lhu.edu.vn",
                "password": "StrongPassword@2026!",
                "full_name": "Shipper CP 1",
            },
        )
    ).json()["data"]["user"]["id"]
    sh2_user = (
        await client.post(
            "/api/v1/auth/register",
            json={
                "email": "shipper-cp-2@lhu.edu.vn",
                "password": "StrongPassword@2026!",
                "full_name": "Shipper CP 2",
            },
        )
    ).json()["data"]["user"]["id"]
    sh1 = (
        await client.post(
            "/api/v1/allocation/shippers",
            headers=admin,
            json={"user_id": sh1_user, "campus_ids": [cs3_id], "basket_capacity_units": 30},
        )
    ).json()["data"]
    sh2 = (
        await client.post(
            "/api/v1/allocation/shippers",
            headers=admin,
            json={"user_id": sh2_user, "campus_ids": [cs3_id], "basket_capacity_units": 25},
        )
    ).json()["data"]

    sh1_token, _ = create_access_token(
        subject=uuid.UUID(sh1_user),
        role=UserRole.SHIPPER.value,
        email="shipper-cp-1@lhu.edu.vn",
        settings=cf_settings,
    )
    sh1_headers = {"Authorization": f"Bearer {sh1_token}"}

    # Shipper 1 không được gửi checkpoint giả mạo cho Shipper 2
    forbidden = await client.post(
        "/api/v1/deliveries/checkpoints",
        headers=sh1_headers,
        json={
            "shipper_id": sh2["id"],
            "checkpoint_type": "COLLECTING_AT_VENDOR",
            "target_id": vendor["id"],
        },
    )
    assert forbidden.status_code == 403

    # Đăng ký lắng nghe SSE trên OPS_LIVE_CHANNEL trước khi bắn 4 mốc
    sse_events: list[dict[str, object]] = []

    async def collect_sse() -> None:
        async for frame in event_bus.subscribe(
            OPS_LIVE_CHANNEL, heartbeat_seconds=2.0, max_events=4
        ):
            if "event: SHIPPER_CHECKPOINT" in frame:
                data_line = next(
                    line[len("data:") :].strip()
                    for line in frame.splitlines()
                    if line.startswith("data:")
                )
                sse_events.append(json.loads(data_line))

    listener_task = asyncio.create_task(collect_sse())
    await asyncio.sleep(0.05)

    stages = [
        ("COLLECTING_AT_VENDOR", vendor["id"], 12, 10.9559, 106.7948),
        ("COLLECTED_VENDOR", vendor["id"], 18, 10.9559, 106.7948),
        ("HEADING_TO_STATION", station["id"], 18, 10.9555, 106.7956),
        ("AT_STATION", station["id"], 18, 10.9555, 106.7956),
    ]
    for cp_type, target_id, used_units, expected_lat, expected_lng in stages:
        res = await client.post(
            "/api/v1/deliveries/checkpoints",
            headers=sh1_headers,
            json={
                "checkpoint_type": cp_type,
                "target_id": target_id,
                "basket_used_units": used_units,
            },
        )
        assert res.status_code == 200
        body = res.json()["data"]
        assert body["shipper_id"] == sh1["id"]
        assert body["checkpoint_type"] == cp_type
        assert body["target_id"] == target_id
        assert body["lat"] == pytest.approx(expected_lat)
        assert body["lng"] == pytest.approx(expected_lng)
        assert body["basket_used_units"] == used_units
        assert body["basket_capacity_units"] == 30
        assert body["updated_at"]

    await asyncio.wait_for(listener_task, timeout=3.0)
    assert len(sse_events) == 4
    assert [ev["data"]["checkpoint_type"] for ev in sse_events] == [
        "COLLECTING_AT_VENDOR",
        "COLLECTED_VENDOR",
        "HEADING_TO_STATION",
        "AT_STATION",
    ]
    assert sse_events[-1]["data"]["lat"] == pytest.approx(10.9555)
    assert sse_events[-1]["data"]["lng"] == pytest.approx(106.7956)

    # GET /api/v1/deliveries/checkpoints trả về mốc mới nhất (AT_STATION)
    listed = (await client.get("/api/v1/deliveries/checkpoints", headers=admin)).json()["data"]
    assert len(listed) == 1
    assert listed[0]["checkpoint_type"] == "AT_STATION"
    assert listed[0]["target_id"] == station["id"]


@pytest.mark.asyncio
async def test_seed_default_allocation_idempotent_and_rbac(
    client: AsyncClient, cf_settings: Settings
) -> None:
    admin = _admin_headers(cf_settings)

    # Customer / unauthenticated bị chặn gọi seed-default
    unauth = await client.post("/api/v1/allocation/seed-default")
    assert unauth.status_code in (401, 403)

    # Seed 9 cơ sở trước
    seed_campuses = await client.post("/api/v1/campuses/seed-default", headers=admin)
    assert seed_campuses.status_code == 200

    # Tạo sẵn 1 trạm tùy chỉnh ở CS 3 -> đảm bảo seed không nhân đôi trạm ở CS 3
    campuses = (await client.get("/api/v1/campuses")).json()["data"]
    cs3_id = next(c["id"] for c in campuses if c["short_code"] == "3")
    custom_st = await client.post(
        "/api/v1/allocation/stations",
        headers=admin,
        json={"campus_id": cs3_id, "name": "Trạm Riêng CS 3", "compartments": ["A", "B"]},
    )
    assert custom_st.status_code == 201

    first = await client.post("/api/v1/allocation/seed-default", headers=admin)
    assert first.status_code == 200
    d1 = first.json()["data"]
    assert d1["stations_created"] == 8
    assert d1["slots_created"] == 3
    assert d1["total_stations"] == 9
    assert d1["total_slots"] == 3

    # Gọi lần 2 phải idempotent (0 tạo mới)
    second = await client.post("/api/v1/allocation/seed-default", headers=admin)
    assert second.status_code == 200
    d2 = second.json()["data"]
    assert d2["stations_created"] == 0
    assert d2["slots_created"] == 0
    assert d2["total_stations"] == 9
    assert d2["total_slots"] == 3

    stations = (await client.get("/api/v1/allocation/stations")).json()["data"]
    cs3_stations = [s for s in stations if s["campus_id"] == cs3_id]
    assert len(cs3_stations) == 1
    assert cs3_stations[0]["name"] == "Trạm Riêng CS 3"
    assert all(not s["is_pinned"] for s in stations)

    slots = (await client.get("/api/v1/allocation/slots")).json()["data"]
    assert [s["code"] for s in slots] == ["MORNING_0730", "LUNCH_1200", "AFTERNOON_1530"]
    assert all(s["is_active"] for s in slots)

