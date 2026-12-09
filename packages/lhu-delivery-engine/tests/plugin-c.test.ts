import { describe, expect, it } from "vitest";
import {
  suggestSmartCombos,
  type ComboProductCandidate,
} from "../src/index.js";

const VENDOR_FOOD = "11111111-1111-4111-8111-111111111111";
const VENDOR_LHU = "22222222-2222-4222-8222-222222222222";

const SAMPLE_CATALOG: ComboProductCandidate[] = [
  {
    product_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
    vendor_id: VENDOR_FOOD,
    source_type: "PARTNER_FOOD",
    category_slug: "food",
    name: "Cơm sườn nướng",
    base_price: 25000,
    capacity_units: 2,
    available_qty: 12,
    is_active: true,
    campus_status: "ACTIVE",
    vendor_status: "OPEN",
  },
  {
    product_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
    vendor_id: VENDOR_FOOD,
    source_type: "PARTNER_FOOD",
    category_slug: "food",
    name: "Bánh mì trứng ốp la",
    base_price: 15000,
    capacity_units: 1,
    available_qty: 8,
    is_active: true,
    campus_status: "ACTIVE",
    vendor_status: "OPEN",
  },
  {
    product_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
    vendor_id: VENDOR_LHU,
    source_type: "LHU_RETAIL",
    category_slug: "drinks",
    name: "Nước suối Aquafina 500ml",
    base_price: 5000,
    capacity_units: 1,
    available_qty: 40,
    is_active: true,
    campus_status: "ACTIVE",
    vendor_status: "OPEN",
  },
  {
    product_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
    vendor_id: VENDOR_LHU,
    source_type: "LHU_RETAIL",
    category_slug: "drinks",
    name: "Trà đào cam sả chai",
    base_price: 10000,
    capacity_units: 1,
    available_qty: 20,
    is_active: true,
    campus_status: "ACTIVE",
    vendor_status: "OPEN",
  },
  {
    product_id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
    vendor_id: VENDOR_LHU,
    source_type: "LHU_RETAIL",
    category_slug: "stationery",
    name: "Bộ bút bi Thiên Long + 5 tờ giấy thi",
    base_price: 12000,
    capacity_units: 1,
    available_qty: 50,
    is_active: true,
    campus_status: "ACTIVE",
    vendor_status: "OPEN",
  },
  {
    product_id: "dddddddd-dddd-4ddd-8ddd-ddddddddddd1",
    vendor_id: VENDOR_LHU,
    source_type: "LHU_RETAIL",
    category_slug: "snacks",
    name: "Bánh tráng trộn đóng gói",
    base_price: 10000,
    capacity_units: 1,
    available_qty: 15,
    is_active: true,
    campus_status: "ACTIVE",
    vendor_status: "OPEN",
  },
  // Các sản phẩm KHÔNG được phép gợi ý (hết suất / quán tạm nghỉ / cơ sở khóa)
  {
    product_id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1",
    vendor_id: VENDOR_FOOD,
    source_type: "PARTNER_FOOD",
    category_slug: "food",
    name: "Cơm gà hết suất",
    base_price: 18000,
    capacity_units: 2,
    available_qty: 0,
    is_active: true,
    campus_status: "ACTIVE",
    vendor_status: "OPEN",
  },
  {
    product_id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2",
    vendor_id: VENDOR_FOOD,
    source_type: "PARTNER_FOOD",
    category_slug: "food",
    name: "Phở quán quá tải",
    base_price: 20000,
    capacity_units: 2,
    available_qty: 10,
    is_active: true,
    campus_status: "ACTIVE",
    vendor_status: "OVERLOADED",
  },
  {
    product_id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3",
    vendor_id: VENDOR_LHU,
    source_type: "LHU_RETAIL",
    category_slug: "stationery",
    name: "Bút cơ sở bị khóa",
    base_price: 5000,
    capacity_units: 1,
    available_qty: 10,
    is_active: true,
    campus_status: "LOCKED",
    vendor_status: "OPEN",
  },
];

describe("Plugin C — LHU Smart Combo", () => {
  it("gợi ý Combo Ăn Trưa 20k-35k ghép đa nguồn (Quán đối tác + Kho LHU)", () => {
    const combos = suggestSmartCombos({
      candidates: SAMPLE_CATALOG,
      budgetTier: "FROM_20K_TO_35K",
      needTag: "LUNCH",
    });

    expect(combos.length).toBeGreaterThan(0);
    const top = combos[0];
    expect(top).toBeDefined();
    expect(top!.total_price_vnd).toBeLessThanOrEqual(35000);
    expect(top!.items.length).toBe(2);

    // Ưu tiên ghép đa nguồn: đồ ăn quán đối tác + nước/snack kho LHU
    const sources = new Set(top!.items.map((i) => i.source_type));
    expect(sources.has("PARTNER_FOOD")).toBe(true);
    expect(sources.has("LHU_RETAIL")).toBe(true);
  });

  it("gợi ý Combo Phòng Thi < 20k gồm Đồ dùng học tập + Nước uống sẵn kho LHU", () => {
    const combos = suggestSmartCombos({
      candidates: SAMPLE_CATALOG,
      budgetTier: "UNDER_20K",
      needTag: "EXAM_ROOM",
    });

    expect(combos.length).toBeGreaterThan(0);
    const top = combos[0]!;
    expect(top.total_price_vnd).toBeLessThanOrEqual(20000);
    expect(top.items.some((i) => i.name.includes("bút bi"))).toBe(true);
    expect(top.items.some((i) => i.name.includes("Aquafina"))).toBe(true);
  });

  it("gợi ý Combo Cứu đói cuối tháng siêu tiết kiệm <= 25k", () => {
    const combos = suggestSmartCombos({
      candidates: SAMPLE_CATALOG,
      budgetTier: "END_OF_MONTH",
      needTag: "END_OF_MONTH",
    });

    expect(combos.length).toBeGreaterThan(0);
    for (const combo of combos) {
      expect(combo.total_price_vnd).toBeLessThanOrEqual(25000);
    }
  });

  it("tuyệt đối không gợi ý món hết suất, quán OVERLOADED hoặc cơ sở LOCKED", () => {
    const combos = suggestSmartCombos({
      candidates: SAMPLE_CATALOG,
      budgetTier: "FROM_20K_TO_35K",
      needTag: "LUNCH",
      maxSuggestions: 10,
    });

    const forbiddenIds = new Set([
      "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1",
      "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2",
      "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3",
    ]);

    for (const combo of combos) {
      for (const item of combo.items) {
        expect(forbiddenIds.has(item.product_id)).toBe(false);
      }
    }
  });

  it("tôn trọng sức chứa giỏ xe còn lại (remainingBasketUnits)", () => {
    // Giỏ xe chỉ còn 2đv -> không được gợi ý combo Cơm (2đv) + Nước (1đv) = 3đv
    const combos = suggestSmartCombos({
      candidates: SAMPLE_CATALOG,
      budgetTier: "FROM_20K_TO_35K",
      needTag: "LUNCH",
      remainingBasketUnits: 2,
    });

    expect(combos.length).toBeGreaterThan(0);
    for (const combo of combos) {
      expect(combo.total_capacity_units).toBeLessThanOrEqual(2);
    }
  });
});
