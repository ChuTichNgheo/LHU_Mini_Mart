# Bối cảnh Thực địa — Đại học Lạc Hồng (`docs/DOMAIN_CONTEXT.md`)

Tài liệu này lưu **bối cảnh đời sống thật tại Đại học Lạc Hồng (Biên Hòa, Đồng Nai)** để AI hiểu đúng đối tượng khách hàng, địa hình, thói quen và các ràng buộc thực tế khi thiết kế tính năng hoặc viết nội dung.

> **Quy tắc tách dữ liệu:** File này chỉ chứa **ngữ cảnh & quy ước vận hành**. Danh sách dữ liệu lớn có cấu trúc (VD: danh sách hàng trăm số phòng KTX, thực đơn chi tiết, giá bán, danh sách quán) **KHÔNG nhồi vào file này** mà lưu trong **Database** (quản trị qua Admin Portal hoặc file seed/JSON trong `services/api/app/`).

---

## 1. Đối tượng Khách hàng & Đặc thù Trường học

- **Cộng đồng mục tiêu:** Sinh viên, giảng viên và nhân viên Đại học Lạc Hồng (Biên Hòa, Đồng Nai).
- **Khí hậu & hành vi:** Biên Hòa nắng nóng quanh năm, mùa mưa hay có mưa rào bất chợt giữa buổi học → nhu cầu cao về nước ướp lạnh, áo mưa gấp gọn, đồ ăn trưa không cần ra khỏi trường, văn phòng phẩm/giấy thi sát giờ kiểm tra.
- **Nhạy cảm về giá & thời gian:** Sinh viên ưu tiên **giá gốc tại quán (0% đội giá)**, phí ship ghép đợt rẻ (`3.000đ`), đặt xong nhanh (< 4 chạm) trong giờ ra chơi ngắn, thanh toán VietQR 1 chạm hoặc tiền mặt tại trạm.

---

## 2. Địa bàn 9 Cơ sở LHU & Phân vùng Giao nhận

| Mã ngắn | Tên địa điểm | Phân vùng mặc định | Ghi chú thực địa |
| :---: | :--- | :---: | :--- |
| `1` | Cơ sở 1 | Vùng B | Khu vực trung tâm, đông sinh viên giờ hành chính |
| `2` | Cơ sở 2 | Vùng B | Gần Cơ sở 1, gom chung tuyến Shipper Vùng B |
| `3` | Cơ sở 3 | Vùng A | Cơ sở lớn, mật độ đơn cao, gom cùng KTX & Dược |
| `4` | Cơ sở 4 | Mở rộng | Hiện trên bản đồ nội bộ, mở theo cấu hình `campus_status` |
| `5` | Cơ sở 5 | Mở rộng | Hiện trên bản đồ nội bộ, mở theo cấu hình `campus_status` |
| `6` | Cơ sở 6 | Mở rộng | Hiện trên bản đồ nội bộ, mở theo cấu hình `campus_status` |
| `D` | Cơ sở Dược | Vùng A | Tuyến Vùng A cùng Cơ sở 3 và KTX |
| `K` | Ký túc xá (KTX) | Vùng A | Có nhu cầu ăn tối/ăn vặt/đồ thiết yếu cao *(cập nhật quy ước khu/phòng ở mục 3)* |
| `T` | Trung tâm GDTC | Mở rộng | Mở theo đợt sự kiện hoặc cấu hình Admin |

*(Vùng, trạm nhận hàng và trạng thái `ACTIVE / LOCKED / COMING_SOON` của từng cơ sở được Admin chỉnh động trong bảng `campuses` & `allocation`, không hardcode.)*

---

## 3. Quy ước Ký túc xá (KTX) & Phòng học Dự phòng

- **Phòng học / Thư viện / KTX (`pickup_locations`):**
  - Danh sách phòng cụ thể quản lý trong bảng `pickup_locations` (theo `campus_id`, `building`, `room_code`, `location_type`: `CLASSROOM | LAB | LIBRARY | DORM`).
  - **Phòng Lab thiết bị / phòng đang thi:** Mặc định khóa giao dự phòng (`delivery_enabled = false` hoặc có `blocked_time_windows`).
  - **Quy ước KTX (cập nhật khi có thông tin thực tế mới):**
    - *(Chỗ để bổ sung: tên các khu/tòa KTX, quy định bảo vệ/sảnh nhận đồ, giờ giới nghiêm, định dạng mã phòng KTX chuẩn. Khi chủ sàn cung cấp danh sách số phòng cụ thể, AI đưa danh sách vào seed/DB `pickup_locations` và chỉ ghi quy tắc định dạng tại đây.)*

---

## 4. Nhịp Sinh hoạt & Mùa vụ Kinh doanh

- **Khung giờ cao điểm giao theo đợt:**
  - **Đợt Sáng:** Trước tiết 1 (đồ ăn sáng, cà phê, bút/giấy kiểm tra).
  - **Đợt Trưa (`12:00–12:30` nhận tại trạm, nhắc nhận `12:50`):** Cao điểm cơm trưa, nước mát, ăn vặt.
  - **Đợt Chiều / Tối:** Đồ ăn vặt, nước uống, nhu cầu KTX.
- **Mùa vụ nổi bật:**
  - **Mùa thi giữa kỳ / cuối kỳ:** Bùng nổ *Combo Phòng Thi* (bút bi, bút chì 2B, gôm, giấy kiểm tra, nước tăng lực/cà phê).
  - **Mùa mưa Đồng Nai:** Áo mưa gấp gọn, dép, đồ ăn giao tận trạm không cần đi bộ ra ngoài.
  - **Đầu năm học / nhập học:** Đồ dùng thiết yếu KTX, văn phòng phẩm, giáo trình cũ từ **Shop Sinh viên LHU**.
  - **Cuối tháng:** Nhu cầu mạnh các *Combo tiết kiệm / Dưới 20k*.

---

## 5. Đặc thù 3 Nguồn Hàng trên Sàn

1. **Kho LHU (`LHU_RETAIL`):** Chủ sàn nhập sẵn văn phòng phẩm, đồ ăn vặt hot, nước uống, tiện ích hằng ngày → bán liên tục theo tồn kho SKU, biên lợi nhuận chính.
2. **Quán đối tác (`PARTNER_FOOD`):** Các cô chú bán cơm/đồ ăn quanh trường — ít rành công nghệ, cần giao diện cực kỳ đơn giản (chữ to, 2 nút lớn, chuông báo, tem giấy/tem nhiệt 4 ô, chụp ảnh menu AI ra bản nháp).
3. **Shop Sinh viên (`STUDENT_SHOP`):** Sinh viên LHU khởi nghiệp bán đồ handmade, đồ ăn nhà làm, gom order hoặc giáo trình cũ → phải qua Admin duyệt Shop & duyệt từng sản phẩm để giữ uy tín toàn sàn.
