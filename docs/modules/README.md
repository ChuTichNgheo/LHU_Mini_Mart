# Bản đồ Tài liệu Module (`docs/modules/`)

Danh mục ánh xạ giữa các module Backend (`services/api/app/modules/`), các tính năng Frontend (`apps/customer`, `apps/management`) và gói dùng chung (`packages/`) của **LHU Mini Mart**.

| Module | Backend (`services/api/app/modules/`) | Frontend liên quan | Trách nhiệm cốt lõi |
| :--- | :--- | :--- | :--- |
| **Auth & Security** | `auth/` | `customer/features/auth`, `management` RBAC | Google OAuth, mật khẩu mạnh, chống brute-force/captcha, xác minh thành viên LHU, RBAC 4 vai trò. |
| **Campuses & Custom Map** | `campuses/` | `customer/features/campus-map`, `management/features/campus-map` | 9 địa điểm (`1–6, D, K, T`), trạng thái 2 lớp, phòng dự phòng hợp lệ, bản đồ LHU riêng 3 chế độ. |
| **Vendors** | `vendors/` | `management/features/vendors`, `vendor-portal` | Đối tác & Kho nội bộ, giao diện Quán 2 nút + khung tem giấy, Hybrid confirm, Vendor Compliance. |
| **Catalog & Inventory** | `catalog/`, `inventory/` | `customer/features/products`, `management/features/inventory` | 4 nhóm hàng (*Đồ ăn, Đồ ăn vặt, Nước uống, Đồ dùng học tập*); kho bán lẻ SKU & suất quán theo đợt + giữ chỗ tạm. |
| **Promotions** | `promotions/` | `customer/features/cart`, `management/features/promotions` | Mã giảm giá sinh viên (cố định/phần trăm, điều kiện tối thiểu, hạn dùng). |
| **Orders** | `orders/` | `customer/features/cart`, `orders`, `management/features/deliveries` | Giỏ đa nguồn, tách `vendor_orders`, xử lý thiếu món & bồi hoàn do khách chọn. |
| **Payments & Finance** | `payments/` | `customer/features/checkout`, `management/features/finance` | $\ge 2$ phương thức thanh toán thử (*VietQR/SePay Sandbox* + *COD tại trạm*), đối soát `95%/5%` chống chi trả trùng. |
| **Deliveries & Engine** | `deliveries/` + `packages/lhu-delivery-engine` | `customer/features/orders`, `management/features/shipper-portal` | Phí ship `3k/+2k/+3k` & Giao liền (tạm khóa), sức chứa giỏ xe quy đổi, mã 4 ký tự phân ngăn `A–F`. |
| **Allocation** | `allocation/` | `management/features/allocation` | Cấu hình động vùng, trạm, shipper, khung giờ, biểu phí kèm snapshot theo từng đợt. |
| **Blog SEO & Contact** | `blog/` | `customer/features/blog`, `customer/features/contact` | 20 bài viết chuẩn SEO (chuyên mục, tìm kiếm, bài liên quan), form liên hệ, nút Zalo/Facebook. |
| **AI Assistant (+1đ)** | `ai_assistant/` | `customer/features/ai-assistant` | Chatbot Gemini/Ollama qua Backend (giấu API key ở server) tư vấn món & đồ dùng học tập. |
| **Notifications** | `notifications/` | `customer` PWA Push, `management` Alerts | Nhắc giờ khóa đơn, nhắc nhận hàng tại trạm, cảnh báo quán quá hạn xác nhận. |
