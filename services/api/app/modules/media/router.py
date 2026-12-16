"""API Router upload ảnh thực chiến (/api/v1/media/upload) — Pillow tự nén WebP + Thumbnail."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Query, Request, UploadFile, status
from pydantic import BaseModel

from app.core.errors import ApiResponse
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.core.storage import MediaFolder, store_optimized_image

router = APIRouter(prefix="/api/v1/media", tags=["Media Storage"])


class UploadedMediaOut(BaseModel):
    url: str
    thumbnail_url: str
    object_key: str
    thumbnail_key: str
    width: int
    height: int
    size_bytes: int
    format: str
    backend: str


@router.post(
    "/upload",
    status_code=status.HTTP_201_CREATED,
    response_model=ApiResponse[UploadedMediaOut],
)
async def upload_media(
    request: Request,
    file: UploadFile = File(...),
    folder: MediaFolder = Query(default="products"),
    actor: CurrentUser = Depends(
        require_roles(UserRole.CUSTOMER, UserRole.VENDOR, UserRole.SHIPPER, UserRole.ADMIN)
    ),
) -> ApiResponse[UploadedMediaOut]:
    # Customer chỉ được upload vào thư mục reviews để bảo vệ thư mục catalog/blog
    effective_folder: MediaFolder = "reviews" if actor.role == UserRole.CUSTOMER else folder
    raw_bytes = await file.read()
    asset = await store_optimized_image(raw_bytes, folder=effective_folder)
    return ApiResponse(
        data=UploadedMediaOut(
            url=asset.url,
            thumbnail_url=asset.thumbnail_url,
            object_key=asset.object_key,
            thumbnail_key=asset.thumbnail_key,
            width=asset.width,
            height=asset.height,
            size_bytes=asset.size_bytes,
            format=asset.format,
            backend=asset.backend,
        ),
        request_id=getattr(request.state, "request_id", None),
    )
