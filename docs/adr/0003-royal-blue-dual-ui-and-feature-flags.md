# ADR-0003: Hệ thống Thiết kế Royal Blue Dual-UI & Khóa mềm bằng Feature Flags (Phase 1)

- **Ngày:** 2026-12-22
- **Trạng thái:** Accepted

## Bối cảnh
Hệ thống đã xây dựng đầy đủ 17 module Backend và nhiều tính năng mở rộng (Shop Sinh viên, Trợ lý AI, Blog CMS, Giao liền Express, Đánh giá O2O, Bản đồ MapLibre làm trang chủ Admin, Khuyến mãi). Tuy nhiên, khi vận hành thực tế giai đoạn đầu (Phase 1 — Solo Founder), việc mở cùng lúc quá nhiều luồng phụ làm giao diện nặng, tăng chi phí hỗ trợ và kéo dài số thao tác đặt món/xử lý đơn. Bên cạnh đó, phong cách Warm Cream kết hợp 4 ảnh 3D Clay và linh vật SVG tạo cảm giác rối mắt trên màn hình điện thoại và làm nhòe nét khi in tem nhiệt 58mm.

## Quyết định
1. **Khóa mềm (Soft-Lock) bằng Feature Flags trong `site_settings`:** Giữ nguyên 100% bảng DB và các file Alembic migration `0001`–`0008`. Lưu khóa `feature_flags` trong `site_settings` với 7 cờ mặc định `false` (`enable_student_shop`, `enable_ai_assistant`, `enable_blog_cms`, `enable_express_delivery`, `enable_reviews`, `enable_admin_map_home`, `enable_promotions`), cấp endpoint public cache Redis `GET /api/v1/config/flags`, Admin cập nhật `PUT/PATCH /api/v1/ops/feature-flags` kèm SSE `FEATURE_FLAGS_UPDATED`, và chặn API trả `403 FEATURE_DISABLED` khi cờ tắt.
2. **Tái thiết kế Royal Blue Minimalist (`#0A4396`) tách biệt 2 App:** Gỡ bỏ hoàn toàn bảng màu Warm Cream, 4 ảnh 3D Clay, `LhuMascot` (cả trên Storefront lẫn tem nhiệt 58mm) và `@phosphor-icons/react` Duotone; thống nhất icon nét mảnh `lucide-react`.
   - `apps/customer`: Dùng duy nhất `Be Vietnam Pro`, bố cục cột danh mục dọc + lưới 2 cột (mobile) / 4 cột (desktop), nút thêm nhanh `#FFD600`, thanh đợt giao `#EBF3FF`, Bottom Nav 4 tab.
   - `apps/management`: Dùng `Be Vietnam Pro` + `JetBrains Mono` (chỉ cho mã đơn/ngăn/tiền), trang chủ Admin đổi sang **Bảng Điều phối Đơn Live** (sidebar `#0A4396`, 4 KPI, bảng đơn 70% kèm nút `Tiếp quản` 1 chạm, Shipper & Đối soát 95/5 ở cột phải 30%); Mobile Vendor KDS & Shipper 2 bước tương phản cao với nút chính `≥ 48px`.

## Lý do
- Rút ngắn tối đa thao tác mua hàng (chỉ giữ `LHU_RETAIL` + `PARTNER_FOOD` + `STATION_BATCH` + VietQR/COD) và giúp Admin/Quán/Shipper xử lý đơn giờ cao điểm nhanh, rõ, sắc nét khi in tem 58mm.
- Không phải xóa code hay viết lại DB khi mở rộng sang Phase 2: chỉ cần bật từng cờ trong Admin `Cấu hình → Feature Flags` là tính năng hoạt động ngay.

## Hệ quả & Ràng buộc
- **Lợi ích:** Tải trang nhẹ hơn, UI đồng bộ thương hiệu LHU (`#0A4396`), kiểm soát rủi ro vận hành Phase 1 ở cả Backend lẫn Frontend.
- **Ràng buộc:** Mọi test hồi quy cho module đang khóa mềm cần chủ động bật cờ tương ứng trong môi trường test; mọi route/API mới thuộc tính năng mở rộng phải nối qua `require_feature_flag` / `useFeatureFlags()`.
