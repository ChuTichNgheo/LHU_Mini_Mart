# Kiến trúc Hệ thống LHU Mini Mart (System Architecture)

## 1. Triết lý Kiến trúc: 100% Mã nguồn mở — 2 Ứng dụng — 3 Trải nghiệm Chuyên biệt

Thay vì nhồi mọi tính năng vào 1 web cồng kềnh làm chậm điện thoại sinh viên, hoặc tách nhiều microservice khó vận hành với 1 Solo Founder, **LHU Mini Mart** dùng kiến trúc **Monorepo 2 Frontend + 1 Backend Modular Monolith + 3 Shared Packages**:

1. **Customer Storefront (`apps/customer` — Next.js App Router PWA):** Tối ưu tốc độ tải trang (SSR/ISR chuẩn SEO + GEO, Core Web Vitals xanh `LCP < 2.5s`, `INP < 200ms`, `CLS < 0.1`), mua đa nguồn hàng (*Kho LHU, Quán đối tác, Shop Sinh viên LHU*) + **Student Seller Studio (`/ban-hang`)**.
2. **Vendor Portal (`apps/management` — Role `VENDOR`):** Tối giản tuyệt đối cho cô chú chủ quán — chữ to, 2 nút lớn, gom món, chuông Web Audio qua SSE, in tem nhiệt 4 ô ẩn MSSV, chụp ảnh menu AI ra bản nháp `DRAFT`.
3. **Admin Command Center & Shipper Ops (`apps/management` — Role `ADMIN` & `SHIPPER`):** Bản đồ công nghệ **MapLibre GL JS** đa lớp (`LhuCampusMap` v2) + điều khiển trực tiếp, kiểm duyệt Shop/SP SV, CMS SEO Studio, tài chính `recharts` + CSV, Dev Console, và màn hình Shipper 1 tay quét QR vé `B482`.

---

## 2. Sơ đồ Tổng quan Kiến trúc

```mermaid
graph TD
    subgraph Clients["Tầng Client (2 Apps -> 3 Trải nghiệm)"]
        PWA["apps/customer (Next.js App Router PWA)<br/>Storefront 3 Nguồn · SEO/GEO · Student Seller Studio"]
        VENDOR_UI["apps/management (Role: VENDOR)<br/>2 nút lớn · SSE Chuông · Tem nhiệt 4 ô · AI Menu"]
        ADMIN_UI["apps/management (Role: ADMIN / SHIPPER)<br/>MapLibre Tech Map · Kiểm duyệt · Tài chính · Dev Console"]
    end

    subgraph Packages["Gói Mã nguồn mở Dùng chung"]
        ENGINE["packages/lhu-delivery-engine<br/>Phí ship đợt · Giỏ xe · Mã ngăn A-F · Smart Combo"]
        CLIENT_SDK["packages/api-client<br/>TypeScript REST & SSE Client"]
        SHARED_TYPES["packages/shared-types<br/>DTOs & Enums dùng chung"]
    end

    subgraph Backend["Backend Modular Monolith (services/api - FastAPI)"]
        GW["FastAPI Router + RBAC + Rate Limiter + SSE Bus"]

        subgraph CoreModules["17 Modules Nghiệp vụ"]
            M_AUTH["auth · campuses · allocation"]
            M_MARKET["vendors · student_shops · catalog · inventory"]
            M_COMMERCE["orders · promotions · payments · deliveries"]
            M_GROWTH["reviews · blog · media · ai_assistant · notifications · ops"]
        end
    end

    subgraph Infra["Hạ tầng & Dịch vụ"]
        DB[(PostgreSQL + Alembic + scripts/backup)]
        REDIS[(Redis: Hold Suất · Rate Limit · Cache)]
        STORAGE["Media Storage Adapter (Local Volume / Cloudflare R2 + WebP)"]
        PAY_GW["VietQR Napas + SePay Webhook"]
        OPS["Telegram Ops Bot · GA4 · Search Console"]
        LLM["Gemini API / Ollama (Server-side FastMCP)"]
    end

    PWA --> CLIENT_SDK
    PWA --> ENGINE
    VENDOR_UI --> CLIENT_SDK
    ADMIN_UI --> CLIENT_SDK
    ADMIN_UI --> ENGINE
    CLIENT_SDK -.-> SHARED_TYPES
    CLIENT_SDK --> GW
    GW --> CoreModules
    M_COMMERCE --> PAY_GW
    M_GROWTH --> STORAGE
    M_GROWTH --> LLM
    M_GROWTH --> OPS
    CoreModules --> DB
    CoreModules --> REDIS
```

---

## 3. Chi tiết Các Lớp Kiến trúc

### 3.1. `apps/customer/` — Storefront Bán hàng Thật & SEO/GEO
- **Stack:** Next.js App Router, TypeScript, Tailwind CSS, PWA Manifest, Phosphor Icons, Vaul, NumberFlow, Sonner, Embla, cmdk, View Transitions API & Speculation Rules.
- **Tuyến SSR/SEO thực:** Trang chủ SSR, `/san-pham/[slug]`, `/danh-muc/[slug]`, `/quan/[slug]` (cả Quán đối tác & Shop SV), `/co-so/[code]`, Shoppable Blog (`[[product:slug]]`), `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/opengraph-image`, `/api/revalidate`.
- **Luồng mua & bán:** Giỏ đa nguồn + mã giảm giá + thanh toán **VietQR Napas realtime** (SSE nổ xác nhận bật Boarding Pass `B482`) hoặc **Tiền mặt tại trạm (COD)** + **Student Seller Studio (`/ban-hang`)** cho sinh viên mở Shop và đăng bán sau khi được Admin duyệt.

### 3.2. `apps/management/` — Portal Điều hành 3 Vai trò
- **Admin Tactical Command Center:** Bản đồ **MapLibre GL JS** (`LhuCampusMap` v2 Dark/Light + 5 lớp GeoJSON: 9 Cơ sở, Quán/Shop, Heatmap, Tuyến gom, Radar SLA + thao tác trực tiếp), `Ctrl+K` Command Palette, `OrderInspectorDrawer`, Hàng chờ duyệt Shop/SP SV & Review, CMS SEO Studio, Tài chính `recharts` + xuất CSV UTF-8 BOM, Dev Console (Telemetry, Feature Flags, Webhook Logs + Replay, Audit Logs, Test Telegram, Backup DB 1 chạm).
- **Vendor Portal v2 (`VENDOR`):** Giao diện 1 cột tối giản cho điện thoại/tablet, gom tổng món, 2 nút lớn (`NHẬN ĐƠN` / `ĐÃ CHUẨN BỊ XONG`), SSE + chuông Web Audio, in tem nhiệt 4 ô 58mm có Linh vật & QR (ẩn MSSV), chụp ảnh menu AI upload WebP ra bản nháp `DRAFT`.
- **Shipper Portal v2 (`SHIPPER`):** Tối ưu 1 tay ngoài nắng, SSE báo quán xong, quét QR vé `B482` bằng camera, chụp ảnh giao phòng dự phòng upload WebP thật.

### 3.3. `packages/lhu-delivery-engine` — Engine Giao nhận & Smart Combo
- Kiểm tra tính hợp lệ của **9 địa điểm (`1–6, D, K, T`)** và **2 lớp trạng thái** (`campus_status` vs `vendor_status`).
- Tính phí giao hàng (**Theo đợt:** `3.000đ` đơn đầu, `+2.000đ` cùng nguồn, `+3.000đ` khác nguồn; **Tự giao sân trường `CAMPUS_MEETUP`:** `0đ`; **Giao liền `EXPRESS`:** `12.000đ`/2km + `3.000đ`/km làm tròn lên).
- Tính **sức chứa giỏ xe quy đổi** (Cơm = `2đv`, Nước/Snack/VPP gọn = `1đv`), sinh **mã nhận hàng 4 ký tự phân ngăn `A–F`** (VD `B482`) và gợi ý **Smart Combo** theo ngân sách/nhu cầu từ tồn kho thật.

### 3.4. FastMCP AI Assistant & Guardrail 4 Lớp (`services/api/app/modules/ai_assistant`)
- Kết nối Backend FastAPI + Gemini Vision/API (hoặc Ollama server-side, tuyệt đối giấu API key ở server):
  - **Cho Khách hàng:** `search_products`, `suggest_combo_by_budget`, `check_delivery_slot`, `track_order`.
  - **Cho Quán đối tác:** `parse_daily_menu_photo` (Gemini Vision + `Pillow` cắt ảnh) & `lookup_vendor_dish_memory(vendor_id, dish_name)` (chỉ tra giá cũ của **chính quán đó**).
- **Guardrail bắt buộc:** AI chỉ đọc dữ liệu thật & tạo **Bản nháp (`DRAFT`)**, cấm tự đăng bán, cấm tự đặt/hủy đơn, có rate-limit chống đốt API key.

---

## 4. Hạ tầng, Bảo mật & Triển khai Production

- **Reverse Proxy & HTTPS:** Docker Compose + Caddy tự động cấp và gia hạn SSL Let's Encrypt (`deploy/caddy/Caddyfile`).
- **Bảo mật:** Hash mật khẩu Argon2/Bcrypt, Rate Limit chống brute-force + Captcha, RBAC 4 vai trò kiểm tra ở Backend, toàn bộ bí mật đọc từ `.env` server (kiểm tra bằng `scripts/backup/audit_secrets.py`).
- **Sao lưu & Vận hành:** Script `pg_dump` / `pg_restore` tại `scripts/backup/`, sổ tay cấu hình và cứu hỏa chi tiết tại [docs/RUNBOOK.md](./RUNBOOK.md).
