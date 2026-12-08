# AGENTS.md — Hướng dẫn Dành cho AI Agents (LHU Mini Mart)

Đây là tài liệu nguồn chuẩn (Source of Truth) về ngữ cảnh nghiệp vụ, cấu trúc Monorepo mã nguồn mở và quy tắc làm việc dành cho AI Agents khi phát triển **LHU Mini Mart**.

---

## 1. Tổng quan Dự án (Project Overview)

- **Tên dự án:** LHU Mini Mart — Nền tảng thương mại điện tử đa ngành nội bộ dành cho cộng đồng **Đại học Lạc Hồng (LHU)** (sinh viên, giảng viên, nhân viên).
- **Mục tiêu kép:** Vừa có thể **vận hành bán hàng thật (MVP → mở rộng)**, vừa đáp ứng **100% tiêu chí đồ án mã nguồn mở** tại [docs/tieu-chi-cham-diem.md](docs/tieu-chi-cham-diem.md).
- **Danh mục sản phẩm mở rộng (2 nhóm nguồn hàng):**
  1. **Hàng bán lẻ tự nhập (Kho LHU — bán xuyên suốt theo tồn kho SKU):** **Đồ dùng học tập** (bút, vở, giấy A4, văn phòng phẩm, phụ kiện sinh viên), **Đồ ăn vặt** theo xu hướng, **Nước uống** đóng chai/hộp.
  2. **Đồ ăn từ Quán đối tác quanh LHU (bán theo khung giờ/suất):** Bữa sáng, trưa, chiều; **0% tăng giá món (giá gốc tại quán)**, **5% hoa hồng** đối soát với quán cuối mỗi đợt.
- **Kiến trúc 2 Ứng dụng Frontend (3 Giao diện chuyên biệt) + 1 Backend chung:**
  1. **Giao diện Khách hàng (`apps/customer` — Next.js PWA):** Siêu nhẹ, load nhanh (PageSpeed Mobile mục tiêu $\ge 80$), SSR chuẩn SEO cho **Blog 20 bài viết**, đặt hàng đa ngành trong 4 thao tác, mã giảm giá, $\ge 2$ phương thức thanh toán thử (VietQR/SePay Sandbox + COD nhận tại trạm), form liên hệ, nút Zalo/FB, Chatbot AI tư vấn.
  2. **Giao diện Quán đối tác (`apps/management` — chế độ `VENDOR`):** Tối giản tuyệt đối cho cô chú ít rành công nghệ — chữ to, 2 nút lớn (`Nhận đơn` / `Đã chuẩn bị xong`), gom món + xem ghi chú riêng, hiện đúng 4 ô chép lên tem giấy (`Cơ sở 1–6/D/K/T · Phòng · Mã đơn #042 · Kiện 1/2`), **không hiển thị MSSV**.
  3. **Giao diện Quản lý & Shipper (`apps/management` — chế độ `ADMIN` & `SHIPPER`):** Có **Bản đồ nội bộ LHU riêng** (9 điểm `1–6, D, K, T` với Vùng A/B thử nghiệm vs điểm tạm khóa, marker quán + badge số đơn + màu trạng thái 2 lớp), quản lý kho bán lẻ SKU, điều phối đợt giao & ngăn nhận hàng `A–F` (mã 4 ký tự kiểu `B482`), cấu hình phân bổ động (`allocation`), đối soát `95%/5%` chống chi trả trùng.

---

## 2. Cấu trúc Thư mục Monorepo (100% Mã nguồn mở)

```text
LHU Mini Mart/
│
├── apps/
│   ├── customer/                   # PWA Khách hàng (Next.js App Router + TS + Tailwind CSS)
│   │   ├── src/
│   │   │   ├── app/                # Routing, SSR SEO, sitemap.ts, robots.ts, GA4
│   │   │   ├── features/
│   │   │   │   ├── auth/           # Google OAuth & xác minh thành viên LHU
│   │   │   │   ├── products/       # 4 nhóm: Đồ ăn, Đồ ăn vặt, Nước uống, Đồ dùng học tập
│   │   │   │   ├── cart/           # Giỏ đa nguồn, đếm ngược khóa đơn, mã giảm giá
│   │   │   │   ├── checkout/       # Chọn cơ sở/trạm/phòng dự phòng, >=2 cách thanh toán thử
│   │   │   │   ├── orders/         # Theo dõi đơn, thẻ mã 4 ký tự B482, mua lại 1 chạm
│   │   │   │   ├── blog/           # Tin tức/Blog 20 bài SEO: chuyên mục, tìm kiếm, bài liên quan
│   │   │   │   ├── contact/        # Form liên hệ (có chống spam) & nút Zalo/Facebook
│   │   │   │   ├── ai-assistant/   # Chatbot AI (Gemini/Ollama) gợi ý món & đồ dùng (+1đ)
│   │   │   │   └── campus-map/     # Bản đồ mini 9 điểm giúp khách chọn cơ sở đang mở
│   │   │   └── components/         # UI components tối ưu tốc độ Mobile-First
│   │   └── public/                 # manifest.json, icons, hình ảnh có ghi nguồn
│   │
│   └── management/                 # Web Portal Quản lý (React + Vite + TS + Tailwind CSS)
│       └── src/                    # 1 hệ thống phân quyền RBAC -> 3 màn hình chuyên biệt
│           ├── features/
│           │   ├── vendor-portal/  # Giao diện QUÁN siêu đơn giản (2 nút lớn + khung ghi tem)
│           │   ├── shipper-portal/ # Giao diện SHIPPER (tuyến gom, sức chứa giỏ, ngăn A-F)
│           │   ├── campus-map/     # BẢN ĐỒ RIÊNG LHU (3 chế độ: Admin / Quán / Shipper)
│           │   ├── dashboard/      # Tổng quan theo đợt, công suất, cảnh báo trễ
│           │   ├── vendors/        # Quản lý quán, Hybrid confirm, Vendor Compliance
│           │   ├── inventory/      # Kho bán lẻ SKU (VPP, snack, nước) + suất quán theo đợt
│           │   ├── promotions/     # Quản lý mã giảm giá sinh viên
│           │   ├── deliveries/     # Điều phối đợt giao, trạm nhận, xử lý thiếu/trễ món
│           │   ├── allocation/     # Cấu hình động vùng, trạm, shipper, giỏ xe, khung giờ, phí
│           │   └── finance/        # Đối soát từng đợt (95%/5%), chống chi trả trùng
│           └── components/
│
├── services/
│   └── api/                        # Backend Modular Monolith (Python 3.11+ FastAPI)
│       └── app/
│           ├── core/               # Config (.env), PostgreSQL, Redis, JWT/RBAC, Rate Limit
│           └── modules/
│               ├── auth/           # Google OAuth, mật khẩu mạnh, chống brute-force/captcha
│               ├── campuses/       # 9 địa điểm (1-6, D, K, T), phòng hợp lệ, trạng thái 2 lớp
│               ├── vendors/        # Đối tác, Hybrid confirmation, compliance, lịch sử hoa hồng
│               ├── catalog/        # Danh mục đa ngành (Bán lẻ SKU & Món quán đối tác)
│               ├── inventory/      # Kho LHU (SKU, HSD) + giới hạn suất theo đợt & hold tạm
│               ├── promotions/     # Mã giảm giá, điều kiện áp dụng, giới hạn lượt dùng
│               ├── orders/         # Giỏ đa nguồn -> orders + vendor_orders, bồi hoàn thiếu món
│               ├── payments/       # >=2 phương thức thử (VietQR/SePay + COD), đối soát 95/5
│               ├── deliveries/     # Phí ship 2 cấp, sức chứa giỏ, mã 4 ký tự A-F, trạm & dự phòng
│               ├── allocation/     # Cấu hình vận hành động + snapshot theo đợt
│               ├── blog/           # Bài viết SEO, chuyên mục, tìm kiếm, bài liên quan
│               ├── ai_assistant/   # Endpoint proxy gọi Gemini/Ollama (bảo vệ API key ở server)
│               └── notifications/  # Web Push nhắc nhận hàng, cảnh báo quán chậm phản hồi
│
├── packages/
│   ├── lhu-delivery-engine/        # Module/Plugin tùy biến tự viết (đáp ứng Tiêu chí 4)
│   ├── api-client/                 # TypeScript API client sinh từ OpenAPI FastAPI
│   └── shared-types/               # Enums, DTOs & hợp đồng dữ liệu dùng chung
│
├── scripts/
│   ├── sync-context.mjs            # Tự động đồng bộ bản đồ code -> docs/CONTEXT.md (ghi đè)
│   └── backup/                     # Script sao lưu & khôi phục PostgreSQL (Tiêu chí 8)
│
├── .agents/
│   ├── hooks.json                  # Antigravity lifecycle hooks (SessionStart + PostToolUse)
│   └── skills/
│       ├── execute-task/SKILL.md   # Quy trình chạy 1 Task khóa phạm vi file (chống đụng code)
│       └── context-hygiene/SKILL.md# Quy tắc vệ sinh ngữ cảnh (ghi đè tại chỗ, ≤150 dòng)
│
├── docs/
│   ├── CONTEXT.md                  # Trạng thái sống duy nhất (GHI ĐÈ tại chỗ, ≤150 dòng)
│   ├── MASTER_PLAN.md              # Kế hoạch tổng thể 6 giai đoạn (Contract-First)
│   ├── TASKS.md                    # Bảng chia 18 Task (T01–T18) khóa Allowed Paths
│   ├── tieu-chi-cham-diem.md       # Bảng tiêu chí chấm điểm & ánh xạ mã nguồn mở
│   ├── architecture.md             # Kiến trúc hệ thống & phân hệ
│   ├── business-rules.md           # Luật nghiệp vụ (Bán lẻ đa ngành + Quán đối tác)
│   ├── database-erd.md             # Thiết kế cơ sở dữ liệu (ERD)
│   ├── ux-ui-spec.md               # Đặc tả UX/UI & Design System
│   ├── LICENSES.md                 # Bảng kê giấy phép thư viện & nguồn ảnh (Tiêu chí 7)
│   ├── ai-log.md                   # Nhật ký dùng AI có trách nhiệm (Tiêu chí 10)
│   └── modules/                    # Bản đồ tài liệu từng module
│
├── .gitignore                      # Chặn .env, mật khẩu, API key, file backup, build artifacts
├── LICENSE                         # Giấy phép MIT (Tiêu chí 6)
├── README.md                       # Tài liệu tổng quan repo
└── AGENTS.md                       # Tài liệu này
```

---

## 3. Quy tắc Bắt buộc cho AI Agents

1. **Làm việc theo Task khóa phạm vi (Chống đụng code):**
   - Trước khi viết code, **luôn đọc `docs/CONTEXT.md` và đúng dòng Task trong `docs/TASKS.md`**.
   - **Chỉ được sửa file nằm trong `Allowed Paths`** của Task đang thực hiện; nếu cần đổi contract chung (`packages/shared-types`, `packages/lhu-delivery-engine`), phải dừng báo trước.
2. **Tự động cập nhật ngữ cảnh bằng cơ chế GHI ĐÈ TẠI CHỖ (Chống dài dòng):**
   - `.agents/hooks.json` tự động chạy `scripts/sync-context.mjs` sau mỗi lần thêm/sửa/xóa file để ghi đè khối `AUTO_SYNC` trong `docs/CONTEXT.md`.
   - Sau khi hoàn tất 1 Task, Agent phải **ghi đè trực tiếp** phần Trạng thái hiện tại & 3 Thay đổi gần nhất trong `docs/CONTEXT.md` (giữ **≤ 150 dòng**), cập nhật trạng thái trong `docs/TASKS.md`, và tuyệt đối **không tạo thêm file tóm tắt/nhật ký tràn lan**.
3. **Bảo vệ bí mật tuyệt đối (Tránh trừ 1 điểm):** Không bao giờ commit `.env`, API key (Gemini/SePay/Google OAuth), mật khẩu DB hay file backup lên Git. Mọi khóa bí mật chỉ đọc từ biến môi trường tại Backend (`services/api`).
4. **Giữ Customer PWA siêu nhẹ:** Không import thư viện nặng của Admin/Bản đồ/Biểu đồ vào `apps/customer` để giữ PageSpeed Mobile cao và tốc độ đặt hàng 4 thao tác.
5. **Tách rõ 2 loại hàng hóa:**
   - **Hàng bán lẻ Kho LHU** (đồ dùng học tập, nước uống, đồ ăn vặt): quản lý theo tồn kho SKU (`inventory_items`), bán liên tục miễn còn tồn kho.
   - **Món ăn Quán đối tác:** quản lý theo đợt & giới hạn suất (`slot_item_caps`), không reset số đã bán về 0 khi quán mở thêm suất.
6. **Bất biến Nghiệp vụ & Bảo mật:**
   - Tách trạng thái 2 lớp (`campus_status` vs `vendor_status`); lưu snapshot `commission_rate` và `allocation_config` trên từng đơn/đợt.
   - Chống xác nhận trùng (Hybrid Vendor/Admin + audit log), chống ghi nhận Webhook trùng và chống chi trả đối soát 2 lần.
   - **Privacy-by-Design (Luật 91/2025/QH15):** Không lộ MSSV/họ tên đầy đủ/SĐT trên tem giấy dán túi hay ảnh chụp giao dự phòng.
7. **Tiêu chuẩn Code Tối ưu & Bảo mật (Production-Grade):** Ưu tiên **hiệu năng cao, bảo mật chặt chẽ** (prepared statements/ORM chống SQLi, validation chặt Pydantic/Zod, RBAC server-side, rate-limit, CSRF/XSS protection, idempotency, caching hợp lý, code tách module sạch) thay vì viết code sơ sài/đơn giản. Mọi thay đổi đều được thực hiện qua AI dựa trên cây thư mục chuẩn; kèm tài liệu tóm tắt ngắn gọn cho từng phần để các thành viên khác nắm vững luồng hoạt động khi commit và vấn đáp.
