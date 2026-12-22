import {
  DEFAULT_DELIVERY_FEE_RULES,
  buildPaperLabels,
} from "@lhu-mini-mart/lhu-delivery-engine";
import type {
  AllocationSnapshot,
  Campus,
  CampusPreset,
  DeliverySlot,
  InventoryItem,
  PickupStation,
  PickupTicket,
  Product,
  Promotion,
  Shipper,
  SlotItemCap,
  SettlementBatch,
  Vendor,
  VendorCompliance,
  VendorOrder,
  VendorSettlement,
} from "@lhu-mini-mart/shared-types";

/**
 * 9 địa điểm chuẩn hóa của Đại học Lạc Hồng (Biên Hòa, Đồng Nai).
 * map_x = kinh độ (lng), map_y = vĩ độ (lat) dùng trực tiếp cho MapLibre GL JS & Google Maps 0đ.
 */
export const SANDBOX_CAMPUSES: Campus[] = [
  {
    id: "bbbb0000-0000-4000-8000-000000000001",
    short_code: "1",
    name: "Cơ sở 1 — Huỳnh Văn Nghệ (Bửu Long)",
    status: "ACTIVE",
    map_x: 106.7966,
    map_y: 10.9577,
    is_pinned: true,
  },
  {
    id: "bbbb0000-0000-4000-8000-000000000002",
    short_code: "2",
    name: "Cơ sở 2 — Trung tâm Bửu Long",
    status: "ACTIVE",
    map_x: 106.7982,
    map_y: 10.9588,
    is_pinned: true,
  },
  {
    id: "bbbb0000-0000-4000-8000-000000000003",
    short_code: "3",
    name: "Cơ sở 3 — Khoa CNTT & Kinh tế",
    status: "ACTIVE",
    map_x: 106.7955,
    map_y: 10.9554,
    is_pinned: true,
  },
  {
    id: "bbbb0000-0000-4000-8000-000000000004",
    short_code: "4",
    name: "Cơ sở 4 — ĐH Lạc Hồng",
    status: "COMING_SOON",
    map_x: 106.7941,
    map_y: 10.9541,
    is_pinned: false,
  },
  {
    id: "bbbb0000-0000-4000-8000-000000000005",
    short_code: "5",
    name: "Cơ sở 5 — ĐH Lạc Hồng",
    status: "LOCKED",
    map_x: 106.7996,
    map_y: 10.9602,
    is_pinned: false,
  },
  {
    id: "bbbb0000-0000-4000-8000-000000000006",
    short_code: "6",
    name: "Cơ sở 6 — ĐH Lạc Hồng",
    status: "LOCKED",
    map_x: 106.8012,
    map_y: 10.9614,
    is_pinned: false,
  },
  {
    id: "bbbb0000-0000-4000-8000-000000000007",
    short_code: "D",
    name: "Cơ sở Dược (D) — Khoa Dược LHU",
    status: "ACTIVE",
    map_x: 106.7938,
    map_y: 10.9565,
    is_pinned: true,
  },
  {
    id: "bbbb0000-0000-4000-8000-000000000008",
    short_code: "K",
    name: "Ký túc xá (KTX) — ĐH Lạc Hồng",
    status: "ACTIVE",
    map_x: 106.7924,
    map_y: 10.9549,
    is_pinned: true,
  },
  {
    id: "bbbb0000-0000-4000-8000-000000000009",
    short_code: "T",
    name: "Trung tâm GDTC (T) — ĐH Lạc Hồng",
    status: "COMING_SOON",
    map_x: 106.7911,
    map_y: 10.9529,
    is_pinned: false,
  },
];

/** Nhóm cơ sở lưu nhanh mặc định (đồng bộ với site_settings.campus_presets). */
export const SANDBOX_CAMPUS_PRESETS: CampusPreset[] = [
  {
    id: "cum-chinh",
    name: "Cụm chính",
    campus_ids: [
      SANDBOX_CAMPUSES[0]!.id,
      SANDBOX_CAMPUSES[1]!.id,
      SANDBOX_CAMPUSES[2]!.id,
      SANDBOX_CAMPUSES[6]!.id,
      SANDBOX_CAMPUSES[7]!.id,
    ],
    description: "5 cơ sở đang mở chính (CS 1, CS 2, CS 3, CS D, CS K)",
  },
  {
    id: "toi-ktx",
    name: "Tối KTX",
    campus_ids: [SANDBOX_CAMPUSES[2]!.id, SANDBOX_CAMPUSES[6]!.id, SANDBOX_CAMPUSES[7]!.id],
    description: "Cụm trưa/tối tập trung CS 3, CS Dược & KTX",
  },
];

export interface SandboxVendorWithMetrics extends Vendor {
  readonly completed_orders_today: number;
  readonly total_orders_today: number;
  readonly pending_over_5m_count: number;
  readonly contact_phone_masked: string;
}

export const SANDBOX_VENDORS: SandboxVendorWithMetrics[] = [
  {
    id: "22222222-2222-4222-8222-222222222201",
    owner_user_id: "11111111-1111-4111-8111-111111111101",
    name: "Cơm Tấm Cô A — Hẻm Cơ sở 3",
    short_name: "Cơm Cô A",
    vendor_type: "PARTNER",
    campus_ids: [
      SANDBOX_CAMPUSES[2]!.id,
      SANDBOX_CAMPUSES[6]!.id,
      SANDBOX_CAMPUSES[7]!.id,
    ],
    confirmation_mode: "SELF_MANAGED",
    vendor_status: "OPEN",
    total_portions_per_slot: 60,
    current_commission_rate: 0.05,
    map_x: 106.7948,
    map_y: 10.9559,
    is_pinned: true,
    completed_orders_today: 8,
    total_orders_today: 12,
    pending_over_5m_count: 1,
    contact_phone_masked: "****8821",
  },
  {
    id: "22222222-2222-4222-8222-222222222202",
    owner_user_id: "11111111-1111-4111-8111-111111111104",
    name: "Bánh Mì & Xôi Chú B — Cổng KTX",
    short_name: "Bánh Mì B",
    vendor_type: "PARTNER",
    campus_ids: [SANDBOX_CAMPUSES[2]!.id, SANDBOX_CAMPUSES[7]!.id],
    confirmation_mode: "LHU_ASSISTED",
    vendor_status: "OVERLOADED",
    total_portions_per_slot: 45,
    current_commission_rate: 0.05,
    map_x: 106.7931,
    map_y: 10.9552,
    is_pinned: true,
    completed_orders_today: 14,
    total_orders_today: 15,
    pending_over_5m_count: 0,
    contact_phone_masked: "****4419",
  },
  {
    id: "22222222-2222-4222-8222-222222222203",
    owner_user_id: "11111111-1111-4111-8111-111111111105",
    name: "Bún Thịt Nướng Chị Hoa — Cơ sở 1",
    short_name: "Bún Chị Hoa",
    vendor_type: "PARTNER",
    campus_ids: [SANDBOX_CAMPUSES[0]!.id, SANDBOX_CAMPUSES[1]!.id],
    confirmation_mode: "SELF_MANAGED",
    vendor_status: "OPEN",
    total_portions_per_slot: 50,
    current_commission_rate: 0.05,
    map_x: 106.7973,
    map_y: 10.9582,
    is_pinned: true,
    completed_orders_today: 6,
    total_orders_today: 9,
    pending_over_5m_count: 0,
    contact_phone_masked: "****7732",
  },
  {
    id: "22222222-2222-4222-8222-222222222204",
    owner_user_id: "11111111-1111-4111-8111-111111111103",
    name: "Kho Bán Lẻ LHU Mini Mart (VPP · Snack · Nước)",
    short_name: "Kho LHU",
    vendor_type: "LHU_INTERNAL",
    campus_ids: [
      SANDBOX_CAMPUSES[0]!.id,
      SANDBOX_CAMPUSES[1]!.id,
      SANDBOX_CAMPUSES[2]!.id,
      SANDBOX_CAMPUSES[6]!.id,
      SANDBOX_CAMPUSES[7]!.id,
    ],
    confirmation_mode: "SELF_MANAGED",
    vendor_status: "OPEN",
    total_portions_per_slot: 500,
    current_commission_rate: 0,
    map_x: 106.7961,
    map_y: 10.9562,
    is_pinned: true,
    completed_orders_today: 19,
    total_orders_today: 21,
    pending_over_5m_count: 0,
    contact_phone_masked: "Nội bộ LHU",
  },
];

export const SANDBOX_STATIONS: PickupStation[] = [
  {
    id: "cccc0000-0000-4000-8000-000000000001",
    campus_id: SANDBOX_CAMPUSES[2]!.id,
    name: "Trạm Sảnh Chính Cơ sở 3 (Ngăn A–F)",
    compartments: ["A", "B", "C", "D", "E", "F"],
    status: "OPEN",
    map_x: 106.7956,
    map_y: 10.9555,
    is_pinned: true,
  },
  {
    id: "cccc0000-0000-4000-8000-000000000002",
    campus_id: SANDBOX_CAMPUSES[0]!.id,
    name: "Trạm Sân Cổng Cơ sở 1 (Ngăn A–D)",
    compartments: ["A", "B", "C", "D"],
    status: "OPEN",
    map_x: 106.7968,
    map_y: 10.9578,
    is_pinned: true,
  },
];

export const SANDBOX_SLOTS: DeliverySlot[] = [
  {
    id: "dddd0000-0000-4000-8000-000000000001",
    code: "LUNCH_1200",
    label: "Đợt Trưa 12:00 (Cao điểm)",
    order_cutoff_at: "11:15",
    collect_start_at: "11:30",
    pickup_start_at: "12:00",
    pickup_end_at: "12:50",
    reminder_at: "12:40",
    is_active: true,
  },
  {
    id: "dddd0000-0000-4000-8000-000000000002",
    code: "AFTERNOON_1530",
    label: "Đợt Chiều 15:30 (Ăn vặt & VPP)",
    order_cutoff_at: "14:45",
    collect_start_at: "15:00",
    pickup_start_at: "15:30",
    pickup_end_at: "16:15",
    reminder_at: "16:05",
    is_active: true,
  },
];

export const SANDBOX_SHIPPERS: Array<
  Shipper & { readonly display_name: string; readonly current_used_units: number }
> = [
  {
    id: "33333333-3333-4333-8333-333333333301",
    user_id: "11111111-1111-4111-8111-111111111102",
    campus_ids: [SANDBOX_CAMPUSES[2]!.id, SANDBOX_CAMPUSES[6]!.id, SANDBOX_CAMPUSES[7]!.id],
    basket_capacity_units: 30,
    status: "ON_DUTY",
    display_name: "Shipper 01 — Cụm CS3 · KTX · Dược",
    current_used_units: 26,
  },
  {
    id: "33333333-3333-4333-8333-333333333302",
    user_id: "11111111-1111-4111-8111-111111111106",
    campus_ids: [SANDBOX_CAMPUSES[0]!.id, SANDBOX_CAMPUSES[1]!.id],
    basket_capacity_units: 30,
    status: "AVAILABLE",
    display_name: "Shipper 02 — Cụm CS1 · CS2",
    current_used_units: 14,
  },
];

export const SANDBOX_SNAPSHOTS: AllocationSnapshot[] = [
  {
    id: "eeee0000-0000-4000-8000-000000000001",
    slot_id: SANDBOX_SLOTS[0]!.id,
    service_date: "2026-12-09",
    campus_routes_json: { active_campuses: ["1", "2", "3", "D", "K"], locked_campuses: ["4", "5", "6", "T"] },
    station_config_json: { stations: 2, compartments_total: 10 },
    shipper_assignment_json: { shipper_01: "CS3 · KTX · Dược (30 đv)", shipper_02: "CS1 · CS2 (30 đv)" },
    fee_rules_json: { ...DEFAULT_DELIVERY_FEE_RULES },
    locked_at: "2026-12-09T04:15:00Z",
  },
];

export interface SandboxVendorOrderCard extends VendorOrder {
  readonly created_at: string;
  readonly vendor_short_name: string;
}

const now = Date.now();

export const SANDBOX_VENDOR_ORDERS: SandboxVendorOrderCard[] = [
  {
    id: "44440000-0000-4000-8000-000000000001",
    order_id: "55550000-0000-4000-8000-000000000001",
    vendor_id: SANDBOX_VENDORS[0]!.id,
    vendor_short_name: "Cơm Cô A",
    short_code: "042",
    package_count: 2,
    subtotal: 60_000,
    commission_rate_snapshot: 0.05,
    commission_amount: 3_000,
    net_vendor_amount: 57_000,
    payment_recipient_type: "PLATFORM",
    confirm_mode: null,
    confirmed_by: null,
    confirmed_at: null,
    prep_status: "PENDING",
    created_at: new Date(now - 7 * 60_000).toISOString(),
    paper_labels: buildPaperLabels({
      campusShortCode: "3",
      roomCode: "B304",
      orderShortCode: "042",
      packageCount: 2,
    }),
    items: [
      {
        id: "66660000-0000-4000-8000-000000000001",
        vendor_order_id: "44440000-0000-4000-8000-000000000001",
        product_id: "77770000-0000-4000-8000-000000000001",
        product_name: "Cơm tấm sườn bì chả",
        qty: 2,
        unit_price: 30_000,
        capacity_units_total: 4,
        customer_note: "1 phần KHÔNG HÀNH, 1 phần ÍT CƠM",
        missing_qty: 0,
        compensation_choice: "NONE",
      },
    ],
  },
  {
    id: "44440000-0000-4000-8000-000000000002",
    order_id: "55550000-0000-4000-8000-000000000002",
    vendor_id: SANDBOX_VENDORS[0]!.id,
    vendor_short_name: "Cơm Cô A",
    short_code: "043",
    package_count: 1,
    subtotal: 28_000,
    commission_rate_snapshot: 0.05,
    commission_amount: 1_400,
    net_vendor_amount: 26_600,
    payment_recipient_type: "PLATFORM",
    confirm_mode: "SELF_MANAGED",
    confirmed_by: "11111111-1111-4111-8111-111111111101",
    confirmed_at: new Date(now - 3 * 60_000).toISOString(),
    prep_status: "ACCEPTED",
    created_at: new Date(now - 4 * 60_000).toISOString(),
    paper_labels: buildPaperLabels({
      campusShortCode: "K",
      roomCode: "K205",
      orderShortCode: "043",
      packageCount: 1,
    }),
    items: [
      {
        id: "66660000-0000-4000-8000-000000000002",
        vendor_order_id: "44440000-0000-4000-8000-000000000002",
        product_id: "77770000-0000-4000-8000-000000000002",
        product_name: "Cơm gà xối mỡ",
        qty: 1,
        unit_price: 28_000,
        capacity_units_total: 2,
        customer_note: "Thêm tương ớt riêng",
        missing_qty: 0,
        compensation_choice: "NONE",
      },
    ],
  },
  {
    id: "44440000-0000-4000-8000-000000000003",
    order_id: "55550000-0000-4000-8000-000000000003",
    vendor_id: SANDBOX_VENDORS[0]!.id,
    vendor_short_name: "Cơm Cô A",
    short_code: "039",
    package_count: 1,
    subtotal: 55_000,
    commission_rate_snapshot: 0.05,
    commission_amount: 2_750,
    net_vendor_amount: 52_250,
    payment_recipient_type: "PLATFORM",
    confirm_mode: "SELF_MANAGED",
    confirmed_by: "11111111-1111-4111-8111-111111111101",
    confirmed_at: new Date(now - 25 * 60_000).toISOString(),
    prep_status: "READY",
    created_at: new Date(now - 28 * 60_000).toISOString(),
    paper_labels: buildPaperLabels({
      campusShortCode: "D",
      roomCode: "D102",
      orderShortCode: "039",
      packageCount: 1,
    }),
    items: [
      {
        id: "66660000-0000-4000-8000-000000000003",
        vendor_order_id: "44440000-0000-4000-8000-000000000003",
        product_id: "77770000-0000-4000-8000-000000000001",
        product_name: "Cơm tấm sườn bì chả",
        qty: 1,
        unit_price: 30_000,
        capacity_units_total: 2,
        customer_note: null,
        missing_qty: 0,
        compensation_choice: "NONE",
      },
      {
        id: "66660000-0000-4000-8000-000000000004",
        vendor_order_id: "44440000-0000-4000-8000-000000000003",
        product_id: "77770000-0000-4000-8000-000000000003",
        product_name: "Cơm chiên dương châu",
        qty: 1,
        unit_price: 25_000,
        capacity_units_total: 2,
        customer_note: null,
        missing_qty: 0,
        compensation_choice: "NONE",
      },
    ],
  },
];

export interface SandboxPickupTicketView extends PickupTicket {
  readonly order_short_code: string;
  readonly campus_short_code: "1" | "2" | "3" | "D" | "K";
  readonly fallback_room: string;
  readonly payment_method: "VIETQR_SEPAY" | "COD";
  readonly cod_amount: number;
  readonly is_overdue: boolean;
  readonly summary: string;
}

export const SANDBOX_TICKETS: SandboxPickupTicketView[] = [
  {
    id: "88880000-0000-4000-8000-000000000001",
    order_id: "55550000-0000-4000-8000-000000000001",
    station_id: SANDBOX_STATIONS[0]!.id,
    slot_id: SANDBOX_SLOTS[0]!.id,
    compartment: "B",
    pickup_code: "B482",
    verify_pin: "7391",
    status: "WAITING_AT_STATION",
    fallback_photo_url: null,
    handed_over_at: null,
    order_short_code: "042",
    campus_short_code: "3",
    fallback_room: "B304",
    payment_method: "VIETQR_SEPAY",
    cod_amount: 0,
    is_overdue: false,
    summary: "2x Cơm tấm sườn bì chả + 1x Trà chanh",
  },
  {
    id: "88880000-0000-4000-8000-000000000002",
    order_id: "55550000-0000-4000-8000-000000000002",
    station_id: SANDBOX_STATIONS[0]!.id,
    slot_id: SANDBOX_SLOTS[0]!.id,
    compartment: "A",
    pickup_code: "A194",
    verify_pin: "4028",
    status: "WAITING_AT_STATION",
    fallback_photo_url: null,
    handed_over_at: null,
    order_short_code: "043",
    campus_short_code: "K",
    fallback_room: "K205",
    payment_method: "COD",
    cod_amount: 31_000,
    is_overdue: false,
    summary: "1x Cơm gà xối mỡ (COD 31.000đ)",
  },
  {
    id: "88880000-0000-4000-8000-000000000003",
    order_id: "55550000-0000-4000-8000-000000000003",
    station_id: SANDBOX_STATIONS[0]!.id,
    slot_id: SANDBOX_SLOTS[0]!.id,
    compartment: "D",
    pickup_code: "D615",
    verify_pin: "5812",
    status: "REMINDED",
    fallback_photo_url: null,
    handed_over_at: null,
    order_short_code: "039",
    campus_short_code: "D",
    fallback_room: "D102",
    payment_method: "VIETQR_SEPAY",
    cod_amount: 0,
    is_overdue: true,
    summary: "1x Cơm tấm + 1x Cơm chiên (Quá giờ 12:50)",
  },
];

export interface SandboxRetailSku extends InventoryItem {
  readonly product_name: string;
  readonly category_label: "Đồ dùng học tập" | "Đồ ăn vặt" | "Nước uống";
  readonly unit_price: number;
}

export const SANDBOX_RETAIL_SKUS: SandboxRetailSku[] = [
  {
    product_id: "77770000-0000-4000-8000-000000000101",
    sku: "VPP-BUT-TL027",
    product_name: "Combo 2 Bút bi Thiên Long TL-027 + Giấy thi A4",
    category_label: "Đồ dùng học tập",
    unit_price: 15_000,
    stock_qty: 42,
    held_qty: 4,
    expiry_date: null,
    cost_price: 9_000,
  },
  {
    product_id: "77770000-0000-4000-8000-000000000102",
    sku: "DRK-TRACHANH-350",
    product_name: "Trà chanh mật ong đóng chai 350ml",
    category_label: "Nước uống",
    unit_price: 10_000,
    stock_qty: 12,
    held_qty: 5,
    expiry_date: "2027-03-15",
    cost_price: 6_500,
  },
  {
    product_id: "77770000-0000-4000-8000-000000000103",
    sku: "SNK-BANHTRANG-01",
    product_name: "Bánh tráng trộn bơ tỏi gói lớn",
    category_label: "Đồ ăn vặt",
    unit_price: 15_000,
    stock_qty: 8,
    held_qty: 2,
    expiry_date: "2026-12-20",
    cost_price: 9_500,
  },
];

export interface SandboxSlotCapView extends SlotItemCap {
  readonly product_name: string;
  readonly vendor_name: string;
}

export const SANDBOX_SLOT_CAPS: SandboxSlotCapView[] = [
  {
    id: "99990000-0000-4000-8000-000000000201",
    vendor_id: SANDBOX_VENDORS[0]!.id,
    product_id: "77770000-0000-4000-8000-000000000001",
    slot_id: SANDBOX_SLOTS[0]!.id,
    service_date: "2026-12-09",
    max_portions: 30,
    sold_portions: 18,
    held_portions: 3,
    product_name: "Cơm tấm sườn bì chả",
    vendor_name: "Cơm Cô A",
  },
  {
    id: "99990000-0000-4000-8000-000000000202",
    vendor_id: SANDBOX_VENDORS[0]!.id,
    product_id: "77770000-0000-4000-8000-000000000002",
    slot_id: SANDBOX_SLOTS[0]!.id,
    service_date: "2026-12-09",
    max_portions: 25,
    sold_portions: 22,
    held_portions: 2,
    product_name: "Cơm gà xối mỡ",
    vendor_name: "Cơm Cô A",
  },
];

export const SANDBOX_COMPLIANCES: Record<string, VendorCompliance> = {
  [SANDBOX_VENDORS[0]!.id]: {
    vendor_id: SANDBOX_VENDORS[0]!.id,
    ekyc_status: "VERIFIED",
    legal_entity_info: "Hộ KD Quán Cơm Cô A — Bửu Long, Biên Hòa",
    food_safety_status: "VERIFIED",
    contract_signed_at: "2026-08-25T08:00:00Z",
    payout_bank_code: "MBBANK",
    payout_bank_account_masked: "****8821",
    is_eligible: true,
  },
  [SANDBOX_VENDORS[1]!.id]: {
    vendor_id: SANDBOX_VENDORS[1]!.id,
    ekyc_status: "VERIFIED",
    legal_entity_info: "Hộ KD Bánh Mì Chú B — Cổng KTX LHU",
    food_safety_status: "PENDING",
    contract_signed_at: "2026-09-02T09:30:00Z",
    payout_bank_code: "VIETCOMBANK",
    payout_bank_account_masked: "****4419",
    is_eligible: false,
  },
  [SANDBOX_VENDORS[2]!.id]: {
    vendor_id: SANDBOX_VENDORS[2]!.id,
    ekyc_status: "VERIFIED",
    legal_entity_info: "Hộ KD Bún Chị Hoa — Huỳnh Văn Nghệ",
    food_safety_status: "VERIFIED",
    contract_signed_at: "2026-09-05T10:00:00Z",
    payout_bank_code: "TECHCOMBANK",
    payout_bank_account_masked: "****7732",
    is_eligible: true,
  },
};

export const SANDBOX_PROMOTIONS: Promotion[] = [
  {
    id: "aaaa1111-0000-4000-8000-000000000001",
    code: "LHUSV5K",
    title: "Giảm 5k đơn sinh viên từ 35k",
    discount_type: "FIXED_VND",
    discount_value: 5_000,
    min_order_vnd: 35_000,
    max_discount_vnd: 5_000,
    scope: "ALL",
    target_category_id: null,
    target_product_id: null,
    require_lhu_verified: true,
    usage_limit_total: 200,
    usage_limit_per_user: 2,
    used_count: 67,
    starts_at: "2026-12-01T00:00:00Z",
    ends_at: "2026-12-31T23:59:59Z",
    is_active: true,
  },
  {
    id: "aaaa1111-0000-4000-8000-000000000002",
    code: "MUATHI10",
    title: "Giảm 10% Combo Phòng Thi (tối đa 8k)",
    discount_type: "PERCENTAGE",
    discount_value: 10,
    min_order_vnd: 20_000,
    max_discount_vnd: 8_000,
    scope: "LHU_RETAIL",
    target_category_id: null,
    target_product_id: null,
    require_lhu_verified: true,
    usage_limit_total: 150,
    usage_limit_per_user: 1,
    used_count: 34,
    starts_at: "2026-12-01T00:00:00Z",
    ends_at: "2026-12-25T23:59:59Z",
    is_active: true,
  },
];

export const SANDBOX_SETTLEMENT_BATCH: SettlementBatch = {
  id: "ffff0000-0000-4000-8000-000000000001",
  batch_code: "STL-20261209-TRUA",
  slot_id: SANDBOX_SLOTS[0]!.id,
  service_date: "2026-12-09",
  status: "READY_FOR_REVIEW",
  created_at: "2026-12-09T06:05:00Z",
};

export interface SandboxSettlementRow extends VendorSettlement {
  readonly vendor_name: string;
  readonly bank_masked: string;
}

export const SANDBOX_SETTLEMENTS: SandboxSettlementRow[] = [
  {
    id: "ffff1111-0000-4000-8000-000000000001",
    batch_id: SANDBOX_SETTLEMENT_BATCH.id,
    vendor_id: SANDBOX_VENDORS[0]!.id,
    vendor_name: "Cơm Tấm Cô A — Hẻm Cơ sở 3",
    bank_masked: "MBBANK ****8821",
    gross_completed_amount: 420_000,
    commission_deducted: 21_000,
    pending_dispute_amount: 0,
    net_payable_amount: 399_000,
    payout_status: "UNPAID",
    payout_idempotency_key: null,
    payout_tx_ref: null,
    approved_by: null,
    paid_at: null,
  },
  {
    id: "ffff1111-0000-4000-8000-000000000002",
    batch_id: SANDBOX_SETTLEMENT_BATCH.id,
    vendor_id: SANDBOX_VENDORS[1]!.id,
    vendor_name: "Bánh Mì & Xôi Chú B — Cổng KTX",
    bank_masked: "VIETCOMBANK ****4419",
    gross_completed_amount: 300_000,
    commission_deducted: 15_000,
    pending_dispute_amount: 20_000,
    net_payable_amount: 265_000,
    payout_status: "APPROVED",
    payout_idempotency_key: null,
    payout_tx_ref: null,
    approved_by: "11111111-1111-4111-8111-111111111103",
    paid_at: null,
  },
  {
    id: "ffff1111-0000-4000-8000-000000000003",
    batch_id: SANDBOX_SETTLEMENT_BATCH.id,
    vendor_id: SANDBOX_VENDORS[2]!.id,
    vendor_name: "Bún Thịt Nướng Chị Hoa — Cơ sở 1",
    bank_masked: "TECHCOMBANK ****7732",
    gross_completed_amount: 260_000,
    commission_deducted: 13_000,
    pending_dispute_amount: 0,
    net_payable_amount: 247_000,
    payout_status: "PAID",
    payout_idempotency_key: "PAYOUT-20261209-HOA-01",
    payout_tx_ref: "FT26343991820",
    approved_by: "11111111-1111-4111-8111-111111111103",
    paid_at: "2026-12-09T06:20:00Z",
  },
];

export const SANDBOX_VENDOR_MENU_PRODUCTS: Pick<
  Product,
  "id" | "name" | "base_price" | "is_active"
>[] = [
  {
    id: "77770000-0000-4000-8000-000000000001",
    name: "Cơm tấm sườn bì chả",
    base_price: 30_000,
    is_active: true,
  },
  {
    id: "77770000-0000-4000-8000-000000000002",
    name: "Cơm gà xối mỡ",
    base_price: 28_000,
    is_active: true,
  },
  {
    id: "77770000-0000-4000-8000-000000000003",
    name: "Cơm chiên dương châu",
    base_price: 25_000,
    is_active: true,
  },
];
