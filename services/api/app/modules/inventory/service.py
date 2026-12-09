"""Nghiệp vụ Inventory: giữ chỗ nguyên tử chống oversell cho Kho LHU & Suất Quán."""

from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.errors import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.core.rbac import CurrentUser, UserRole
from app.modules.catalog.models import Product, ProductSourceType
from app.modules.inventory.models import InventoryItem, SlotItemCap
from app.modules.inventory.schemas import (
    InventoryItemOut,
    InventoryUpsertRequest,
    SlotCapUpsertRequest,
    SlotItemCapOut,
)
from app.modules.vendors.models import Vendor


def _ensure_vendor_owner_or_admin(vendor: Vendor, actor: CurrentUser) -> None:
    if actor.role == UserRole.ADMIN:
        return
    if actor.role == UserRole.VENDOR and vendor.owner_user_id == actor.id:
        return
    raise ForbiddenError(
        message="Bạn không có quyền điều chỉnh suất của quán này",
        code="INVENTORY_ACCESS_DENIED",
    )


# ------------------------------------------------------------------------------
# 1. KHO BÁN LẺ TỰ NHẬP LHU (LHU_RETAIL — SKU)
# ------------------------------------------------------------------------------


async def get_retail_inventory(db: AsyncSession, product_id: uuid.UUID) -> InventoryItemOut:
    item = await db.get(InventoryItem, product_id)
    if item is None:
        raise NotFoundError(
            message="Chưa khởi tạo tồn kho SKU cho sản phẩm này",
            code="INVENTORY_NOT_FOUND",
        )
    return InventoryItemOut.model_validate(item)


async def upsert_retail_inventory(
    db: AsyncSession,
    product_id: uuid.UUID,
    payload: InventoryUpsertRequest,
    admin: CurrentUser,
) -> InventoryItemOut:
    product = await db.get(Product, product_id)
    if product is None:
        raise NotFoundError(message="Không tìm thấy sản phẩm", code="PRODUCT_NOT_FOUND")
    if product.source_type != ProductSourceType.LHU_RETAIL.value:
        raise BadRequestError(
            message="Chỉ sản phẩm Kho LHU (LHU_RETAIL) mới quản lý tồn kho SKU",
            code="INVALID_PRODUCT_SOURCE",
        )

    item = await db.get(InventoryItem, product_id)
    if item is None:
        item = InventoryItem(
            product_id=product_id,
            sku=payload.sku.strip(),
            stock_qty=payload.stock_qty,
            held_qty=0,
            expiry_date=payload.expiry_date,
            cost_price=payload.cost_price,
        )
        db.add(item)
    else:
        if payload.stock_qty < item.held_qty:
            raise ConflictError(
                message="Tồn kho mới không được nhỏ hơn số lượng đang giữ chỗ",
                code="STOCK_BELOW_HELD",
                details={"held_qty": item.held_qty, "requested_stock_qty": payload.stock_qty},
            )
        item.sku = payload.sku.strip()
        item.stock_qty = payload.stock_qty
        item.expiry_date = payload.expiry_date
        item.cost_price = payload.cost_price

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="RETAIL_INVENTORY_UPSERTED",
        target_table="inventory_items",
        target_id=product_id,
        payload_json={"sku": item.sku, "stock_qty": item.stock_qty, "cost_price": item.cost_price},
    )
    await db.commit()
    await db.refresh(item)
    return InventoryItemOut.model_validate(item)


async def hold_retail_stock(db: AsyncSession, product_id: uuid.UUID, qty: int) -> InventoryItemOut:
    """Giữ chỗ tồn kho nguyên tử (atomic conditional UPDATE chống overselling)."""
    stmt = (
        update(InventoryItem)
        .where(
            InventoryItem.product_id == product_id,
            (InventoryItem.stock_qty - InventoryItem.held_qty) >= qty,
        )
        .values(held_qty=InventoryItem.held_qty + qty)
    )
    result = await db.execute(stmt)
    if result.rowcount == 0:
        exists = await db.get(InventoryItem, product_id)
        if exists is None:
            raise NotFoundError(
                message="Không tìm thấy bản ghi tồn kho SKU",
                code="INVENTORY_NOT_FOUND",
            )
        raise ConflictError(
            message="Không đủ tồn kho khả dụng để giữ chỗ",
            code="OUT_OF_STOCK",
            details={
                "available_qty": max(0, exists.stock_qty - exists.held_qty),
                "requested_qty": qty,
            },
        )
    await db.commit()
    item = await db.get(InventoryItem, product_id)
    assert item is not None
    return InventoryItemOut.model_validate(item)


async def release_retail_hold(
    db: AsyncSession, product_id: uuid.UUID, qty: int
) -> InventoryItemOut:
    """Nhả giữ chỗ tồn kho khi khách hủy/hết hạn thanh toán."""
    stmt = (
        update(InventoryItem)
        .where(
            InventoryItem.product_id == product_id,
            InventoryItem.held_qty >= qty,
        )
        .values(held_qty=InventoryItem.held_qty - qty)
    )
    result = await db.execute(stmt)
    if result.rowcount == 0:
        raise ConflictError(
            message="Số lượng nhả vượt quá số lượng đang giữ chỗ",
            code="INVALID_RELEASE_QTY",
        )
    await db.commit()
    item = await db.get(InventoryItem, product_id)
    assert item is not None
    return InventoryItemOut.model_validate(item)


async def commit_retail_hold(db: AsyncSession, product_id: uuid.UUID, qty: int) -> InventoryItemOut:
    """Chốt trừ tồn kho thực tế sau khi đơn thanh toán thành công."""
    stmt = (
        update(InventoryItem)
        .where(
            InventoryItem.product_id == product_id,
            InventoryItem.held_qty >= qty,
            InventoryItem.stock_qty >= qty,
        )
        .values(
            held_qty=InventoryItem.held_qty - qty,
            stock_qty=InventoryItem.stock_qty - qty,
        )
    )
    result = await db.execute(stmt)
    if result.rowcount == 0:
        raise ConflictError(
            message="Không thể chốt trừ tồn kho (số lượng giữ chỗ không hợp lệ)",
            code="INVALID_COMMIT_QTY",
        )
    await db.commit()
    item = await db.get(InventoryItem, product_id)
    assert item is not None
    return InventoryItemOut.model_validate(item)


# ------------------------------------------------------------------------------
# 2. SUẤT QUÁN ĐỐI TÁC THEO ĐỢT (PARTNER_FOOD — SLOT ITEM CAPS)
# ------------------------------------------------------------------------------


async def list_slot_caps(
    db: AsyncSession,
    *,
    service_date: date | None = None,
    slot_id: uuid.UUID | None = None,
    vendor_id: uuid.UUID | None = None,
) -> list[SlotItemCapOut]:
    stmt = select(SlotItemCap).order_by(SlotItemCap.service_date.desc())
    if service_date is not None:
        stmt = stmt.where(SlotItemCap.service_date == service_date)
    if slot_id is not None:
        stmt = stmt.where(SlotItemCap.slot_id == slot_id)
    if vendor_id is not None:
        stmt = stmt.where(SlotItemCap.vendor_id == vendor_id)
    rows = (await db.execute(stmt)).scalars().all()
    return [SlotItemCapOut.model_validate(r) for r in rows]


async def upsert_slot_cap(
    db: AsyncSession, payload: SlotCapUpsertRequest, actor: CurrentUser
) -> SlotItemCapOut:
    """Thiết lập/mở thêm suất theo đợt — TUYỆT ĐỐI không reset sold_portions về 0."""
    product = await db.get(Product, payload.product_id)
    if product is None:
        raise NotFoundError(message="Không tìm thấy món ăn", code="PRODUCT_NOT_FOUND")
    if product.source_type != ProductSourceType.PARTNER_FOOD.value:
        raise BadRequestError(
            message="Chỉ món ăn Quán đối tác (PARTNER_FOOD) mới giới hạn suất theo đợt",
            code="INVALID_PRODUCT_SOURCE",
        )

    vendor = await db.get(Vendor, product.vendor_id)
    assert vendor is not None
    _ensure_vendor_owner_or_admin(vendor, actor)

    existing = (
        await db.execute(
            select(SlotItemCap).where(
                SlotItemCap.slot_id == payload.slot_id,
                SlotItemCap.service_date == payload.service_date,
                SlotItemCap.product_id == payload.product_id,
            )
        )
    ).scalar_one_or_none()

    if existing is None:
        cap = SlotItemCap(
            slot_id=payload.slot_id,
            service_date=payload.service_date,
            vendor_id=product.vendor_id,
            product_id=payload.product_id,
            max_portions=payload.max_portions,
            sold_portions=0,
            held_portions=0,
        )
        db.add(cap)
        await db.flush()
    else:
        used_total = existing.sold_portions + existing.held_portions
        if payload.max_portions < used_total:
            raise ConflictError(
                message="Hạn mức suất mới không được nhỏ hơn tổng suất đã bán và đang giữ chỗ",
                code="CAP_BELOW_USED",
                details={
                    "sold_portions": existing.sold_portions,
                    "held_portions": existing.held_portions,
                    "requested_max_portions": payload.max_portions,
                },
            )
        # Chỉ cập nhật max_portions, giữ nguyên sold_portions & held_portions
        existing.max_portions = payload.max_portions
        cap = existing

    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="SLOT_ITEM_CAP_UPSERTED",
        target_table="slot_item_caps",
        target_id=cap.id,
        payload_json={
            "max_portions": cap.max_portions,
            "sold_portions": cap.sold_portions,
            "held_portions": cap.held_portions,
        },
    )
    await db.commit()
    await db.refresh(cap)
    return SlotItemCapOut.model_validate(cap)


async def hold_slot_portions(db: AsyncSession, cap_id: uuid.UUID, qty: int) -> SlotItemCapOut:
    """Giữ chỗ suất món nguyên tử chống bán vượt suất đợt."""
    stmt = (
        update(SlotItemCap)
        .where(
            SlotItemCap.id == cap_id,
            (SlotItemCap.max_portions - SlotItemCap.sold_portions - SlotItemCap.held_portions)
            >= qty,
        )
        .values(held_portions=SlotItemCap.held_portions + qty)
    )
    result = await db.execute(stmt)
    if result.rowcount == 0:
        cap = await db.get(SlotItemCap, cap_id)
        if cap is None:
            raise NotFoundError(message="Không tìm thấy giới hạn suất đợt", code="CAP_NOT_FOUND")
        raise ConflictError(
            message="Món ăn đã hết suất khả dụng trong đợt giao này",
            code="SLOT_CAP_EXCEEDED",
            details={
                "available_portions": max(
                    0, cap.max_portions - cap.sold_portions - cap.held_portions
                ),
                "requested_qty": qty,
            },
        )
    await db.commit()
    cap = await db.get(SlotItemCap, cap_id)
    assert cap is not None
    return SlotItemCapOut.model_validate(cap)


async def release_slot_hold(db: AsyncSession, cap_id: uuid.UUID, qty: int) -> SlotItemCapOut:
    stmt = (
        update(SlotItemCap)
        .where(SlotItemCap.id == cap_id, SlotItemCap.held_portions >= qty)
        .values(held_portions=SlotItemCap.held_portions - qty)
    )
    result = await db.execute(stmt)
    if result.rowcount == 0:
        raise ConflictError(
            message="Số suất nhả vượt quá số suất đang giữ chỗ",
            code="INVALID_RELEASE_QTY",
        )
    await db.commit()
    cap = await db.get(SlotItemCap, cap_id)
    assert cap is not None
    return SlotItemCapOut.model_validate(cap)


async def commit_slot_hold(db: AsyncSession, cap_id: uuid.UUID, qty: int) -> SlotItemCapOut:
    """Chốt suất từ held_portions sang sold_portions khi thanh toán thành công."""
    stmt = (
        update(SlotItemCap)
        .where(SlotItemCap.id == cap_id, SlotItemCap.held_portions >= qty)
        .values(
            held_portions=SlotItemCap.held_portions - qty,
            sold_portions=SlotItemCap.sold_portions + qty,
        )
    )
    result = await db.execute(stmt)
    if result.rowcount == 0:
        raise ConflictError(
            message="Không thể chốt suất món (số lượng giữ chỗ không hợp lệ)",
            code="INVALID_COMMIT_QTY",
        )
    await db.commit()
    cap = await db.get(SlotItemCap, cap_id)
    assert cap is not None
    return SlotItemCapOut.model_validate(cap)
