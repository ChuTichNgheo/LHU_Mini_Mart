# Thiết kế Cơ sở Dữ liệu — LHU Mini Mart (Database ERD)

Cơ sở dữ liệu PostgreSQL (quản lý schema bằng Alembic `0001` → `0008`) phục vụ mô hình **Campus-First Marketplace 3 Nguồn Hàng** (`LHU_RETAIL`, `PARTNER_FOOD`, `STUDENT_SHOP`), hỗ trợ giỏ đa nguồn, kiểm soát công suất 3 lớp, trạm ngăn `A–F`, tự giao sân trường `CAMPUS_MEETUP`, gắn ghim bản đồ WGS84 (`is_pinned`), SEO/Reviews/CMS, cấu hình động có snapshot và sổ đối soát chống chi trả trùng.

> **Bất biến Migration:** Mọi thay đổi bảng/cột đều phải tạo file Alembic mới trong `services/api/alembic/versions/` và cập nhật ngay tài liệu này. Không sửa đè file migration đã chạy trên Production.

---

## 1. Sơ đồ Quan hệ Thực thể (ERD Khái quát)

```mermaid
erDiagram
    users ||--o{ orders : places
    users ||--o| vendors : owns
    users ||--o| shippers : acts_as
    users ||--o{ product_reviews : writes

    campuses ||--o{ pickup_locations : has_rooms
    campuses ||--o{ pickup_stations : hosts
    vendors ||--o{ vendor_campuses : serves
    campuses ||--o{ vendor_campuses : served_by
    shippers ||--o{ shipper_campuses : covers
    campuses ||--o{ shipper_campuses : covered_by

    delivery_slots ||--o{ allocation_snapshots : locks_config
    delivery_slots ||--o{ orders : scheduled_for

    vendors ||--o| vendor_compliance : has
    vendors ||--o{ vendor_commission_history : tracks
    vendors ||--o{ products : sells
    products ||--o{ slot_item_caps : capped_per_slot
    products ||--o| inventory_items : tracks_lhu_stock
    products ||--o{ product_reviews : receives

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

## 2. Danh sách Bảng & Trường Trọng yếu (Đồng bộ tới Migration `0008`)

### Nhóm A — Người dùng & Xác thực
| Bảng | Vai trò | Trường trọng yếu |
| :--- | :--- | :--- |
| `users` | Tài khoản chung | `id`, `google_sub`, `email`, `full_name`, `member_code` (MSSV/MGV), `phone`, `role` (`CUSTOMER/VENDOR/SHIPPER/ADMIN`), `lhu_verified_status`, `default_campus_id`, `default_location_id` |

### Nhóm B — Địa điểm, Bản đồ & Cấu hình Phân bổ Động (Campus-First)
| Bảng | Vai trò | Trường trọng yếu |
| :--- | :--- | :--- |
| `campuses` | 9 địa điểm LHU (`1–6, D, K, T`) | `id`, `short_code` (`1..6`, `D`, `K`, `T`), `name`, `status` (`ACTIVE/LOCKED/COMING_SOON`), `map_x` *(lng WGS84, nullable)*, `map_y` *(lat WGS84, nullable)*, `is_pinned` *(0008)* |
| `pickup_locations` | Phòng học / Thư viện / KTX / Lab | `id`, `campus_id`, `building`, `room_code`, `location_type` (`CLASSROOM/LAB/LIBRARY/DORM`), `delivery_enabled`, `drop_spot_note`, `blocked_time_windows` |
| `pickup_stations` | Trạm nhận hàng sân trường | `id`, `campus_id`, `name`, `compartments` (`['A'..'F']`), `status` (`OPEN/PAUSED/CLOSED`), `map_x`, `map_y`, `is_pinned` *(0008)* |
| `delivery_slots` | Khung giờ / đợt giao | `id`, `code`, `label`, `order_cutoff_at`, `collect_start_at`, `pickup_start_at`, `pickup_end_at`, `reminder_at`, `is_active` |
| `shippers` | Nhân sự thu gom & giao hàng | `id`, `user_id`, `basket_capacity_units`, `status` |
| `shipper_campuses` | Quan hệ N–N Shipper ↔ Cơ sở *(0008)* | `shipper_id`, `campus_id` *(PK tổ hợp, index 2 chiều)* |
| `vendor_campuses` | Quan hệ N–N Quán/Kho/Shop SV ↔ Cơ sở *(0008)* | `vendor_id`, `campus_id` *(PK tổ hợp, index 2 chiều)* |
| `allocation_snapshots` | Khóa cấu hình theo từng đợt | `id`, `slot_id`, `service_date`, `campus_routes_json` *(0008)*, `station_config_json`, `shipper_assignment_json`, `fee_rules_json`, `locked_at` |

### Nhóm C — Quán Đối tác, Shop Sinh viên, Sản phẩm & Tồn kho
| Bảng | Vai trò | Trường trọng yếu |
| :--- | :--- | :--- |
| `vendors` | Quán đối tác, Kho LHU & Shop SV | `id`, `owner_user_id`, `slug`, `name`, `vendor_type` (`PARTNER/LHU_INTERNAL/STUDENT_SHOP`), `confirmation_mode`, `vendor_status`, `total_portions_per_slot`, `current_commission_rate`, `approval_status` *(0007)*, `student_faculty`, `student_card_photo_url`, `supported_fulfillment`, `map_x`, `map_y`, `is_pinned` *(0008)* |
| `vendor_compliance` | Hồ sơ pháp lý (NĐ 248/2026) | `vendor_id`, `ekyc_status`, `legal_entity_info`, `food_safety_status`, `contract_signed_at`, `payout_bank_account`, `is_eligible` |
| `vendor_commission_history` | Lịch sử hoa hồng | `id`, `vendor_id`, `rate`, `effective_from`, `effective_to` |
| `vendor_dish_memory` | Trí nhớ tên món & giá cũ riêng từng quán | `id`, `vendor_id`, `dish_name_normalized`, `display_name`, `last_confirmed_price`, `sample_image_url`, `updated_at` |
| `categories` | 4 ngành hàng | `id`, `slug`, `name`, `color_token`, `sort_order` |
| `products` | Sản phẩm 3 nguồn + SEO + Kiểm duyệt | `id`, `vendor_id`, `category_id`, `slug`, `name`, `base_price`, `capacity_units`, `gallery_urls`, `quick_notes`, `seo_title`, `seo_description` *(0006)*, `moderation_status` (`PENDING_REVIEW/APPROVED/REJECTED`), `origin_type`, `stock_qty_simple` *(0007)*, `is_active`, `deleted_at` *(0009, xóa mềm bảo toàn đơn cũ)* |
| `slot_item_caps` | Giới hạn suất quán theo đợt & món | `id`, `slot_id`, `service_date`, `vendor_id`, `product_id`, `max_portions`, `sold_portions`, `held_portions` *(không reset `sold_portions` khi tăng suất)* |
| `inventory_items` | Tồn kho SKU Kho LHU | `product_id`, `stock_qty`, `held_qty`, `expiry_date`, `cost_price` |
| `promotions` | Mã giảm giá sinh viên | `id`, `code`, `discount_type`, `discount_value`, `min_order_amount`, `max_uses`, `starts_at`, `ends_at`, `is_active` |

### Nhóm D — Đơn hàng Đa nguồn & Giao nhận
| Bảng | Vai trò | Trường trọng yếu |
| :--- | :--- | :--- |
| `orders` | Đơn hàng tổng của khách | `id`, `short_code`, `customer_id`, `delivery_mode`, `campus_id`, `station_id`, `fallback_location_id`, `allow_fallback_drop`, `slot_id`, `items_subtotal`, `shipping_fee`, `discount_amount`, `total_amount`, `payment_status`, `payment_expires_at` *(0006)*, `order_status` |
| `vendor_orders` | Đơn tách theo từng nhà bán | `id`, `order_id`, `vendor_id`, `short_code`, `package_count`, `subtotal`, `commission_rate_snapshot`, `commission_amount`, `net_vendor_amount`, `fulfillment_mode` (`STATION_BATCH/CAMPUS_MEETUP`), `seller_handed_over_at`, `buyer_confirmed_at` *(0007)*, `confirm_mode`, `confirmed_by`, `confirmed_at`, `prep_status` |
| `order_items` | Chi tiết từng món | `id`, `vendor_order_id`, `product_id`, `qty`, `unit_price`, `capacity_units_total`, `customer_note`, `missing_qty`, `compensation_choice` |
| `pickup_tickets` | Vé nhận hàng 4 ký tự tại trạm | `id`, `order_id`, `station_id`, `slot_id`, `compartment` (`A..F`), `pickup_code` (`B482`), `verify_pin`, `status`, `fallback_photo_url`, `handed_over_at` |
| `delivery_tasks` | Nhiệm vụ thu gom & giao nhận | `id`, `slot_id`, `shipper_id`, `task_type`, `vendor_order_id`, `verified_label_ok`, `completed_at` |

### Nhóm E — Thanh toán, Đối soát, Nội dung, Đánh giá & Vận hành
| Bảng | Vai trò | Trường trọng yếu |
| :--- | :--- | :--- |
| `payments` | Giao dịch VietQR/SePay & COD | `id`, `order_id`, `provider`, `external_tx_id` *(unique idempotency)*, `transfer_content`, `amount`, `status`, `raw_verified_at` |
| `settlement_batches` | Kỳ đối soát theo đợt giao | `id`, `batch_code`, `slot_id`, `service_date`, `status` |
| `vendor_settlements` | Sổ đối soát từng quán/shop | `id`, `batch_id`, `vendor_id`, `gross_completed_amount`, `commission_deducted`, `pending_dispute_amount`, `net_payable_amount`, `payout_status` (`UNPAID/APPROVED/PAID`), `payout_tx_ref`, `approved_by`, `paid_at` |
| `product_reviews` | Đánh giá O2O có ảnh *(0006)* | `id`, `product_id`, `order_id`, `user_id`, `rating`, `comment`, `photo_urls`, `status` (`PUBLISHED/HIDDEN`), `created_at` |
| `blog_posts` | Bài viết Shoppable Blog SEO | `id`, `slug`, `category`, `title`, `content_md`, `seo_title`, `seo_description`, `is_published`, `published_at` |
| `notifications` | Thông báo đơn & nhắc trạm | `id`, `user_id`, `channel`, `title`, `body`, `is_read`, `created_at` |
| `site_settings` | Feature Flags & cấu hình hệ thống *(0006, 0008)* | `key` *(gồm `map_bounds`, `campus_presets`, hạn mức AI)*, `value_json`, `updated_by`, `updated_at` |
| `webhook_logs` | Nhật ký Webhook SePay hỗ trợ Replay *(0006)* | `id`, `provider`, `event_key`, `payload_json`, `status`, `error_message`, `replayed_at`, `created_at` |
| `audit_logs` | Nhật ký kiểm toán thao tác quan trọng | `id`, `actor_id`, `actor_role`, `action`, `target_table`, `target_id`, `payload_json`, `created_at` |
