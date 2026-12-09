"""ORM Models cho Blog 20 bài chuẩn SEO & Form liên hệ chống spam."""

from __future__ import annotations

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, TimestampMixin, UUIDPrimaryKeyMixin


class BlogCategorySlug(StrEnum):
    """4 chuyên mục chuẩn SEO (4 x 5 bài = 20 bài viết thực tế gắn ĐH Lạc Hồng)."""

    AN_GI_QUANH_LHU = "an-gi-quanh-lhu"
    GOC_HOC_TAP_MUA_THI = "goc-hoc-tap-mua-thi"
    DO_AN_VAT_NUOC_UONG = "do-an-vat-nuoc-uong"
    CAM_NANG_LHU_MINI_MART = "cam-nang-lhu-mini-mart"


class BlogPostStatus(StrEnum):
    DRAFT = "DRAFT"
    PUBLISHED = "PUBLISHED"
    ARCHIVED = "ARCHIVED"


class BlogPost(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng blog_posts — Bài viết SEO có chuyên mục, tags, nguồn ảnh & bài liên quan."""

    __tablename__ = "blog_posts"

    slug: Mapped[str] = mapped_column(String(140), unique=True, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    excerpt: Mapped[str] = mapped_column(String(320), nullable=False)
    content_markdown: Mapped[str] = mapped_column(Text, nullable=False)
    category_slug: Mapped[str] = mapped_column(String(48), index=True, nullable=False)
    cover_image_url: Mapped[str] = mapped_column(String(500), nullable=False)
    cover_image_credit: Mapped[str] = mapped_column(String(160), nullable=False)
    meta_title: Mapped[str] = mapped_column(String(70), nullable=False)
    meta_description: Mapped[str] = mapped_column(String(165), nullable=False)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    status: Mapped[str] = mapped_column(
        String(16), default=BlogPostStatus.DRAFT.value, index=True, nullable=False
    )
    reading_time_minutes: Mapped[int] = mapped_column(Integer, default=3, nullable=False)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    author_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )


class ContactMessage(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Bảng contact_messages — Tin nhắn liên hệ từ khách hàng/quán đối tác."""

    __tablename__ = "contact_messages"

    sender_name: Mapped[str] = mapped_column(String(100), nullable=False)
    sender_email: Mapped[str] = mapped_column(String(254), nullable=False)
    sender_phone: Mapped[str | None] = mapped_column(String(15), nullable=True)
    subject: Mapped[str] = mapped_column(String(140), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    client_ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_resolved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
