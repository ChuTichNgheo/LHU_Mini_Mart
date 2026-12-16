# TASKS.md — Bảng Theo dõi Lộ trình Triển khai (Solo Founder Production 2026)

> **CÁCH DÙNG KHI MỞ PHIÊN AI MỚI:**
> Đọc [docs/CONTEXT.md](CONTEXT.md) + [docs/MASTER_PLAN.md](MASTER_PLAN.md) + bảng này để biết chính xác Wave nào đang `IN_PROGRESS` hoặc `TODO`. Mỗi Wave là một lát cắt dọc (Vertical Slice) chạy thật & test xanh độc lập.

---

## Lộ trình Đại Nâng Cấp Thương Mại 2026 (`W1` → `W6`)

| Wave | Tên Milestone | Phụ thuộc | Tiêu chí Hoàn thành (`DoD`) | Trạng thái |
| :---: | :--- | :---: | :--- | :---: |
| **W1** | Nền tảng Backend Thực chiến, DB `0006`, Storage, SSE, Worker & Telegram | — | Migration `0006` sạch; Storage Adapter WebP; SSE Event Bus; Worker nhả suất 10p & SLA 5p; Telegram Bot; VietQR Napas + SSE stream; Verified Reviews + Site Settings + Webhook Logs/Replay; Auth Google mở rộng; đồng bộ `shared-types` & `api-client`; `pytest` + `ruff` + `tsc` xanh 100%. | `DONE` |
| **W1.5** | Nền tảng Backend & DB `0007` cho **Shop Sinh viên LHU (`STUDENT_SHOP`)** | `W1` | Migration `0007` sạch; hỗ trợ nguồn hàng thứ 3 `STUDENT_SHOP` (`HANDMADE`/`HOMEMADE_FOOD`/`RESELL_IMPORT`/`SECONDHAND`); API đăng ký mở Shop SV (bất kỳ tài khoản nào) + Admin duyệt Shop & duyệt từng sản phẩm (`PENDING_REVIEW → APPROVED`); 2 chế độ giao (`STATION_BATCH` 3k & `CAMPUS_MEETUP` 0đ xác nhận 2 chiều); đồng bộ `shared-types` & `api-client`; `pytest` + `ruff` + `tsc` xanh. | `DONE` |
| **W2** | Lột xác Customer Storefront (Cool Blueprint × Warm Cream × 3D Clay) & Micro-UX 2026 | `W1.5` | Design System Cool Blueprint `#EDF3FA` + Warm Cream `#FAF9F5` + Deep Navy `#16213E` + Terracotta `#D85A2A` & 4 màu ngành hàng; 4 ảnh 3D Clay Isometric; xóa sạch `teal`/`Plugin`/`SANDBOX`/`MVP`; Phosphor Duotone + Linh vật SVG 60fps; Editorial Strip Above-the-Fold; Vaul, NumberFlow, Sonner, Embla, cmdk; Quick-Sheet + Chip ghi chú 1 chạm; `next build` & `tsc` xanh. | `DONE` |
| **W3** | Kiến trúc SEO/GEO Thực chiến & Shoppable Content | `W2` | SSR Trang chủ; 4 route `/san-pham/[slug]`, `/danh-muc/[slug]`, `/quan/[slug]` (cả Quán & Shop SV), `/co-so/[code]`; View Transitions + Speculation Rules; Full JSON-LD (`Product/Review/LocalBusiness/FAQ/Breadcrumb`); Dynamic Sitemap + OG Image Zalo + `/llms.txt` + `/api/revalidate`; Shoppable Blog + 4 trang E-E-A-T. | `DONE` |
| **W4** | Thanh toán VietQR Realtime, O2O & **Student Seller Studio** | `W1.5, W3` | Màn hình VietQR Napas (Lưu QR + Copy + Deeplink + đếm ngược 10p) + SSE nổ confetti bật Boarding Pass `B482` răng cưa; Live Order Tracker 5 nấc; Chấm sao + up ảnh thật O2O; Thời tiết Biên Hòa; **Student Seller Studio (`/ban-hang`)** đăng ký Shop, đăng sản phẩm ảnh WebP, xác nhận giao `CAMPUS_MEETUP`. | `DONE` |
| **W5** | Admin Tactical Command Center, Tech Map v2 + **Vendor Portal v2 & Shipper Portal v2** | `W1.5` | **Admin:** Bản đồ `LhuCampusMap` v2 Dark/Light + 5 lớp GeoJSON + Map-as-Control-Plane, SSE live, `Ctrl+K`, Order Inspector & in tem nhiệt 4 ô. **Vendor v2:** Nối API/SSE live, chuông Web Audio, in tem 4 ô có Linh vật + QR, AI Menu upload WebP. **Shipper v2:** Nối API/SSE live báo quán xong, camera quét QR vé `B482`, chụp ảnh dự phòng upload WebP thật; `vite build` xanh. | `DONE` |
| **W6** | Admin CMS SEO Studio, Duyệt Shop SV, Tài chính Recharts & Dev Console | `W3, W5` | CMS kéo-thả WebP; hàng chờ **Duyệt hồ sơ Shop SV & Duyệt từng sản phẩm**; duyệt Review; Blog SEO Studio + SERP Preview + Revalidate; Biểu đồ lãi thực `recharts` + CSV; Dev Console (Telemetry, Webhook/Audit Log + Replay, Feature Flags, Test Telegram, Backup DB 1 chạm); kiểm thử tổng thể Go-Live. | `DONE` |
