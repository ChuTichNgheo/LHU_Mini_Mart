# Kiến trúc Hệ thống LHU Mini Mart (System Architecture)

## 1. Triết lý Kiến trúc: 100% Mã nguồn mở — 2 Ứng dụng — 3 Trải nghiệm Chuyên biệt

Thay vì nhồi mọi tính năng vào 1 web cồng kềnh làm chậm điện thoại sinh viên, hoặc tách nhiều microservice khó vận hành với 1 Solo Founder, **LHU Mini Mart** dùng kiến trúc **Monorepo 2 Frontend + 1 Backend Modular Monolith + 3 Shared Packages**:

1. **Customer Storefront (`apps/customer` — Next.js App Router PWA):** Phong cách **Royal Blue Minimalist (`#0A4396`, `#FFFFFF`, `#F5F7FA`, nút `+` `#FFD600`)**, tốc độ cao (`LCP < 2.5s`, `INP < 200ms`, `CLS < 0.1`), bố cục cột danh mục dọc + lưới sản phẩm 2/4 cột; tự ẩn các luồng khóa mềm theo `feature_flags` (Phase 1 tập trung `LHU_RETAIL` + `PARTNER_FOOD` + `STATION_BATCH`).
2. **Vendor Portal (`apps/management` — Role `VENDOR`):** Giao diện Royal Blue Ops tối giản trên Mobile/Desktop — header `#0A4396`, tab gạch chân, 2 nút lớn `≥ 48px`, gom món, chuông Web Audio qua SSE, in tem nhiệt 58mm 4 ô sạch (không linh vật, ẩn MSSV); nút AI menu chỉ bật khi `enable_ai_assistant = true`.
3. **Admin Live Dispatch & Shipper Ops (`apps/management` — Role `ADMIN` & `SHIPPER`):** Trang chủ Admin là **Bảng Điều phối Đơn Live** (sidebar `#0A4396`, 4 KPI, bảng đơn 70% kèm 1-chạm `Tiếp quản` Hybrid SLA >5p, cột phải Shipper & Đối soát 95/5 xuất CSV, bảng bật/tắt 7 Feature Flags trong `Cấu hình`; bản đồ MapLibre V3 chỉ bật khi `enable_admin_map_home = true`); màn hình Shipper 2 bước chính (Gom tại quán → Phát tại Trạm `A–F` với mã `B482` cỡ lớn + QR).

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
- **Stack:** Next.js App Router, TypeScript, Tailwind CSS, PWA Manifest, `lucide-react`, `Be Vietnam Pro`, Vaul, NumberFlow, Sonner.
- **Tuyến SSR/SEO thực:** Trang chủ SSR đặt món 2 cột, `/san-pham/[slug]`, `/danh-muc/[slug]`, `/quan/[slug]`, `/co-so/[code]`, `/orders`, `/auth`, `/checkout`, `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/opengraph-image`, `/api/revalidate` (cùng các tuyến Shop SV `/ban-hang` & Blog `/blog` khóa mềm bởi `feature_flags`).
- **Luồng mua & thanh toán:** Giỏ hàng `LHU_RETAIL` + `PARTNER_FOOD` → `STATION_BATCH` (`3.000đ`, Trạm Ngăn `A–F`) → thanh toán **VietQR Napas realtime** (SSE xác nhận tức thì bật vé `B482`) hoặc **Tiền mặt tại trạm (COD)**; các luồng mở rộng (`STUDENT_SHOP`, `CAMPUS_MEETUP`, `EXPRESS`, `PROMOTIONS`, `REVIEWS`, `AI_ASSISTANT`, `BLOG_CMS`) tự bật/tắt theo `GET /api/v1/config/flags`.

### 3.2. `apps/management/` — Portal Điều hành 3 Vai trò (Royal Blue Ops)
- **Admin Live Dispatch Center:** Sidebar cố định `#0A4396` tự lọc mục theo `feature_flags`, Top Bar có chip cơ sở bật/khóa nhanh, trang chủ là **Bảng Điều phối Đơn Live** (4 KPI + bảng đơn 70% kèm nút `Tiếp quản` Hybrid SLA >5p + `Shipper đang gom` & `Đối soát 95/5` xuất CSV 30%), `OrderInspectorDrawer`, Tài chính `recharts` + CSV UTF-8 BOM, Dev Console (bảng bật/tắt 7 Feature Flags live, Telemetry, Webhook Logs + Replay, Audit Logs, Test Telegram). Bản đồ **MapLibre GL JS** V3 (`LhuCampusMap`), Kiểm duyệt Shop/Review, Khuyến mãi và CMS SEO Studio được giữ nguyên mã nguồn và bật ngay khi mở flag tương ứng.
- **Vendor Portal (`VENDOR`):** Giao diện KDS tương phản cao trên Mobile/Desktop, gom tổng món, 2 nút lớn `≥ 48px` (`Nhận đơn ngay` `#0A4396` / `Đã đóng túi xong` `#16A34A`), SSE + chuông Web Audio, dải tem 4 ô & in tem nhiệt 58mm sắc nét không linh vật (ẩn MSSV/SĐT).
- **Shipper Portal (`SHIPPER`):** Tối ưu 1 tay ngoài nắng theo 2 bước chính (*Thu gom tại quán* → *Phát tại Trạm A–F*), mã ngăn `B482` chữ lớn dễ đọc, SSE checkpoint, quét QR vé và chụp ảnh phòng dự phòng WebP khi quá giờ.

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
