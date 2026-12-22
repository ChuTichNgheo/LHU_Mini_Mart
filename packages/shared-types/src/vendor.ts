import { z } from "zod";
import { LatitudeSchema, LongitudeSchema } from "./campus.js";
import {
  CommissionRateSchema,
  IsoDateTimeSchema,
  SafeHttpUrlSchema,
  UuidSchema,
  VndAmountSchema,
} from "./common.js";

/** Phân loại nhà bán: Quán đối tác, Kho bán lẻ LHU & Shop Sinh viên LHU. */
export const VENDOR_TYPES = ["PARTNER", "LHU_INTERNAL", "STUDENT_SHOP"] as const;
export const VendorTypeSchema = z.enum(VENDOR_TYPES);
export type VendorType = z.infer<typeof VendorTypeSchema>;

export const APPROVAL_STATUSES = ["PENDING_REVIEW", "APPROVED", "REJECTED"] as const;
export const ApprovalStatusSchema = z.enum(APPROVAL_STATUSES);
export type ApprovalStatus = z.infer<typeof ApprovalStatusSchema>;

export const FULFILLMENT_MODES = ["STATION_BATCH", "CAMPUS_MEETUP"] as const;
export const FulfillmentModeSchema = z.enum(FULFILLMENT_MODES);
export type FulfillmentMode = z.infer<typeof FulfillmentModeSchema>;

/** Cơ chế xác nhận đơn Hybrid (Quán tự bấm hoặc Admin hỗ trợ tiếp quản khi quá hạn). */
export const VENDOR_CONFIRMATION_MODES = [
  "SELF_MANAGED",
  "LHU_ASSISTED",
] as const;
export const VendorConfirmationModeSchema = z.enum(VENDOR_CONFIRMATION_MODES);
export type VendorConfirmationMode = z.infer<
  typeof VendorConfirmationModeSchema
>;

/** Lớp trạng thái 2 — Trạng thái riêng của quán (tách biệt với trạng thái cơ sở). */
export const VENDOR_STATUSES = [
  "OPEN",
  "PAUSED",
  "OVERLOADED",
  "CLOSED_BY_SLOT",
] as const;
export const VendorStatusSchema = z.enum(VENDOR_STATUSES);
export type VendorStatus = z.infer<typeof VendorStatusSchema>;

/** Trạng thái hồ sơ tuân thủ pháp lý (eKYC / ATTP theo NĐ 248/2026). */
export const COMPLIANCE_STATUSES = [
  "PENDING",
  "VERIFIED",
  "EXPIRED",
  "REJECTED",
] as const;
export const ComplianceStatusSchema = z.enum(COMPLIANCE_STATUSES);
export type ComplianceStatus = z.infer<typeof ComplianceStatusSchema>;

export const VendorSchema = z.object({
  id: UuidSchema,
  owner_user_id: UuidSchema,
  name: z.string().trim().min(2).max(120),
  short_name: z.string().trim().min(2).max(32),
  slug: z.string().trim().min(2).max(140).nullable().optional(),
  cover_image_url: z.string().max(500).nullable().optional(),
  story: z.string().max(600).nullable().optional(),
  vendor_type: VendorTypeSchema,
  campus_ids: z.array(UuidSchema).default([]),
  confirmation_mode: VendorConfirmationModeSchema,
  vendor_status: VendorStatusSchema,
  total_portions_per_slot: z.number().int().min(0).max(5000),
  current_commission_rate: CommissionRateSchema,
  map_x: LongitudeSchema.nullable(),
  map_y: LatitudeSchema.nullable(),
  is_pinned: z.boolean(),
  student_faculty: z.string().max(100).nullable().optional(),
  approval_status: ApprovalStatusSchema.optional(),
  approval_note: z.string().max(300).nullable().optional(),
  supported_fulfillment: z.array(FulfillmentModeSchema).optional(),
});
export type Vendor = z.infer<typeof VendorSchema>;

export interface VendorPublicDetail {
  vendor: Vendor;
  food_safety_status: ComplianceStatus;
  is_verified_partner: boolean;
  products: Record<string, unknown>[];
}

export const VendorComplianceSchema = z.object({
  vendor_id: UuidSchema,
  ekyc_status: ComplianceStatusSchema,
  legal_entity_info: z.string().trim().max(300).nullable(),
  food_safety_status: ComplianceStatusSchema,
  contract_signed_at: IsoDateTimeSchema.nullable(),
  payout_bank_code: z.string().trim().min(2).max(32).nullable(),
  /** Số tài khoản nhận tiền chỉ hiển thị dạng che bớt ở client (VD: ****1234). */
  payout_bank_account_masked: z.string().trim().max(32).nullable(),
  is_eligible: z.boolean(),
});
export type VendorCompliance = z.infer<typeof VendorComplianceSchema>;

export const VendorCommissionHistorySchema = z.object({
  id: UuidSchema,
  vendor_id: UuidSchema,
  rate: CommissionRateSchema,
  effective_from: IsoDateTimeSchema,
  effective_to: IsoDateTimeSchema.nullable(),
});
export type VendorCommissionHistory = z.infer<
  typeof VendorCommissionHistorySchema
>;

/** Trí nhớ tên món & giá cũ riêng từng quán (phục vụ AI chụp ảnh menu, không dùng chung liên quán). */
export const VendorDishMemorySchema = z.object({
  id: UuidSchema,
  vendor_id: UuidSchema,
  dish_name_normalized: z.string().trim().min(1).max(120),
  display_name: z.string().trim().min(1).max(120),
  last_confirmed_price: VndAmountSchema,
  sample_image_url: SafeHttpUrlSchema.nullable(),
  updated_at: IsoDateTimeSchema,
});
export type VendorDishMemory = z.infer<typeof VendorDishMemorySchema>;

/** Mức độ tin cậy nhận diện AI cho Guardrail 4 lớp. */
export const AI_CONFIDENCE_LEVELS = ["HIGH", "MEDIUM", "LOW"] as const;
export const AiConfidenceLevelSchema = z.enum(AI_CONFIDENCE_LEVELS);
export type AiConfidenceLevel = z.infer<typeof AiConfidenceLevelSchema>;

/**
 * Guardrail 4 lớp cho tính năng AI Chụp ảnh Menu Quán:
 * Bắt buộc mọi bản ghi do AI sinh ra chỉ có trạng thái `DRAFT`,
 * tuyệt đối không tự động chuyển sang trạng thái mở bán.
 */
export const AiMenuDraftItemSchema = z
  .object({
    draft_id: UuidSchema,
    vendor_id: UuidSchema,
    status: z.literal("DRAFT"),
    detected_name: z.string().trim().min(1).max(120),
    matched_memory_id: UuidSchema.nullable(),
    confidence: AiConfidenceLevelSchema,
    /** Món quen (HIGH): điền sẵn giá cũ; món mới/phân vân (LOW): null để buộc chủ quán chọn. */
    suggested_price_vnd: VndAmountSchema.nullable(),
    quick_price_options_vnd: z
      .array(VndAmountSchema)
      .min(1)
      .max(6)
      .default([20000, 25000, 30000, 35000]),
    suggested_max_portions: z.number().int().min(1).max(500).default(20),
    cropped_image_url: SafeHttpUrlSchema,
    /** Tọa độ chuẩn hóa [ymin, xmin, ymax, xmax] trong khoảng 0..1000 từ Gemini Vision. */
    bounding_box: z
      .tuple([
        z.number().min(0).max(1000),
        z.number().min(0).max(1000),
        z.number().min(0).max(1000),
        z.number().min(0).max(1000),
      ])
      .nullable(),
  })
  .strict();
export type AiMenuDraftItem = z.infer<typeof AiMenuDraftItemSchema>;

/** Hồ sơ tài khoản đăng nhập chủ quán do Admin cấp & kiểm soát. */
export const VendorOwnerAccountSchema = z.object({
  user_id: UuidSchema,
  email: z.string().trim().email().max(254),
  full_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(15).nullable(),
  is_active: z.boolean(),
  locked_until: IsoDateTimeSchema.nullable(),
  created_at: IsoDateTimeSchema,
});
export type VendorOwnerAccount = z.infer<typeof VendorOwnerAccountSchema>;

export interface AdminVendorAccount {
  vendor: Vendor;
  account: VendorOwnerAccount;
  compliance: VendorCompliance | null;
}

export interface VendorAccountProvisionRequest {
  owner_full_name: string;
  owner_email: string;
  owner_phone?: string | null;
  initial_password?: string | null;
  name: string;
  short_name: string;
  vendor_type?: VendorType;
  campus_ids?: string[];
  confirmation_mode?: VendorConfirmationMode;
  total_portions_per_slot?: number;
  current_commission_rate?: number;
  map_x?: number | null;
  map_y?: number | null;
  is_pinned?: boolean;
}

export interface VendorAccountProvisionResponse {
  vendor: Vendor;
  account: VendorOwnerAccount;
  issued_password: string;
}

export interface VendorPasswordResetResponse {
  vendor_id: string;
  owner_email: string;
  issued_password: string;
  unlocked_account: boolean;
}
