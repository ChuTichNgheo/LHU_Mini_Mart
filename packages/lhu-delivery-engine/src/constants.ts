import type {
  BudgetFilterTier,
  CampusShortCode,
  CampusStatus,
  CompartmentCode,
  DeliveryFeeRules,
} from "@lhu-mini-mart/shared-types";

export interface LhuCampusPreset {
  readonly short_code: CampusShortCode;
  readonly name: string;
  readonly zone_code: "ZONE_A" | "ZONE_B" | null;
  readonly default_status: CampusStatus;
}

/**
 * 9 địa điểm chuẩn hóa của Đại học Lạc Hồng (1-6, D, K, T):
 * - Vùng A (Shipper 01): Cơ sở 3, KTX (K), Cơ sở Dược (D) — ACTIVE
 * - Vùng B (Shipper 02): Cơ sở 1, Cơ sở 2 — ACTIVE
 * - Tạm khóa giai đoạn MVP: Cơ sở 4, 5, 6, TT GDTC (T) — LOCKED
 */
export const DEFAULT_LHU_CAMPUS_PRESETS: readonly LhuCampusPreset[] = [
  { short_code: "1", name: "Cơ sở 1 — ĐH Lạc Hồng", zone_code: "ZONE_B", default_status: "ACTIVE" },
  { short_code: "2", name: "Cơ sở 2 — ĐH Lạc Hồng", zone_code: "ZONE_B", default_status: "ACTIVE" },
  { short_code: "3", name: "Cơ sở 3 — ĐH Lạc Hồng", zone_code: "ZONE_A", default_status: "ACTIVE" },
  { short_code: "4", name: "Cơ sở 4 — ĐH Lạc Hồng", zone_code: null, default_status: "LOCKED" },
  { short_code: "5", name: "Cơ sở 5 — ĐH Lạc Hồng", zone_code: null, default_status: "LOCKED" },
  { short_code: "6", name: "Cơ sở 6 — ĐH Lạc Hồng", zone_code: null, default_status: "LOCKED" },
  { short_code: "D", name: "Cơ sở Dược — ĐH Lạc Hồng", zone_code: "ZONE_A", default_status: "ACTIVE" },
  { short_code: "K", name: "Ký túc xá (KTX) — ĐH Lạc Hồng", zone_code: "ZONE_A", default_status: "ACTIVE" },
  { short_code: "T", name: "Trung tâm GDTC — ĐH Lạc Hồng", zone_code: null, default_status: "LOCKED" },
] as const;

export const DEFAULT_LHU_CAMPUS_MAP: ReadonlyMap<CampusShortCode, LhuCampusPreset> = new Map(
  DEFAULT_LHU_CAMPUS_PRESETS.map((preset) => [preset.short_code, preset])
);

/** Biểu phí giao hàng 2 cấp độ chuẩn (Admin có thể ghi đè động trong bảng allocation). */
export const DEFAULT_DELIVERY_FEE_RULES: Readonly<DeliveryFeeRules> = Object.freeze({
  batch_base_fee_vnd: 3000,
  batch_same_vendor_extra_vnd: 2000,
  batch_different_vendor_extra_vnd: 3000,
  express_enabled: false,
  express_base_km: 2,
  express_base_fee_vnd: 12000,
  express_extra_per_km_vnd: 3000,
});

/** 6 ngăn phân loại mặc định tại trạm nhận hàng sân trường. */
export const DEFAULT_STATION_COMPARTMENTS: readonly CompartmentCode[] = [
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
] as const;

/** Ngưỡng cảnh báo đầy giỏ xe Shipper trên bảng điều phối Admin (85%). */
export const DEFAULT_BASKET_WARNING_RATIO = 0.85;

/** Quy đổi đơn vị sức chứa giỏ xe tham chiếu. */
export const DEFAULT_CAPACITY_UNITS = Object.freeze({
  FOOD_MEAL: 2,
  DRINK_SNACK_STATIONERY: 1,
});

/** Ngưỡng lọc theo túi tiền sinh viên cho Plugin C (LHU Smart Combo). */
export const BUDGET_TIER_LIMITS_VND: Readonly<
  Record<BudgetFilterTier, { readonly min: number; readonly max: number }>
> = Object.freeze({
  UNDER_20K: { min: 0, max: 20_000 },
  FROM_20K_TO_35K: { min: 20_000, max: 35_000 },
  END_OF_MONTH: { min: 0, max: 25_000 },
});
