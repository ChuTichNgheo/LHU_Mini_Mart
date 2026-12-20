# CONTEXT.md — Trạng thái Sống của Dự án LHU Mini Mart

> **QUY TẮC BẮT BUỘC (GHI ĐÈ TẠI CHỖ):**
> File này là ảnh chụp trạng thái hiện tại duy nhất (giới hạn **≤ 150 dòng**). Sau mỗi milestone lớn hoặc thay đổi kiến trúc, **GHI ĐÈ trực tiếp** nội dung cũ — lịch sử chi tiết nằm ở Git.

---

## 1. Trạng thái Hiện tại (Current State)

- **Mô hình vận hành:** **Solo Founder — Website Thương mại Điện tử Bán Hàng Thật (2026)** tại ĐH Lạc Hồng (LHU). Không còn cơ chế khóa file nhóm hay tư duy demo nộp bài.
- **Giai đoạn đang chạy:** Hoàn tất toàn bộ Wave `W1 → W6` và đã thiết lập xong **Môi trường AI Dài hạn** (8 tài liệu chuẩn trong `docs/`, 7 skills điều hướng trong `.agents/skills/`, `check-ai-env.mjs` & hook `safety-guard.mjs`) → **Sẵn sàng Go-Live Production!**
- **Bước tiếp theo:** Xem [docs/TASKS.md](./TASKS.md) & [docs/RUNBOOK.md](./RUNBOOK.md) — điền `deploy/.env.production`, triển khai Docker Compose + Caddy Auto HTTPS, nạp dữ liệu thực địa LHU (quán, kho SKU, phòng học/KTX) và cài cron backup hằng đêm.
- **Stack Production:** `Next.js App Router PWA` (`apps/customer`) · `React + Vite` (`apps/management`) · `MapLibre GL JS` (Tech Ops Map đa lớp) · `FastAPI + PostgreSQL + Redis + Alembic` (`services/api`) · `FastMCP + Gemini Vision/Pillow` · `packages/lhu-delivery-engine`.
- **Cổng local:** Customer `3000` · Management `5173` · API `8000` · PostgreSQL `5432` · Redis `6379`.
- **Biến môi trường (chỉ ghi tên, CẤM ghi giá trị):** `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `SEPAY_API_KEY`, `SEPAY_WEBHOOK_SECRET`, `GEMINI_API_KEY` (hoặc `OLLAMA_BASE_URL`).

---

## 2. Định hướng Kiến trúc & Bản sắc Đã chốt (2026)

- **Thương mại & Giao nhận:** 9 cơ sở LHU (`1–6, D, K, T`), 3 nguồn hàng (*Kho LHU SKU* · *Quán đối tác 0% đội giá, 5% hoa hồng* · ***Shop Sinh viên LHU `STUDENT_SHOP`*** duyệt Shop + duyệt từng SP, hỗ trợ cả *Trạm Ngăn A–F 3k* & *Tự giao sân trường `CAMPUS_MEETUP` 0đ xác nhận 2 chiều*), trạng thái 2 lớp (`campus_status` vs `vendor_status`), Privacy-by-Design ẩn MSSV/SĐT trên tem giấy.
- **Bản sắc Customer UX/UI & Admin Light (Warm Cream Harmonious × 3D Clay):** Nền Kem Yến Mạch `#F5F1E9` hòa quyện + Thẻ Trắng Kem `#FFFFFF`/`#FAF8F4` + Viền Cát Ấm `#E6DFD3` + Chữ Deep Navy `#16213E` + 4 màu nhấn Terracotta/Hổ phách/Xanh ngọc/San hô; `Phosphor Icons` (Duotone/Fill) + **4 ảnh 3D Clay Isometric** (`/images/clay/*.jpg`); `Plus Jakarta Sans` + `Be Vietnam Pro` + `JetBrains Mono`; **Linh vật `LhuMascot` SVG 60fps**; Vaul, NumberFlow, Sonner, Embla, cmdk, tối ưu Above-the-Fold.
- **Admin Command Center, Vendor v2 & Shipper v2 (Wave 5–6):** Admin Tactical Command Center + Bản đồ `LhuCampusMap` v2 (Dark/Light, Heatmap, tuyến gom, radar SLA, thao tác trực tiếp) + Duyệt Shop/SP SV + Dev Console; **Vendor v2** (SSE chuông Web Audio, in tem nhiệt 4 ô có Linh vật & QR, AI Menu WebP); **Shipper v2** (1 tay ngoài nắng, SSE báo quán xong, camera quét QR vé `B482`, chụp ảnh dự phòng upload WebP).

---

## 3. Bản đồ Code Thực tế (Tự động cập nhật — Không sửa tay bên trong thẻ)

<!-- AUTO_SYNC:START -->
_Tự động đồng bộ lúc: `2026-12-18 18:12 UTC` bởi `scripts/sync-context.mjs`_

| Khu vực | Số file | Trạng thái | Phân bổ chính |
| :--- | :---: | :--- | :--- |
| `apps/customer` | `99` | Đang hoạt động | 9 file gốc, `public` (2), `public/images` (4), `src/app` (28), `src/components` (7), +2 mục khác |
| `apps/management` | `49` | Đang hoạt động | 7 file gốc, `src` (4), `src/components` (3), `src/features` (28), `src/lib` (7) |
| `services/api` | `131` | Đang hoạt động | 4 file gốc, `alembic` (2), `alembic/versions` (7), `app` (2), `app/core` (15), +4 mục khác |
| `packages/` | `31` | Đang hoạt động | `api-client` (2), `api-client/src` (2), `api-client/tests` (1), `lhu-delivery-engine` (2), `lhu-delivery-engine/src` (7), +4 mục khác |
| `deploy/` | `7` | Đang hoạt động | 2 file gốc, `caddy` (1), `docker` (3), `nginx` (1) |
| `scripts/` | `9` | Đang hoạt động | `backup` (6), 3 file gốc |
| `docs/` | `12` | Đang hoạt động | `adr` (2), 9 file gốc, `modules` (1) |

**File code/script hiện có (tóm tắt gọn):**
- **apps/customer:** `apps/customer/.env`, `apps/customer/.env.example`, `apps/customer/next-env.d.ts`, `apps/customer/next.config.ts`, `apps/customer/package.json`, `apps/customer/postcss.config.mjs` *(+93 file khác)*
- **apps/management:** `apps/management/.env.example`, `apps/management/.env.local`, `apps/management/index.html`, `apps/management/package.json`, `apps/management/src/App.tsx`, `apps/management/src/components/LoginScreen.tsx` *(+43 file khác)*
- **services/api:** `services/api/.env.example`, `services/api/.env.local`, `services/api/alembic/env.py`, `services/api/alembic/script.py.mako`, `services/api/alembic/versions/0001_init_audit_logs.py`, `services/api/alembic/versions/0002_auth_campuses_vendors.py` *(+125 file khác)*
- **packages:** `packages/api-client/package.json`, `packages/api-client/src/client.ts`, `packages/api-client/src/index.ts`, `packages/api-client/tests/client.test.ts`, `packages/api-client/tsconfig.json`, `packages/lhu-delivery-engine/package.json` *(+25 file khác)*
- **deploy:** `deploy/.env.production.example`, `deploy/caddy/Caddyfile`, `deploy/docker/api.Dockerfile`, `deploy/docker/customer.Dockerfile`, `deploy/docker/management.Dockerfile`, `deploy/nginx/management.conf` *(+1 file khác)*
- **scripts:** `scripts/backup/audit_secrets.py`, `scripts/backup/backup.ps1`, `scripts/backup/backup.sh`, `scripts/backup/README.md`, `scripts/backup/restore.ps1`, `scripts/backup/restore.sh` *(+3 file khác)*
<!-- AUTO_SYNC:END -->

---

## 4. Tối đa 3 Thay đổi Gần nhất (Rolling Window — Xóa dòng cũ nhất khi thêm mới)

1. `2026-12-20`: Khắc phục triệt để lỗi lập chỉ mục Google Search Console (`noindex` soft-404, streaming metadata ngoài `<head>`, thiếu `canonical`, `www.` redirect 308): bật `htmlLimitedBots: /.*/` (`apps/customer/next.config.ts`), bổ sung ISR fetch caching + fallback khi API trả mảng rỗng `[]` (`seo-server.ts`), thêm `generateStaticParams` + `canonical` + `robots: index, follow` + `OpenGraph`/`Twitter` cho toàn bộ 20 bài `/blog/[slug]`, 9 `/co-so/[code]`, `/danh-muc/*`, `/quan/*`, `/san-pham/*` và trang tĩnh, hiển thị ảnh bìa `<figure>` trong `BlogDetailView`, chuẩn hóa URL ảnh không `www.` và cập nhật lại 20 bài trong DB (`seed_seo_blog_20.py`).
2. `2026-12-19`: Thiết kế lại hoàn toàn **Giao diện Quán Đối tác (Merchant KDS v3)** trên `apps/management` (Desktop 2 cột + Mobile Bottom Nav 3 tab `Đơn bếp / Thực đơn / Doanh thu`, `CompactThermalStrip` 1 dòng ẩn MSSV, công tắc gạt `Còn/Hết` có Hoàn tác, nối API đơn & thực đơn thật + SSE) và bổ sung trọn bộ **Admin cấp & kiểm soát tài khoản Quán đối tác** (`POST /api/v1/vendors/admin/provision`, `GET /admin/accounts`, `PATCH /{id}/account-status`, `POST /{id}/reset-password`, `GET /vendors/me`, `GET /orders/vendor-orders/mine`) kèm UI quản trị tài khoản trên `VendorsManagePage`.
3. `2026-12-19`: Thiết kế lại **Trợ lý AI hiểu toàn bộ web** (`services/api/app/modules/ai_assistant/`): chuẩn hóa 100% **Google AI Studio Auth Key tiền tố `AQ.`** (`generativelanguage.googleapis.com`, model mặc định `gemini-3.5-flash-lite` + fallback `gemini-flash-lite-latest`/`3.1-flash-lite`, loại bỏ hoàn toàn nhánh key cũ/Vertex 403), nạp snapshot sống toàn web (sản phẩm, ngành hàng, quán/Shop SV, 9 cơ sở, trạm Ngăn A–F, mã giảm giá, 20 bài `/blog`, lịch sử 8 lượt) và bổ sung **quản trị hạn mức gọi AI động theo 1 phút & 1 ngày** (từng khách + toàn sàn, công tắc bật/tắt & Test AI 1 chạm) trên **Admin → Dev Console**.
