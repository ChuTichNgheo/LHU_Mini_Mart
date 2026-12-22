"""Nghiệp vụ Catalog: 4 ngành hàng cốt lõi + sản phẩm đa nguồn (Kho LHU vs Quán đối tác)."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.errors import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.core.rbac import CurrentUser, UserRole
from app.core.slug import slugify_vi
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
)
from app.modules.vendors.models import Vendor, VendorCampus, VendorType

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
    return CategoryOut.model_validate(cat)


async def seed_core_categories(db: AsyncSession, admin: CurrentUser) -> SeedCategoriesResult:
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
    stmt = select(Product).order_by(Product.base_price, Product.name)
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
    return [ProductOut.model_validate(r) for r in rows]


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
    if product is None:
        raise NotFoundError(message="Không tìm thấy sản phẩm", code="PRODUCT_NOT_FOUND")
    return ProductOut.model_validate(product)


async def get_product_by_slug(db: AsyncSession, slug: str) -> ProductDetailOut:
    cleaned = slug.strip().lower()
    product = (
        await db.execute(select(Product).where(Product.slug == cleaned))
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
        image_url=payload.image_url,
        gallery_urls=payload.gallery_urls,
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
    return ProductOut.model_validate(product)


async def update_product(
    db: AsyncSession, product_id: uuid.UUID, payload: ProductUpdate, actor: CurrentUser
) -> ProductOut:
    product = await db.get(Product, product_id)
    if product is None:
        raise NotFoundError(message="Không tìm thấy sản phẩm", code="PRODUCT_NOT_FOUND")
    vendor = await db.get(Vendor, product.vendor_id)
    assert vendor is not None
    _check_product_owner_or_admin(vendor, actor)

    updates = payload.model_dump(exclude_unset=True)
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
    return ProductOut.model_validate(product)
