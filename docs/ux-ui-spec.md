# Đặc tả UX/UI & Hệ thống Thiết kế — LHU Mini Mart

Tài liệu đặc tả bản sắc thị giác và trải nghiệm cho 3 giao diện chuyên biệt của **LHU Mini Mart** (chuẩn **Action-First × WCAG 2.2 AA × Privacy-by-Design × Speed-to-Task**).

---

## 1. Phong cách & Bản sắc Thị giác Đã chốt (`apps/customer` & Admin Light Mode `apps/management`)

- **Bảng màu chủ đạo — Warm Cream Harmonious × 3D Clay (nền kem hòa quyện, nổi khối mềm mại, KHÔNG dùng nền xanh lạnh hay khối đen nặng đè màn hình):**
  - **Nền chính (Canvas):** Kem Yến Mạch dịu `#F5F1E9` (`--surface-bg`, hòa mượt với header `#F5F1E9/92` và thẻ trắng kem).
  - **Nền thẻ & Header nổi (Surface Card):** Trắng ấm `#FFFFFF` (`--surface-card`) / `#FAF8F4` với viền cát ấm mảnh `#E6DFD3` (`--border-subtle`), viền đậm `#D6CCBC` (`--border-strong`) và nền phụ `#EFEAE0` (`--surface-subtle`).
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

1. **Header 1 tầng gọn (`52px` mobile / `60px` desktop):** Nền `#F5F1E9/94` hòa vào nền kem ấm. Trên **Mobile**, gộp trực tiếp nút chọn **Trạm nhận hàng** (`Giao đến · Cơ sở 3 · Khu Bửu Long ⌄` mở Vaul Sheet 9 cơ sở dùng chung toàn app) vào bên trái và rút gọn tài khoản thành **icon Avatar tròn** góc phải (chuẩn GrabFood/ShopeeFood). Trên **Desktop**, giữ Logo Deep Navy + nav 4 mục + nút Đăng nhập.
2. **Thanh Search duy nhất (`⌘K` + `Hỏi AI`):** Mobile chỉ cần 1 dòng Tìm kiếm mỏng (`42px`, placeholder gọn không bị nút `Hỏi AI` cắt cụt); Desktop đặt nút Chọn cơ sở ngang hàng cùng thanh Tìm kiếm.
3. **Compact Status & Shortcut Strip 1 dòng (`~44px` mobile / `~56px` desktop, nền `#FFFFFF` viền `#E6DFD3`):** Gồm `LhuMascot` mini + **duy nhất 1 lần** hiển thị giờ đợt giao (`Trưa · 11:30 · còn Xp`) + pill thời tiết Biên Hòa gọn + tách riêng 2 nút lối tắt hành động (`Phòng thi`, `Đặt lại`) khỏi bộ lọc danh mục bên dưới.
4. **1 Hàng Danh mục duy nhất + Kệ hàng Grid/List (Mobile 2 cột gọn hoặc 1 cột ngang / Desktop 4 cột):** Gồm nút icon **Lọc giá cố định** (mở Vaul Sheet *Dưới 20k · 20k–35k · Cuối tháng*), dải danh mục Phosphor Duotone và nút chuyển nhanh **2 cột ↔ 1 cột ngang (List View)** trên mobile. **Card sản phẩm Warm Cream** đưa badge nguồn (`QUÁN · 0%` / `KHO LHU` / `SHOP SV`) và `★` lên góc ảnh `4:3`, bỏ tag ghi chú & bỏ dòng lặp `Đợt 11:30` dưới giá (chip ghi chú 1 chạm nằm gọn trong **Vaul Product Quick-Sheet** & **Cart Drawer**).
5. **Thanh Giỏ hàng nổi (`VndFlow` chuẩn `vi-VN` dấu chấm `.`) & Vaul Cart Drawer:** Tự động tăng padding đáy trang khi giỏ có món để không che thẻ sản phẩm cuối; tích hợp **Combo gợi ý**, **Coupon cắt khuyết**, bóc tách phí giao theo đợt minh bạch + 2 phương thức thanh toán thật (*Chuyển khoản VietQR 24/7* + *Tiền mặt tại trạm*).
6. **Trang `/auth` & `/orders`:** `/orders` hiển thị **Boarding Pass Deep Navy `#16213E` + Terracotta `#D85A2A`** cắt khuyết 2 bên nổi bật mã 4 ký tự **`B482` + `Ngăn B`**.

---

## 3. Giao diện Quán Đối tác (`apps/management` — Merchant KDS v3, Role `VENDOR`)

- **Bản sắc & Shell chuyên biệt (đồng bộ Warm Cream × Deep Navy × Terracotta × Deep Teal, không lẫn chữ Sandbox/chuyển vai trò ở tài khoản thật):**
  - **Desktop / Tablet ngang (`≥ 1024px`) — Bố cục 2 cột chuẩn Kitchen Display System:**
    - *Top Bar gọn (`64px`):* Logo + Tên quán + trạng thái `● Đang nhận đơn` / `Tạm nghỉ` (hiện badge khóa nếu Admin tạm khóa tài khoản) · giữa là thanh Đợt giao live (`Đợt Trưa 12:00 • Gom hàng 11:30 • Trực tuyến`) · phải là 3 tab segmented (`Đơn bếp (N)` · `Thực đơn` · `Doanh thu`), popover chuông Web Audio (*Bật/tắt + Nghe thử*), **duy nhất 1 nút `Chụp món AI`** và nút Đăng xuất.
    - *Cột trái cố định (`TỔNG PHẦN CẦN NẤU · X phần`):* Gom tổng số phần từng món cần nấu ngay kèm **công tắc gạt `Còn / Hết`** (xanh ngọc bên phải khi Còn; xám bên trái + toast Hoàn tác 4,5s khi gạt Hết), khối *Món khác đang bán* và tóm tắt *Trạng thái bếp*.
    - *Cột phải (Lưới Thẻ Đơn 2 cột + bộ lọc `Tất cả · Chờ nhận · Đang nấu · Đã xong`):*
      - Header thẻ: Mã `#042` (`JetBrains Mono`), vạch đỏ mảnh đỉnh thẻ + pill cảnh báo gọn khi quá 5p (`Chờ Xp • LHU hỗ trợ gọi`), giá đơn căn phải.
      - **Dải Tem Giao Hàng 1 dòng (`CompactThermalStrip` — Privacy-by-Design, cấm lộ MSSV/SĐT):** 4 ô `[CS K | P.K205 | #042 | Kiện 1/2]` + icon khiên (bấm vào phóng to khung 4 ô chép tay) + nút **`In tem (N)`** in tem nhiệt có Linh vật LHU & QR.
      - Danh sách món tách dòng gọn, ghi chú khách trong callout hổ phách dịu (`#FEF6E7`, viền trái `#D98A1F`), nút phụ `Báo thiếu` nhỏ gọn tránh bấm nhầm, nút đáy `≥ 48px` (`Nhận đơn ngay` Deep Navy `#16213E` → `Đã đóng túi xong` Xanh ngọc `#1F7A72`).
  - **Mobile (`< 1024px`):** Header 2 dải gọn (chạm tên quán mở sheet *Trạng thái quán / Chuông / Đăng xuất*), khối *Tổng phần cần nấu* dạng thẻ gập/mở nhanh, danh sách thẻ đơn 1 cột và **Bottom Navigation 3 tab** (`Đơn bếp` · `Thực đơn` · `Doanh thu`).
- **Tab `Thực đơn` & Luồng AI Chụp ảnh Menu (Guardrail 4 lớp):** Tìm món + công tắc `Còn/Hết` 1 chạm + nút **`Chụp ảnh món hôm nay (AI)`** luôn tạo **`BẢN NHÁP HÔM NAY (DRAFT)`** (không tự mở bán); món quen điền sẵn giá cũ + `-5k/+5k`, món mới chọn nhanh `20k | 25k | 30k | 35k` và giới hạn suất → bấm **`MỞ BÁN TẤT CẢ`**.
- **Tab `Doanh thu`:** Thẻ tổng kết tiền quán thực nhận (`95%` — 0% đội giá) kèm 3 chỉ số (*Đơn đã xong · Tổng tiền món · Hoa hồng 5%*) và lịch sử đơn hoàn thành.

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
