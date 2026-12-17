---
name: backend-api-contracts
description: >-
  Bản đồ điều hướng cho Backend FastAPI (services/api), SQLAlchemy Async, Alembic Migration, Auth/RBAC, Media WebP,
  Redis và quy trình đồng bộ hợp đồng dữ liệu 3 lớp (services/api -> packages/shared-types -> packages/api-client).
  Kích hoạt khi thêm/sửa endpoint API, bảng DB, migration, phân quyền, media upload hoặc kiểu dữ liệu dùng chung.
---

# Miền Backend API, Database & Hợp đồng Full-Stack (`backend-api-contracts`)

## 1. Mở đọc ngay khi đụng miền này (Reading Map)
- **Tài liệu bắt buộc:** `docs/architecture.md`, `docs/database-erd.md`, `docs/modules/README.md`.
- **Lõi Backend:** `services/api/app/core/`, `services/api/app/modules/`, `services/api/alembic/versions/`.
- **Hợp đồng dùng chung:** `packages/shared-types/src/`, `packages/api-client/src/`.

## 2. Quy trình Đồng bộ 3 Lớp Bắt buộc (Contract-First)
Mỗi khi thêm hoặc sửa schema request/response hoặc enum ở Backend:
1. **Lớp 1 (`services/api`):** Cập nhật SQLAlchemy model + tạo file Alembic migration mới trong `services/api/alembic/versions/` (không sửa đè migration đã deploy) + Pydantic v2 schema + Router có RBAC & validation chặt.
2. **Lớp 2 (`packages/shared-types`):** Đồng bộ 100% interface/DTO/Enum TypeScript khớp chính xác với Pydantic schema.
3. **Lớp 3 (`packages/api-client`):** Cập nhật hàm gọi API/SSE và test tương ứng, sau đó nối vào `apps/customer` và/hoặc `apps/management`.

## 3. Bất biến Bảo mật & Kỹ thuật
- Luôn kiểm tra RBAC 4 vai trò (`CUSTOMER/VENDOR/SHIPPER/ADMIN`) và quyền sở hữu tài nguyên (ownership check) ở server-side.
- Media upload đi qua `services/api/app/modules/media/` (Storage Adapter `local`/`r2`, nén WebP bằng `Pillow`, kiểm tra dung lượng & định dạng).
- Tuyệt đối dùng ORM / parameterized queries; mọi secret đọc từ settings/env; ghi `audit_logs` cho các thao tác quản trị nhạy cảm.

## 4. Đồng bộ Hồ sơ & Kiểm chứng
- Đổi bảng/cột DB → cập nhật `docs/database-erd.md`.
- Thêm/xóa module trong `services/api/app/modules/` → cập nhật `docs/modules/README.md`.
- Chạy `ruff check`, `pytest` trong `services/api`, và kiểm tra build/test ở `packages/shared-types` + `packages/api-client`.
