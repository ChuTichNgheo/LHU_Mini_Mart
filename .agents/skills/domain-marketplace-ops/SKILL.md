---
name: domain-marketplace-ops
description: >-
  Bản đồ điều hướng cho miền Quán đối tác, Shop Sinh viên (STUDENT_SHOP), Kiểm duyệt, 9 Cơ sở LHU, Bản đồ MapLibre,
  Phân bổ động, SSE Realtime, Đánh giá O2O, Vendor Portal và Shipper Portal. Kích hoạt khi làm việc với quán, shop SV,
  cơ sở/KTX, bản đồ điều phối, in tem nhiệt, hoặc luồng shipper/vendor.
---

# Miền Marketplace & Vận hành Thực địa (`domain-marketplace-ops`)

## 1. Mở đọc ngay khi đụng miền này (Reading Map)
- **Tài liệu bắt buộc:** `docs/DOMAIN_CONTEXT.md`, `docs/business-rules.md` (mục 2, 3, 5, 8), `docs/ux-ui-spec.md` (mục 3 & 4).
- **Backend API:** `services/api/app/modules/vendors/`, `services/api/app/modules/student_shops/`, `services/api/app/modules/campuses/`, `services/api/app/modules/allocation/`, `services/api/app/modules/ops/`, `services/api/app/modules/reviews/`, `services/api/app/modules/notifications/`, `services/api/app/modules/ai_assistant/`.
- **Frontend liên quan:**
  - Management: `apps/management/src/features/campus-map/`, `apps/management/src/features/vendors/`, `apps/management/src/features/vendor-portal/`, `apps/management/src/features/shipper-portal/`, `apps/management/src/features/moderation/`, `apps/management/src/features/allocation/`, `apps/management/src/features/dashboard/`, `apps/management/src/features/dev-console/`.
  - Customer: `apps/customer/src/features/student-seller/`, `apps/customer/src/features/campus-map/`.

## 2. Bất biến Vận hành & Quyền riêng tư (Cấm phá)
1. **Trạng thái 2 lớp tách biệt:** `campus_status` (`ACTIVE/LOCKED/COMING_SOON`) độc lập hoàn toàn với `vendor_status` (`OPEN/PAUSED/OVERLOADED/CLOSED_BY_SLOT`).
2. **Kiểm duyệt 2 tầng cho Shop Sinh viên:** Mọi `STUDENT_SHOP` phải được Admin duyệt hồ sơ Shop (`approval_status`) **và** duyệt từng sản phẩm (`PENDING_REVIEW → APPROVED`) trước khi hiển thị công khai.
3. **Privacy-by-Design (Luật 91/2025/QH15):** Tuyệt đối không in/hiển thị MSSV, họ tên đầy đủ hay SĐT lên tem nhiệt 4 ô (`Cơ sở · Phòng · Mã đơn · Kiện`) hoặc ảnh chụp giao phòng dự phòng.
4. **AI Menu Guardrail:** Chụp ảnh menu quán chỉ được tạo bản nháp `DRAFT`, chỉ tra `vendor_dish_memory` của chính quán đó, cấm tự mở bán.
5. **UX chuyên biệt theo vai trò:** Vendor Portal tối giản (chữ to, 2 nút lớn ≥ 48px, chuông Web Audio); Shipper Portal thao tác 1 tay ngoài nắng; Admin MapLibre giữ thao tác trực tiếp trên bản đồ.

## 3. Đồng bộ & Kiểm chứng
- Khi có thêm thông tin địa bàn (VD: phòng KTX mới) → quy tắc lưu `docs/DOMAIN_CONTEXT.md`, danh sách phòng nạp DB (`pickup_locations`).
- Chạy `pytest` (`services/api`), `tsc --noEmit`, `vitest` và `vite build` (`apps/management`).
