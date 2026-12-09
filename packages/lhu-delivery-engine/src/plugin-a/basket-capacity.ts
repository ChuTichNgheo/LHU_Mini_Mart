import { z } from "zod";
import { DEFAULT_BASKET_WARNING_RATIO } from "../constants.js";

const BasketItemInputSchema = z.object({
  qty: z.number().int().positive().max(100),
  capacity_units: z.number().int().positive().max(20),
});

const EvaluateBasketInputSchema = z.object({
  items: z.array(BasketItemInputSchema).min(1),
  currentUsedUnits: z.number().int().min(0).max(500),
  maxBasketUnits: z.number().int().positive().max(500),
  warningThresholdRatio: z
    .number()
    .finite()
    .gt(0)
    .lte(1)
    .default(DEFAULT_BASKET_WARNING_RATIO),
});

export type BasketItemInput = z.infer<typeof BasketItemInputSchema>;
export type EvaluateBasketInput = z.input<typeof EvaluateBasketInputSchema>;

export interface BasketCapacityEvaluation {
  readonly ok: true;
  readonly incomingUnits: number;
  readonly currentUsedUnits: number;
  readonly projectedUnits: number;
  readonly maxBasketUnits: number;
  readonly remainingUnitsAfter: number;
  readonly utilizationRatio: number;
  /** true khi tỷ lệ lấp đầy >= ngưỡng cảnh báo (mặc định 85%) để hiện cảnh báo nóng ở Admin. */
  readonly isWarning: boolean;
  /** true nếu giỏ xe Shipper còn đủ chỗ nhận thêm đơn này. */
  readonly canAccept: boolean;
}

export interface BasketCapacityError {
  readonly ok: false;
  readonly code: "INVALID_BASKET_INPUT";
  readonly message: string;
}

export type BasketCapacityResult = BasketCapacityEvaluation | BasketCapacityError;

/** Tính tổng đơn vị sức chứa quy đổi của một danh sách món (VD: Cơm = 2đv, Nước/VPP = 1đv). */
export function calculateItemsCapacityUnits(items: readonly BasketItemInput[]): number {
  let total = 0;
  for (const item of items) {
    const parsed = BasketItemInputSchema.parse(item);
    total += parsed.qty * parsed.capacity_units;
  }
  return total;
}

/**
 * Đánh giá sức chứa giỏ xe Shipper trước khi nhận thêm đơn vào đợt giao:
 * - Chạm ngưỡng 100% (`projectedUnits > maxBasketUnits`) -> khóa nhận thêm đơn (`canAccept = false`)
 * - Đạt >= 85% -> bật cờ `isWarning = true` cho bảng điều phối Admin Map-First
 */
export function evaluateBasketCapacity(
  input: EvaluateBasketInput
): BasketCapacityResult {
  const parsed = EvaluateBasketInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "INVALID_BASKET_INPUT",
      message: "Thông số sức chứa giỏ xe hoặc danh sách món không hợp lệ.",
    };
  }

  const { items, currentUsedUnits, maxBasketUnits, warningThresholdRatio } = parsed.data;
  const incomingUnits = calculateItemsCapacityUnits(items);
  const projectedUnits = currentUsedUnits + incomingUnits;
  const canAccept = projectedUnits <= maxBasketUnits;
  const remainingUnitsAfter = Math.max(0, maxBasketUnits - projectedUnits);
  const utilizationRatio = Number((projectedUnits / maxBasketUnits).toFixed(4));
  const isWarning = utilizationRatio >= warningThresholdRatio;

  return {
    ok: true,
    incomingUnits,
    currentUsedUnits,
    projectedUnits,
    maxBasketUnits,
    remainingUnitsAfter,
    utilizationRatio,
    isWarning,
    canAccept,
  };
}
