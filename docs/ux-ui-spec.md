# Đặc tả UX/UI & Hệ thống Thiết kế — LHU Mini Mart

Tài liệu đặc tả bản sắc thị giác và trải nghiệm cho 3 giao diện chuyên biệt của **LHU Mini Mart** (chuẩn **Action-First × WCAG 2.2 AA × Privacy-by-Design × Speed-to-Task**).

---

## 1. Phong cách & Bản sắc Thị giác Đã chốt (`apps/customer`)

- **Phong cách chủ đạo (Hướng 2 — Siêu thị Tiện lợi Tối giản kiểu GS25 / 7-Eleven hiện đại):**
  - Nền trắng / xám nhạt cực sạch, độ tương phản cao (WCAG 2.2 AA $\ge 4.5:1$) để **nhìn rõ ngoài nắng sân trường**.
  - **Phân màu nhận diện riêng theo 4 ngành hàng** (luôn đi kèm icon Lucide + nhãn chữ, không phụ thuộc màu):
    - **Đồ ăn** (nóng/bữa chính theo đợt)
    - **Nước uống** (giải khát, sữa, trà sữa)
    - **Đồ ăn vặt** (snack, bánh theo xu hướng)
    - **Đồ dùng học tập** (bút, vở, giấy kiểm tra, phụ kiện sinh viên)
  - Chữ số **giá tiền**, **đồng hồ đếm ngược khóa chuyến** và **mã nhận hàng 4 ký tự (`B482`)** kích thước lớn, dùng `font-variant-numeric: tabular-nums`.

---

## 2. Màn hình Đầu tiên Khách hàng (`Above-the-Fold` — Mobile `390×844`)

Tối ưu **4 thao tác hoàn tất đơn** (`LCP ≤ 2.5s`, `INP ≤ 200ms`, `CLS ≤ 0.1`) với các thanh & lối tắt đặc trưng đã chốt:

1. **Thanh Cơ sở & Đếm ngược Khóa chuyến:** Chọn nhanh cơ sở (`1–6, D, K, T`; hiển thị rõ điểm đang mở vs tạm khóa) + thanh nổi **"Sắp khóa chuyến 12:00 — còn XX phút"**.
2. **Thanh Lọc nhanh theo Túi tiền Sinh viên:** 3 chip 1 chạm **`Dưới 20k`** · **`20k–35k`** · **`Cứu đói cuối tháng`**.
3. **Lối tắt Nhu cầu Khẩn cấp:** Nút **"Sắp vào phòng thi — mua gấp bút/giấy"** (trỏ thẳng nhóm đồ dùng học tập kho LHU có sẵn).
4. **Nút "Đặt lại đơn quen" 1 chạm:** Dành cho sinh viên đã có lịch sử đơn.
5. **Khối Plugin C — Combo Sinh viên theo Túi tiền:** Gợi ý ghép đa ngành (*đồ ăn + nước + đồ dùng học tập*) theo ngân sách & cơ sở còn suất.
6. **Minh bạch thanh toán & Trạm nhận:** Giá gốc tại quán (`0%` đội giá), bảng bóc tách phí ship (`3.000đ` / `+2.000đ` / `+3.000đ`; `Giao liền` hiện rõ *Tạm khóa*), $\ge 2$ phương thức thanh toán thử (*VietQR/SePay Sandbox* + *COD tại trạm*), thẻ nhận hàng nổi bật **`B482` + `Ngăn B` + mã xác minh phụ**.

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
