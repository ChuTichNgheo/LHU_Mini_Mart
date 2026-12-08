import { z } from "zod";
import { IsoDateTimeSchema, UuidSchema, VndAmountSchema } from "./common.js";

/** Kiểu giảm giá: trừ tiền cố định (VNĐ) hoặc giảm theo phần trăm (%). */
export const DISCOUNT_TYPES = ["FIXED_VND", "PERCENTAGE"] as const;
export const DiscountTypeSchema = z.enum(DISCOUNT_TYPES);
export type DiscountType = z.infer<typeof DiscountTypeSchema>;

/** Phạm vi áp dụng mã giảm giá sinh viên. */
export const PROMOTION_SCOPES = [
  "ALL",
  "CATEGORY",
  "PRODUCT",
  "LHU_RETAIL",
  "PARTNER_FOOD",
] as const;
export const PromotionScopeSchema = z.enum(PROMOTION_SCOPES);
export type PromotionScope = z.infer<typeof PromotionScopeSchema>;

export const PromotionCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(3, "Mã giảm giá phải có tối thiểu 3 ký tự")
  .max(32, "Mã giảm giá tối đa 32 ký tự")
  .regex(/^[A-Z0-9_-]+$/, "Mã giảm giá chỉ gồm chữ hoa, số, gạch dưới hoặc gạch ngang");
export type PromotionCode = z.infer<typeof PromotionCodeSchema>;

export const PromotionSchema = z
  .object({
    id: UuidSchema,
    code: PromotionCodeSchema,
    title: z.string().trim().min(2).max(120),
    discount_type: DiscountTypeSchema,
    discount_value: z.number().int().positive(),
    max_discount_vnd: VndAmountSchema.nullable(),
    min_order_vnd: VndAmountSchema,
    scope: PromotionScopeSchema,
    target_category_id: UuidSchema.nullable(),
    target_product_id: UuidSchema.nullable(),
    require_lhu_verified: z.boolean().default(true),
    usage_limit_total: z.number().int().positive().nullable(),
    usage_limit_per_user: z.number().int().positive().default(1),
    used_count: z.number().int().min(0).default(0),
    starts_at: IsoDateTimeSchema,
    ends_at: IsoDateTimeSchema,
    is_active: z.boolean(),
  })
  .superRefine((promo, ctx) => {
    if (promo.discount_type === "PERCENTAGE" && promo.discount_value > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Mức giảm theo phần trăm không được vượt quá 100%",
        path: ["discount_value"],
      });
    }
    if (new Date(promo.ends_at).getTime() <= new Date(promo.starts_at).getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Thời điểm hết hạn phải lớn hơn thời điểm bắt đầu",
        path: ["ends_at"],
      });
    }
  });
export type Promotion = z.infer<typeof PromotionSchema>;

export const ApplyPromotionRequestSchema = z.object({
  code: PromotionCodeSchema,
  subtotal_vnd: VndAmountSchema,
});
export type ApplyPromotionRequest = z.infer<typeof ApplyPromotionRequestSchema>;

export const ApplyPromotionResultSchema = z.object({
  code: PromotionCodeSchema,
  applied: z.boolean(),
  discount_vnd: VndAmountSchema,
  final_subtotal_vnd: VndAmountSchema,
  reason: z.string().trim().max(200).optional(),
});
export type ApplyPromotionResult = z.infer<typeof ApplyPromotionResultSchema>;
