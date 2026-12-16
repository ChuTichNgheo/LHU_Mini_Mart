# AGENTS.md — Nguyên tắc Kỹ thuật & Sáng tạo cho AI (LHU Mini Mart — Solo Founder Production)

Đây là tài liệu định hướng chuẩn (Source of Truth) cho AI khi thiết kế, lập trình và vận hành **LHU Mini Mart** theo mô hình **Solo Founder — Sản phẩm Thương mại Điện tử Bán Hàng Thật (Chuẩn 2026)**.

---

## 1. Tầm nhìn Sản phẩm (Real Commercial Storefront & Tech Command Center)

- **Định vị:** Sàn thương mại điện tử đa ngành nội bộ **vận hành bán hàng thật** cho cộng đồng **Đại học Lạc Hồng (LHU)** (sinh viên, giảng viên, nhân viên), không phải demo học thuật.
- **3 Nguồn hàng lõi:**
  1. **Kho bán lẻ tự nhập (`LHU_RETAIL` — quản lý tồn kho SKU, biên lợi nhuận chính):** Đồ dùng học tập/phòng thi, đồ ăn vặt hot, nước uống, tiện ích hằng ngày (áo mưa, khẩu trang...).
  2. **Quán đối tác quanh LHU (`PARTNER_FOOD` — bán theo khung giờ/suất):** Bữa sáng, trưa, chiều; **0% đội giá (giá gốc tại quán)**, **5% hoa hồng** đối soát cuối đợt.
  3. **Góc Khởi Nghiệp / Shop Sinh Viên LHU (`STUDENT_SHOP` — Marketplace kiểm duyệt):** Sinh viên LHU đăng ký mở gian hàng bán đồ tự làm (*handmade, đồ ăn nhà làm*), đồ nhập/gom order hoặc giáo trình cũ; **Admin duyệt hồ sơ Shop + duyệt từng sản phẩm (`PENDING_REVIEW → APPROVED`)**; hỗ trợ cả **gửi qua Trạm Ngăn A–F (`3k` ship)** lẫn **tự giao trong sân trường (`0đ` ship, xác nhận 2 chiều)** + hoa hồng linh hoạt (`0–3%`).
- **3 Trải nghiệm chuyên biệt trên 1 Backend Modular Monolith:**
  1. **Customer Storefront (`apps/customer` — Next.js App Router PWA):** Chuẩn SEO + GEO (AI Search 2026), SSR thực cho sản phẩm/danh mục/quán/cơ sở/blog, bản sắc thị giác **Cool Blueprint × Warm Cream × 3D Clay** (nền Xanh Băng `#EDF3FA` kèm lưới kỹ thuật mờ + thẻ Kem Trắng `#FAF9F5` + chữ Deep Navy `#16213E` + nhấn Terracotta `#D85A2A` & 4 màu ngành hàng, Phosphor Icons Duotone/Fill, 4 ảnh 3D Clay Isometric `/images/clay/*.jpg`, bộ 3 font `Plus Jakarta Sans` + `Be Vietnam Pro` + `JetBrains Mono`, Linh vật `LhuMascot` SVG 60fps, Vaul, NumberFlow, Sonner, Embla, cmdk, View Transitions API, Speculation Rules; không dùng khối đen nặng che Above-the-Fold).
  2. **Vendor Portal (`apps/management` — `VENDOR`):** Tối giản tuyệt đối cho cô chú chủ quán — chữ to, 2 nút lớn, gom món, tem giấy 4 ô ẩn MSSV, chụp ảnh menu AI ra bản nháp `DRAFT`.
  3. **Admin Command Center & Shipper Ops (`apps/management` — `ADMIN` & `SHIPPER`):** Trung tâm điều hành giàu chiều sâu kỹ thuật cho **chủ sàn solo kiểm soát toàn bộ hệ thống** (Bản đồ công nghệ MapLibre GL JS tương tác đa lớp + điều khiển vận hành trực tiếp trên bản đồ, quản lý sản phẩm/SEO/đơn/kho/đối soát/log/sức khỏe hệ thống).

---

## 2. Cấu trúc Monorepo

```text
LHU Mini Mart/
├── apps/
│   ├── customer/               # Next.js App Router PWA (Storefront bán hàng thật + SEO/GEO)
│   └── management/             # React + Vite Portal (Admin Tech Command Center + Vendor + Shipper)
├── services/
│   └── api/                    # FastAPI + SQLAlchemy Async + PostgreSQL + Redis + Alembic + FastMCP
├── packages/
│   ├── lhu-delivery-engine/    # Engine tính phí ship đợt, sức chứa giỏ, ngăn A–F, Smart Combo
│   ├── api-client/             # TypeScript API client đồng bộ với Backend
│   └── shared-types/           # Hợp đồng kiểu dữ liệu & Enums dùng chung
├── scripts/                    # sync-context.mjs, backup/restore PostgreSQL, audit_secrets.py
├── deploy/                     # Caddy (Auto HTTPS), Nginx, production env templates
└── docs/                       # CONTEXT.md (<=150 dòng, ghi đè tại chỗ), architecture, business-rules, ERD
```

---

## 3. Quy tắc Làm việc High-Agency cho AI (Gỡ bỏ Rào cản, Tối đa Sức mạnh)

1. **Toàn quyền Full-Stack Vertical Slice (Không còn khóa file nhóm):**
   - Dự án do **1 chủ sở hữu (Solo Founder)** điều phối trực tiếp với AI. AI được **toàn quyền thiết kế và chỉnh sửa xuyên suốt** từ Alembic Migration → FastAPI → `packages/shared-types` & `packages/api-client` → `apps/customer` & `apps/management` trong cùng một mạch tính năng thống nhất, miễn giữ hợp đồng dữ liệu khớp 100% và chạy xanh test/build.
2. **Khuyến khích Sáng tạo, Chủ động Đề xuất Công nghệ 2026 (Chống "Mùi Web AI"):**
   - **Không viết giao diện phẳng, rập khuôn, nhạt nhòa kiểu AI mặc định.** Chủ động áp dụng kỹ thuật & thư viện mã nguồn mở hiện đại, nhẹ, có độ hoàn thiện cao (Phosphor/Hugeicons, Vaul, NumberFlow, Sonner, Embla, Motion, Rive, Recharts/ECharts, MapLibre GL JS vector/GeoJSON/heatmap/deck layers, View Transitions API, Speculation Rules).
   - **Ngân sách hiệu năng thực tế (Performance Budget):** Không cấm cực đoan thư viện UI; mọi thư viện thêm mới đều được phép miễn hỗ trợ tree-shaking, lazy-load khi cần và giữ **Core Web Vitals** xanh (`LCP < 2.5s`, `INP < 200ms`, `CLS < 0.1`).
   - **Cấm tuyệt đối ngôn ngữ đồ án trên giao diện khách hàng:** Không bao giờ hiển thị chữ `Plugin A`, `Plugin C`, `MVP`, `SANDBOX`, `Thanh toán thử` trước mặt người mua thật.
3. **Tiêu chuẩn Production-Grade & Bảo mật Tuyệt đối:**
   - **Bảo mật bí mật:** Không bao giờ commit `.env`, API key (Gemini/SePay/Google OAuth/S3/R2), mật khẩu DB hay file backup lên Git. Mọi secret đọc từ biến môi trường server.
   - **Bất biến Nghiệp vụ & Tài chính:** Tách trạng thái 2 lớp (`campus_status` vs `vendor_status`); lưu snapshot `commission_rate` và `allocation_config`; idempotency bắt buộc cho tạo đơn, webhook thanh toán và chi trả đối soát (chống trả trùng); không reset `sold_portions` khi quán mở thêm suất.
   - **Privacy-by-Design (Luật 91/2025/QH15):** Tuyệt đối không lộ MSSV, họ tên đầy đủ hay SĐT lên tem giấy dán túi hoặc ảnh giao dự phòng.
   - **Kỹ thuật sạch:** Validation chặt (Pydantic v2 / Zod), RBAC server-side, rate-limit, prepared statements/ORM, xử lý lỗi nhất quán, có kiểm thử tự động (`pytest`, `vitest`, `tsc`, `next build`).
4. **Vệ sinh Ngữ cảnh Ghi đè Tại chỗ:**
   - Luôn đọc `docs/CONTEXT.md` đầu phiên để nắm trạng thái hiện tại.
   - Sau mỗi milestone hoàn tất, **ghi đè trực tiếp** vào `docs/CONTEXT.md` (giữ **≤ 150 dòng**, tối đa 3 thay đổi gần nhất) và **không sinh file tóm tắt/nhật ký rác** trong workspace.
