"""Script nạp idempotent 20 bài viết chuẩn SEO (4 chuyên mục x 5 bài) vào PostgreSQL.

Cách chạy (từ thư mục services/api):
    .venv/Scripts/python.exe scripts/seed_seo_blog_20.py
"""

from __future__ import annotations

import asyncio
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

# Bảo đảm import được cả `app.*` lẫn `seo_blog_20_data_part*`
SCRIPT_DIR = Path(__file__).resolve().parent
API_ROOT = SCRIPT_DIR.parent
if str(API_ROOT) not in sys.path:
    sys.path.insert(0, str(API_ROOT))
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import httpx  # noqa: E402
from seo_blog_20_data_part1 import ARTICLES_PART_1  # noqa: E402
from seo_blog_20_data_part2 import ARTICLES_PART_2  # noqa: E402
from sqlalchemy import select  # noqa: E402

import app.modules.auth.models  # noqa: E402, F401
from app.core.config import get_settings  # noqa: E402
from app.core.database import db_manager  # noqa: E402
from app.modules.blog.models import BlogCategorySlug, BlogPost, BlogPostStatus  # noqa: E402
from app.modules.blog.schemas import BlogPostCreate  # noqa: E402

ALL_ARTICLES = [*ARTICLES_PART_1, *ARTICLES_PART_2]


def validate_articles() -> list[tuple[BlogPostCreate, int]]:
    """Kiểm tra chặt toàn bộ 20 bài theo Pydantic schema BlogPostCreate & bộ lọc chống văn AI."""
    assert len(ALL_ARTICLES) == 20, f"Kỳ vọng đúng 20 bài viết, hiện có {len(ALL_ARTICLES)}"

    seen_slugs: set[str] = set()
    category_counts: dict[str, int] = {}
    validated: list[tuple[BlogPostCreate, int]] = []

    banned_ai_phrases = (
        "trong bối cảnh hiện đại",
        "không thể phủ nhận rằng",
        "tóm lại, bài viết trên",
        "**",
    )

    for idx, raw in enumerate(ALL_ARTICLES, start=1):
        days_ago = int(raw["days_ago"])  # type: ignore[arg-type]
        payload = {k: v for k, v in raw.items() if k != "days_ago"}
        payload["status"] = BlogPostStatus.PUBLISHED

        dto = BlogPostCreate(**payload)  # type: ignore[arg-type]

        if dto.slug in seen_slugs:
            raise ValueError(f"Trùng slug ở bài #{idx}: {dto.slug}")
        seen_slugs.add(dto.slug)

        lowered_body = dto.content_markdown.lower()
        for phrase in banned_ai_phrases:
            if phrase in lowered_body:
                raise ValueError(f"Bài #{idx} ({dto.slug}) chứa cụm/ký tự cấm: {phrase!r}")

        category_counts[dto.category_slug.value] = (
            category_counts.get(dto.category_slug.value, 0) + 1
        )
        validated.append((dto, days_ago))

    for cat in BlogCategorySlug:
        count = category_counts.get(cat.value, 0)
        if count != 5:
            raise ValueError(f"Chuyên mục {cat.value} cần đúng 5 bài, hiện có {count}")

    return validated


async def seed_posts() -> None:
    validated = validate_articles()
    cfg = get_settings()
    db_manager.init(cfg)

    now = datetime.now(UTC).replace(hour=4, minute=0, second=0, microsecond=0)
    created = 0
    updated = 0

    try:
        async with db_manager.session_factory() as session:
            for dto, days_ago in validated:
                existing = (
                    await session.execute(select(BlogPost).where(BlogPost.slug == dto.slug))
                ).scalar_one_or_none()

                published_at = now - timedelta(days=days_ago)

                if existing is None:
                    post = BlogPost(
                        slug=dto.slug,
                        title=dto.title,
                        excerpt=dto.excerpt,
                        content_markdown=dto.content_markdown,
                        category_slug=dto.category_slug.value,
                        cover_image_url=dto.cover_image_url,
                        cover_image_credit=dto.cover_image_credit,
                        meta_title=dto.meta_title,
                        meta_description=dto.meta_description,
                        tags=list(dto.tags),
                        status=BlogPostStatus.PUBLISHED.value,
                        reading_time_minutes=dto.reading_time_minutes,
                        published_at=published_at,
                    )
                    session.add(post)
                    created += 1
                else:
                    existing.title = dto.title
                    existing.excerpt = dto.excerpt
                    existing.content_markdown = dto.content_markdown
                    existing.category_slug = dto.category_slug.value
                    existing.cover_image_url = dto.cover_image_url
                    existing.cover_image_credit = dto.cover_image_credit
                    existing.meta_title = dto.meta_title
                    existing.meta_description = dto.meta_description
                    existing.tags = list(dto.tags)
                    existing.status = BlogPostStatus.PUBLISHED.value
                    existing.reading_time_minutes = dto.reading_time_minutes
                    if existing.published_at is None:
                        existing.published_at = published_at
                    updated += 1

            await session.commit()
    finally:
        await db_manager.close()

    print(f"[seed_seo_blog_20] DONE: created={created}, updated={updated}, total=20")

    # Tự động gọi On-Demand Revalidate nếu đã cấu hình URL + Secret
    if cfg.CUSTOMER_REVALIDATE_URL and cfg.REVALIDATE_SECRET:
        try:
            revalidate_paths = [
                "/",
                "/blog",
                "/sitemap.xml",
                *[f"/blog/{dto.slug}" for dto, _ in validated],
            ]
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    cfg.CUSTOMER_REVALIDATE_URL,
                    headers={"x-revalidate-secret": cfg.REVALIDATE_SECRET},
                    json={"paths": revalidate_paths},
                )
                print(f"[seed_seo_blog_20] Revalidate status={resp.status_code}")
        except Exception as exc:  # noqa: BLE001
            print(f"[seed_seo_blog_20] Revalidate skipped: {type(exc).__name__}")


if __name__ == "__main__":
    asyncio.run(seed_posts())
