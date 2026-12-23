# Quy tắc Nghiệp vụ LHU Mini Mart (Business Rules)

Tài liệu quy định toàn bộ luật nghiệp vụ chính thức của hệ thống **LHU Mini Mart** — Sàn thương mại điện tử đa ngành nội bộ cho cộng đồng Đại học Lạc Hồng (LHU).

> **Bất biến bắt buộc:** Mọi thay đổi về tính tiền, hoa hồng, phí ship, trạng thái đơn, tồn kho hoặc kiểm duyệt đều phải đối chiếu và cập nhật tài liệu này trước/cùng lúc sửa code.

---

## 1. Mô hình Kinh doanh & 3 Nguồn Hàng Lõi

1. **Kho bán lẻ tự nhập (`LHU_RETAIL` — Biên lợi nhuận chính `15–30%`):**
   - Đồ dùng học tập & tiện ích sinh viên (bút, vở, giấy kiểm tra, phụ kiện, khẩu trang, áo mưa gấp gọn...), đồ ăn vặt hot, nước uống đóng chai/hộp và các **Combo 1 chạm** (*Combo Phòng Thi, Combo Trời Mưa, Combo Cứu đói cuối tháng*).
   - Quản lý tồn kho theo **SKU**, giá vốn, hạn sử dụng; bán xuyên suốt khi còn tồn kho.
2. **Quán đối tác quanh LHU (`PARTNER_FOOD` — Bán theo khung giờ/suất):**
   - Phục vụ bữa sáng, trưa, chiều; do quán chế biến, đóng gói và quản lý suất theo đợt.
   - **0% đội giá món:** Giá bán trên sàn bằng đúng giá tại quán.
   - **Hoa hồng 5%:** Lưu `commission_rate` + `commission_effective_from` và luôn lưu **snapshot tỷ lệ hoa hồng (`commission_rate_snapshot`)** lên từng `vendor_order` khi tạo đơn.
3. **Góc Khởi Nghiệp / Shop Sinh Viên LHU (`STUDENT_SHOP` — Marketplace kiểm duyệt):**
   - Bất kỳ tài khoản nào cũng đăng ký mở Shop được (đồ handmade, đồ ăn nhà làm, đồ nhập/gom order, giáo trình cũ — `origin_type`: `HANDMADE | HOMEMADE_FOOD | RESELL_IMPORT | SECONDHAND`).
   - **Kiểm duyệt 2 tầng bắt buộc:** Admin duyệt hồ sơ Shop (`approval_status`) **và** duyệt từng sản phẩm (`moderation_status: PENDING_REVIEW → APPROVED | REJECTED`) trước khi hiển thị công khai.
   - **2 chế độ giao nhận:** Gửi qua Trạm Ngăn A–F (`STATION_BATCH`, ship `3.000đ`) **hoặc** Tự giao trong sân trường (`CAMPUS_MEETUP`, ship `0đ`, xác nhận 2 chiều `seller_handed_over_at` + `buyer_confirmed_at`).
   - **Giữ tiền & Hoa hồng:** Sàn giữ tiền VietQR tới khi hoàn tất bàn giao; tỷ lệ hoa hồng linh hoạt cấu hình theo Shop (mặc định `0–3%`), lưu snapshot trên từng `vendor_order`.

---

## 2. Xác thực, Phân quyền & Bảo vệ Dữ liệu Cá nhân

1. **Đăng ký, Đăng nhập & Chốt đơn:**
   - Duyệt web & thêm giỏ tự do; đăng ký & đăng nhập thật bằng **Gmail / email `@lhu.edu.vn` + mật khẩu mạnh** (`POST /api/v1/auth/register` tạo role `CUSTOMER` kèm `default_campus_id` & trả JWT ngay; `POST /api/v1/auth/login` băm Argon2id) hoặc **Google OAuth 1 chạm** (tự ẩn nút Google nếu server chưa cấu hình `GOOGLE_CLIENT_ID`, kiểm tra qua `GET /api/v1/auth/config`).
   - Bảo mật đăng nhập: bắt buộc mật khẩu mạnh (≥ 8 ký tự, chữ hoa, chữ thường, chữ số, ký tự đặc biệt), **Rate Limit + khóa tạm 15 phút sau 5 lần nhập sai liên tiếp** kết hợp Captcha tự lưu trữ, trả thông báo tiếng Việt rõ số lần sai & thời gian khóa còn lại.
2. **Phân quyền 4 vai trò (RBAC — bắt buộc kiểm tra ở Backend):**
   - `CUSTOMER`: Khách mua hàng & người đăng ký Shop Sinh viên (`/ban-hang`).
   - `VENDOR`: Chủ quán đối tác — **do Admin tạo quán & cấp tài khoản 1 bước** (tự sinh/đặt mật khẩu mạnh, trả 1 lần để bàn giao), Admin toàn quyền **đặt lại mật khẩu** và **khóa/mở tài khoản** (khi khóa tự tạm ngưng nhận đơn và chặn ngay cả phiên JWT đang hoạt động, có `audit_logs`); chủ quán chỉ truy cập đơn, thực đơn và đối soát của chính quán mình.
   - `SHIPPER`: Nhân sự thu gom & giao nhận (chỉ xem tuyến, giỏ xe, trạm và đơn thuộc ca phụ trách).
   - `ADMIN`: Quản trị toàn hệ thống, cấp/kiểm soát tài khoản quán, kiểm duyệt Shop/SP/Review, bản đồ, kho, phân bổ, đối soát và Dev Console.
3. **Privacy-by-Design (Luật Bảo vệ DLCN 91/2025/QH15):**
   - **Tuyệt đối không hiển thị công khai MSSV, họ tên đầy đủ hay SĐT** trên tem giấy/tem nhiệt dán túi đồ ăn hoặc ảnh chụp xác nhận giao phòng dự phòng.

---

## 3. Phạm vi Địa điểm & Trạng thái 2 Lớp

1. **9 Địa điểm LHU & Mã ngắn:** `1–6` (Cơ sở 1–6), `D` (Cơ sở Dược), `K` (Ký túc xá), `T` (Trung tâm GDTC). *(Bối cảnh thực địa chi tiết xem tại [docs/DOMAIN_CONTEXT.md](./DOMAIN_CONTEXT.md)).*
2. **Tách biệt 2 lớp Trạng thái (Bất biến):**
   - **Cơ sở (`campus_status`):** `ACTIVE` | `LOCKED` | `COMING_SOON`.
   - **Quán / Shop (`vendor_status`):** `OPEN` | `PAUSED` | `OVERLOADED` | `CLOSED_BY_SLOT`.
3. **Phòng Dự phòng (`pickup_locations`):**
   - Mỗi phòng có `delivery_enabled` độc lập và `blocked_time_windows` (khóa khi đang thi).
   - Phòng Lab thiết bị hoặc phòng khóa cửa mặc định `delivery_enabled = false`.
4. **Chọn Cơ sở Hàng loạt & Phạm vi Quán theo Cơ sở (Campus-First):**
   - Không chia vùng cứng A/B; Admin chọn nhiều cơ sở trực tiếp (hoặc theo nhóm lưu nhanh `site_settings.campus_presets`) để bật/tạm khóa hàng loạt (`PATCH /api/v1/campuses/bulk-status`) và gán Shipper phụ trách nhiều cơ sở (`shipper_campuses`).
   - Mỗi Quán đối tác, Kho LHU hoặc Shop Sinh viên gắn danh sách cơ sở phục vụ riêng (`vendor_campuses`); Storefront lọc Quán & Sản phẩm theo đúng `campus_id` khách chọn.

---

## 4. Giỏ hàng Đa nguồn, Tồn kho, Công suất & Mã giảm giá

1. **Tách đơn theo nguồn:** 1 giỏ hàng có thể trộn sản phẩm từ nhiều quán + Kho LHU + Shop SV → sinh 1 đơn tổng (`orders`) và tách thành các `vendor_orders` tương ứng (`vendor_type`: `LHU_INTERNAL | PARTNER | STUDENT_SHOP`).
2. **Kiểm soát Tồn kho & Công suất 3 lớp (chống overselling):**
   - **Kho bán lẻ LHU:** Trừ/giữ tồn kho theo `stock_qty` và `held_qty`.
   - **Quán đối tác:** Hạn mức tổng/đợt và theo từng món (`slot_item_caps`). **Khi quán mở thêm suất, chỉ cộng thêm `max_portions`, TUYỆT ĐỐI không reset `sold_portions` về 0.**
   - **Sức chứa Giỏ xe Shipper:** Quy đổi đơn vị (Cơm = `2đv`, Nước/Snack/VPP gọn = `1đv`). Chạm ngưỡng sức chứa HOẶC đến giờ khóa đợt là dừng nhận đơn mới cho đợt đó.
3. **Giữ chỗ thanh toán (Payment Hold):** Đơn VietQR tự giữ suất/tồn kho tối đa **10 phút** (`payment_expires_at`); quá hạn chưa thanh toán worker nền tự động hủy & nhả suất/tồn kho.
4. **Mã giảm giá (`promotions`):** Giảm cố định (VNĐ) hoặc phần trăm (%), kiểm tra đơn tối thiểu, thời hạn, giới hạn lượt dùng/user và phạm vi áp dụng. Seed mặc định idempotent (`POST /api/v1/promotions/seed-default` & `scripts/seed_presentation_ready.py`) ít nhất 2 mã hoạt động thật: `LHU10K` (giảm `10.000đ`, đơn từ `30.000đ`) và `SINHVIEN` (giảm `15%`, tối đa `15.000đ`, đơn từ `20.000đ`).
5. **Xử lý thiếu món sau xác nhận:** Cho khách chủ động chọn bồi hoàn (**Hoàn tiền món thiếu / Voucher / Đổi món**), không tự ý đổi món.

---

## 5. Vận hành Quán đối tác (Hybrid, Tem 4 ô & AI Menu)

1. **Chế độ Hybrid:** Quán tự xác nhận (`SELF_MANAGED`: `Nhận đơn` → `Đã chuẩn bị xong`) hoặc Admin tiếp quản khi quá hạn SLA > 5 phút (`LHU_ASSISTED`). Khóa chống xác nhận trùng, ghi `audit_logs`.
2. **Tem nhiệt / Tem giấy 4 ô:** Hiển thị đúng 4 thông tin ngắn: `Cơ sở (1–6/D/K/T)`, `Phòng`, `Mã đơn ngắn (#042)`, `Số kiện (1/2)` kèm QR vé (ẩn MSSV/SĐT).
3. **AI Chụp ảnh Menu (Guardrail 4 lớp):**
   - Nhận diện món + cắt ảnh WebP (`Pillow`) + tra trí nhớ giá riêng từng quán (`vendor_dish_memory`, không dùng chung giữa các quán).
   - **Cấm tự đăng bán:** Mọi kết quả AI chỉ tạo **Bản nháp (`DRAFT`)**; chủ quán (hoặc Admin hỗ trợ) phải duyệt bấm mở bán.

---

## 6. Giao nhận, Trạm Sân trường & Phòng Dự phòng

1. **Giao theo đợt — Nhận tại Trạm (`STATION_BATCH`):**
   - Phí ship: **`3.000đ`** đơn đầu; **`+2.000đ`** mỗi đơn bổ sung cùng nguồn; **`+3.000đ`** mỗi đơn bổ sung khác nguồn trong cùng lượt nhận.
   - **Khởi tạo mặc định idempotent:** Khi API khởi động (trừ môi trường test) hoặc Admin gọi `POST /api/v1/allocation/seed-default`, hệ thống tự đảm bảo đủ **3 đợt giao** (`MORNING_0730`, `LUNCH_1200`, `AFTERNOON_1530`) và **1 Trạm Ngăn A–F mặc định (`is_pinned = false`)** cho mọi cơ sở chưa có trạm (không nhân đôi/ghi đè trạm đã có).
   - Cấp **Mã nhận hàng 4 ký tự** `<Ngăn A-F><3 số>` (VD `B482` → **Ngăn B**) + QR/mã phụ đối chiếu khi trao hàng.
   - Gửi nhắc trước giờ đóng trạm (VD `12:50` cho khung `12:30–13:00`). Quá giờ nhận mới giao **Phòng dự phòng hợp lệ** đã đồng ý + chụp ảnh gói hàng (ẩn mặt/MSSV, không dùng điều khoản miễn trừ trái Điều 25 Luật BVQLNTD 2023).
2. **Tự giao sân trường (`CAMPUS_MEETUP` — áp dụng Shop Sinh viên):**
   - Phí ship **`0đ`**, xác nhận 2 chiều (`SELLER_HANDED_OVER` + `BUYER_CONFIRMED`) trước khi giải ngân cho Shop.
3. **Giao liền tận tay (`EXPRESS` — mở theo cấu hình):**
   - **`12.000đ`** cho `2 km` đầu + **`3.000đ/km`** tiếp theo (làm tròn lên theo km), xác nhận OTP/QR.

---

## 7. Thanh toán, Đối soát & Chống Chi trả Trùng

1. **Phương thức thanh toán:**
   - **VietQR động chuẩn Napas + SePay Webhook:** Xác thực chữ ký/secret, **idempotent** theo `external_tx_id`, lưu `webhook_logs` hỗ trợ replay an toàn khi mạng lỗi, bắn SSE realtime báo khách.
   - **Tiền mặt tại Trạm (COD):** Áp dụng trong hạn mức cho phép theo cấu hình sàn.
2. **Đối soát & Chi trả:**
   - Cuối mỗi đợt giao lập kỳ đối soát (`settlement_batches` → `vendor_settlements`): `95%` Quán / `5%` Sàn (hoặc tỷ lệ `commission_rate_snapshot` của Shop SV).
   - Quy trình `UNPAID → APPROVED → PAID` có khóa idempotency tuyệt đối chống chi trả 2 lần.

---

## 8. Cấu hình Động, Đánh giá O2O & Tuân thủ Pháp lý

- **Cấu hình phân bổ động Campus-First (`allocation`):** Không chia vùng cứng A/B; mọi Quán/Kho/Shop SV gắn trực tiếp danh sách cơ sở phục vụ (`vendor_campuses`), Shipper gắn linh hoạt nhiều cơ sở (`shipper_campuses`), hỗ trợ nhóm cơ sở lưu nhanh (`campus_presets`) và cấu hình khung/đa giác bản đồ (`map_bounds`) trong `site_settings`. Chỉ những cơ sở/trạm/quán Admin gắn ghim (`is_pinned = true`, tọa độ WGS84 `map_x`/`map_y`) mới hiện lên bản đồ điều phối. Toàn bộ tuyến `Shipper ↔ Cơ sở ↔ Trạm` và biểu phí được đóng băng bằng `allocation_snapshots.campus_routes_json` cho từng đợt đang chạy.
- **Theo dõi Shipper theo Mốc Trạng thái (Checkpoint Tracking qua SSE):** Không chạy GPS nền liên tục gây hao pin và lộ riêng tư. Khi Shipper thao tác các mốc thực địa (`COLLECTING_AT_VENDOR` *Đang gom tại Quán X* → `COLLECTED_VENDOR` *Đã lấy xong* → `HEADING_TO_STATION` *Đang về Trạm CS Y* → `AT_STATION` *Đang đứng Trạm phát hàng*) qua `POST /api/v1/deliveries/checkpoints`, hệ thống kiểm tra quyền sở hữu tài khoản Shipper, tính sức chứa giỏ xe quy đổi và phát sự kiện SSE `SHIPPER_CHECKPOINT` lên kênh `ops:live` để `LhuCampusMap` tự di chuyển huy hiệu Shipper tới đúng ghim Quán/Trạm kèm giờ cập nhật.
- **Đánh giá O2O (`reviews`):** Chỉ đơn đã hoàn tất mới được chấm sao + upload tối đa 4 ảnh WebP; Admin duyệt hiển thị (`PUBLISHED/HIDDEN`).
- **Trợ lý AI toàn web & Hạn mức động (`ai_assistant`):** Chỉ dùng Google AI Studio Auth Key tiền tố `AQ.` (qua `generativelanguage.googleapis.com`, model mặc định `gemini-3.5-flash-lite`); tự nạp tri thức sống toàn website từ DB và lọc chống bịa `product_id`. Áp dụng hạn mức lượt gọi theo **1 phút & 1 ngày (giờ VN)** cho từng khách và toàn sàn, Admin điều chỉnh trực tiếp theo thời điểm tại **Admin → Dev Console** (lưu trong `site_settings`, hiệu lực ngay).
- **Cơ chế Khóa mềm bằng Feature Flags (`site_settings.feature_flags`):**
  - Toàn bộ cấu trúc DB và mã nguồn các tính năng nâng cao vẫn được bảo toàn (không xóa bảng, không sửa migration cũ), nhưng có thể bật/tắt linh hoạt theo giai đoạn qua khóa `feature_flags` trong `site_settings` (`GET /api/v1/config/flags` có cache Redis 60s; Admin cập nhật qua `PUT/PATCH /api/v1/ops/feature-flags` có ghi `audit_logs` và bắn SSE `FEATURE_FLAGS_UPDATED`).
  - **Cấu hình mặc định hiện hành (5 cờ mở — chỉ khóa mềm 2 luồng thừa):**
    - **Khóa mềm mặc định (`false`):**
      - `enable_student_shop: false` — Ẩn `STUDENT_SHOP`, tuyến `/ban-hang`, `CAMPUS_MEETUP` và chặn API tạo shop/đơn meetup (`403 FEATURE_DISABLED`).
      - `enable_express_delivery: false` — Ẩn giao liền `EXPRESS`, chỉ giữ giao theo đợt về Trạm Ngăn `A–F` (`STATION_BATCH`, ship `3.000đ`).
    - **Mở mặc định (`true`, Admin vẫn bật/tắt tức thì được tại Cấu hình):**
      - `enable_promotions: true` — Mã giảm giá (`LHU10K`, `SINHVIEN`) hoạt động thật trong Giỏ hàng & Checkout.
      - `enable_blog_cms: true` — Blog/Cẩm nang (chuyên mục, tìm kiếm, bài viết liên quan tự bù đủ 4 bài) & CMS Admin.
      - `enable_ai_assistant: true` — Trợ lý AI phía khách (dock nổi không che giỏ hàng) và chụp ảnh menu AI phía quán.
      - `enable_reviews: true` — Đánh giá sản phẩm O2O & duyệt đánh giá Admin.
      - `enable_admin_map_home: true` — Hiện mục Bản đồ MapLibre trong sidebar Admin (trang chủ Admin vẫn giữ là **Bảng Điều phối Đơn Live**).
  - **Luồng lõi luôn mở:** `LHU_RETAIL` + `PARTNER_FOOD` (0% đội giá, 5% hoa hồng), `STATION_BATCH` (Trạm `A–F`, mã `B482`, phòng dự phòng), VietQR Napas/SePay SSE & COD, Form Liên hệ (`/lien-he` + Zalo/Facebook), Admin điều phối Hybrid (>5p SLA) + đối soát 95/5 xuất CSV, Vendor KDS 2 nút + tem 4 ô, Shipper 2 bước.
- **Tuân thủ Pháp lý Việt Nam:** Đáp ứng yêu cầu thương mại điện tử theo Luật TMĐT `122/2025/QH15`, NĐ `248/2026/NĐ-CP` (Vendor Compliance / eKYC & ATTP), Luật DLCN `91/2025/QH15` và quy định an toàn trong khuôn viên ĐH Lạc Hồng.
