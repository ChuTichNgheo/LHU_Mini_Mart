"""Media Storage Adapter: Local Docker volume (dev/VPS) + Cloudflare R2 (prod), tự nén WebP."""

from __future__ import annotations

import asyncio
import io
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import Settings, get_settings
from app.core.errors import BadRequestError

MediaFolder = Literal["products", "vendors", "blog", "reviews", "fallback"]
_ALLOWED_FOLDERS: set[str] = {"products", "vendors", "blog", "reviews", "fallback"}
_ALLOWED_IMAGE_FORMATS: set[str] = {"JPEG", "PNG", "WEBP"}
_MAX_MAIN_WIDTH = 1280
_MAX_THUMB_WIDTH = 420


@dataclass(frozen=True, slots=True)
class StoredMediaAsset:
    url: str
    thumbnail_url: str
    object_key: str
    thumbnail_key: str
    width: int
    height: int
    size_bytes: int
    format: str
    backend: str


def _resolve_local_root(settings: Settings) -> Path:
    base = Path(settings.MEDIA_LOCAL_DIR)
    if not base.is_absolute():
        api_root = Path(__file__).resolve().parents[2]
        base = api_root / base
    base.mkdir(parents=True, exist_ok=True)
    return base


def _encode_webp(image: Image.Image, *, max_width: int, quality: int) -> tuple[bytes, int, int]:
    working = ImageOps.exif_transpose(image)
    if working.mode not in ("RGB", "RGBA"):
        working = working.convert("RGB")
    if working.width > max_width:
        ratio = max_width / float(working.width)
        new_height = max(1, int(working.height * ratio))
        working = working.resize((max_width, new_height), Image.Resampling.LANCZOS)

    buf = io.BytesIO()
    working.save(buf, format="WEBP", quality=quality, method=4)
    return buf.getvalue(), working.width, working.height


async def _upload_to_r2(
    *,
    object_key: str,
    data: bytes,
    content_type: str,
    settings: Settings,
) -> str:
    """Đẩy file lên Cloudflare R2 (S3-compatible) khi bật MEDIA_STORAGE_BACKEND=r2."""
    if not (
        settings.R2_ACCOUNT_ID
        and settings.R2_BUCKET_NAME
        and settings.R2_ACCESS_KEY_ID
        and settings.R2_SECRET_ACCESS_KEY
        and settings.R2_PUBLIC_URL
    ):
        raise BadRequestError(
            message="Cloudflare R2 chưa cấu hình đủ biến môi trường R2_*",
            code="R2_NOT_CONFIGURED",
        )

    try:
        import boto3  # type: ignore[import-not-found]
    except ImportError as exc:
        raise BadRequestError(
            message="Cần cài gói boto3 để sử dụng MEDIA_STORAGE_BACKEND=r2",
            code="R2_DEPENDENCY_MISSING",
        ) from exc

    endpoint_url = f"https://{settings.R2_ACCOUNT_ID}.r2.cloudflarestorage.com"

    def _put() -> None:
        client = boto3.client(
            "s3",
            endpoint_url=endpoint_url,
            aws_access_key_id=settings.R2_ACCESS_KEY_ID,
            aws_secret_access_key=settings.R2_SECRET_ACCESS_KEY,
            region_name="auto",
        )
        client.put_object(
            Bucket=settings.R2_BUCKET_NAME,
            Key=object_key,
            Body=data,
            ContentType=content_type,
            CacheControl="public, max-age=31536000, immutable",
        )

    await asyncio.to_thread(_put)
    base_url = settings.R2_PUBLIC_URL.rstrip("/")
    return f"{base_url}/{object_key}"


async def store_optimized_image(
    raw_bytes: bytes,
    *,
    folder: str = "products",
    settings: Settings | None = None,
) -> StoredMediaAsset:
    """Kiểm tra ảnh, tự xoay EXIF, nén WebP + thumbnail và lưu qua Storage Adapter."""
    cfg = settings or get_settings()
    if folder not in _ALLOWED_FOLDERS:
        raise BadRequestError(
            message=f"Thư mục lưu ảnh '{folder}' không hợp lệ",
            code="INVALID_MEDIA_FOLDER",
        )

    max_bytes = cfg.MEDIA_MAX_UPLOAD_MB * 1024 * 1024
    if not raw_bytes:
        raise BadRequestError(message="File ảnh trống", code="EMPTY_MEDIA_FILE")
    if len(raw_bytes) > max_bytes:
        raise BadRequestError(
            message=f"Kích thước ảnh vượt quá giới hạn {cfg.MEDIA_MAX_UPLOAD_MB}MB",
            code="MEDIA_TOO_LARGE",
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            detected_format = (img.format or "").upper()
            if detected_format not in _ALLOWED_IMAGE_FORMATS:
                raise BadRequestError(
                    message="Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WebP",
                    code="UNSUPPORTED_IMAGE_FORMAT",
                )
            img.load()
            main_bytes, width, height = _encode_webp(img, max_width=_MAX_MAIN_WIDTH, quality=82)
            thumb_bytes, _, _ = _encode_webp(img, max_width=_MAX_THUMB_WIDTH, quality=76)
    except BadRequestError:
        raise
    except (UnidentifiedImageError, OSError) as exc:
        raise BadRequestError(
            message="File tải lên không phải ảnh hợp lệ (chỉ hỗ trợ JPG, PNG, WebP)",
            code="INVALID_IMAGE_FILE",
        ) from exc

    file_id = uuid.uuid4().hex
    object_key = f"{folder}/{file_id}.webp"
    thumb_key = f"{folder}/{file_id}_thumb.webp"

    if cfg.MEDIA_STORAGE_BACKEND == "r2":
        url = await _upload_to_r2(
            object_key=object_key, data=main_bytes, content_type="image/webp", settings=cfg
        )
        thumb_url = await _upload_to_r2(
            object_key=thumb_key, data=thumb_bytes, content_type="image/webp", settings=cfg
        )
        backend = "r2"
    else:
        root = _resolve_local_root(cfg)
        main_path = root / object_key
        thumb_path = root / thumb_key
        main_path.parent.mkdir(parents=True, exist_ok=True)
        main_path.write_bytes(main_bytes)
        thumb_path.write_bytes(thumb_bytes)
        base_url = cfg.MEDIA_PUBLIC_BASE_URL.strip().rstrip("/") or "/media"
        url = f"{base_url}/{object_key}"
        thumb_url = f"{base_url}/{thumb_key}"
        backend = "local"

    return StoredMediaAsset(
        url=url,
        thumbnail_url=thumb_url,
        object_key=object_key,
        thumbnail_key=thumb_key,
        width=width,
        height=height,
        size_bytes=len(main_bytes),
        format="webp",
        backend=backend,
    )
