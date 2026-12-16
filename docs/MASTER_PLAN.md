# MASTER_PLAN.md — Kế hoạch Đại Nâng Cấp Thương Mại 2026 (LHU Mini Mart — Solo Founder)

> **Single Source of Truth cho lộ trình nâng cấp:** Tài liệu này lưu toàn bộ quyết định kiến trúc đã khóa qua các vòng `/grill-me` để bất kỳ phiên AI mới nào cũng có thể đọc và tiếp tục chính xác mà không mất ngữ cảnh.

---

## 1. Chiến lược Nâng cấp: "Giữ Xương Sống Backend — Đập xây mới Giao diện"

- **Giữ & mở rộng:** Lõi FastAPI Modular Monolith (`services/api`), `packages/lhu-delivery-engine`, `packages/shared-types`, `packages/api-client`, hạ tầng Docker/Caddy/Backup.
- **Đập đi xây mới sạch sẽ:**
  1. `apps/customer`: Storefront **Cool Blueprint × Warm Cream × 3D Clay** + SSR SEO/GEO + Linh vật SVG 60fps + khu vực **Góc Sinh Viên LHU (`STUDENT_SHOP`)** & **Seller Studio** gọn cho sinh viên đăng bán.
  2. `apps/management`: **Admin Full Tactical Command Center + Bản đồ công nghệ MapLibre GL JS đa lớp** + **Vendor Portal v2** (SSE, chuông Web Audio, in tem nhiệt 4 ô có Linh vật & QR) + **Shipper Portal v2** (SSE, quét QR vé `B482` bằng camera, chụp ảnh giao dự phòng upload WebP thật).

---

## 2. Các Quyết định Kiến trúc Đã Khóa (Locked Decisions)

| Hạng mục | Chuẩn đã chốt |
| :--- | :--- |
| **3 Nguồn hàng thật** | **(1) `LHU_RETAIL`** (Kho SKU LHU) · **(2) `PARTNER_FOOD`** (Quán đối tác 0% đội giá, 5% hoa hồng) · **(3) `STUDENT_SHOP`** (Shop Sinh viên LHU bán đồ tự làm/handmade/đồ ăn nhà làm/đồ nhập). |
| **Luật Shop Sinh viên** | **Bất kỳ tài khoản nào cũng đăng ký mở Shop được** → **Admin duyệt hồ sơ Shop + duyệt từng sản phẩm (`PENDING_REVIEW → APPROVED`)** trước khi lên kệ. Hỗ trợ cả **Gửi Trạm Ngăn A–F (`3k` ship)** lẫn **Tự giao sân trường (`0đ` ship, xác nhận 2 chiều `SELLER_HANDED_OVER` + `BUYER_CONFIRMED`)**; sàn giữ tiền VietQR tới khi hoàn tất, hoa hồng cấu hình được (mặc định `0–3%`). |
| **Lưu trữ Media** | **Storage Adapter** (`LOCAL` Docker volume mặc định + chuyển **Cloudflare R2** qua `.env`), `Pillow` tự nén **WebP** + thumbnail `420w`. |
| **Cảnh báo chủ sàn** | **Telegram Ops Bot riêng** bắn đơn mới, đơn đăng ký Shop SV, quán trễ >5p, lỗi Webhook SePay & tổng kết đợt. |
| **Thanh toán VietQR** | **VietQR động chuẩn Napas** (Lưu ảnh QR + Copy + Deeplink) + **Worker tự nhả suất sau 10 phút** + **SSE realtime** tự nổ `canvas-confetti` bật Boarding Pass `B482`. |
| **Đăng nhập & Chốt đơn** | Duyệt & thêm giỏ tự do; chốt đơn qua **Google 1 chạm** (`@lhu.edu.vn` tự `VERIFIED`, Gmail thường mua bình thường + bổ sung SĐT/Cơ sở nhanh). |
| **Phạm vi DB & SEO** | **SEO sâu** (`slug` sản phẩm/quán, gallery, SEO meta, Shoppable Blog `[[product:slug]]`) + **Verified Reviews có ảnh** (sao vàng `AggregateRating`) + **Chip ghi chú 1 chạm** + **Site Settings / Feature Flags / Webhook Logs**. |
| **Customer UI & Admin Light** | **Cool Blueprint `#EDF3FA` (lưới kỹ thuật mờ) × Warm Cream Cards `#FAF9F5` × Deep Navy `#16213E` × Terracotta `#D85A2A`** (4 màu ngành hàng: Hổ phách `#D98A1F`, Xanh ngọc sâu `#1F7A72`, Cam đất `#D85A2A`, San hô `#E4785B`); `@phosphor-icons/react` (Duotone/Fill) + **4 ảnh 3D Clay Isometric** (`/images/clay/*.jpg`); `Plus Jakarta Sans` + `Be Vietnam Pro` + `JetBrains Mono`; **Linh vật sinh viên LHU SVG 60fps**; `vaul`, `@number-flow/react`, `sonner`, `embla-carousel-react`, `cmdk`, View Transitions API & Speculation Rules. |
| **Management (3 Vai trò v2)** | **Admin:** Full Tactical Command Center + Bản đồ `LhuCampusMap` v2 (Dark/Light, Heatmap, tuyến gom, radar SLA, thao tác trực tiếp) + `Ctrl+K` + Order Inspector + CMS SEO + Duyệt Shop/Sản phẩm SV + Recharts + Dev Console. **Vendor v2:** Siêu tối giản cho cô chú, SSE + chuông Web Audio + in tem nhiệt 4 ô + upload menu AI WebP. **Shipper v2:** 1 tay ngoài nắng, SSE báo quán xong, camera quét QR vé `B482`, chụp ảnh giao dự phòng upload WebP thật. |

---

## 3. Lộ trình Triển khai Dọc (Vertical Slices: W1 → W1.5 → W2 → W6)

- **Wave 1 (`W1` — `DONE`):** Migration `0006` (slug/gallery/SEO/quick_notes, `product_reviews`, `site_settings`, `webhook_logs`, `payment_expires_at`), Storage Adapter WebP, SSE Event Bus, Worker nhả suất 10p & SLA 5p, Telegram Ops Bot, VietQR Napas + SSE stream, Verified Reviews, Dev Console Ops APIs, đồng bộ `shared-types` & `api-client`.
- **Wave 1.5 (`W1.5` — `IN_PROGRESS`):** Nền tảng Backend & DB `0007` cho **Shop Sinh viên LHU (`STUDENT_SHOP`)**: Migration `0007` (`vendors.approval_status/student_faculty/student_card_photo_url/supported_fulfillment`, `products.moderation_status/origin_type/stock_qty_simple`, `vendor_orders.fulfillment_mode/seller_handed_over_at/buyer_confirmed_at`), API đăng ký mở Shop, Admin duyệt Shop & duyệt từng sản phẩm, luồng `CAMPUS_MEETUP` 0đ ship xác nhận 2 chiều, đồng bộ `shared-types` & `api-client`.
- **Wave 2 + 2.1 (`W2`):** Lột xác Customer Storefront theo hệ **Cool Blueprint `#EDF3FA` × Warm Cream `#FAF9F5` × Deep Navy `#16213E` × Terracotta `#D85A2A`** & Micro-UX 2026 (xóa sạch `teal`/`Plugin`/`SANDBOX`/`MVP`, Phosphor Duotone + 4 ảnh 3D Clay Isometric `/images/clay/*.jpg`, Linh vật SVG 60fps, Editorial Strip gọn Above-the-Fold, Vaul, NumberFlow, Sonner, Embla, cmdk, Quick-Sheet + Chip ghi chú 1 chạm, Coupon cắt khuyết).
- **Wave 3 (`W3`):** Kiến trúc SEO/GEO Thực chiến & Shoppable Content (Trang chủ SSR, `/san-pham/[slug]`, `/danh-muc/[slug]`, `/quan/[slug]` gồm cả Shop SV LHU, `/co-so/[code]`, View Transitions + Speculation Rules, Full JSON-LD + sao vàng Review, Dynamic Sitemap & OG Image Zalo, `/llms.txt`, `/api/revalidate`, Shoppable Blog & 4 trang E-E-A-T).
- **Wave 4 (`W4`):** Thanh toán VietQR Realtime, Trải nghiệm Sau mua O2O & **Student Seller Studio** (`/ban-hang` ngay trên Customer App cho sinh viên đăng ký mở Shop, đăng sản phẩm ảnh WebP, theo dõi duyệt, xác nhận giao trực tiếp `CAMPUS_MEETUP`, màn hình VietQR Napas + SSE nổ confetti bật Boarding Pass `B482` răng cưa, Live Order Tracker 5 nấc, chấm sao O2O, banner thời tiết Biên Hòa).
- **Wave 5 (`W5`):** **Admin Full Tactical Command Center + Bản đồ Công nghệ (`LhuCampusMap` v2) + Vendor Portal v2 + Shipper Portal v2** (Bản đồ Dark/Light + 5 lớp GeoJSON + Map-as-Control-Plane, SSE live, `Ctrl+K`, Order Inspector, Print Queue tem nhiệt 4 ô có Linh vật & QR, **Vendor Portal v2** chuông Web Audio + SSE + AI WebP, **Shipper Portal v2** camera quét QR vé `B482` + chụp ảnh dự phòng upload WebP + SSE báo quán nấu xong).
- **Wave 6 (`W6`):** **Admin CMS SEO Studio, Duyệt Shop/Sản phẩm SV, Tài chính Recharts & Dev Console** (CMS kéo-thả WebP, hàng chờ duyệt Shop SV & sản phẩm `PENDING_REVIEW`, Blog SEO Studio + SERP Preview + Revalidate, Biểu đồ lãi thực `recharts` + xuất CSV, Dev Console: Telemetry, Webhook/Audit Log + Replay, Feature Flags, Test Telegram, Backup DB 1 chạm, kiểm thử tổng thể Go-Live).
