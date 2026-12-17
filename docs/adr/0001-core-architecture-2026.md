# ADR-0001: Kiến trúc Nền tảng Thương mại Production 2026 (Solo Founder)

- **Ngày:** 2026-12-09
- **Trạng thái:** Accepted

## Bối cảnh
LHU Mini Mart vận hành thương mại điện tử bán hàng thật cho cộng đồng Đại học Lạc Hồng (9 cơ sở) theo mô hình **Solo Founder** (1 chủ sàn điều hành toàn bộ kỹ thuật và vận hành với sự hỗ trợ của AI). Hệ thống cần tải cực nhanh trên điện thoại sinh viên, SEO/GEO tốt, thao tác siêu đơn giản cho cô chú chủ quán, nhưng vẫn đủ chiều sâu điều phối cho chủ sàn.

## Quyết định

1. **Monorepo 2 Frontend + 1 Backend Modular Monolith + 3 Shared Packages:**
   - `apps/customer` (Next.js App Router PWA): Storefront SSR/SEO/GEO riêng biệt, không gánh JS nặng của Admin/MapLibre/Recharts.
   - `apps/management` (React + Vite): 3 vai trò chuyên biệt (`ADMIN` Command Center + `VENDOR` tối giản + `SHIPPER` 1 tay ngoài nắng).
   - `services/api` (FastAPI + SQLAlchemy Async + PostgreSQL + Redis + Alembic + FastMCP).
   - `packages/lhu-delivery-engine`, `packages/shared-types`, `packages/api-client`: chia sẻ luật ship/giỏ xe/ngăn A–F và hợp đồng kiểu dữ liệu.
2. **3 Nguồn hàng trên cùng 1 giỏ hàng:**
   - `LHU_RETAIL` (Kho tự nhập quản lý SKU, biên lợi nhuận chính).
   - `PARTNER_FOOD` (Quán đối tác quanh LHU, 0% đội giá, 5% hoa hồng, lưu snapshot hoa hồng theo từng đơn).
   - `STUDENT_SHOP` (Shop Sinh viên LHU — bất kỳ tài khoản nào cũng đăng ký mở Shop được; Admin duyệt hồ sơ Shop + duyệt từng sản phẩm `PENDING_REVIEW → APPROVED`; hỗ trợ cả Trạm Ngăn A–F `3k` và tự giao sân trường `CAMPUS_MEETUP` `0đ` xác nhận 2 chiều; hoa hồng `0–3%`).
3. **Bất biến Nghiệp vụ, Thanh toán & Quyền riêng tư:**
   - Tách 2 lớp trạng thái độc lập: `campus_status` vs `vendor_status`.
   - Snapshot cấu hình phân bổ (`allocation_snapshots`) và `commission_rate_snapshot` để thay đổi cấu hình mới không làm lệch đơn đang chạy/đã chốt.
   - VietQR động chuẩn Napas + SePay Webhook (idempotent) + Worker tự nhả suất sau 10 phút + SSE realtime nổ xác nhận.
   - Privacy-by-Design (Luật 91/2025/QH15): tuyệt đối ẩn MSSV, họ tên đầy đủ, SĐT trên tem nhiệt 4 ô và ảnh giao dự phòng.
4. **Hạ tầng tiết kiệm & dễ mở rộng:**
   - Media Storage Adapter (`LOCAL` Docker volume mặc định, chuyển sang Cloudflare R2 qua `.env`), `Pillow` tự nén WebP + thumbnail `420w`.
   - Bản đồ Admin dùng **MapLibre GL JS** (mã nguồn mở 0đ); cảnh báo chủ sàn qua **Telegram Ops Bot** riêng.
   - Bản sắc giao diện: **Cool Blueprint `#EDF3FA` × Warm Cream `#FAF9F5` × Deep Navy `#16213E` × Terracotta `#D85A2A`** + 4 màu ngành hàng + 4 ảnh 3D Clay Isometric + `LhuMascot` SVG 60fps.

## Lý do
- Modular Monolith tránh chi phí vận hành và độ phức tạp phân tán của microservices khi chỉ có 1 người quản trị.
- Tách `customer` và `management` giữ Core Web Vitals xanh cho SEO/điện thoại sinh viên.
- Dùng mã nguồn mở (PostgreSQL, Redis, MapLibre, Caddy Auto-HTTPS) giữ chi phí server cố định cực thấp.

## Hệ quả & Ràng buộc
- Mọi thay đổi API/DB phải đi theo luồng đồng bộ: `services/api` → `packages/shared-types` → `packages/api-client` → Frontend.
- Không đưa thuật ngữ nội bộ/thử nghiệm (`Plugin A/C`, `MVP`, `SANDBOX`, `Thanh toán thử`) lên giao diện khách hàng.
