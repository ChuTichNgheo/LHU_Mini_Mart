"""Pydantic schemas cho Blog SEO & Form liên hệ khớp packages/shared-types/src/blog.ts."""

from __future__ import annotations

import re
import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.blog.models import BlogCategorySlug, BlogPostStatus

_BLOG_SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_VN_PHONE_RE = re.compile(r"^0[35789]\d{8}$")


def _check_safe_http_url(value: str) -> str:
    cleaned = value.strip()
    if not (cleaned.startswith("https://") or cleaned.startswith("http://")):
        raise ValueError("URL ảnh chỉ chấp nhận giao thức http:// hoặc https://")
    return cleaned


class BlogPostCreate(BaseModel):
    slug: str = Field(..., min_length=3, max_length=140)
    title: str = Field(..., min_length=10, max_length=160)
    excerpt: str = Field(..., min_length=20, max_length=320)
    content_markdown: str = Field(..., min_length=100)
    category_slug: BlogCategorySlug
    cover_image_url: str = Field(..., max_length=500)
    cover_image_credit: str = Field(..., min_length=2, max_length=160)
    meta_title: str = Field(..., min_length=10, max_length=70)
    meta_description: str = Field(..., min_length=40, max_length=165)
    tags: list[str] = Field(default_factory=list, max_length=10)
    status: BlogPostStatus = BlogPostStatus.DRAFT
    reading_time_minutes: int = Field(default=3, ge=1, le=60)

    @field_validator("slug")
    @classmethod
    def check_slug(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not _BLOG_SLUG_RE.match(cleaned):
            raise ValueError("Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang")
        return cleaned

    @field_validator("cover_image_url")
    @classmethod
    def check_cover_url(cls, value: str) -> str:
        return _check_safe_http_url(value)


class BlogPostUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=10, max_length=160)
    excerpt: str | None = Field(default=None, min_length=20, max_length=320)
    content_markdown: str | None = Field(default=None, min_length=100)
    category_slug: BlogCategorySlug | None = None
    cover_image_url: str | None = Field(default=None, max_length=500)
    cover_image_credit: str | None = Field(default=None, min_length=2, max_length=160)
    meta_title: str | None = Field(default=None, min_length=10, max_length=70)
    meta_description: str | None = Field(default=None, min_length=40, max_length=165)
    tags: list[str] | None = Field(default=None, max_length=10)
    status: BlogPostStatus | None = None
    reading_time_minutes: int | None = Field(default=None, ge=1, le=60)

    @field_validator("cover_image_url")
    @classmethod
    def check_cover_url(cls, value: str | None) -> str | None:
        return _check_safe_http_url(value) if value is not None else None


class BlogPostSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    slug: str
    title: str
    excerpt: str
    category_slug: BlogCategorySlug
    cover_image_url: str
    cover_image_credit: str
    status: BlogPostStatus
    reading_time_minutes: int
    published_at: datetime | None


class BlogPostDetailOut(BlogPostSummaryOut):
    content_markdown: str
    meta_title: str
    meta_description: str
    tags: list[str]
    related_posts: list[BlogPostSummaryOut] = Field(default_factory=list)
    updated_at: datetime


class ContactMessageCreate(BaseModel):
    sender_name: str = Field(..., min_length=2, max_length=100)
    sender_email: str = Field(..., max_length=254)
    sender_phone: str | None = Field(default=None, max_length=15)
    subject: str = Field(..., min_length=5, max_length=140)
    message: str = Field(..., min_length=10, max_length=2000)
    captcha_token: str = Field(..., min_length=10, max_length=2048)
    website_honeypot: str | None = Field(default=None, max_length=100)

    @field_validator("sender_email")
    @classmethod
    def check_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not _EMAIL_RE.match(cleaned):
            raise ValueError("Email liên hệ không hợp lệ")
        return cleaned

    @field_validator("sender_phone")
    @classmethod
    def check_phone(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        cleaned = value.strip()
        if not _VN_PHONE_RE.match(cleaned):
            raise ValueError("Số điện thoại Việt Nam không hợp lệ")
        return cleaned


class ContactMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    sender_name: str
    sender_email: str
    sender_phone: str | None
    subject: str
    message: str
    is_resolved: bool
    created_at: datetime
