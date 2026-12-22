import { describe, expect, it } from "vitest";
import {
  AiMenuDraftItemSchema,
  BLOG_CATEGORY_SLUGS,
  BlogPostSummarySchema,
  CAMPUS_SHORT_CODES,
  CampusPresetSchema,
  CampusSchema,
  CampusShortCodeSchema,
  ContactMessageRequestSchema,
  CreateOrderRequestSchema,
  InventoryItemSchema,
  MapBoundsConfigSchema,
  MapPinUpdateSchema,
  OrderSchema,
  PaperLabelSchema,
  PickupCodeSchema,
  PickupTicketSchema,
  PromotionSchema,
  PublicUserSummarySchema,
  SafeHttpUrlSchema,
  ShipperSchema,
  SlotItemCapSchema,
  StrongPasswordSchema,
  USER_ROLES,
  VendorSchema,
  VendorSettlementSchema,
} from "../src/index.js";

const SAMPLE_UUID_1 = "11111111-1111-4111-8111-111111111111";
const SAMPLE_UUID_2 = "22222222-2222-4222-8222-222222222222";
const SAMPLE_UUID_3 = "33333333-3333-4333-8333-333333333333";
const SAMPLE_UUID_4 = "44444444-4444-4444-8444-444444444444";

describe("@lhu-mini-mart/shared-types — Hợp đồng Nghiệp vụ & Bảo mật", () => {
  it("định nghĩa đủ 4 vai trò RBAC và 9 điểm LHU (1-6, D, K, T)", () => {
    expect(USER_ROLES).toEqual(["CUSTOMER", "VENDOR", "SHIPPER", "ADMIN"]);
    expect(CAMPUS_SHORT_CODES).toEqual(["1", "2", "3", "4", "5", "6", "D", "K", "T"]);

    for (const code of CAMPUS_SHORT_CODES) {
      expect(CampusShortCodeSchema.safeParse(code).success).toBe(true);
    }
    expect(CampusShortCodeSchema.safeParse("7").success).toBe(false);
    expect(CampusShortCodeSchema.safeParse("X").success).toBe(false);
  });

  it("chặn lộ dữ liệu cá nhân (Privacy-by-Design) trên Tem giấy 4 ô", () => {
    const validLabel = {
      campus_short_code: "3",
      room_code: "B304",
      order_short_code: "042",
      package_index: 1,
      package_total: 2,
    };
    expect(PaperLabelSchema.safeParse(validLabel).success).toBe(true);

    // Từ chối ngay nếu có bất kỳ trường PII nào bị truyền kèm
    expect(
      PaperLabelSchema.safeParse({ ...validLabel, member_code: "122001234" }).success
    ).toBe(false);
    expect(
      PaperLabelSchema.safeParse({ ...validLabel, full_name: "Nguyễn Văn A" }).success
    ).toBe(false);
    expect(
      PaperLabelSchema.safeParse({ ...validLabel, phone: "0912345678" }).success
    ).toBe(false);

    // Chặn số thứ tự kiện > tổng số kiện
    expect(
      PaperLabelSchema.safeParse({ ...validLabel, package_index: 3, package_total: 2 })
        .success
    ).toBe(false);
  });

  it("chặn lộ PII ở PublicUserSummarySchema và chặn XSS URL javascript:", () => {
    expect(
      PublicUserSummarySchema.safeParse({
        id: SAMPLE_UUID_1,
        display_name: "SV LHU",
        role: "CUSTOMER",
        member_code: "122001234",
      }).success
    ).toBe(false);

    expect(SafeHttpUrlSchema.safeParse("https://lhumart.id.vn/img/a.jpg").success).toBe(
      true
    );
    expect(SafeHttpUrlSchema.safeParse("javascript:alert(1)").success).toBe(false);
  });

  it("kiểm tra chính sách mật khẩu mạnh (Tiêu chí 8)", () => {
    expect(StrongPasswordSchema.safeParse("LhuMart@2026").success).toBe(true);
    expect(StrongPasswordSchema.safeParse("12345678").success).toBe(false);
    expect(StrongPasswordSchema.safeParse("lhumart@2026").success).toBe(false);
    expect(StrongPasswordSchema.safeParse("LHUMART@2026").success).toBe(false);
    expect(StrongPasswordSchema.safeParse("LhuMart2026").success).toBe(false);
    expect(StrongPasswordSchema.safeParse("Lh@1").success).toBe(false);
  });

  it("khóa Guardrail 4 lớp AI Chụp ảnh Menu: bắt buộc status = DRAFT", () => {
    const baseDraft = {
      draft_id: SAMPLE_UUID_1,
      vendor_id: SAMPLE_UUID_2,
      status: "DRAFT" as const,
      detected_name: "Cơm sườn bì chả",
      matched_memory_id: SAMPLE_UUID_3,
      confidence: "HIGH" as const,
      suggested_price_vnd: 25000,
      quick_price_options_vnd: [20000, 25000, 30000, 35000],
      suggested_max_portions: 20,
      cropped_image_url: "https://cdn.lhumart.id.vn/dishes/suon.jpg",
      bounding_box: [100, 120, 480, 520] as [number, number, number, number],
    };

    expect(AiMenuDraftItemSchema.safeParse(baseDraft).success).toBe(true);
    expect(
      AiMenuDraftItemSchema.safeParse({ ...baseDraft, status: "PUBLISHED" }).success
    ).toBe(false);
    expect(
      AiMenuDraftItemSchema.safeParse({ ...baseDraft, status: "ACTIVE" }).success
    ).toBe(false);
  });

  it("kiểm tra chống oversell cho SlotItemCap (Quán) và InventoryItem (Kho LHU)", () => {
    expect(
      SlotItemCapSchema.safeParse({
        id: SAMPLE_UUID_1,
        slot_id: SAMPLE_UUID_2,
        service_date: "2026-12-08",
        vendor_id: SAMPLE_UUID_3,
        product_id: SAMPLE_UUID_4,
        max_portions: 20,
        sold_portions: 15,
        held_portions: 5,
      }).success
    ).toBe(true);

    expect(
      SlotItemCapSchema.safeParse({
        id: SAMPLE_UUID_1,
        slot_id: SAMPLE_UUID_2,
        service_date: "2026-12-08",
        vendor_id: SAMPLE_UUID_3,
        product_id: SAMPLE_UUID_4,
        max_portions: 20,
        sold_portions: 16,
        held_portions: 5,
      }).success
    ).toBe(false);

    expect(
      InventoryItemSchema.safeParse({
        product_id: SAMPLE_UUID_1,
        sku: "VPP-BUT-BI-01",
        stock_qty: 10,
        held_qty: 11,
        expiry_date: null,
        cost_price: 3000,
      }).success
    ).toBe(false);
  });

  it("kiểm tra mã nhận hàng 4 ký tự A-F (B482) và khớp mã ngăn trên PickupTicket", () => {
    expect(PickupCodeSchema.safeParse("B482").success).toBe(true);
    expect(PickupCodeSchema.safeParse("G482").success).toBe(false);
    expect(PickupCodeSchema.safeParse("b482").success).toBe(false);
    expect(PickupCodeSchema.safeParse("B48").success).toBe(false);

    const validTicket = {
      id: SAMPLE_UUID_1,
      order_id: SAMPLE_UUID_2,
      station_id: SAMPLE_UUID_3,
      slot_id: SAMPLE_UUID_4,
      compartment: "B" as const,
      pickup_code: "B482",
      verify_pin: "9182",
      status: "WAITING_AT_STATION" as const,
      fallback_photo_url: null,
      handed_over_at: null,
    };
    expect(PickupTicketSchema.safeParse(validTicket).success).toBe(true);

    // Không khớp ngăn (compartment A nhưng pickup_code B482) phải bị từ chối
    expect(
      PickupTicketSchema.safeParse({ ...validTicket, compartment: "A" }).success
    ).toBe(false);
  });

  it("kiểm tra quy tắc mã giảm giá và đối soát 95%/5%", () => {
    const validPromo = {
      id: SAMPLE_UUID_1,
      code: "lhu-mua-thi",
      title: "Giảm 15% Combo Phòng Thi",
      discount_type: "PERCENTAGE" as const,
      discount_value: 15,
      max_discount_vnd: 10000,
      min_order_vnd: 25000,
      scope: "LHU_RETAIL" as const,
      target_category_id: null,
      target_product_id: null,
      require_lhu_verified: true,
      usage_limit_total: 200,
      usage_limit_per_user: 1,
      used_count: 10,
      starts_at: "2026-12-01T00:00:00Z",
      ends_at: "2026-12-31T23:59:59Z",
      is_active: true,
    };
    const parsedPromo = PromotionSchema.safeParse(validPromo);
    expect(parsedPromo.success).toBe(true);
    if (parsedPromo.success) {
      // Tự động chuẩn hóa chữ in hoa
      expect(parsedPromo.data.code).toBe("LHU-MUA-THI");
    }

    // Chặn giảm > 100%
    expect(
      PromotionSchema.safeParse({ ...validPromo, discount_value: 120 }).success
    ).toBe(false);

    // Chặn ngày hết hạn <= ngày bắt đầu
    expect(
      PromotionSchema.safeParse({
        ...validPromo,
        ends_at: "2026-11-30T00:00:00Z",
      }).success
    ).toBe(false);

    // Đối soát 95%/5%: chặn net_payable > gross - commission
    expect(
      VendorSettlementSchema.safeParse({
        id: SAMPLE_UUID_1,
        batch_id: SAMPLE_UUID_2,
        vendor_id: SAMPLE_UUID_3,
        gross_completed_amount: 1_000_000,
        commission_deducted: 50_000,
        pending_dispute_amount: 0,
        net_payable_amount: 950_000,
        payout_status: "APPROVED",
        payout_idempotency_key: "payout_batch_20261208_v01",
        payout_tx_ref: null,
        approved_by: SAMPLE_UUID_4,
        paid_at: null,
      }).success
    ).toBe(true);

    expect(
      VendorSettlementSchema.safeParse({
        id: SAMPLE_UUID_1,
        batch_id: SAMPLE_UUID_2,
        vendor_id: SAMPLE_UUID_3,
        gross_completed_amount: 1_000_000,
        commission_deducted: 50_000,
        pending_dispute_amount: 0,
        net_payable_amount: 960_000,
        payout_status: "APPROVED",
        payout_idempotency_key: "payout_batch_20261208_v01",
        payout_tx_ref: null,
        approved_by: SAMPLE_UUID_4,
        paid_at: null,
      }).success
    ).toBe(false);
  });

  it("xác thực đơn hàng đa nguồn (Quán đối tác + Kho LHU) và Blog 4 chuyên mục SEO", () => {
    const campus = CampusSchema.parse({
      id: SAMPLE_UUID_1,
      short_code: "3",
      name: "Cơ sở 3 — Đại học Lạc Hồng",
      status: "ACTIVE",
      map_x: 106.8031,
      map_y: 10.9532,
      is_pinned: true,
    });
    expect(campus.short_code).toBe("3");
    expect(campus.is_pinned).toBe(true);

    // Chưa gắn ghim -> map_x/map_y được phép null
    expect(
      CampusSchema.safeParse({
        id: SAMPLE_UUID_2,
        short_code: "4",
        name: "Cơ sở 4 — Đại học Lạc Hồng",
        status: "LOCKED",
        map_x: null,
        map_y: null,
        is_pinned: false,
      }).success
    ).toBe(true);

    // Kiểm tra MapPinUpdate, MapBoundsConfig, CampusPreset, Shipper & Vendor campus_ids
    expect(MapPinUpdateSchema.safeParse({ map_x: 106.8, map_y: 10.96, is_pinned: true }).success).toBe(true);
    expect(MapPinUpdateSchema.safeParse({ map_x: null, map_y: null, is_pinned: true }).success).toBe(false);
    expect(MapPinUpdateSchema.safeParse({ map_x: 200, map_y: 10.96, is_pinned: true }).success).toBe(false);
    expect(MapPinUpdateSchema.safeParse({ map_x: null, map_y: null, is_pinned: false }).success).toBe(true);

    expect(
      MapBoundsConfigSchema.safeParse({
        center_lng: 106.8015,
        center_lat: 10.9585,
        zoom: 15,
        polygon: [
          [106.79, 10.95],
          [106.81, 10.95],
          [106.81, 10.97],
          [106.79, 10.97],
        ],
      }).success
    ).toBe(true);

    expect(
      CampusPresetSchema.safeParse({
        id: "cum-chinh",
        name: "Cụm chính",
        campus_ids: [SAMPLE_UUID_1, SAMPLE_UUID_2],
      }).success
    ).toBe(true);

    expect(
      ShipperSchema.safeParse({
        id: SAMPLE_UUID_1,
        user_id: SAMPLE_UUID_2,
        campus_ids: [SAMPLE_UUID_3, SAMPLE_UUID_4],
        basket_capacity_units: 30,
        status: "AVAILABLE",
      }).success
    ).toBe(true);

    expect(
      VendorSchema.safeParse({
        id: SAMPLE_UUID_1,
        owner_user_id: SAMPLE_UUID_2,
        name: "Cơm Cô A",
        short_name: "Cô A",
        vendor_type: "PARTNER",
        campus_ids: [SAMPLE_UUID_3],
        confirmation_mode: "SELF_MANAGED",
        vendor_status: "OPEN",
        total_portions_per_slot: 50,
        current_commission_rate: 0.05,
        map_x: null,
        map_y: null,
        is_pinned: false,
      }).success
    ).toBe(true);

    const createReq = CreateOrderRequestSchema.safeParse({
      idempotency_key: "order_req_20261208_0001",
      delivery_mode: "BATCH",
      campus_id: SAMPLE_UUID_1,
      station_id: SAMPLE_UUID_2,
      fallback_location_id: SAMPLE_UUID_3,
      allow_fallback_drop: true,
      slot_id: SAMPLE_UUID_4,
      payment_method: "VIETQR_SEPAY",
      promotion_code: "LHU2026",
      items: [
        { product_id: SAMPLE_UUID_1, qty: 1, customer_note: "Ít cay, không hành" },
        { product_id: SAMPLE_UUID_2, qty: 2 },
      ],
    });
    expect(createReq.success).toBe(true);

    const fullOrder = OrderSchema.safeParse({
      id: SAMPLE_UUID_1,
      short_code: "042",
      customer_id: SAMPLE_UUID_2,
      delivery_mode: "BATCH",
      campus_id: SAMPLE_UUID_1,
      station_id: SAMPLE_UUID_2,
      fallback_location_id: SAMPLE_UUID_3,
      allow_fallback_drop: true,
      slot_id: SAMPLE_UUID_4,
      items_subtotal: 35000,
      discount_amount: 5000,
      promotion_code: "LHU2026",
      shipping_fee: 3000,
      total_amount: 33000,
      payment_method: "COD",
      payment_status: "PENDING",
      order_status: "CONFIRMED",
      vendor_orders: [
        {
          id: SAMPLE_UUID_3,
          order_id: SAMPLE_UUID_1,
          vendor_id: SAMPLE_UUID_4,
          short_code: "042",
          package_count: 1,
          subtotal: 35000,
          commission_rate_snapshot: 0.05,
          commission_amount: 1750,
          net_vendor_amount: 33250,
          payment_recipient_type: "PLATFORM",
          confirm_mode: "SELF_MANAGED",
          confirmed_by: SAMPLE_UUID_4,
          confirmed_at: "2026-12-08T11:35:00Z",
          prep_status: "ACCEPTED",
          paper_labels: [
            {
              campus_short_code: "3",
              room_code: "B304",
              order_short_code: "042",
              package_index: 1,
              package_total: 1,
            },
          ],
          items: [
            {
              id: SAMPLE_UUID_2,
              vendor_order_id: SAMPLE_UUID_3,
              product_id: SAMPLE_UUID_1,
              product_name: "Cơm sườn nướng",
              qty: 1,
              unit_price: 35000,
              capacity_units_total: 2,
              customer_note: "Không hành",
              missing_qty: 0,
              compensation_choice: "NONE",
            },
          ],
        },
      ],
      created_at: "2026-12-08T11:30:00Z",
    });
    expect(fullOrder.success).toBe(true);

    expect(BLOG_CATEGORY_SLUGS).toHaveLength(4);
    expect(
      BlogPostSummarySchema.safeParse({
        id: SAMPLE_UUID_1,
        slug: "top-5-quan-com-trua-quanh-co-so-3-lhu",
        title: "Top 5 quán cơm trưa ngon bổ rẻ quanh Cơ sở 3 LHU",
        excerpt:
          "Tổng hợp 5 quán cơm trưa giá gốc từ 25k được sinh viên Đại học Lạc Hồng đặt nhiều nhất.",
        category_slug: "an-gi-quanh-lhu",
        cover_image_url: "https://lhumart.id.vn/blog/com-cs3.jpg",
        cover_image_credit: "Ảnh nhóm LHU Mini Mart tự chụp tại Biên Hòa",
        status: "PUBLISHED",
        reading_time_minutes: 4,
        published_at: "2026-12-08T08:00:00Z",
      }).success
    ).toBe(true);

    expect(
      ContactMessageRequestSchema.safeParse({
        sender_name: "Trần Minh",
        sender_email: "minh@lhu.edu.vn",
        sender_phone: "0912345678",
        subject: "Hỏi về mở trạm Cơ sở 4",
        message: "Cho mình hỏi khi nào LHU Mini Mart mở trạm nhận hàng tại Cơ sở 4 ạ?",
        captcha_token: "turnstile_valid_token_1234567890",
      }).success
    ).toBe(true);
  });
});
