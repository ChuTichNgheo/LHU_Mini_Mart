"""Nghiệp vụ Blog SEO (chuyên mục, tìm kiếm, bài liên quan) & Form liên hệ chống spam."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import record_audit_log
from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.core.rbac import CurrentUser
from app.modules.blog.models import BlogCategorySlug, BlogPost, BlogPostStatus, ContactMessage
from app.modules.blog.schemas import (
    BlogPostCreate,
    BlogPostDetailOut,
    BlogPostSummaryOut,
    BlogPostUpdate,
    ContactMessageCreate,
    ContactMessageOut,
)


async def list_posts(
    db: AsyncSession,
    *,
    category_slug: BlogCategorySlug | None = None,
    q: str | None = None,
    include_drafts: bool = False,
) -> list[BlogPostSummaryOut]:
    stmt = select(BlogPost).order_by(BlogPost.published_at.desc(), BlogPost.created_at.desc())
    if not include_drafts:
        stmt = stmt.where(BlogPost.status == BlogPostStatus.PUBLISHED.value)
    if category_slug is not None:
        stmt = stmt.where(BlogPost.category_slug == category_slug.value)
    if q and q.strip():
        kw = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                BlogPost.title.ilike(kw),
                BlogPost.excerpt.ilike(kw),
                BlogPost.content_markdown.ilike(kw),
            )
        )
    rows = (await db.execute(stmt)).scalars().all()
    return [BlogPostSummaryOut.model_validate(r) for r in rows]


async def get_post_by_slug(
    db: AsyncSession, slug: str, *, allow_unpublished: bool = False
) -> BlogPostDetailOut:
    post = (
        await db.execute(select(BlogPost).where(BlogPost.slug == slug.strip().lower()))
    ).scalar_one_or_none()
    if post is None or (not allow_unpublished and post.status != BlogPostStatus.PUBLISHED.value):
        raise NotFoundError(message="Không tìm thấy bài viết", code="BLOG_POST_NOT_FOUND")

    related_rows = list(
        (
            await db.execute(
                select(BlogPost)
                .where(
                    BlogPost.category_slug == post.category_slug,
                    BlogPost.id != post.id,
                    BlogPost.status == BlogPostStatus.PUBLISHED.value,
                )
                .order_by(BlogPost.published_at.desc())
                .limit(4)
            )
        )
        .scalars()
        .all()
    )
    if len(related_rows) < 3:
        picked_ids = [post.id, *(r.id for r in related_rows)]
        needed = 4 - len(related_rows)
        extra_rows = (
            (
                await db.execute(
                    select(BlogPost)
                    .where(
                        BlogPost.id.notin_(picked_ids),
                        BlogPost.status == BlogPostStatus.PUBLISHED.value,
                    )
                    .order_by(BlogPost.published_at.desc())
                    .limit(needed)
                )
            )
            .scalars()
            .all()
        )
        related_rows.extend(extra_rows)

    return BlogPostDetailOut(
        id=post.id,
        slug=post.slug,
        title=post.title,
        excerpt=post.excerpt,
        category_slug=BlogCategorySlug(post.category_slug),
        cover_image_url=post.cover_image_url,
        cover_image_credit=post.cover_image_credit,
        status=BlogPostStatus(post.status),
        reading_time_minutes=post.reading_time_minutes,
        published_at=post.published_at,
        content_markdown=post.content_markdown,
        meta_title=post.meta_title,
        meta_description=post.meta_description,
        tags=list(post.tags or []),
        related_posts=[BlogPostSummaryOut.model_validate(r) for r in related_rows],
        updated_at=post.updated_at,
    )


async def create_post(
    db: AsyncSession, payload: BlogPostCreate, admin: CurrentUser
) -> BlogPostDetailOut:
    dup = (
        await db.execute(select(BlogPost).where(BlogPost.slug == payload.slug))
    ).scalar_one_or_none()
    if dup is not None:
        raise ConflictError(
            message=f"Slug bài viết '{payload.slug}' đã tồn tại",
            code="BLOG_SLUG_EXISTS",
        )

    published_at = datetime.now(UTC) if payload.status == BlogPostStatus.PUBLISHED else None
    post = BlogPost(
        slug=payload.slug,
        title=payload.title.strip(),
        excerpt=payload.excerpt.strip(),
        content_markdown=payload.content_markdown.strip(),
        category_slug=payload.category_slug.value,
        cover_image_url=payload.cover_image_url,
        cover_image_credit=payload.cover_image_credit.strip(),
        meta_title=payload.meta_title.strip(),
        meta_description=payload.meta_description.strip(),
        tags=[t.strip() for t in payload.tags if t.strip()],
        status=payload.status.value,
        reading_time_minutes=payload.reading_time_minutes,
        published_at=published_at,
        author_id=admin.id,
    )
    db.add(post)
    await db.flush()
    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="BLOG_POST_CREATED",
        target_table="blog_posts",
        target_id=post.id,
        payload_json={"slug": post.slug, "status": post.status},
    )
    await db.commit()
    await db.refresh(post)
    return await get_post_by_slug(db, post.slug, allow_unpublished=True)


async def update_post(
    db: AsyncSession, post_id: uuid.UUID, payload: BlogPostUpdate, admin: CurrentUser
) -> BlogPostDetailOut:
    post = await db.get(BlogPost, post_id)
    if post is None:
        raise NotFoundError(message="Không tìm thấy bài viết", code="BLOG_POST_NOT_FOUND")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "category_slug" and isinstance(value, BlogCategorySlug):
            setattr(post, field, value.value)
        elif field == "status" and isinstance(value, BlogPostStatus):
            setattr(post, field, value.value)
            if value == BlogPostStatus.PUBLISHED and post.published_at is None:
                post.published_at = datetime.now(UTC)
        else:
            setattr(post, field, value)

    await record_audit_log(
        db,
        actor_id=admin.id,
        actor_role=admin.role.value,
        action="BLOG_POST_UPDATED",
        target_table="blog_posts",
        target_id=post.id,
        payload_json={"status": post.status},
    )
    await db.commit()
    await db.refresh(post)
    return await get_post_by_slug(db, post.slug, allow_unpublished=True)


async def submit_contact_message(
    db: AsyncSession, payload: ContactMessageCreate, client_ip: str
) -> ContactMessageOut:
    """Tiếp nhận form liên hệ có kiểm tra honeypot + captcha_token chống spam."""
    if payload.website_honeypot:
        raise BadRequestError(
            message="Phát hiện thao tác gửi tự động không hợp lệ",
            code="SPAM_DETECTED",
        )

    msg = ContactMessage(
        sender_name=payload.sender_name.strip(),
        sender_email=payload.sender_email,
        sender_phone=payload.sender_phone,
        subject=payload.subject.strip(),
        message=payload.message.strip(),
        client_ip=client_ip,
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)
    return ContactMessageOut.model_validate(msg)


async def list_contact_messages(db: AsyncSession) -> list[ContactMessageOut]:
    rows = (
        (await db.execute(select(ContactMessage).order_by(ContactMessage.created_at.desc())))
        .scalars()
        .all()
    )
    return [ContactMessageOut.model_validate(r) for r in rows]
