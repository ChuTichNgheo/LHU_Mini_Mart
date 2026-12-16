# CONTEXT.md — Trạng thái Sống của Dự án LHU Mini Mart

> **QUY TẮC BẮT BUỘC (GHI ĐÈ TẠI CHỖ):**
> File này là ảnh chụp trạng thái hiện tại duy nhất (giới hạn **≤ 150 dòng**). Sau mỗi milestone lớn hoặc thay đổi kiến trúc, **GHI ĐÈ trực tiếp** nội dung cũ — lịch sử chi tiết nằm ở Git.

---

## 1. Trạng thái Hiện tại (Current State)

- **Mô hình vận hành:** **Solo Founder — Website Thương mại Điện tử Bán Hàng Thật (2026)** tại ĐH Lạc Hồng (LHU). Không còn cơ chế khóa file nhóm hay tư duy demo nộp bài.
- **Giai đoạn đang chạy:** `Hoàn tất 100% Toàn bộ Lộ trình Đại Nâng Cấp 2026 (W1 → W1.5 → W2 → W2.1 → W3 → W4 → W5 → W6)` → **Sẵn sàng Go-Live Production!**
- **Bước tiếp theo:** Triển khai lên server Production bằng Docker Compose + Caddy Auto HTTPS (`deploy/`), cấu hình biến môi trường thật (SePay, Google OAuth, Telegram Ops Bot, R2/Local Volume) và mở bán thật tại 9 cơ sở ĐH Lạc Hồng.
- **Stack Production:** `Next.js App Router PWA` (`apps/customer`) · `React + Vite` (`apps/management`) · `MapLibre GL JS` (Tech Ops Map đa lớp) · `FastAPI + PostgreSQL + Redis + Alembic` (`services/api`) · `FastMCP + Gemini Vision/Pillow` · `packages/lhu-delivery-engine`.
- **Cổng local:** Customer `3000` · Management `5173` · API `8000` · PostgreSQL `5432` · Redis `6379`.
- **Biến môi trường (chỉ ghi tên, CẤM ghi giá trị):** `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `SEPAY_API_KEY`, `SEPAY_WEBHOOK_SECRET`, `GEMINI_API_KEY` (hoặc `OLLAMA_BASE_URL`).

---

## 2. Định hướng Kiến trúc & Bản sắc Đã chốt (2026)

- **Thương mại & Giao nhận:** 9 cơ sở LHU (`1–6, D, K, T`), 3 nguồn hàng (*Kho LHU SKU* · *Quán đối tác 0% đội giá, 5% hoa hồng* · ***Shop Sinh viên LHU `STUDENT_SHOP`*** duyệt Shop + duyệt từng SP, hỗ trợ cả *Trạm Ngăn A–F 3k* & *Tự giao sân trường `CAMPUS_MEETUP` 0đ xác nhận 2 chiều*), trạng thái 2 lớp (`campus_status` vs `vendor_status`), Privacy-by-Design ẩn MSSV/SĐT trên tem giấy.
- **Bản sắc Customer UX/UI & Admin Light (Cool Blueprint × Warm Cream × 3D Clay — Đã hoàn tất Wave 2 + 2.1):** Nền Xanh Băng `#EDF3FA` (lưới kỹ thuật mờ) + Thẻ Kem Trắng `#FAF9F5` + Chữ Deep Navy `#16213E` + 4 màu nhấn Terracotta/Hổ phách/Xanh ngọc/San hô; `Phosphor Icons` (Duotone/Fill) + **4 ảnh 3D Clay Isometric** (`/images/clay/*.jpg`); `Plus Jakarta Sans` + `Be Vietnam Pro` + `JetBrains Mono`; **Linh vật `LhuMascot` SVG 60fps**; Vaul, NumberFlow, Sonner, Embla, cmdk, tối ưu Above-the-Fold.
- **Admin Command Center, Vendor v2 & Shipper v2 (Wave 5–6):** Admin Tactical Command Center + Bản đồ `LhuCampusMap` v2 (Dark/Light, Heatmap, tuyến gom, radar SLA, thao tác trực tiếp) + Duyệt Shop/SP SV + Dev Console; **Vendor v2** (SSE chuông Web Audio, in tem nhiệt 4 ô có Linh vật & QR, AI Menu WebP); **Shipper v2** (1 tay ngoài nắng, SSE báo quán xong, camera quét QR vé `B482`, chụp ảnh dự phòng upload WebP).

---

## 3. Bản đồ Code Thực tế (Tự động cập nhật — Không sửa tay bên trong thẻ)

<!-- AUTO_SYNC:START -->
_Tự động đồng bộ lúc: `2026-12-09 16:34 UTC` bởi `scripts/sync-context.mjs`_

| Khu vực | Số file | Trạng thái | Phân bổ chính |
| :--- | :---: | :--- | :--- |
| `apps/customer` | `94` | Đang hoạt động | 9 file gốc, `public` (2), `public/images` (4), `src/app` (26), `src/components` (6), +2 mục khác |
| `apps/management` | `47` | Đang hoạt động | 6 file gốc, `src` (4), `src/components` (3), `src/features` (27), `src/lib` (7) |
| `services/api` | `125` | Đang hoạt động | 4 file gốc, `alembic` (2), `alembic/versions` (7), `app` (2), `app/core` (15), +3 mục khác |
| `packages/` | `31` | Đang hoạt động | `api-client` (2), `api-client/src` (2), `api-client/tests` (1), `lhu-delivery-engine` (2), `lhu-delivery-engine/src` (7), +4 mục khác |
| `scripts/` | `7` | Đang hoạt động | `backup` (6), 1 file gốc |
| `docs/` | `11` | Đang hoạt động | 10 file gốc, `modules` (1) |

**File code/script hiện có (tóm tắt gọn):**
- **apps/customer:** `apps/customer/.env`, `apps/customer/.env.example`, `apps/customer/next-env.d.ts`, `apps/customer/next.config.ts`, `apps/customer/package.json`, `apps/customer/postcss.config.mjs` *(+88 file khác)*
- **apps/management:** `apps/management/.env.example`, `apps/management/index.html`, `apps/management/package.json`, `apps/management/src/App.tsx`, `apps/management/src/components/LoginScreen.tsx`, `apps/management/src/components/ManagementLayout.tsx` *(+41 file khác)*
- **services/api:** `services/api/.env.example`, `services/api/.env.local`, `services/api/alembic/env.py`, `services/api/alembic/script.py.mako`, `services/api/alembic/versions/0001_init_audit_logs.py`, `services/api/alembic/versions/0002_auth_campuses_vendors.py` *(+119 file khác)*
- **packages:** `packages/api-client/package.json`, `packages/api-client/src/client.ts`, `packages/api-client/src/index.ts`, `packages/api-client/tests/client.test.ts`, `packages/api-client/tsconfig.json`, `packages/lhu-delivery-engine/package.json` *(+25 file khác)*
- **scripts:** `scripts/backup/audit_secrets.py`, `scripts/backup/backup.ps1`, `scripts/backup/backup.sh`, `scripts/backup/README.md`, `scripts/backup/restore.ps1`, `scripts/backup/restore.sh` *(+1 file khác)*
<!-- AUTO_SYNC:END -->

---

## 4. Tối đa 3 Thay đổi Gần nhất (Rolling Window — Xóa dòng cũ nhất khi thêm mới)

1. `2026-12-09`: Hoàn tất **Wave 6 (`W6` — Go-Live)** — **Admin CMS SEO Studio, Duyệt Shop/SP SV, Tài chính `recharts` + CSV & Dev Console**: thêm `ModerationStudioPage` (duyệt Shop SV + hoa hồng 0–3%, duyệt từng SP `PENDING_REVIEW → APPROVED/REJECTED`, duyệt Review O2O `PUBLISHED/HIDDEN`), `CmsSeoStudioPage` (kéo-thả WebP, Blog `[[product:slug]]`, Google SERP Preview & Revalidate ISR), nâng cấp `FinanceSettlementPage` với biểu đồ cột nhóm `recharts` + xuất CSV UTF-8 BOM Excel, và `DevConsolePage` (Telemetry, Feature Flags, Webhook Logs + Replay, Audit Logs, Test Telegram, Nhả suất 10p, Backup DB 1 chạm) (`tsc` 0 lỗi, `20/20 vitest`, `vite build` 10.67s, `audit_secrets.py` 0 secret rò rỉ).
2. `2026-12-09`: Hoàn tất **Wave 5 (`W5`)** — **Admin Tactical Command Center, Tech Map v2 + Vendor Portal v2 & Shipper Portal v2** (`apps/management`): hạ tầng `useOpsEventStream` (SSE `/api/v1/ops/stream`), chuông **Web Audio API**, in tem nhiệt 4 ô 58mm có Linh vật LHU + QR ẩn MSSV; `LhuCampusMap` v2 (Dark Tactical / Light Blueprint + 5 lớp GeoJSON: 9 Cơ sở, Quán/Shop, Heatmap, Tuyến gom, Radar SLA + Map-as-Control-Plane); `Ctrl+K` Command Palette (`cmdk`), `OrderInspectorDrawer`, Print Queue; **Vendor v2** (SSE + chuông Web Audio + AI Menu Upload WebP thật); **Shipper v2** (SSE báo quán xong + `QrTicketScannerModal` camera quét vé `B482` + chụp ảnh phòng dự phòng upload WebP thật) (`tsc` 0 lỗi, `17/17 vitest`, `vite build` xanh 6.21s).
3. `2026-12-09`: Hoàn tất **Wave 4 (`W4`)** — Thanh toán VietQR Realtime, O2O & **Student Seller Studio (`/ban-hang`)**: bổ sung 2 API backend (`GET /deliveries/orders/:id/ticket`, `GET /student-shops/me/orders`), đồng bộ `packages/api-client`, màn hình `VietQrPaymentPanel` (Lưu QR + Copy + Deeplink + đếm ngược 10p + SSE nổ `canvas-confetti` bật Boarding Pass `B482` răng cưa có QR), `OrderTracker` 5 nấc + 3 nấc `CAMPUS_MEETUP`, `ReviewSheet` chấm sao + up 4 ảnh thật nén WebP + hiển thị ảnh đánh giá trên `/san-pham/[slug]`, thời tiết Biên Hòa (`/api/weather` Open-Meteo 15p cache + `BienHoaWeatherPill`), và **Student Seller Studio (`/ban-hang`)** (`ruff` 0 lỗi, `26/26 pytest`, `18/18 vitest`, `tsc` 0 lỗi, `next build` 21/21 xanh).
