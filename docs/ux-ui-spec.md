# Đặc tả UX/UI & Hệ thống Thiết kế — LHU Mini Mart

Tài liệu đặc tả bản sắc thị giác và trải nghiệm cho 3 giao diện chuyên biệt của **LHU Mini Mart** (chuẩn **Action-First × WCAG 2.2 AA × Privacy-by-Design × Speed-to-Task**).

---

## 1. Phong cách & Bản sắc Thị giác Đã chốt (`apps/customer` & Admin Light Mode `apps/management`)

- **Bảng màu chủ đạo — Cool Blueprint × Warm Cream × 3D Clay (tươi mát, nổi khối tự nhiên, KHÔNG dùng khối đen nặng đè màn hình):**
  - **Nền chính (Canvas):** Xanh Băng mịn `#EDF3FA` (`--surface-bg`, nền trơn sạch không kẻ lưới ô vuông) — hợp khí hậu Biên Hòa & bản sắc ĐH Lạc Hồng.
  - **Nền thẻ & Header nổi (Surface Card):** Kem Trắng ấm `#FAF9F5` (`--surface-card`) / `#FFFFFF` (`--surface-pure`) với viền mảnh `#D8E2EE` (`--border-subtle`) và nền phụ `#F1EFE9` (`--surface-subtle`).
  - **Cấu trúc & Chữ (Ink):** Deep Navy `#16213E` (`--ink-primary`, tiêu đề, giá tiền, nút chính nền tối, tương phản > 13:1 ngoài nắng) · Slate `#52607A` (`--ink-secondary`, mô tả/nhãn phụ) · Muted `#8492A6` (`--ink-muted`, trạng thái khóa/placeholder).
  - **Màu nhấn chính (Primary Accent):** Cam đất Terracotta `#D85A2A` (`--brand-accent`, nút CTA thanh toán, chấm giỏ hàng, badge nổi bật) & `#BF481C` hover / `#B84217` text (`--brand-accent-text`, đạt chuẩn **WCAG 2.2 AA $\ge 4.5:1$**).
  - **Phân màu & 4 ảnh 3D Clay Isometric theo 4 ngành hàng** (lưu tại `apps/customer/public/images/clay/*.jpg`, luôn đi kèm Phosphor Duotone icon + nhãn Technical Mono):
    - **Đồ ăn (`CAT_01 // LOCAL_FOOD`):** Hổ phách `#D98A1F` (badge `#FEF6E7` / chữ `#9A5E0A`, ảnh `food.jpg`) — quán đối tác `0%` đội giá.
    - **Nước uống (`CAT_02 // BEVERAGES`):** Xanh ngọc sâu `#1F7A72` (badge `#EAF6F4` / chữ `#175F58`, ảnh `drinks.jpg`) — giải khát, trà sữa, nước ướp lạnh.
    - **Đồ ăn vặt (`CAT_03 // SNACKS`):** Cam đất Terracotta `#D85A2A` (badge `#FFF1EB` / chữ `#B84217`, ảnh `snacks.jpg`) — snack, bánh tráng, mì ly.
    - **Học tập & Phòng thi (`CAT_04 // STUDY_KIT`):** San hô ấm `#E4785B` (badge `#FFF2EE` / chữ `#B84C32`, ảnh `stationery.jpg`) — bút, giấy thi, tiện ích Kho LHU.
  - **Typography 3 lớp:** `Plus Jakarta Sans` (Display) · `Be Vietnam Pro` (Body) · `JetBrains Mono` (`tabular-nums` cho giá tiền, đếm ngược khóa đợt, nhãn Technical Mono `[ĐỢT TRƯA // 11:30]`, mã nhận hàng 4 ký tự `B482`).
  - **Không trùng lặp nút điều khiển:** Chỉ giữ **1 thanh Tìm kiếm duy nhất** (tích hợp `⌘K` Command Search) và **1 nút `Hỏi AI` duy nhất** ngay trong thanh Tìm kiếm (không đặt nút nổi đen góc dưới phải che sản phẩm/giỏ hàng).
  - **Ảnh & Linh vật:** Linh vật sinh viên LHU (`LhuMascot` SVG 60fps); thẻ sản phẩm ưu tiên ảnh món ăn/đồ dùng thật, khi chưa có ảnh thì hiển thị bộ **4 ảnh 3D Clay Isometric** sắc nét trên nền `#FAF9F5`.

---

## 2. Màn hình Khách hàng (`apps/customer` — Tối ưu Above-the-Fold 2026)

Tối ưu **4 thao tác hoàn tất đơn** (`LCP ≤ 2.5s`, `INP ≤ 200ms`, `CLS ≤ 0.1`), **hàng sản phẩm đầu tiên phải xuất hiện ngay trong màn hình mở đầu trên cả Mobile (`390×844`) lẫn Desktop (`1280×800`)**:

1. **Header 1 tầng gọn (`56–60px`):** Nền `#FAF9F5` nổi trên lưới blueprint, Logo Deep Navy + chấm Terracotta, nav gọn (`Trang chủ`, `Đơn hàng`, `Cẩm nang`, `Liên hệ`) + nút Đăng nhập (Mobile chỉ giữ nút Đăng nhập gọn, không lặp Search/AI).
2. **Thanh Chọn Cơ sở (Vaul Sheet 9 cơ sở) & Thanh Search duy nhất (`⌘K` + `Hỏi AI`)** nằm gọn trên 1 hàng (desktop) hoặc 2 dòng mảnh (mobile).
3. **Editorial Compact Strip (`~76px` mobile / `~94px` desktop, nền `#FAF9F5` viền `#D8E2EE`):** Gồm `LhuMascot` SVG 60fps + nhãn Mono `[ĐỢT TRƯA // 11:30 · còn Xp]` (`NumberFlow`) + tiêu đề *"Giá gốc tại quán · Giao tận 9 cơ sở LHU"* + 1 dải chip vuốt ngang (*Phòng thi · Đặt lại · Dưới 20k · 20k–35k · Cuối tháng*).
4. **Kệ hàng Grid (2 cột mobile / 4 cột desktop):** Dải danh mục Phosphor Duotone + **Card sản phẩm Warm Cream** tỷ lệ ảnh `4:3` (ảnh thật hoặc 3D Clay), nhãn Mono phân nguồn (`QUÁN · 0%` vs `KHO LHU` / `STUDENT_SHOP`), nút `+` màu theo ngành hàng, chạm card mở **Vaul Product Quick-Sheet + Chip ghi chú 1 chạm**.
5. **Thanh Giỏ hàng nổi (`NumberFlow`) & Vaul Cart Drawer:** Tích hợp **Combo gợi ý**, **Coupon cắt khuyết**, bóc tách phí giao theo đợt minh bạch + 2 phương thức thanh toán thật (*Chuyển khoản VietQR 24/7* + *Tiền mặt tại trạm*).
6. **Trang `/auth` & `/orders`:** `/orders` hiển thị **Boarding Pass Deep Navy `#16213E` + Terracotta `#D85A2A`** cắt khuyết 2 bên nổi bật mã 4 ký tự **`B482` + `Ngăn B`**.

---

## 3. Giao diện Quán Đối tác (`apps/management` — Role `VENDOR`) *(Đã chốt Phiên 3)*

- **Bố cục 2 Tab lớn (Phương án A — tối ưu điện thoại):**
  - **Tab 1 — `CẦN LÀM NGAY`:**
    - *Khối trên (Gom tổng món):* Hiện tổng số phần từng món cần nấu 1 lượt + nút **`HẾT MÓN NÀY` 1 chạm** ngay cạnh mỗi món (khóa bán ngay trên web khách).
    - *Khối dưới (Từng thẻ đơn):* Hiển thị nổi bật **Khung 4 ô Tem giấy** (`CƠ SỞ 1–6/D/K/T · PHÒNG · MÃ ĐƠN #042 · KIỆN 1/2` — **cấm hiện MSSV/tên đầy đủ**), ghi chú riêng bôi nền vàng đậm (*KHÔNG HÀNH, ÍT CƠM*), nút xanh to **`ĐÃ ĐÓNG TÚI XONG` (`≥ 48px`)**, kèm nút **`BÁO THIẾU CHO ADMIN`** khi cần bồi hoàn.
  - **Tab 2 — `ĐÃ XONG & TIỀN HÔM NAY`:** Hiện tổng tiền quán thực nhận (`95%`) + lịch sử đã đối soát/chuyển khoản.
- **Luồng AI Chụp ảnh Cập nhật Món hằng ngày (Phương án A — Guardrail 4 lớp):**
  - Nút camera nổi to góc dưới **`+ CHỤP MÓN HÔM NAY`** hỗ trợ: *Chụp 1 món*, *Chụp cả khay 4–6 món*, hoặc *Chọn nhiều ảnh từ thư viện máy*.
  - AI cắt ảnh (`Pillow`) + nhận diện món + tra trí nhớ quán (`vendor_dish_memory`) → luôn ra **`BẢN NHÁP HÔM NAY (DRAFT)`** (không tự đăng bán).
  - Món quen: điền sẵn `Giá cũ` + 2 nút to **`-5k` / `+5k`**. Món mới/phân vân: ô cam chọn nhanh `20k | 25k | 30k | 35k`. Kèm nút chọn **Giới hạn suất đợt này** (`10 | 20 | 30 suất`) → bấm **`MỞ BÁN TẤT CẢ`**.
- **Âm báo & Hybrid Override:** Phát chuông báo khi có đơn mới; quá 5–10 phút quán chưa bấm `NHẬN ĐƠN` sẽ tự bắn cảnh báo đỏ về Admin để gọi hỗ trợ (khóa chống xác nhận trùng).

---

## 4. Giao diện Quản lý & Shipper (`apps/management`) *(Đã chốt Phiên 4)*

- **Trang chủ Admin (`Map-First` — Phương án B):**
  - **Trung tâm (~60% màn hình):** **Bản đồ riêng LHU dùng MapLibre GL JS (BSD-3-Clause, 100% mã nguồn mở, 0đ)** với style tối giản **ẩn toàn bộ POI mặc định**, chỉ hiển thị đường phố khu vực LHU Biên Hòa + **9 cơ sở LHU (`1–6, D, K, T`)** + **các quán hợp tác**.
  - **Badge trên đầu mỗi quán:** Thẻ gọn hiện `[Màu trạng thái] Tên ngắn · X/Y` (VD `🟢 Cơm Cô A · 8/12` — đã xong 8 trên 12 đơn), tự gom cụm khi sát nhau chống đè chữ; bấm vào mở popup chi tiết kèm nút **`Gọi quán (Hybrid)`** và nút **`Chỉ đường bằng Google Maps`** 1 chạm (0đ, không cần API key).
  - **Cột trái:** Bộ lọc 3 lớp (*Cơ sở / Quán / Shipper*) và 2 lớp trạng thái.
  - **Cột phải:** Thẻ cảnh báo nóng (*quán chưa nhận đơn > 5p, giỏ xe > 85%*) + bảng đối soát `95%/5%`.
  - *(Ghi chú: Bản đồ mini bên `apps/customer` vẫn dùng sơ đồ SVG 9 điểm siêu nhẹ để giữ PageSpeed Mobile cao).*
- **Màn hình Shipper 3 bước (vuốt/chuyển tab theo tiến trình chuyến):**
  1. *Thu gom tại Quán:* Danh sách quán có đơn trong vùng + thanh sức chứa giỏ xe quy đổi (`26/30 đv`) + checklist 4 tiêu chuẩn tem giấy.
  2. *Đứng Trạm Phát hàng (Ngăn `A–F`):* Lưới 6 ngăn `A | B | C | D | E | F` hiện số đơn chờ lấy; bấm ngăn hoặc nhập `482` → đối chiếu mã xác minh phụ trên ĐT sinh viên → bấm `ĐÃ GIAO`.
  3. *Quá giờ nhận (`12:50` / `13:00`):* Lọc đơn chưa lấy → nút `GỬI NHẮC 1 CHẠM` và nút `CHỤP ẢNH GIAO PHÒNG DỰ PHÒNG` (nhắc khung chụp chỉ lấy túi & vị trí, không lộ mặt/MSSV).

---

## 5. Chuẩn Kỹ thuật Giao diện (Checklist Bắt buộc)

- **WCAG 2.2 AA:** Tương phản chữ $\ge 4.5:1$; tránh gradient tím/hồng mặc định kiểu AI.
- **Color-Not-Only:** Mọi trạng thái (`Đang mở`, `Quá tải`, `Tạm khóa`, `Ngăn B`, `Bản nháp`) đều có icon + chữ.
- **Touch Target:** Nút trên mobile tối thiểu `44×44px` (nút Quán $\ge 48px$), khoảng cách $\ge 8px$.
- **Privacy & Legal Copy:** Che MSSV/SĐT mặc định; không dùng câu miễn trừ mọi trách nhiệm.
