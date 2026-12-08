# Quy tắc Nghiệp vụ LHU Mini Mart (Business Rules)

Tài liệu quy định toàn bộ luật nghiệp vụ chính thức của hệ thống **LHU Mini Mart** cho mô hình **Siêu thị Mini Đa ngành + Kết nối Quán ăn quanh Đại học Lạc Hồng**, kết hợp yêu cầu vận hành thật và bộ tiêu chí chấm điểm môn học.

---

## 1. Mô hình Kinh doanh & 2 Nhóm Nguồn Hàng

1. **Nhóm 1 — Hàng bán lẻ tự nhập (Kho LHU Mini Mart — mở rộng linh hoạt):**
   - Gồm **Đồ dùng học tập & Tiện ích sinh viên hằng ngày** (bút, vở, giấy kiểm tra, văn phòng phẩm, phụ kiện, khẩu trang, áo mưa gấp gọn...; danh mục thiết kế mở để dễ thêm mặt hàng tiện lợi mới theo nhu cầu thực tế), **Đồ ăn vặt** theo xu hướng, **Nước uống** đóng chai/hộp.
   - Đóng gói sẵn các **Combo 1 chạm** (*Combo Phòng Thi*, *Combo Trời Mưa Đồng Nai*, *Combo Cứu đói cuối tháng*) nhằm tăng giá trị đơn và biên lợi nhuận (`15–30%`).
   - LHU Mini Mart tự quản lý tồn kho theo mã hàng (**SKU**), giá vốn, hạn sử dụng (với thực phẩm) và bán xuyên suốt khi còn tồn kho (không phụ thuộc giờ nấu của bếp quán ăn).
2. **Nhóm 2 — Đồ ăn chế biến từ Quán đối tác quanh LHU:**
   - Phục vụ bữa sáng, trưa, chiều; do quán chế biến, đóng gói và quản lý suất theo từng đợt.
   - **0% tăng giá món:** Giá hiển thị cho sinh viên bằng đúng giá bán tại quán.
   - **Hoa hồng 5%:** Thỏa thuận riêng với quán đối tác, lưu `commission_rate` + `commission_effective_from` và lưu **snapshot tỷ lệ hoa hồng** lên từng `vendor_order` khi đặt.

---

## 2. Xác thực, Phân quyền & Bảo vệ Dữ liệu Cá nhân

1. **Đăng nhập & Xác minh thành viên LHU:**
   - Hỗ trợ đăng nhập Google OAuth (và tài khoản email/mật khẩu mạnh cho các vai trò quản trị/quán).
   - Bảo mật đăng nhập: yêu cầu mật khẩu mạnh, **chặn đăng nhập sai nhiều lần (Rate Limit / khóa tạm)** kết hợp Captcha.
   - Xác minh thành viên cộng đồng LHU (họ tên, MSSV/MGV, SĐT) để hưởng ưu đãi/mã giảm giá nội bộ.
2. **Phân quyền 4 vai trò (RBAC — kiểm tra ở cả Frontend & Backend):**
   - `CUSTOMER`: Sinh viên, giảng viên, nhân viên LHU.
   - `VENDOR`: Chủ quán đối tác (chỉ xem giao diện quán đơn giản, đơn của quán mình và đối soát của quán mình).
   - `SHIPPER`: Nhân sự thu gom & giao nhận (chỉ xem tuyến thu gom, sức chứa giỏ xe, trạm & đơn thuộc ca phụ trách).
   - `ADMIN`: Quản trị toàn hệ thống, bản đồ điều phối, kho bán lẻ LHU, cấu hình phân bổ và đối soát tài chính.
3. **Privacy-by-Design (Luật Bảo vệ DLCN 91/2025/QH15):**
   - **Không hiển thị công khai MSSV, họ tên đầy đủ hay SĐT** trên tem giấy dán túi đồ ăn hoặc ảnh chụp xác nhận giao dự phòng.

---

## 3. Phạm vi Địa điểm, Bản đồ Riêng & Trạng thái 2 Lớp

1. **9 Địa điểm LHU & Mã ngắn chuẩn hóa:**
   - `1–6`: Cơ sở 1 đến Cơ sở 6 · `D`: Cơ sở Dược · `K`: Ký túc xá (KTX) · `T`: Trung tâm GDTC.
2. **Phạm vi Thử nghiệm (2 Vùng, 2 Shipper):**
   - **Vùng A (Shipper 01):** Cơ sở `3`, Ký túc xá (`K`), Cơ sở Dược (`D`).
   - **Vùng B (Shipper 02):** Cơ sở `1`, Cơ sở `2`.
   - **Tạm khóa / Sắp mở:** Cơ sở `4, 5, 6` và Trung tâm GDTC (`T`) vẫn hiện trên bản đồ nội bộ để thấy quy mô nhưng khóa đặt hàng.
3. **Tách biệt 2 lớp Trạng thái:**
   - **Cơ sở (`campus_status`):** `ACTIVE` | `LOCKED` | `COMING_SOON`.
   - **Quán (`vendor_status`):** `OPEN` | `PAUSED` | `OVERLOADED` | `CLOSED_BY_SLOT`.
4. **Phòng Dự phòng (`pickup_locations`):**
   - Mỗi phòng có `delivery_enabled` độc lập với trạng thái mở cửa thực tế và khóa theo khung giờ (VD đang thi).
   - Phòng học mở cửa (được duyệt), điểm nhận tại Thư viện/KTX được phép chọn; **phòng Lab thiết bị hoặc phòng khóa cửa mặc định `LOCKED`**.

---

## 4. Giỏ hàng Đa nguồn, Tồn kho, Công suất & Mã giảm giá

1. **Tách đơn theo nguồn:** Một giỏ hàng có thể gồm món từ nhiều quán đối tác + đồ dùng học tập/nước uống/đồ ăn vặt từ kho LHU → tạo 1 đơn tổng (`orders`) và tách thành các `vendor_orders` tương ứng (trong đó kho LHU là 1 `vendor_type = LHU_INTERNAL`).
2. **Kiểm soát Tồn kho & Công suất 3 lớp:**
   - **Kho bán lẻ LHU:** Trừ/giữ tồn kho theo `stock_qty` và `held_qty` (chống overselling khi nhiều khách thanh toán cùng lúc).
   - **Quán đối tác:** Giới hạn tổng phần/đợt và giới hạn từng món/đợt (`slot_item_caps`). Khi quán mở thêm suất, cộng thêm vào hạn mức, **không reset số đã bán về 0**.
   - **Sức chứa Giỏ xe Shipper:** Quy đổi theo đơn vị sức chứa (VD: Cơm = `2đv`, Nước/Đồ ăn vặt/VPP nhỏ = `1đv`). Chạm ngưỡng sức chứa HOẶC đến giờ khóa đợt là dừng nhận thêm.
3. **Mã giảm giá (`promotions`):** Hỗ trợ mã giảm cố định (VNĐ) hoặc phần trăm (%) kèm điều kiện đơn tối thiểu, thời hạn hiệu lực, giới hạn lượt dùng/người dùng và phạm vi áp dụng (toàn sàn hoặc nhóm sản phẩm).
4. **Xử lý thiếu món sau xác nhận:** Cho khách chọn bồi hoàn (**Hoàn tiền món thiếu / Voucher / Đổi món**), không tự ý đổi món hay ép tặng quà cố định.

---

## 5. Vận hành Quán đối tác (Hybrid, Tem giấy 4 ô & AI Chụp ảnh Menu)

1. **Chế độ Hybrid:** Quán tự xác nhận (`SELF_MANAGED`: bấm `Nhận đơn` → `Đã chuẩn bị xong`) hoặc Admin hỗ trợ tiếp quản khi quá hạn (`LHU_ASSISTED`). Một đơn chỉ xác nhận 1 lần, có audit log.
2. **Tem giấy viết tay (không cần máy in/QR):** Quán đóng túi và ghi 4 thông tin ngắn theo đúng khung hiển thị trên app quán: `Cơ sở (1–6/D/K/T)`, `Phòng`, `Mã đơn ngắn (#042)`, `Số kiện (1/2)`.
3. **AI Chụp ảnh Cập nhật Món hằng ngày (Guardrail 4 lớp chống sai giá):**
   - Hỗ trợ chụp **1 ảnh/món** hoặc **1 ảnh cả khay 4–6 món**; AI nhận diện món, cắt ảnh (`Pillow`) và tra lịch sử giá riêng của quán (`vendor_dish_memory`, không dùng chung giữa các quán).
   - **Cấm tự đăng bán:** Mọi kết quả AI chỉ tạo **`BẢN NHÁP HÔM NAY (DRAFT)`**; bắt buộc chủ quán (hoặc Admin hỗ trợ) bấm `XÁC NHẬN MỞ BÁN`.
   - Món quen có độ tin cậy cao: điền sẵn giá cũ kèm nút chỉnh nhanh `-5k / +5k`. Món mới hoặc độ tin cậy thấp: để trống ô giá màu cam kèm nút chọn nhanh `20k | 25k | 30k | 35k`.

---

## 6. Giao nhận 2 Cấp độ, Trạm Sân trường & Phòng Dự phòng

1. **Giao theo đợt — Nhận tại Trạm (`BATCH`, Đang mở):**
   - Phí ship: **`3.000đ`** đơn đầu; **`+2.000đ`** mỗi đơn bổ sung cùng quán/nguồn; **`+3.000đ`** mỗi đơn bổ sung khác quán (trong cùng lượt nhận tại trạm). Nhiều sản phẩm trong 1 đơn không tự tính là đơn bổ sung.
   - Hệ thống cấp **Mã nhận hàng 4 ký tự** dạng `<Ngăn A-F><3 số>` (VD `B482` → **Ngăn B**) + mã xác minh phụ để đối chiếu khi bàn giao.
   - Gửi nhắc trước giờ đóng trạm (VD `12:50` cho khung `12:30–13:00`). Quá giờ nhận mới chuyển giao **Phòng dự phòng hợp lệ** đã thỏa thuận + chụp ảnh gói hàng tại điểm đặt (không chụp mặt người/MSSV, không dùng điều khoản miễn trừ mọi trách nhiệm trái Điều 25 Luật BVQLNTD 2023).
2. **Giao liền tận tay (`EXPRESS`, Tạm khóa ở bản thử nghiệm):**
   - **`12.000đ`** cho `2 km` đầu + **`3.000đ/km`** tiếp theo (làm tròn lên theo từng km bắt đầu), giao tận tay xác nhận OTP/QR.

---

## 7. Thanh toán (≥ 2 Phương thức Thử) & Đối soát Cuối đợt

1. **Tối thiểu 2 phương thức thanh toán ở chế độ thử nghiệm:**
   - **Phương thức 1 (Khuyến nghị):** Chuyển khoản **VietQR + SePay Sandbox** (webhook tự động xác nhận, xác thực chữ ký/API key, chống ghi nhận trùng).
   - **Phương thức 2:** **Thanh toán khi nhận hàng tại Trạm (COD)** (hoặc cổng giả lập thứ 2 dành cho hàng bán lẻ/đơn giá trị nhỏ trong giới hạn cho phép).
2. **Đối soát & Chi trả Quán (`95%` Quán / `5%` Nền tảng):**
   - Cuối mỗi đợt giao lập bảng đối soát có mã đợt riêng cho từng quán; Admin kiểm tra, phê duyệt rồi chuyển khoản (chống chi trả 2 lần / idempotency).

---

## 8. Nội dung Blog SEO, Liên hệ & Trợ lý AI

1. **Blog / Tin tức LHU (4 chuyên mục × 5 bài = 20 bài SEO):**
   - *Ăn gì quanh LHU (5 bài)* · *Góc Học tập & Mùa thi LHU (5 bài)* · *Đồ ăn vặt & Nước uống hot (5 bài)* · *Cẩm nang LHU Mini Mart (5 bài)*.
   - Có chuyên mục, tìm kiếm, bài liên quan; mọi thông tin phải được kiểm chứng (không copy nguyên văn AI bịa thông tin), ảnh tự chụp hoặc ghi nguồn rõ ràng tại [LICENSES.md](LICENSES.md), index đầy đủ `20/20` trên Google.
2. **Kênh hỗ trợ:** Form liên hệ trực tiếp (có chống spam) và nút kết nối nhanh Zalo/Facebook.
3. **Chatbot AI (Điểm cộng):** Tích hợp qua Backend FastAPI (Gemini hoặc Ollama) để hỗ trợ tìm món ăn, đồ dùng học tập và giải đáp khung giờ/trạm nhận hàng.

---

## 9. Cấu hình Phân bổ Động & Tuân thủ Pháp lý (2026)

- Số trạm, vị trí trạm, phân vùng, phân công shipper, sức chứa giỏ xe, khung giờ và biểu phí đều do Admin cấu hình động trong `allocation` (lưu snapshot theo từng đợt, không đổi đơn đã chốt).
- **Đồ án / Sandbox vs Vận hành thật:** Giai đoạn đồ án chạy dữ liệu & giao dịch thử nghiệm; trước khi mở kinh doanh thu tiền thật phải hoàn tất thủ tục theo Luật TMĐT `122/2025/QH15`, NĐ `248/2026/NĐ-CP` (bao gồm Vendor Compliance / eKYC từ `01/01/2027` và ATTP), Luật DLCN `91/2025/QH15` và thỏa thuận văn bản với ĐH Lạc Hồng.
