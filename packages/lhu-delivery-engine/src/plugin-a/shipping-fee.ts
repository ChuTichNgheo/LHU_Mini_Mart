import {
  DeliveryFeeRulesSchema,
  type DeliveryFeeRules,
  type DeliveryMode,
} from "@lhu-mini-mart/shared-types";
import { z } from "zod";
import { DEFAULT_DELIVERY_FEE_RULES } from "../constants.js";

const BatchFeeInputSchema = z.object({
  mode: z.literal("BATCH"),
  /** ID quán/nguồn chính của đơn đầu tiên trong lượt nhận tại trạm. */
  primaryVendorId: z.string().trim().min(1),
  /**
   * Danh sách vendorId của các ĐƠN BỔ SUNG trong cùng lượt nhận tại trạm.
   * Lưu ý nghiệp vụ: nhiều món trong CÙNG 1 đơn KHÔNG nằm trong mảng này.
   */
  additionalOrderVendorIds: z.array(z.string().trim().min(1)).default([]),
});

const ExpressFeeInputSchema = z.object({
  mode: z.literal("EXPRESS"),
  /** Khoảng cách thực tế (km), phải là số hữu hạn > 0. */
  distanceKm: z.number().finite().positive().max(50),
});

export type BatchShippingFeeInput = z.input<typeof BatchFeeInputSchema>;
export type ExpressShippingFeeInput = z.input<typeof ExpressFeeInputSchema>;
export type ShippingFeeInput = BatchShippingFeeInput | ExpressShippingFeeInput;

export interface ShippingFeeBreakdown {
  readonly ok: true;
  readonly mode: DeliveryMode;
  readonly baseFeeVnd: number;
  readonly sameVendorExtraCount: number;
  readonly sameVendorExtraVnd: number;
  readonly differentVendorExtraCount: number;
  readonly differentVendorExtraVnd: number;
  readonly extraDistanceKm: number;
  readonly extraDistanceFeeVnd: number;
  readonly totalShippingFeeVnd: number;
}

export interface ShippingFeeError {
  readonly ok: false;
  readonly code: "EXPRESS_LOCKED" | "INVALID_INPUT";
  readonly message: string;
}

export type ShippingFeeResult = ShippingFeeBreakdown | ShippingFeeError;

/**
 * Tính phí giao theo đợt tại trạm (`BATCH`):
 * - 3.000đ đơn đầu tiên (nhiều món trong 1 đơn vẫn chỉ tính 3.000đ)
 * - +2.000đ cho mỗi đơn bổ sung cùng quán/nguồn trong cùng lượt nhận
 * - +3.000đ cho mỗi đơn bổ sung khác quán/nguồn trong cùng lượt nhận
 */
export function calculateBatchShippingFee(
  input: BatchShippingFeeInput,
  rules: DeliveryFeeRules = DEFAULT_DELIVERY_FEE_RULES
): ShippingFeeResult {
  const parsedInput = BatchFeeInputSchema.safeParse(input);
  const parsedRules = DeliveryFeeRulesSchema.safeParse(rules);
  if (!parsedInput.success || !parsedRules.success) {
    return {
      ok: false,
      code: "INVALID_INPUT",
      message: "Dữ liệu tính phí giao theo đợt không hợp lệ.",
    };
  }

  const { primaryVendorId, additionalOrderVendorIds } = parsedInput.data;
  const r = parsedRules.data;

  let sameVendorExtraCount = 0;
  let differentVendorExtraCount = 0;

  for (const vendorId of additionalOrderVendorIds) {
    if (vendorId === primaryVendorId) {
      sameVendorExtraCount += 1;
    } else {
      differentVendorExtraCount += 1;
    }
  }

  const sameVendorExtraVnd = sameVendorExtraCount * r.batch_same_vendor_extra_vnd;
  const differentVendorExtraVnd =
    differentVendorExtraCount * r.batch_different_vendor_extra_vnd;
  const totalShippingFeeVnd =
    r.batch_base_fee_vnd + sameVendorExtraVnd + differentVendorExtraVnd;

  return {
    ok: true,
    mode: "BATCH",
    baseFeeVnd: r.batch_base_fee_vnd,
    sameVendorExtraCount,
    sameVendorExtraVnd,
    differentVendorExtraCount,
    differentVendorExtraVnd,
    extraDistanceKm: 0,
    extraDistanceFeeVnd: 0,
    totalShippingFeeVnd,
  };
}

/**
 * Tính phí giao liền tận tay (`EXPRESS`):
 * - Mặc định bị khóa ở bản thử nghiệm (`express_enabled = false`)
 * - Khi Admin mở: 12.000đ cho 2 km đầu + 3.000đ/km tiếp theo (làm tròn lên theo từng km bắt đầu)
 */
export function calculateExpressShippingFee(
  input: ExpressShippingFeeInput,
  rules: DeliveryFeeRules = DEFAULT_DELIVERY_FEE_RULES
): ShippingFeeResult {
  const parsedInput = ExpressFeeInputSchema.safeParse(input);
  const parsedRules = DeliveryFeeRulesSchema.safeParse(rules);
  if (!parsedInput.success || !parsedRules.success) {
    return {
      ok: false,
      code: "INVALID_INPUT",
      message: "Khoảng cách giao liền (km) hoặc biểu phí không hợp lệ.",
    };
  }

  const r = parsedRules.data;
  if (!r.express_enabled) {
    return {
      ok: false,
      code: "EXPRESS_LOCKED",
      message: "Chế độ Giao liền tận tay (EXPRESS) hiện đang tạm khóa ở giai đoạn thử nghiệm.",
    };
  }

  const { distanceKm } = parsedInput.data;
  const extraDistanceKm =
    distanceKm <= r.express_base_km ? 0 : Math.ceil(distanceKm - r.express_base_km);
  const extraDistanceFeeVnd = extraDistanceKm * r.express_extra_per_km_vnd;
  const totalShippingFeeVnd = r.express_base_fee_vnd + extraDistanceFeeVnd;

  return {
    ok: true,
    mode: "EXPRESS",
    baseFeeVnd: r.express_base_fee_vnd,
    sameVendorExtraCount: 0,
    sameVendorExtraVnd: 0,
    differentVendorExtraCount: 0,
    differentVendorExtraVnd: 0,
    extraDistanceKm,
    extraDistanceFeeVnd,
    totalShippingFeeVnd,
  };
}

/** Hàm tổng hợp tính phí giao hàng cho cả 2 cấp độ `BATCH` và `EXPRESS`. */
export function calculateShippingFee(
  input: ShippingFeeInput,
  rules: DeliveryFeeRules = DEFAULT_DELIVERY_FEE_RULES
): ShippingFeeResult {
  if (input.mode === "BATCH") {
    return calculateBatchShippingFee(input, rules);
  }
  return calculateExpressShippingFee(input, rules);
}
