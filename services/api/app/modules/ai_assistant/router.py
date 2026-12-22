"""API Router cho AI Assistant, Quản trị hạn mức AI động & FastMCP Guardrail (/api/v1/ai)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.errors import ApiResponse
from app.core.feature_flags import require_feature_flag
from app.core.rate_limit import get_client_ip, rate_limit_dependency
from app.core.rbac import CurrentUser, UserRole, require_roles
from app.core.security import decode_access_token
from app.modules.ai_assistant import service
from app.modules.ai_assistant.mcp_tools import MCP_TOOL_DESCRIPTORS
from app.modules.ai_assistant.schemas import (
    AiChatRequest,
    AiChatResponse,
    AiConnectionTestOut,
    AiMenuDraftItemOut,
    AiQuotaConfigOut,
    McpToolDescriptor,
    UpdateAiQuotaConfigRequest,
    UpsertDishMemoryRequest,
    VendorDishMemoryOut,
    VendorMenuDraftRequest,
)

router = APIRouter(prefix="/api/v1/ai", tags=["AI Assistant & FastMCP"])

# Guardrail Lớp 4 cho luồng chụp menu quán đối tác
_vendor_ai_rate_limit = rate_limit_dependency(limit=20, window_seconds=60, scope="ai_vendor")
_require_ai_assistant = require_feature_flag("enable_ai_assistant")


def _resolve_ai_client_key(request: Request) -> str:
    """Ưu tiên định danh theo tài khoản đã đăng nhập (tránh đụng IP Wi-Fi chung của trường)."""
    cfg = get_settings()
    auth_header = request.headers.get("Authorization", "")
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
        if token:
            try:
                payload = decode_access_token(token, cfg)
                sub = str(payload.get("sub") or "").strip()
                if sub:
                    return f"user:{sub}"
            except Exception:
                pass
    ip = get_client_ip(request, cfg.TRUST_PROXY_HEADERS)
    return f"ip:{ip}"


@router.get(
    "/mcp/tools",
    response_model=ApiResponse[list[McpToolDescriptor]],
    dependencies=[Depends(_require_ai_assistant)],
)
async def list_mcp_tools(request: Request) -> ApiResponse[list[McpToolDescriptor]]:
    return ApiResponse(
        data=MCP_TOOL_DESCRIPTORS,
        request_id=getattr(request.state, "request_id", None),
    )


@router.post(
    "/chat",
    response_model=ApiResponse[AiChatResponse],
    dependencies=[Depends(_require_ai_assistant)],
)
async def ai_chat(
    request: Request,
    payload: AiChatRequest,
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[AiChatResponse]:
    client_key = _resolve_ai_client_key(request)
    data = await service.handle_customer_chat(db, payload, client_key=client_key)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.get("/admin/config", response_model=ApiResponse[AiQuotaConfigOut])
async def get_ai_admin_config(
    request: Request,
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[AiQuotaConfigOut]:
    data = await service.get_admin_ai_config(db)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.put("/admin/config", response_model=ApiResponse[AiQuotaConfigOut])
async def update_ai_admin_config(
    request: Request,
    payload: UpdateAiQuotaConfigRequest,
    admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[AiQuotaConfigOut]:
    data = await service.update_admin_ai_config(db, payload, admin)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post("/admin/test", response_model=ApiResponse[AiConnectionTestOut])
async def test_ai_admin_connection(
    request: Request,
    _admin: CurrentUser = Depends(require_roles(UserRole.ADMIN)),
) -> ApiResponse[AiConnectionTestOut]:
    data = await service.run_admin_ai_connection_test()
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/vendor-menu-draft",
    response_model=ApiResponse[list[AiMenuDraftItemOut]],
    dependencies=[Depends(_require_ai_assistant), Depends(_vendor_ai_rate_limit)],
)
async def generate_menu_draft(
    request: Request,
    payload: VendorMenuDraftRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[AiMenuDraftItemOut]]:
    data = await service.generate_vendor_menu_draft(db, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.post(
    "/vendor-menu-draft/vision",
    response_model=ApiResponse[list[AiMenuDraftItemOut]],
    dependencies=[Depends(_require_ai_assistant), Depends(_vendor_ai_rate_limit)],
)
async def generate_menu_draft_from_image(
    request: Request,
    vendor_id: uuid.UUID = Form(...),
    image_url: str = Form(...),
    file: UploadFile | None = File(default=None),
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[list[AiMenuDraftItemOut]]:
    max_bytes = get_settings().MEDIA_MAX_UPLOAD_MB * 1024 * 1024
    raw_bytes: bytes | None = None
    mime_type = "image/jpeg"
    if file is not None:
        raw_bytes = await file.read(max_bytes + 1)
        if len(raw_bytes) > max_bytes:
            raw_bytes = None
        mime_type = file.content_type or "image/jpeg"

    data = await service.generate_vendor_menu_draft_from_image(
        db,
        vendor_id=vendor_id,
        image_url=image_url,
        image_bytes=raw_bytes,
        mime_type=mime_type,
        actor=actor,
    )
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))


@router.put(
    "/vendors/{vendor_id}/dish-memory",
    response_model=ApiResponse[VendorDishMemoryOut],
    dependencies=[Depends(_require_ai_assistant)],
)
async def save_dish_memory(
    request: Request,
    vendor_id: uuid.UUID,
    payload: UpsertDishMemoryRequest,
    actor: CurrentUser = Depends(require_roles(UserRole.VENDOR, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> ApiResponse[VendorDishMemoryOut]:
    data = await service.upsert_vendor_dish_memory(db, vendor_id, payload, actor)
    return ApiResponse(data=data, request_id=getattr(request.state, "request_id", None))
