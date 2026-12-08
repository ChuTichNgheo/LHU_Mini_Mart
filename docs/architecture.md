# Kiến trúc Hệ thống LHU Mini Mart (System Architecture)

## 1. Triết lý Kiến trúc: 100% Mã nguồn mở — 2 Ứng dụng — 3 Trải nghiệm Chuyên biệt

Thay vì nhồi tất cả vào 1 website cồng kềnh làm chậm điện thoại sinh viên, hoặc tách thành 4 repo rời rạc khó bảo trì, **LHU Mini Mart** dùng kiến trúc **Monorepo 2 Frontend + 1 Backend Modular Monolith**:

1. **Giao diện Khách hàng (`apps/customer` — Next.js PWA):** Tối ưu tốc độ tải trang (SSR/SSG cho SEO 20 bài Blog + PageSpeed Mobile $\ge 80$), đặt đa ngành hàng (*đồ ăn, đồ ăn vặt, nước uống, đồ dùng học tập*) cực nhanh.
2. **Giao diện Quán đối tác (`apps/management` — Role `VENDOR`):** Giao diện tách biệt về trải nghiệm ngay khi đăng nhập bằng tài khoản quán — **chữ to, 2 nút lớn, khung ghi tem giấy 4 ô**, không hiển thị menu phức tạp của Admin.
3. **Giao diện Quản lý & Shipper (`apps/management` — Role `ADMIN` & `SHIPPER`):** Tích hợp **Bản đồ nội bộ LHU riêng** (9 cơ sở `1–6, D, K, T` + marker quán + số đơn + trạng thái), quản lý kho bán lẻ, phân ngăn trạm `A–F`, cấu hình động và đối soát `95%/5%`.

---

## 2. Sơ đồ Tổng quan Kiến trúc (High-Level Architecture)

```mermaid
graph TD
    subgraph Clients["Tầng Client (2 Apps -> 3 Trải nghiệm)"]
        PWA["apps/customer (Next.js PWA)<br/>Shop Đa ngành · Blog 20 bài SEO · AI Chat · Zalo/FB"]
        VENDOR_UI["apps/management (Role: VENDOR)<br/>2 nút lớn · Gom món · Khung ghi tem giấy"]
        ADMIN_UI["apps/management (Role: ADMIN / SHIPPER)<br/>Bản đồ LHU riêng · Kho SKU · Phân bổ · Đối soát"]
    end

    subgraph Packages["Gói Mã nguồn mở Tự phát triển"]
        ENGINE["packages/lhu-delivery-engine<br/>Module tự viết: Phí 3k/+2k/+3k · Giỏ xe · Mã B482"]
        CLIENT_SDK["packages/api-client<br/>TypeScript SDK sinh từ OpenAPI"]
        SHARED_TYPES["packages/shared-types<br/>DTOs & Enums dùng chung"]
    end

    subgraph Backend["Backend Modular Monolith (services/api - FastAPI)"]
        GW["FastAPI Router + RBAC + Rate Limiter"]

        subgraph CoreModules["Modules Nghiệp vụ"]
            M_AUTH["auth (OAuth · Brute-force · Captcha)"]
            M_CAMPUS["campuses & allocation (9 điểm · Bản đồ · Snapshot)"]
            M_CAT["catalog & inventory (Bán lẻ SKU & Suất quán)"]
            M_ORDER["orders & promotions (Giỏ đa nguồn · Mã giảm giá)"]
            M_PAY["payments (VietQR/SePay · COD · Đối soát 95/5)"]
            M_DELIV["deliveries & vendors (Trạm A-F · Hybrid · Compliance)"]
            M_CONTENT["blog & ai_assistant (20 bài SEO · Gemini/Ollama)"]
        end
    end

    subgraph Infra["Hạ tầng & Dịch vụ"]
        DB[(PostgreSQL + scripts/backup)]
        REDIS[(Redis: Hold Suất · Rate Limit)]
        PAY_GW["VietQR + SePay Sandbox"]
        SEO["Google Search Console & Analytics 4"]
        LLM["Gemini API / Ollama (Server-side)"]
    end

    PWA --> CLIENT_SDK
    PWA --> ENGINE
    PWA -.-> SEO
    VENDOR_UI --> CLIENT_SDK
    ADMIN_UI --> CLIENT_SDK
    ADMIN_UI --> ENGINE
    CLIENT_SDK -.-> SHARED_TYPES
    CLIENT_SDK --> GW
    GW --> CoreModules
    M_PAY --> PAY_GW
    M_CONTENT --> LLM
    CoreModules --> DB
    CoreModules --> REDIS
```

---

## 3. Thiết kế Chi tiết 3 Giao diện & Bản đồ Riêng

### 3.1. `apps/customer/` — Trải nghiệm Khách hàng (Load nhanh & Chuẩn SEO)
- **Stack:** Next.js (App Router), TypeScript, Tailwind CSS, PWA Manifest.
- **Lý do dùng Next.js:** Hỗ trợ **SSR/SSG** giúp 20 bài viết Blog/Tin tức được Google Bot đọc và index cực nhanh, sinh tự động `/sitemap.xml` và `/robots.txt`, tối ưu ảnh `next/image` để đạt **PageSpeed Mobile $\ge 80$**.
- **Tính năng đầy đủ theo kế hoạch + tiêu chí môn học:**
  - Danh mục 4 nhóm hàng rõ ràng: **Đồ ăn** (theo đợt), **Đồ ăn vặt**, **Nước uống**, **Đồ dùng học tập** (bán lẻ kho LHU).
  - Giỏ hàng đa nguồn + **Mã giảm giá (`promotions`)** + đồng hồ đếm ngược khóa đơn.
  - Thanh toán tối thiểu **2 phương thức ở chế độ thử**: *(1) Chuyển khoản VietQR + SePay Sandbox* và *(2) Thanh toán khi nhận hàng tại trạm (COD)*.
  - Khu vực **Tin tức / Blog Sinh viên LHU**: chuyên mục, thanh tìm kiếm bài viết, khối bài viết liên quan.
  - **Form liên hệ** (kèm chống spam/Captcha) + **Nút nổi Zalo / Facebook**.
  - **Widget Chatbot AI** (gọi qua Backend FastAPI → Gemini hoặc Ollama) tư vấn combo ăn trưa / đồ dùng học tập theo ngân sách sinh viên.

### 3.2. `apps/management/` — Giao diện Quán siêu đơn giản (`VENDOR`)
- Khi chủ quán đăng nhập, hệ thống ẩn toàn bộ thanh điều hướng quản trị và mở thẳng màn hình thao tác 1 cột tối ưu cho điện thoại/tablet:
  - **Thẻ Đợt hiện tại** (VD: Trưa `12:00–12:30`) + tổng số phần cần làm theo món (*Cơm sườn × 8, Cơm gà × 5*).
  - Nút bật xem **Chi tiết từng đơn & ghi chú riêng** (*ít cay, không hành*).
  - **2 nút thao tác kích thước lớn:** `NHẬN ĐƠN` và `ĐÃ CHUẨN BỊ XONG`.
  - **Khung mô phỏng Tem giấy viết tay:** hiển thị to 4 ô cần chép: `CƠ SỞ (1–6/D/K/T)` · `PHÒNG` · `MÃ ĐƠN (#042)` · `KIỆN (1/2)` — tuyệt đối không lộ MSSV.

### 3.3. `apps/management/` — Giao diện Quản lý có Bản đồ Riêng (`ADMIN` & `SHIPPER`)
- **Bản đồ nội bộ LHU riêng (`features/campus-map`):**
  - Dựng bằng **bản đồ sơ đồ SVG tương tác hoặc Leaflet nền nhẹ (100% mã nguồn mở, không tốn phí Google Maps API)**.
  - Hiển thị đủ **9 điểm LHU** (`CS 1–6`, `Dược D`, `KTX K`, `TT GDTC T`), tô rõ **Vùng A** (CS 3, KTX, Dược) và **Vùng B** (CS 1, CS 2) đang mở, các điểm còn lại màu xám (`Tạm khóa`).
  - **3 chế độ lọc lớp dữ liệu trên bản đồ:**
    1. *Tổng quan Cơ sở:* Marker kèm badge số đơn chờ / đang giao / trạm nhận hàng.
    2. *Quán đối tác:* Marker quán kèm màu trạng thái (`Xanh lá: Đang mở`, `Vàng/Cam: Đông đơn`, `Đỏ: Quá tải/Tạm nghỉ`, `Xám: Đóng cửa`) — bấm vào xem popup chi tiết đơn & thời gian chuẩn bị.
    3. *Điều phối Shipper:* Cụm quán cần thu gom và trạm nhận hàng phân ngăn `A–F`.
- **Các phân hệ quản trị đi kèm:** Kho bán lẻ SKU (đồ dùng học tập, nước, snack), Suất quán theo đợt, Mã giảm giá, Cấu hình phân bổ động (`allocation`), Vendor Compliance (eKYC/ATTP) và Sổ đối soát `95%/5%` chống chi trả trùng.

---

## 4. Hai Plugin/Module Tự viết Độc lập & FastMCP Server Mini

### 4.1. Bộ 2 Plugin tự làm (Đáp ứng Tiêu chí 4 — Code gọn, dễ giải thích & sửa 10 phút)
1. **Plugin A — `LHU Campus Delivery & Locker` (`packages/lhu-delivery-engine`):**
   - Kiểm tra tính hợp lệ của **9 địa điểm (`1–6, D, K, T`)** và **2 lớp trạng thái** (`Cơ sở` vs `Quán`).
   - Tính phí giao hàng 2 cấp độ (**Theo đợt:** `3.000đ` đơn đầu, `+2.000đ` cùng quán, `+3.000đ` khác quán; **Giao liền:** `12.000đ`/2km + `3.000đ`/km làm tròn lên).
   - Tính **sức chứa giỏ xe quy đổi** (Cơm = `2đv`, Nước/Snack/VPP gọn = `1đv`) và sinh **mã nhận hàng 4 ký tự phân ngăn `A–F`** (VD `B482`) không trùng trong cùng trạm & đợt.
2. **Plugin C — `LHU Smart Combo` (nằm trong `packages/lhu-delivery-engine`):**
   - Gợi ý combo đa ngành (*đồ ăn + nước uống + đồ dùng học tập/snack*) theo **ngân sách** (`Dưới 20k`, `20k–35k`, `Cứu đói cuối tháng`) và **nhu cầu** (*Ăn trưa, Sắp vào phòng thi, Học nhóm*) từ tồn kho/suất còn thật.

### 4.2. FastMCP Server Mini + Guardrail 4 Lớp (`services/api/app/modules/ai_assistant`)
- Bọc các hàm đọc dữ liệu thật thành **FastMCP Server (Python)** kết nối Backend FastAPI + Gemini Vision/API (hoặc Ollama):
  - **Nhóm Tool cho Khách hàng:** `search_products`, `suggest_combo_by_budget` (Plugin C), `check_delivery_slot`, `track_order`.
  - **Nhóm Tool cho Quán đối tác:** `parse_daily_menu_photo` (Gemini Vision trả `box_2d` + tên món, `Pillow` tự cắt ảnh) & `lookup_vendor_dish_memory(vendor_id, dish_name)` (chỉ tra lịch sử giá của **chính quán đó**).
- **Guardrail bắt buộc:** AI chỉ đọc dữ liệu thật & tạo **Bản nháp (`DRAFT`)**, cấm tự đăng bán, cấm tự đặt/hủy đơn, giới hạn lượt gọi/phút chống đốt API key.

---

## 5. Bảo mật, Sao lưu & Triển khai (Tiêu chí 5, 6, 8, 9)

- **Tên miền & HTTPS:** Triển khai trên tên miền `.id.vn` có chứng chỉ SSL/HTTPS.
- **Bảo mật:** Hash mật khẩu bằng Argon2/Bcrypt, yêu cầu mật khẩu mạnh; Rate Limit chặn đăng nhập sai nhiều lần + Captcha; toàn bộ API key (SePay, Gemini, Google OAuth) lưu ở biến môi trường server (`.env`, nằm trong `.gitignore`).
- **Sao lưu & Khôi phục:** Bộ script tại `scripts/backup/` thực hiện `pg_dump` định kỳ ra bản sao lưu mã hóa/nén và có hướng dẫn kiểm chứng khôi phục `pg_restore`.
- **SEO & Analytics:** Kết nối Google Search Console và Google Analytics 4 trên `apps/customer`, tự động xuất `/sitemap.xml` và `/robots.txt`.
