# Đặc tả UX/UI & Hệ thống Thiết kế — LHU Mini Mart

Tài liệu đặc tả bản sắc thị giác **Royal Blue Minimalist** và kiến trúc tách biệt bố cục giữa 2 ứng dụng của **LHU Mini Mart** (chuẩn **Speed-to-Task × WCAG 2.2 AA × Privacy-by-Design**).

---

## 1. Hệ thống Màu sắc, Typography & Biểu tượng (Dùng chung Thương hiệu — Tách biệt Vai trò)

- **Màu thương hiệu & Nền chuẩn:**
  - **Primary Brand:** Xanh dương hoàng gia đậm `#0A4396` (Hover `#08357A`).
  - **Primary Soft:** Xanh băng dịu `#EBF3FF` (trạng thái danh mục active, dải thông báo đợt giao).
  - **Canvas & Surface:** Trắng tinh `#FFFFFF` (lưới sản phẩm, header, thẻ nội dung) và Xám mát siêu nhạt `#F5F7FA` (nền trang phụ & nền vận hành); viền mảnh `#E5E7EB` / `#E2E8F0`.
  - **Chữ (Ink):** Đen than `#111827` (chính), Xám `#64748B` (phụ).
- **Màu nhấn tách riêng theo ứng dụng:**
  - **CHỈ dùng cho `apps/customer`:** Vàng tươi `#FFD600` cho nút tròn `+` thêm món nhanh (mờ nhạt khi `Hết hàng`).
  - **CHỈ dùng cho `apps/management` (Semantic Ops Colors):** Đỏ `#DC2626` (Quá SLA >5p, nền nhạt `#FEF2F2`), Vàng hổ phách `#D97706` (Chờ / Đang làm, nền `#FEF3C7`), Xanh lá `#16A34A` (Hoàn thành / Đã đóng túi / Đang mở, nền `#DCFCE7`).
- **Typography:**
  - `apps/customer`: Duy nhất **`Be Vietnam Pro`** (`tabular-nums` cho giá tiền và đếm ngược khóa đợt).
  - `apps/management`: **`Be Vietnam Pro`** kết hợp **`JetBrains Mono`** CHỈ cho mã đơn (`#042`), mã ngăn (`B482`) và cột tiền đối soát.
- **Biểu tượng & Ảnh:**
  - Thống nhất bộ icon nét mảnh 1 màu `lucide-react` trên toàn monorepo.
  - Không dùng ảnh minh họa nặng hay linh vật trên UI hoặc tem in nhiệt 58mm; món chưa có ảnh dùng khung placeholder `#F5F7FA` tối giản kèm icon danh mục.
  - Không dùng nhãn kiểu code (`CAT_01 // ...`, `[ĐỢT TRƯA // ...]`), không gắn widget thời tiết hay `⌘K` Command Search phức tạp phía khách hàng.

---

## 2. Ứng dụng Khách hàng (`apps/customer` — Tối giản, Chuẩn Đặt món Nhanh)

Tối ưu Core Web Vitals (`LCP < 2.5s`, `INP < 200ms`, `CLS < 0.1`), tôn trọng Feature Flags từ `GET /api/v1/config/flags` (mặc định mở đầy đủ Mã giảm giá, Blog/Cẩm nang, Trợ lý AI, Đánh giá, Bản đồ Admin; chỉ khóa mềm 2 luồng `STUDENT_SHOP` và `EXPRESS` để luồng mua hàng sạch gọn):

### 2.1. Mobile (`390×844`)
1. **Top Bar nền trắng gọn (`56px`):** Bên trái là pill chọn cơ sở viền mảnh (`Cơ sở 3 · Bửu Long ⌄`), bên phải là nút icon tìm kiếm tròn (chạm mở thanh tìm kiếm gọn trực tiếp).
2. **Dải trạng thái đợt giao 1 dòng (`#EBF3FF`, chữ `#0A4396`):** `Đợt Trưa 12:00 · Ship 3.000đ · Khóa đơn sau MM:SS`.
3. **Bố cục chia 2 cột chuẩn đặt món nhanh:**
   - *Cột trái hẹp (~84px, sticky):* Thanh **Danh mục dọc** (`Cơm & Đồ ăn`, `Nước uống`, `Ăn vặt`, `Học tập`, `Kho LHU`, `Combo`); mục đang chọn có nền `#EBF3FF` bo góc cùng icon & chữ `#0A4396`.
   - *Cột phải:* **Lưới sản phẩm 2 cột** nền trắng tinh `#FFFFFF`.
4. **Thẻ sản phẩm tối giản tuyệt đối (không viền nặng, không badge đè lên ảnh):** Ảnh vuông `1:1` bo góc `12px` → Tên món gọn (tối đa 2 dòng) → Dòng đáy gồm giá `#111827` đậm bên trái + nút tròn `+` màu `#FFD600` bên phải. Món hết hàng làm mờ ảnh, hiện chữ `Hết hàng` gọn nhẹ và làm mờ nút `+`.
5. **Thanh Giỏ hàng nổi, Dock Hỗ trợ nhanh & Bottom Navigation 4 tab nền trắng:** Thanh giỏ nổi nằm ngay trên Bottom Nav khi có món; Bottom Nav gồm 4 tab `Đặt món` (`/`), `Cẩm nang` (`/blog`, fallback `/lien-he` nếu tắt Blog), `Đơn hàng` (`/orders`), `Tài khoản` (`/auth`). Cụm nút nổi gọn góc phải (`Zalo`, `Facebook`, `Trợ lý AI` khi bật cờ) tự động nâng cao trên thanh giỏ hàng mobile (`bottom-[136px]`) để không bao giờ che nút đặt đơn.

### 2.2. Desktop (`≥ 1024px`)
- **Header 1 tầng nền trắng (`64px`):** Logo `LHU Mini Mart` màu `#0A4396` + dropdown chọn cơ sở + ô tìm kiếm bo tròn + liên kết `Cẩm nang` (`/blog`) & `Liên hệ` (`/lien-he`) + chuông/avatar + nút pill xanh `#0A4396` `Giỏ hàng (N)`.
- **Dải đợt giao `#EBF3FF`** chạy ngang ngay bên dưới header.
- **Khung thân đồng nhất:** Cột danh mục dọc bên trái + lưới sản phẩm **4 cột** thoáng mắt bên phải; Footer tối giản đính kèm nhanh liên kết `Liên hệ`, `Zalo` và `Facebook`.

### 2.3. Trang Đơn hàng (`/orders`), Tài khoản (`/auth`), Liên hệ (`/lien-he`) & Thanh toán (`/checkout`)
- **`/orders`:** Tab gạch chân `#0A4396` (`Xác nhận · Đang xử lý · Hoàn thành · Lịch sử`) và vé nhận hàng nền trắng/viền xanh sạch nổi bật mã 4 ký tự **`B482` + `Ngăn B` + QR** (ẩn MSSV/SĐT).
- **`/auth`:** Header xanh `#0A4396` gọn + các nhóm mục bo tròn trắng trên nền `#F5F7FA` khi đã đăng nhập; khi chưa đăng nhập có **2 tab rõ ràng `Đăng nhập` / `Đăng ký`** (Gmail/LHU + mật khẩu mạnh kèm thanh đo & checklist 5 tiêu chí trực tiếp, Captcha tự lưu trữ khi nhập sai nhiều lần, báo rõ số lần sai/thời gian khóa 5 lần, tự ẩn nút Google OAuth khi chưa cấu hình `GOOGLE_CLIENT_ID`).
- **`/lien-he` (và `/contact`):** Thẻ liên hệ nhanh **Chat Zalo (`#0068FF`) & Fanpage Facebook (`#1877F2`)**, Form liên hệ chống spam lưu DB (`POST /api/v1/contact`) kèm chip chọn chủ đề nhanh và bản đồ 9 cơ sở LHU.
- **`/checkout`:** Luồng chốt đơn ngắn gọn cho `LHU_RETAIL` + `PARTNER_FOOD` → `STATION_BATCH` (`3.000đ`) + áp mã giảm giá (`LHU10K`, `SINHVIEN`) → 2 phương thức thanh toán **VietQR Napas (SSE realtime)** & **Tiền mặt tại trạm (COD)**.

---

## 3. Ứng dụng Quản lý (`apps/management` — Thực dụng, Tương phản cao)

### 3.1. Desktop — Role `ADMIN` (`≥ 1024px`)
- **Sidebar trái cố định màu `#0A4396` (`224px`):** Logo trắng `LHU Quản lý` + menu mục đang bật (`Đơn hàng`, `Quán đối tác`, `Kho LHU`, `Cơ sở & Trạm`, `Đối soát`, `Cấu hình` — tự ẩn `Bản đồ`, `Kiểm duyệt`, `Khuyến mãi`, `CMS & Blog` khi Feature Flag tương ứng tắt).
- **Top Bar nền trắng (`64px`):** Tiêu đề đợt đang chạy (`Đợt Trưa · 12:00` + chấm `● Trực tuyến`) + dãy chip cơ sở bật/khóa nhanh (`CS 1`, `CS 2`, `CS 3`, `KTX`, `CS 4`, `CS 5`...) + ô tìm kiếm + chuông SLA + ngày hiện tại.
- **Trang chủ Admin = Bảng Điều phối Đơn Live (nền `#F5F7FA`):**
  - *Hàng KPI (4 thẻ trắng phẳng `rounded-xl`):* `Tổng đơn`, `Chờ quán nhận` (`#D97706`), `Quá 5 phút` (viền đỏ `#DC2626` + nền `#FEF2F2` khi >0), `Giỏ xe X/30 đv` (thanh tiến độ `#0A4396`).
  - *Chia 2 cột `70% / 30%`:*
    - Trái: Bảng `Danh sách đơn đợt` có tab gạch chân `#0A4396` (`Tất cả · Chờ nhận · Đang làm · Đã xong`), mã đơn & mã ngăn dùng `JetBrains Mono`, nút 1 chạm **`Tiếp quản`** (`#0A4396`) ngay trên dòng quá SLA >5p và `Chi tiết` mở `OrderInspectorDrawer`.
    - Phải: 2 card xếp dọc `Shipper đang gom` (thanh tiến độ `#0A4396`) và `Đối soát đợt này (95/5)` + nút **`Xuất CSV`**.
- **Cấu hình (`DevConsolePage`):** Tích hợp bảng **Quản lý Feature Flags** cho phép Admin bật/tắt 7 cờ tính năng tức thì (`PUT /api/v1/ops/feature-flags`), phát SSE cập nhật toàn hệ thống.

### 3.2. Mobile — Role `VENDOR` & `SHIPPER` (`< 1024px`)
- **Header đặc màu `#0A4396`:** Trái là `LHU Quản lý` + phụ đề đợt giao (`Đợt Trưa · 12:00`), phải là nút pill trắng `● Đang mở` gạt trạng thái quán/ca.
- **Tab gạch chân `#0A4396` trên nền trắng:** `Chờ nhận (N) · Đang làm (N) · Đã xong (N)`.
- **Thẻ đơn hàng KDS (`VENDOR`) trên nền `#F5F7FA`:**
  - Dải tóm tắt nhanh `Cần chuẩn bị: ...`.
  - Thẻ trắng `rounded-xl` tương phản cao; đơn quá SLA >5p có vạch đỏ `#DC2626` trên đỉnh thẻ + pill `Quá Xp`.
  - **Dải tem 4 ô viền mảnh `[ CS 3 | B482 | #042 | 1/1 ]`** (Privacy-by-Design, tuyệt đối ẩn MSSV/họ tên/SĐT); mẫu **in tem nhiệt 58mm** bỏ hoàn toàn linh vật để chữ & QR in sắc nét.
  - Nút hành động chính kéo toàn chiều rộng, cao `≥ 48px`: **`Nhận đơn ngay`** (`#0A4396`) → **`Đã đóng túi xong`** (`#16A34A`).
  - Nút `Chụp ảnh món AI` chỉ hiện khi `enable_ai_assistant = true`.
- **Luồng Shipper 2 bước chính (`SHIPPER`):** `Thu gom tại quán` → `Phát tại Trạm A–F` (mã ngăn `B482` cỡ lớn đọc rõ ngoài nắng, quét QR, cập nhật mốc SSE `SHIPPER_CHECKPOINT`; mục chụp ảnh giao phòng dự phòng quá giờ đặt gọn trong tab Giao nhận).
- **Bottom Navigation 3 tab nền trắng:** `Đơn hàng`, `Thực đơn` (hoặc `Thu gom`), `Doanh thu` / `Giao nhận`.

---

## 4. Chuẩn Kỹ thuật Giao diện (Checklist Bắt buộc)

- **WCAG 2.2 AA:** Tương phản chữ $\ge 4.5:1$; không dùng gradient tím/hồng mặc định hay ngôn ngữ đồ án (`SANDBOX`, `MVP`, `Plugin`, `Tiêu chí`, `Thanh toán thử`).
- **Color-Not-Only:** Mọi trạng thái (`Đang mở`, `Quá 5p`, `Tạm khóa`, `Hết hàng`, `Ngăn B`) luôn có chữ hoặc icon đi kèm.
- **Touch Target:** Nút mobile tối thiểu `44×44px` (nút hành động Quán/Shipper $\ge 48px$), khoảng cách tối thiểu `8px`.
- **Privacy-by-Design (Luật 91/2025/QH15):** Ẩn tuyệt đối MSSV, họ tên đầy đủ và SĐT trên tem nhiệt/tem giấy 4 ô và ảnh giao phòng dự phòng.
