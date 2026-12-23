"""Nghiệp vụ Catalog: 4 ngành hàng cốt lõi + sản phẩm đa nguồn (Kho LHU vs Quán đối tác)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.cache_sync import invalidate_products_cache, trigger_customer_revalidate
from app.core.config import Settings, get_settings
from app.core.database import db_manager
from app.core.errors import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.core.rbac import CurrentUser, UserRole
from app.core.slug import slugify_vi
from app.modules.allocation.models import DeliverySlot
from app.modules.catalog.models import BudgetFilterTier, Category, Product, ProductSourceType
from app.modules.catalog.schemas import (
    CategoryCreate,
    CategoryOut,
    ProductCreate,
    ProductDetailOut,
    ProductOut,
    ProductUpdate,
    ProductVendorSummary,
    SeedCategoriesResult,
    VendorProductCreate,
    VendorProductUpdate,
)
from app.modules.inventory.models import SlotItemCap
from app.modules.vendors.models import Vendor, VendorCampus, VendorType

_VN_TZ = timezone(timedelta(hours=7))


def _vendor_type_to_source_type(vendor_type: str) -> ProductSourceType:
    if vendor_type == VendorType.LHU_INTERNAL.value:
        return ProductSourceType.LHU_RETAIL
    if vendor_type == VendorType.STUDENT_SHOP.value:
        return ProductSourceType.STUDENT_SHOP
    return ProductSourceType.PARTNER_FOOD


def _sync_media_fields(
    *,
    image_url: str | None,
    gallery_urls: list[str] | None,
    image_url_set: bool,
    gallery_urls_set: bool,
    current_image_url: str | None = None,
    current_gallery_urls: list[str] | None = None,
) -> tuple[str | None, list[str]]:
    """Đồng bộ image_url <-> gallery_urls[0] để frontend luôn có URL ảnh nhất quán."""
    if gallery_urls_set:
        cleaned_gallery = list(dict.fromkeys(u for u in (gallery_urls or []) if u))
        if image_url_set:
            primary = image_url
            if primary and primary not in cleaned_gallery:
                cleaned_gallery.insert(0, primary)
        else:
            primary = cleaned_gallery[0] if cleaned_gallery else None
        return primary, cleaned_gallery

    if image_url_set:
        cleaned_gallery = list(current_gallery_urls or [])
        if image_url:
            cleaned_gallery = [image_url, *[u for u in cleaned_gallery if u != image_url]]
        else:
            cleaned_gallery = []
        return image_url, cleaned_gallery

    return current_image_url, list(current_gallery_urls or [])


async def _find_active_slot(db: AsyncSession) -> DeliverySlot | None:
    return (
        (
            await db.execute(
                select(DeliverySlot)
                .where(DeliverySlot.is_active.is_(True))
                .order_by(DeliverySlot.order_cutoff_at, DeliverySlot.code)
            )
        )
        .scalars()
        .first()
    )


async def _hydrate_max_portions(
    db: AsyncSession, products: list[Product]
) -> dict[uuid.UUID, int]:
    if not products:
        return {}
    slot = await _find_active_slot(db)
    if slot is None:
        return {}
    today = datetime.now(_VN_TZ).date()
    product_ids = [p.id for p in products]
    rows = (
        (
            await db.execute(
                select(SlotItemCap).where(
                    SlotItemCap.slot_id == slot.id,
                    SlotItemCap.service_date == today,
                    SlotItemCap.product_id.in_(product_ids),
                )
            )
        )
        .scalars()
        .all()
    )
    return {row.product_id: row.max_portions for row in rows}


async def _upsert_active_slot_cap_if_applicable(
    db: AsyncSession,
    product: Product,
    max_portions: int,
) -> int | None:
    """Lưu số suất/đợt vào slot_item_caps (không bao giờ reset sold_portions)."""
    if product.source_type != ProductSourceType.PARTNER_FOOD.value:
        return None
    slot = await _find_active_slot(db)
    if slot is None:
        return None
    today = datetime.now(_VN_TZ).date()
    existing = (
        await db.execute(
            select(SlotItemCap).where(
                SlotItemCap.slot_id == slot.id,
                SlotItemCap.service_date == today,
                SlotItemCap.product_id == product.id,
            )
        )
    ).scalar_one_or_none()
    if existing is None:
        cap = SlotItemCap(
            slot_id=slot.id,
            service_date=today,
            vendor_id=product.vendor_id,
            product_id=product.id,
            max_portions=max_portions,
            sold_portions=0,
            held_portions=0,
        )
        db.add(cap)
        await db.flush()
        return cap.max_portions

    used_total = existing.sold_portions + existing.held_portions
    if max_portions < used_total:
        raise ConflictError(
            message="Số suất đợt mới không được nhỏ hơn tổng suất đã bán và đang giữ chỗ",
            code="CAP_BELOW_USED",
            details={
                "sold_portions": existing.sold_portions,
                "held_portions": existing.held_portions,
                "requested_max_portions": max_portions,
            },
        )
    existing.max_portions = max_portions
    return existing.max_portions

# 4 ngành cốt lõi + Tiện ích + Góc Sinh Viên LHU (Marketplace)
_DEFAULT_CATEGORIES: tuple[tuple[str, str, str, str, int, bool], ...] = (
    ("food", "Đồ ăn Quán LHU", "amber", "utensils", 1, True),
    ("drinks", "Nước uống", "sky", "cup-soda", 2, True),
    ("snacks", "Đồ ăn vặt", "rose", "cookie", 3, True),
    ("stationery", "Đồ dùng học tập", "indigo", "pencil-ruler", 4, True),
    ("utilities", "Tiện ích sinh viên", "emerald", "umbrella", 5, False),
    ("student-market", "Góc Sinh Viên LHU", "orange", "sparkles", 6, True),
)


async def list_categories(db: AsyncSession) -> list[CategoryOut]:
    rows = (
        (await db.execute(select(Category).order_by(Category.sort_order, Category.name)))
        .scalars()
        .all()
    )
    return [CategoryOut.model_validate(r) for r in rows]


async def create_category(
    db: AsyncSession, payload: CategoryCreate, admin: CurrentUser
) -> CategoryOut:
    existing = await db.execute(select(Category).where(Category.slug == payload.slug))
    if existing.scalar_one_or_none() is not None:
        raise ConflictError(
            message=f"Slug danh mục '{payload.slug}' đã tồn tại",
            code="CATEGORY_EXISTS",
        )

    cat = Category(
        slug=payload.slug,
        name=payload.name.strip(),
        color_token=payload.color_token.strip(),
        icon_name=payload.icon_name.strip(),
        sort_order=payload.sort_order,
        is_core=payload.is_core,
    )
    db.add(cat)
    await db.flush()
    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="CATEGORY_CREATED",
        target_table="categories",
        target_id=cat.id,
        payload_json={"slug": cat.slug, "name": cat.name},
    )
    await db.commit()
    await db.refresh(cat)
    await invalidate_products_cache()
    await trigger_customer_revalidate(["/", f"/danh-muc/{cat.slug}"], tags=["catalog"])
    return CategoryOut.model_validate(cat)


async def _insert_missing_core_categories(db: AsyncSession) -> int:
    """Chèn idempotent các danh mục mặc định còn thiếu (không ghi đè danh mục đã sửa)."""
    created = 0
    for slug, name, color_token, icon_name, sort_order, is_core in _DEFAULT_CATEGORIES:
        existing = (
            await db.execute(select(Category).where(Category.slug == slug))
        ).scalar_one_or_none()
        if existing is None:
            db.add(
                Category(
                    slug=slug,
                    name=name,
                    color_token=color_token,
                    icon_name=icon_name,
                    sort_order=sort_order,
                    is_core=is_core,
                )
            )
            created += 1
    return created


async def ensure_default_categories(
    settings: Settings | None = None,
    *,
    session: AsyncSession | None = None,
) -> SeedCategoriesResult:
    """Đảm bảo 6 danh mục mặc định luôn tồn tại khi API khởi động (idempotent)."""
    _ = settings or get_settings()

    async def _run(db: AsyncSession) -> SeedCategoriesResult:
        created = await _insert_missing_core_categories(db)
        if created > 0:
            await db.commit()
            await invalidate_products_cache()
        total = len((await db.execute(select(Category.id))).all())
        return SeedCategoriesResult(created=created, total=total)

    if session is not None:
        return await _run(session)

    async with db_manager.session_factory() as db:
        return await _run(db)


async def seed_core_categories(db: AsyncSession, admin: CurrentUser) -> SeedCategoriesResult:
    created = await _insert_missing_core_categories(db)

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="CORE_CATEGORIES_SEEDED",
        target_table="categories",
        target_id="seed_core",
        payload_json={"created": created},
    )
    await db.commit()
    await invalidate_products_cache()
    await trigger_customer_revalidate(["/"], tags=["catalog"])
    total = len((await db.execute(select(Category.id))).all())
    return SeedCategoriesResult(created=created, total=total)


def _check_product_owner_or_admin(vendor: Vendor, actor: CurrentUser) -> None:
    if actor.role == UserRole.ADMIN:
        return
    if actor.role == UserRole.VENDOR and vendor.owner_user_id == actor.id:
        return
    raise ForbiddenError(
        message="Bạn không có quyền quản lý sản phẩm của nhà bán này",
        code="PRODUCT_ACCESS_DENIED",
    )


async def list_products(
    db: AsyncSession,
    *,
    category_slug: str | None = None,
    source_type: ProductSourceType | None = None,
    vendor_id: uuid.UUID | None = None,
    campus_id: uuid.UUID | None = None,
    budget_tier: BudgetFilterTier | None = None,
    q: str | None = None,
    only_active: bool = True,
) -> list[ProductOut]:
    stmt = (
        select(Product)
        .where(Product.deleted_at.is_(None))
        .order_by(Product.base_price, Product.name)
    )
    if only_active:
        stmt = (
            stmt.join(Vendor, Vendor.id == Product.vendor_id)
            .where(
                Product.is_active.is_(True),
                Product.moderation_status == "APPROVED",
                Vendor.approval_status == "APPROVED",
            )
        )
    if source_type is not None:
        stmt = stmt.where(Product.source_type == source_type.value)
    if vendor_id is not None:
        stmt = stmt.where(Product.vendor_id == vendor_id)
    if campus_id is not None:
        stmt = stmt.where(
            Product.vendor_id.in_(
                select(VendorCampus.vendor_id).where(VendorCampus.campus_id == campus_id)
            )
        )
    if category_slug is not None:
        stmt = stmt.join(Category, Category.id == Product.category_id).where(
            Category.slug == category_slug.strip().lower()
        )
    if budget_tier == BudgetFilterTier.UNDER_20K:
        stmt = stmt.where(Product.base_price < 20_000)
    elif budget_tier == BudgetFilterTier.FROM_20K_TO_35K:
        stmt = stmt.where(Product.base_price >= 20_000, Product.base_price <= 35_000)
    elif budget_tier == BudgetFilterTier.END_OF_MONTH:
        stmt = stmt.where(Product.base_price <= 25_000)
    if q:
        stmt = stmt.where(Product.name.ilike(f"%{q.strip()}%"))

    rows = (await db.execute(stmt)).scalars().all()
    max_map = await _hydrate_max_portions(db, list(rows))
    out: list[ProductOut] = []
    for r in rows:
        dto = ProductOut.model_validate(r)
        dto.max_portions = max_map.get(r.id)
        out.append(dto)
    return out


async def _ensure_unique_product_slug(
    db: AsyncSession, raw_base: str, *, exclude_id: uuid.UUID | None = None
) -> str:
    base = slugify_vi(raw_base, max_length=140)
    candidate = base
    suffix = 2
    while True:
        stmt = select(Product.id).where(Product.slug == candidate)
        if exclude_id is not None:
            stmt = stmt.where(Product.id != exclude_id)
        exists = (await db.execute(stmt)).scalar_one_or_none()
        if exists is None:
            return candidate
        candidate = f"{base}-{suffix}"
        suffix += 1


async def get_product(db: AsyncSession, product_id: uuid.UUID) -> ProductOut:
    product = await db.get(Product, product_id)
    if product is None or product.deleted_at is not None:
        raise NotFoundError(message="Không tìm thấy sản phẩm", code="PRODUCT_NOT_FOUND")
    dto = ProductOut.model_validate(product)
    max_map = await _hydrate_max_portions(db, [product])
    dto.max_portions = max_map.get(product.id)
    return dto


async def get_product_by_slug(db: AsyncSession, slug: str) -> ProductDetailOut:
    cleaned = slug.strip().lower()
    product = (
        await db.execute(
            select(Product).where(Product.slug == cleaned, Product.deleted_at.is_(None))
        )
    ).scalar_one_or_none()
    if product is None:
        raise NotFoundError(message="Không tìm thấy sản phẩm theo slug", code="PRODUCT_NOT_FOUND")

    category = await db.get(Category, product.category_id)
    vendor = await db.get(Vendor, product.vendor_id)
    assert category is not None and vendor is not None

    related_rows = (
        (
            await db.execute(
                select(Product)
                .where(
                    Product.category_id == product.category_id,
                    Product.id != product.id,
                    Product.is_active.is_(True),
                    Product.deleted_at.is_(None),
                )
                .order_by(Product.sold_today.desc(), Product.rating_avg.desc())
                .limit(4)
            )
        )
        .scalars()
        .all()
    )

    return ProductDetailOut(
        product=ProductOut.model_validate(product),
        category=CategoryOut.model_validate(category),
        vendor=ProductVendorSummary(
            id=vendor.id,
            slug=vendor.slug,
            name=vendor.name,
            short_name=vendor.short_name,
            vendor_type=vendor.vendor_type,
            vendor_status=vendor.vendor_status,
            cover_image_url=vendor.cover_image_url,
            story=vendor.story,
        ),
        related_products=[ProductOut.model_validate(r) for r in related_rows],
    )


async def create_product(
    db: AsyncSession, payload: ProductCreate, actor: CurrentUser
) -> ProductOut:
    vendor = await db.get(Vendor, payload.vendor_id)
    if vendor is None:
        raise NotFoundError(message="Không tìm thấy nhà bán", code="VENDOR_NOT_FOUND")
    _check_product_owner_or_admin(vendor, actor)

    if await db.get(Category, payload.category_id) is None:
        raise NotFoundError(message="Không tìm thấy danh mục", code="CATEGORY_NOT_FOUND")

    # Đảm bảo tính nhất quán giữa loại nhà bán và nguồn hàng
    if (
        payload.source_type == ProductSourceType.LHU_RETAIL
        and vendor.vendor_type != VendorType.LHU_INTERNAL.value
    ):
        raise BadRequestError(
            message="Sản phẩm LHU_RETAIL chỉ được tạo dưới nhà bán loại LHU_INTERNAL",
            code="SOURCE_VENDOR_MISMATCH",
        )
    if (
        payload.source_type == ProductSourceType.PARTNER_FOOD
        and vendor.vendor_type != VendorType.PARTNER.value
    ):
        raise BadRequestError(
            message="Sản phẩm PARTNER_FOOD chỉ được tạo dưới nhà bán loại PARTNER",
            code="SOURCE_VENDOR_MISMATCH",
        )
    if (
        payload.source_type == ProductSourceType.STUDENT_SHOP
        and vendor.vendor_type != VendorType.STUDENT_SHOP.value
    ):
        raise BadRequestError(
            message="Sản phẩm STUDENT_SHOP chỉ được tạo dưới Shop Sinh viên (STUDENT_SHOP)",
            code="SOURCE_VENDOR_MISMATCH",
        )

    if payload.sku:
        dup_sku = await db.execute(select(Product).where(Product.sku == payload.sku.strip()))
        if dup_sku.scalar_one_or_none() is not None:
            raise ConflictError(
                message=f"Mã SKU '{payload.sku}' đã tồn tại",
                code="SKU_EXISTS",
            )

    resolved_slug = await _ensure_unique_product_slug(db, payload.slug or payload.name)
    primary_img, synced_gallery = _sync_media_fields(
        image_url=payload.image_url,
        gallery_urls=payload.gallery_urls,
        image_url_set="image_url" in payload.model_fields_set,
        gallery_urls_set="gallery_urls" in payload.model_fields_set,
    )

    product = Product(
        vendor_id=payload.vendor_id,
        category_id=payload.category_id,
        source_type=payload.source_type.value,
        sku=payload.sku.strip() if payload.sku else None,
        slug=resolved_slug,
        name=payload.name.strip(),
        description=payload.description,
        base_price=payload.base_price,
        capacity_units=payload.capacity_units,
        image_url=primary_img,
        gallery_urls=synced_gallery,
        seo_title=payload.seo_title,
        seo_description=payload.seo_description,
        quick_notes=payload.quick_notes,
        tags=payload.tags,
        is_active=payload.is_active,
    )
    db.add(product)
    await db.flush()
    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="PRODUCT_CREATED",
        target_table="products",
        target_id=product.id,
        payload_json={
            "name": product.name,
            "source_type": product.source_type,
            "base_price": product.base_price,
        },
    )
    await db.commit()
    await db.refresh(product)
    await invalidate_products_cache()
    await trigger_customer_revalidate(
        ["/", *([f"/san-pham/{product.slug}"] if product.slug else [])],
        tags=["catalog"],
    )
    return ProductOut.model_validate(product)


async def update_product(
    db: AsyncSession, product_id: uuid.UUID, payload: ProductUpdate, actor: CurrentUser
) -> ProductOut:
    product = await db.get(Product, product_id)
    if product is None or product.deleted_at is not None:
        raise NotFoundError(message="Không tìm thấy sản phẩm", code="PRODUCT_NOT_FOUND")
    vendor = await db.get(Vendor, product.vendor_id)
    assert vendor is not None
    _check_product_owner_or_admin(vendor, actor)

    updates = payload.model_dump(exclude_unset=True)
    if "name" in updates and updates["name"] is not None:
        updates["name"] = updates["name"].strip()
    if "slug" in updates and updates["slug"]:
        updates["slug"] = await _ensure_unique_product_slug(
            db, updates["slug"], exclude_id=product.id
        )
    if (
        "category_id" in updates
        and updates["category_id"] is not None
        and await db.get(Category, updates["category_id"]) is None
    ):
        raise NotFoundError(message="Không tìm thấy danh mục", code="CATEGORY_NOT_FOUND")

    if "image_url" in updates or "gallery_urls" in updates:
        primary_img, synced_gallery = _sync_media_fields(
            image_url=updates.get("image_url"),
            gallery_urls=updates.get("gallery_urls"),
            image_url_set="image_url" in updates,
            gallery_urls_set="gallery_urls" in updates,
            current_image_url=product.image_url,
            current_gallery_urls=product.gallery_urls,
        )
        updates["image_url"] = primary_img
        updates["gallery_urls"] = synced_gallery

    for field, value in updates.items():
        setattr(product, field, value)

    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="PRODUCT_UPDATED",
        target_table="products",
        target_id=product.id,
        payload_json={k: str(v) if v is not None else None for k, v in updates.items()},
    )
    await db.commit()
    await db.refresh(product)
    await invalidate_products_cache()
    await trigger_customer_revalidate(
        ["/", *([f"/san-pham/{product.slug}"] if product.slug else [])],
        tags=["catalog"],
    )
    dto = ProductOut.model_validate(product)
    max_map = await _hydrate_max_portions(db, [product])
    dto.max_portions = max_map.get(product.id)
    return dto


async def delete_product(
    db: AsyncSession, product_id: uuid.UUID, actor: CurrentUser
) -> ProductOut:
    """Xóa mềm món ăn (đánh dấu deleted_at + is_active=False) để không làm vỡ đơn hàng cũ."""
    from app.modules.vendors.service import ensure_vendor_account_active

    await ensure_vendor_account_active(db, actor)
    product = await db.get(Product, product_id)
    if product is None or product.deleted_at is not None:
        raise NotFoundError(message="Không tìm thấy sản phẩm", code="PRODUCT_NOT_FOUND")
    vendor = await db.get(Vendor, product.vendor_id)
    assert vendor is not None
    _check_product_owner_or_admin(vendor, actor)

    product.is_active = False
    product.deleted_at = datetime.now(UTC)

    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="PRODUCT_DELETED",
        target_table="products",
        target_id=product.id,
        payload_json={"name": product.name, "vendor_id": str(product.vendor_id)},
    )
    await db.commit()
    await db.refresh(product)
    await invalidate_products_cache()
    await trigger_customer_revalidate(
        ["/", *([f"/san-pham/{product.slug}"] if product.slug else [])],
        tags=["catalog"],
    )
    return ProductOut.model_validate(product)


async def _resolve_actor_vendor(
    db: AsyncSession,
    actor: CurrentUser,
    requested_vendor_id: uuid.UUID | None,
) -> Vendor:
    from app.modules.vendors.service import ensure_vendor_account_active

    await ensure_vendor_account_active(db, actor)
    if actor.role == UserRole.ADMIN:
        if requested_vendor_id is None:
            raise BadRequestError(
                message="Admin cần truyền vendor_id khi tạo món",
                code="VENDOR_ID_REQUIRED",
            )
        vendor = await db.get(Vendor, requested_vendor_id)
        if vendor is None:
            raise NotFoundError(message="Không tìm thấy nhà bán", code="VENDOR_NOT_FOUND")
        return vendor

    # VENDOR: chỉ được thao tác trên quán của chính mình
    if requested_vendor_id is not None:
        requested = await db.get(Vendor, requested_vendor_id)
        if requested is None:
            raise NotFoundError(message="Không tìm thấy nhà bán", code="VENDOR_NOT_FOUND")
        _check_product_owner_or_admin(requested, actor)
        return requested

    own_vendor = (
        (
            await db.execute(
                select(Vendor)
                .where(Vendor.owner_user_id == actor.id)
                .order_by(Vendor.created_at.desc())
            )
        )
        .scalars()
        .first()
    )
    if own_vendor is None:
        raise NotFoundError(
            message="Tài khoản này chưa được gắn với quán đối tác nào",
            code="VENDOR_NOT_FOUND",
        )
    return own_vendor


async def list_vendor_products(
    db: AsyncSession,
    actor: CurrentUser,
    *,
    vendor_id: uuid.UUID | None = None,
    include_inactive: bool = True,
) -> list[ProductOut]:
    from app.modules.vendors.service import ensure_vendor_account_active

    await ensure_vendor_account_active(db, actor)
    if actor.role == UserRole.VENDOR:
        vendor = await _resolve_actor_vendor(db, actor, vendor_id)
        resolved_vendor_id: uuid.UUID | None = vendor.id
    else:
        resolved_vendor_id = vendor_id

    stmt = (
        select(Product)
        .where(Product.deleted_at.is_(None))
        .order_by(Product.created_at.desc(), Product.name)
    )
    if resolved_vendor_id is not None:
        stmt = stmt.where(Product.vendor_id == resolved_vendor_id)
    if not include_inactive:
        stmt = stmt.where(Product.is_active.is_(True))

    rows = list((await db.execute(stmt)).scalars().all())
    max_map = await _hydrate_max_portions(db, rows)
    out: list[ProductOut] = []
    for r in rows:
        dto = ProductOut.model_validate(r)
        dto.max_portions = max_map.get(r.id)
        out.append(dto)
    return out


async def create_vendor_product(
    db: AsyncSession,
    payload: VendorProductCreate,
    actor: CurrentUser,
) -> ProductOut:
    vendor = await _resolve_actor_vendor(db, actor, payload.vendor_id)
    if await db.get(Category, payload.category_id) is None:
        raise NotFoundError(message="Không tìm thấy danh mục", code="CATEGORY_NOT_FOUND")

    source_type = _vendor_type_to_source_type(vendor.vendor_type)
    if source_type == ProductSourceType.LHU_RETAIL and not payload.sku:
        raise BadRequestError(
            message="Sản phẩm Kho bán lẻ (LHU_RETAIL) bắt buộc có mã SKU",
            code="SKU_REQUIRED",
        )
    if payload.sku:
        dup_sku = await db.execute(select(Product).where(Product.sku == payload.sku.strip()))
        if dup_sku.scalar_one_or_none() is not None:
            raise ConflictError(
                message=f"Mã SKU '{payload.sku}' đã tồn tại",
                code="SKU_EXISTS",
            )

    resolved_slug = await _ensure_unique_product_slug(db, payload.slug or payload.name)
    primary_img, synced_gallery = _sync_media_fields(
        image_url=payload.image_url,
        gallery_urls=payload.gallery_urls,
        image_url_set="image_url" in payload.model_fields_set,
        gallery_urls_set="gallery_urls" in payload.model_fields_set,
    )

    product = Product(
        vendor_id=vendor.id,
        category_id=payload.category_id,
        source_type=source_type.value,
        sku=payload.sku.strip() if payload.sku else None,
        slug=resolved_slug,
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        base_price=payload.base_price,
        capacity_units=payload.capacity_units,
        image_url=primary_img,
        gallery_urls=synced_gallery,
        quick_notes=payload.quick_notes,
        tags=payload.tags,
        is_active=payload.is_active,
    )
    db.add(product)
    await db.flush()

    saved_max_portions: int | None = None
    if payload.max_portions is not None:
        saved_max_portions = await _upsert_active_slot_cap_if_applicable(
            db, product, payload.max_portions
        )

    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="PRODUCT_CREATED",
        target_table="products",
        target_id=product.id,
        payload_json={
            "name": product.name,
            "vendor_id": str(vendor.id),
            "source_type": product.source_type,
            "base_price": product.base_price,
            "max_portions": saved_max_portions,
        },
    )
    await db.commit()
    await db.refresh(product)
    await invalidate_products_cache()
    await trigger_customer_revalidate(
        ["/", *([f"/san-pham/{product.slug}"] if product.slug else [])],
        tags=["catalog"],
    )
    dto = ProductOut.model_validate(product)
    dto.max_portions = saved_max_portions
    return dto


async def update_vendor_product(
    db: AsyncSession,
    product_id: uuid.UUID,
    payload: VendorProductUpdate,
    actor: CurrentUser,
) -> ProductOut:
    from app.modules.vendors.service import ensure_vendor_account_active

    await ensure_vendor_account_active(db, actor)
    product = await db.get(Product, product_id)
    if product is None or product.deleted_at is not None:
        raise NotFoundError(message="Không tìm thấy sản phẩm", code="PRODUCT_NOT_FOUND")
    vendor = await db.get(Vendor, product.vendor_id)
    assert vendor is not None
    _check_product_owner_or_admin(vendor, actor)

    updates = payload.model_dump(exclude_unset=True)
    max_portions_requested = updates.pop("max_portions", None)
    has_max_portions = "max_portions" in payload.model_fields_set

    if "name" in updates and updates["name"] is not None:
        updates["name"] = updates["name"].strip()
    if "description" in updates and updates["description"] is not None:
        updates["description"] = updates["description"].strip() or None
    if "slug" in updates and updates["slug"]:
        updates["slug"] = await _ensure_unique_product_slug(
            db, updates["slug"], exclude_id=product.id
        )
    if (
        "category_id" in updates
        and updates["category_id"] is not None
        and await db.get(Category, updates["category_id"]) is None
    ):
        raise NotFoundError(message="Không tìm thấy danh mục", code="CATEGORY_NOT_FOUND")

    if "image_url" in updates or "gallery_urls" in updates:
        primary_img, synced_gallery = _sync_media_fields(
            image_url=updates.get("image_url"),
            gallery_urls=updates.get("gallery_urls"),
            image_url_set="image_url" in updates,
            gallery_urls_set="gallery_urls" in updates,
            current_image_url=product.image_url,
            current_gallery_urls=product.gallery_urls,
        )
        updates["image_url"] = primary_img
        updates["gallery_urls"] = synced_gallery

    for field, value in updates.items():
        setattr(product, field, value)

    if has_max_portions and max_portions_requested is not None:
        await _upsert_active_slot_cap_if_applicable(db, product, max_portions_requested)

    await record_audit_log(
        db,
        actor_id=actor.id,
        actor_role=actor.role.value,
        action="PRODUCT_UPDATED",
        target_table="products",
        target_id=product.id,
        payload_json={
            **{k: str(v) if v is not None else None for k, v in updates.items()},
            **({"max_portions": max_portions_requested} if has_max_portions else {}),
        },
    )
    await db.commit()
    await db.refresh(product)
    await invalidate_products_cache()
    await trigger_customer_revalidate(
        ["/", *([f"/san-pham/{product.slug}"] if product.slug else [])],
        tags=["catalog"],
    )
    dto = ProductOut.model_validate(product)
    max_map = await _hydrate_max_portions(db, [product])
    dto.max_portions = max_map.get(product.id)
    return dto
