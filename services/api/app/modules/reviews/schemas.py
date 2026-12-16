"""Pydantic schemas cho module Verified Reviews (AggregateRating SEO)."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.reviews.models import ReviewStatus


class CreateReviewRequest(BaseModel):
    product_id: uuid.UUID
    order_id: uuid.UUID
    rating: int = Field(..., ge=1, le=5)
    comment: str | None = Field(default=None, max_length=600)
    photo_urls: list[str] = Field(default_factory=list, max_length=4)

    @field_validator("photo_urls")
    @classmethod
    def validate_photos(cls, urls: list[str]) -> list[str]:
        cleaned: list[str] = []
        for u in urls:
            val = u.strip()
            if not val:
                continue
            if not (val.startswith("https://") or val.startswith("http://") or val.startswith("/")):
                raise ValueError("URL ảnh đánh giá không hợp lệ")
            cleaned.append(val[:500])
        return cleaned


class ReviewStatusUpdate(BaseModel):
    status: ReviewStatus


class ReviewOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    product_id: uuid.UUID
    order_id: uuid.UUID
    user_id: uuid.UUID
    author_display_name: str
    rating: int
    comment: str | None
    photo_urls: list[str]
    is_verified_purchase: bool
    status: ReviewStatus
    created_at: datetime


class ProductReviewSummaryOut(BaseModel):
    product_id: uuid.UUID
    rating_avg: float
    review_count: int
    breakdown: dict[str, int]
    reviews: list[ReviewOut]
