---
name: domain-commerce-finance
description: >-
  Bản đồ điều hướng cho miền Thương mại, Giỏ hàng, Đơn hàng, Phí ship, Khuyến mãi, Thanh toán VietQR/SePay và Đối soát tài chính.
  Kích hoạt khi chỉnh sửa giỏ hàng, tách đơn đa nguồn, tính phí giao hàng/ngăn A-F, mã giảm giá, thanh toán, hoàn tiền hoặc sổ đối soát 95/5.
---

# Miền Thương mại, Giao nhận & Tài chính (`domain-commerce-finance`)

## 1. Mở đọc ngay khi đụng miền này (Reading Map)
- **Tài liệu bắt buộc:** `docs/business-rules.md` (mục 1, 4, 6, 7), `docs/database-erd.md` (Nhóm D & E).
- **Engine dùng chung:** `packages/lhu-delivery-engine/` (phí ship `3k/+2k/+3k`, sức chứa giỏ xe, sinh mã ngăn `A–F`, Smart Combo).
- **Backend API:** `services/api/app/modules/orders/`, `services/api/app/modules/payments/`, `services/api/app/modules/deliveries/`, `services/api/app/modules/promotions/`, `services/api/app/modules/inventory/`.
- **Frontend liên quan:**
  - Customer: `apps/customer/src/features/cart/`, `apps/customer/src/features/checkout/`, `apps/customer/src/features/orders/`.
  - Management: `apps/management/src/features/finance/`, `apps/management/src/features/promotions/`, `apps/management/src/features/deliveries/`.

## 2. Bất biến Tài chính & Đơn hàng (Cấm phá)
1. **Snapshot hoa hồng & cấu hình:** Mỗi `vendor_order` phải lưu `commission_rate_snapshot` tại thời điểm đặt; thay đổi tỷ lệ hoa hồng mới không làm đổi đơn đã tạo.
2. **Idempotency tuyệt đối:** Tạo đơn, nhận Webhook SePay (`external_tx_id` unique + `webhook_logs` replay an toàn) và chi trả đối soát (`UNPAID → APPROVED → PAID`) đều phải chống trùng lặp.
3. **Chống overselling & giữ chỗ 10 phút:** Kho LHU trừ/giữ theo `stock_qty` / `held_qty`; Quán đối tác kiểm tra `slot_item_caps` (tăng suất chỉ tăng `max_portions`, **không reset `sold_portions`**); đơn VietQR quá 10p chưa trả tự động nhả suất.
4. **0% đội giá Quán đối tác & giải ngân `CAMPUS_MEETUP`:** Giá Quán đối tác bằng giá gốc; đơn `STUDENT_SHOP` giao trực tiếp chỉ giải ngân sau xác nhận 2 chiều (`seller_handed_over_at` + `buyer_confirmed_at`).

## 3. Đồng bộ & Kiểm chứng
- Nếu đổi luật tính tiền/ship/đối soát → cập nhật `docs/business-rules.md`.
- Nếu đổi trường đơn/thanh toán → cập nhật `docs/database-erd.md`, `packages/shared-types/`, `packages/api-client/`.
- Chạy test engine (`packages/lhu-delivery-engine`), `pytest` (`services/api`) và build/test frontend tương ứng.
