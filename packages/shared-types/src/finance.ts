import { z } from "zod";
import { UserRoleSchema } from "./auth.js";
import {
  IdempotencyKeySchema,
  IsoDateSchema,
  IsoDateTimeSchema,
  UuidSchema,
  VndAmountSchema,
} from "./common.js";
import { PaymentStatusSchema } from "./order.js";

/** Cổng thanh toán: SePay Sandbox (đồ án), SePay Live (vận hành thật), COD tại trạm. */
export const PAYMENT_PROVIDERS = [
  "SEPAY_SANDBOX",
  "SEPAY_LIVE",
  "COD_STATION",
] as const;
export const PaymentProviderSchema = z.enum(PAYMENT_PROVIDERS);
export type PaymentProvider = z.infer<typeof PaymentProviderSchema>;

/** Trạng thái kỳ đối soát theo từng đợt giao. */
export const SETTLEMENT_BATCH_STATUSES = [
  "OPEN",
  "READY_FOR_REVIEW",
  "APPROVED",
  "CLOSED",
] as const;
export const SettlementBatchStatusSchema = z.enum(SETTLEMENT_BATCH_STATUSES);
export type SettlementBatchStatus = z.infer<typeof SettlementBatchStatusSchema>;

/** Trạng thái chi trả cho quán (95%/5%) — khóa chống chi trả 2 lần. */
export const PAYOUT_STATUSES = ["UNPAID", "APPROVED", "PAID"] as const;
export const PayoutStatusSchema = z.enum(PAYOUT_STATUSES);
export type PayoutStatus = z.infer<typeof PayoutStatusSchema>;

export const PaymentSchema = z.object({
  id: UuidSchema,
  order_id: UuidSchema,
  provider: PaymentProviderSchema,
  /** Mã giao dịch phía ngân hàng/SePay (unique ở DB để chống xử lý webhook trùng). */
  external_tx_id: z.string().trim().min(4).max(128).nullable(),
  transfer_content: z.string().trim().min(3).max(120),
  amount: VndAmountSchema,
  status: PaymentStatusSchema,
  raw_verified_at: IsoDateTimeSchema.nullable(),
  created_at: IsoDateTimeSchema,
});
export type Payment = z.infer<typeof PaymentSchema>;

/** Payload chuẩn hóa khi nhận Webhook chuyển khoản VietQR/SePay ở Backend. */
export const SepayWebhookPayloadSchema = z.object({
  external_tx_id: z.string().trim().min(4).max(128),
  transfer_content: z.string().trim().min(3).max(200),
  transfer_amount: VndAmountSchema.refine((v) => v > 0, "Số tiền chuyển khoản phải > 0"),
  gateway_name: z.string().trim().min(2).max(60),
  transaction_date: IsoDateTimeSchema,
});
export type SepayWebhookPayload = z.infer<typeof SepayWebhookPayloadSchema>;

export const SettlementBatchSchema = z.object({
  id: UuidSchema,
  batch_code: z
    .string()
    .trim()
    .regex(/^STL-\d{8}-[A-Z0-9]{2,12}$/, "Mã kỳ đối soát phải theo dạng STL-YYYYMMDD-CODE"),
  slot_id: UuidSchema,
  service_date: IsoDateSchema,
  status: SettlementBatchStatusSchema,
  created_at: IsoDateTimeSchema,
});
export type SettlementBatch = z.infer<typeof SettlementBatchSchema>;

export const VendorSettlementSchema = z
  .object({
    id: UuidSchema,
    batch_id: UuidSchema,
    vendor_id: UuidSchema,
    gross_completed_amount: VndAmountSchema,
    commission_deducted: VndAmountSchema,
    pending_dispute_amount: VndAmountSchema,
    net_payable_amount: VndAmountSchema,
    payout_status: PayoutStatusSchema,
    payout_idempotency_key: IdempotencyKeySchema.nullable(),
    payout_tx_ref: z.string().trim().min(4).max(128).nullable(),
    approved_by: UuidSchema.nullable(),
    paid_at: IsoDateTimeSchema.nullable(),
  })
  .refine(
    (s) =>
      s.net_payable_amount <=
      s.gross_completed_amount - s.commission_deducted,
    {
      message: "Số tiền thực chi cho quán không được vượt quá (Tổng thu - Hoa hồng)",
      path: ["net_payable_amount"],
    }
  );
export type VendorSettlement = z.infer<typeof VendorSettlementSchema>;

/** Nhật ký kiểm toán các thao tác nhạy cảm (Hybrid override, duyệt đối soát, đổi cấu hình). */
export const AuditLogSchema = z.object({
  id: UuidSchema,
  actor_id: UuidSchema,
  actor_role: UserRoleSchema,
  action: z.string().trim().min(2).max(80),
  target_table: z.string().trim().min(2).max(64),
  target_id: z.string().trim().min(1).max(64),
  payload_json: z.record(z.string(), z.unknown()),
  created_at: IsoDateTimeSchema,
});
export type AuditLog = z.infer<typeof AuditLogSchema>;
