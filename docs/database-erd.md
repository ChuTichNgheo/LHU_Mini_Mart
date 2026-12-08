# Thiết kế Cơ sở Dữ liệu — LHU Mini Mart (Database ERD)

Cơ sở dữ liệu PostgreSQL được thiết kế cho mô hình **Hybrid Campus Marketplace** (quán đối tác + kho LHU), hỗ trợ giỏ hàng đa quán, kiểm soát công suất 3 lớp, trạm nhận hàng phân ngăn `A–F`, cấu hình phân bổ động có snapshot và sổ đối soát chống chi trả trùng.

---

## 1. Sơ đồ Quan hệ Thực thể (ERD Khái quát)

```mermaid
erDiagram
    users ||--o{ orders : places
    users ||--o| vendors : owns
    users ||--o| shippers : acts_as

    delivery_zones ||--o{ campuses : contains
    delivery_zones ||--o{ pickup_stations : hosts
    delivery_zones ||--o{ shippers : assigned_to
    campuses ||--o{ pickup_locations : has_rooms

    delivery_slots ||--o{ allocation_snapshots : locks_config
    delivery_slots ||--o{ orders : scheduled_for

    vendors ||--o| vendor_compliance : has
    vendors ||--o{ vendor_commission_history : tracks
    vendors ||--o{ products : sells
    products ||--o{ slot_item_caps : capped_per_slot
    products ||--o| inventory_items : tracks_lhu_stock

    orders ||--o{ vendor_orders : splits_into
    orders ||--o{ payments : paid_by
    orders ||--o| pickup_tickets : issues_4char_code
    vendor_orders ||--o{ order_items : contains
    vendor_orders ||--o{ delivery_tasks : collected_via
    vendor_orders ||--o{ settlement_items : reconciled_in

    settlement_batches ||--o{ vendor_settlements : summarizes
    vendor_settlements ||--o{ settlement_items : details
```

---

## 2. Danh sách Bảng & Vai trò Chi tiết

### Nhóm A — Người dùng & Xác thực
| Bảng | Vai trò | Trường trọng yếu |
| :--- | :--- | :--- |
| `users` | Tài khoản chung | `id`, `google_sub`, `email`, `full_name`, `member_code` (MSSV/MGV), `phone`, `role` (`CUSTOMER/VENDOR/SHIPPER/ADMIN`), `lhu_verified_status`, `default_campus_id`, `default_location_id` |

### Nhóm B — Địa điểm, Bản đồ & Cấu hình Phân bổ Động
| Bảng | Vai trò | Trường trọng yếu |
| :--- | :--- | :--- |
| `delivery_zones` | Vùng giao hàng | `id`, `code` (`ZONE_A`, `ZONE_B`...), `name`, `is_active` |
| `campuses` | 9 địa điểm LHU (`1–6, D, K, T`) | `id`, `short_code` (`1..6`, `D`, `K`, `T`), `name`, `zone_id`, `status` (`ACTIVE/LOCKED/COMING_SOON`), `map_x`, `map_y` |
| `pickup_locations` | Phòng học / Thư viện / KTX / Lab | `id`, `campus_id`, `building`, `room_code`, `location_type` (`CLASSROOM/LAB/LIBRARY/DORM`), `delivery_enabled`, `drop_spot_note`, `blocked_time_windows` |
| `pickup_stations` | Trạm nhận hàng sân trường | `id`, `zone_id`, `campus_id`, `name`, `compartments` (`['A','B','C','D','E','F']`), `status` (`OPEN/PAUSED/CLOSED`), `map_x`, `map_y` |
| `delivery_slots` | Khung giờ / đợt giao | `id`, `code`, `label` (`12:00–12:30`), `order_cutoff_at`, `collect_start_at`, `pickup_start_at`, `pickup_end_at`, `reminder_at`, `is_active` |
| `shippers` | Nhân sự thu gom & giao hàng | `id`, `user_id`, `zone_id`, `basket_capacity_units` (VD `30`), `status` |
| `allocation_snapshots` | Khóa cấu hình theo từng đợt | `id`, `slot_id`, `service_date`, `zone_config_json`, `station_config_json`, `shipper_assignment_json`, `fee_rules_json`, `locked_at` (chỉnh cấu hình mới không sửa snapshot đợt đang chạy) |

### Nhóm C — Đối tác Quán ăn & Kho hàng
| Bảng | Vai trò | Trường trọng yếu |
| :--- | :--- | :--- |
| `vendors` | Quán đối tác & Kho nội bộ LHU | `id`, `owner_user_id`, `name`, `vendor_type` (`PARTNER/LHU_INTERNAL`), `zone_id`, `confirmation_mode` (`SELF_MANAGED/LHU_ASSISTED`), `vendor_status` (`OPEN/PAUSED/OVERLOADED/CLOSED_BY_SLOT`), `total_portions_per_slot`, `current_commission_rate` (`0.05`), `map_x`, `map_y` |
| `vendor_compliance` | Hồ sơ pháp lý theo NĐ 248/2026 | `vendor_id`, `ekyc_status`, `legal_entity_info`, `food_safety_status`, `contract_signed_at`, `payout_bank_account`, `is_eligible` |
| `vendor_commission_history` | Lịch sử thay đổi hoa hồng | `id`, `vendor_id`, `rate`, `effective_from`, `effective_to` |
| `vendor_dish_memory` | Trí nhớ tên món & giá cũ riêng từng quán (cho AI chụp ảnh menu) | `id`, `vendor_id`, `dish_name_normalized`, `display_name`, `last_confirmed_price`, `sample_image_url`, `updated_at` |
| `categories` | Danh mục món ăn / đồ dùng học tập / nước / ăn vặt | `id`, `name`, `color_token`, `sort_order` |
| `products` | Sản phẩm bán (0% tăng giá) | `id`, `vendor_id`, `category_id`, `name`, `base_price`, `capacity_units` (`2` cơm, `1` nước/bánh), `is_active` |
| `slot_item_caps` | Giới hạn suất quán theo đợt & món | `id`, `slot_id`, `service_date`, `vendor_id`, `product_id`, `max_portions`, `sold_portions`, `held_portions` (khi tăng thêm suất chỉ tăng `max_portions`, không reset `sold_portions`) |
| `inventory_items` | Tồn kho đồ ăn vặt tự nhập LHU | `product_id`, `stock_qty`, `held_qty`, `expiry_date`, `cost_price` |

### Nhóm D — Đơn hàng Đa quán & Giao nhận Trạm
| Bảng | Vai trò | Trường trọng yếu |
| :--- | :--- | :--- |
| `orders` | Đơn hàng tổng của khách | `id`, `short_code` (`042` trong đợt), `customer_id`, `delivery_mode` (`BATCH/EXPRESS`), `campus_id`, `station_id`, `fallback_location_id`, `allow_fallback_drop`, `slot_id`, `items_subtotal`, `shipping_fee`, `total_amount`, `payment_status`, `order_status` |
| `vendor_orders` | Đơn tách theo từng nhà bán | `id`, `order_id`, `vendor_id`, `short_code`, `package_count` (`1/2, 2/2`), `subtotal`, `commission_rate_snapshot`, `commission_amount`, `net_vendor_amount`, `payment_recipient_type` (`PLATFORM/VENDOR`), `confirm_mode`, `confirmed_by`, `confirmed_at`, `prep_status` (`PENDING/ACCEPTED/READY/SHORTAGE/CANCELLED`) |
| `order_items` | Chi tiết từng món | `id`, `vendor_order_id`, `product_id`, `qty`, `unit_price`, `capacity_units_total`, `customer_note` (VD: ít cay, không hành), `missing_qty`, `compensation_choice` (`REFUND/VOUCHER/REPLACE/NONE`) |
| `pickup_tickets` | Mã nhận hàng 4 ký tự tại trạm | `id`, `order_id`, `station_id`, `slot_id`, `compartment` (`A..F`), `pickup_code` (`B482`), `verify_pin` (mã phụ/QR xác minh), `status` (`WAITING_AT_STATION/REMINDED/RECEIVED/DROPPED_OFF_FALLBACK/UNDELIVERABLE`), `fallback_photo_url` (không lộ mặt/MSSV), `handed_over_at` |
| `delivery_tasks` | Nhiệm vụ thu gom & giao theo giỏ | `id`, `slot_id`, `shipper_id`, `task_type` (`COLLECT/STATION_HANDOVER/FALLBACK_DROP`), `vendor_order_id`, `verified_label_ok`, `completed_at` |

### Nhóm E — Thanh toán, Đối soát & Kiểm toán
| Bảng | Vai trò | Trường trọng yếu |
| :--- | :--- | :--- |
| `payments` | Giao dịch VietQR + SePay | `id`, `order_id`, `provider` (`SEPAY_SANDBOX/SEPAY_LIVE`), `external_tx_id` (unique chống trùng), `transfer_content`, `amount`, `status` (`PENDING/PAID/EXPIRED/REFUNDED`), `raw_verified_at` |
| `settlement_batches` | Kỳ đối soát theo từng đợt giao | `id`, `batch_code`, `slot_id`, `service_date`, `status` (`OPEN/READY_FOR_REVIEW/APPROVED/CLOSED`) |
| `vendor_settlements` | Sổ đối soát riêng từng quán | `id`, `batch_id`, `vendor_id`, `gross_completed_amount`, `commission_deducted`, `pending_dispute_amount`, `net_payable_amount`, `payout_status` (`UNPAID/APPROVED/PAID` — khóa chống chi trả 2 lần), `payout_tx_ref`, `approved_by`, `paid_at` |
| `audit_logs` | Nhật ký thao tác quan trọng | `id`, `actor_id`, `actor_role`, `action`, `target_table`, `target_id`, `payload_json`, `created_at` |
