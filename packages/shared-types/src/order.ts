import { z } from "zod";
import {
  CampusShortCodeSchema,
  CompartmentCodeSchema,
  LatitudeSchema,
  LongitudeSchema,
} from "./campus.js";
import {
  CommissionRateSchema,
  IdempotencyKeySchema,
  IsoDateTimeSchema,
  SafeHttpUrlSchema,
  UuidSchema,
  VndAmountSchema,
} from "./common.js";
import { PromotionCodeSchema } from "./promotion.js";
import { VendorConfirmationModeSchema } from "./vendor.js";

/** 3 cấp độ giao hàng: BATCH (trạm A-F), EXPRESS (giao liền) & CAMPUS_MEETUP (SV tự giao 0đ). */
export const DELIVERY_MODES = ["BATCH", "EXPRESS", "CAMPUS_MEETUP"] as const;
export const DeliveryModeSchema = z.enum(DELIVERY_MODES);
export type DeliveryMode = z.infer<typeof DeliveryModeSchema>;

/** >= 2 phương thức thanh toán ở chế độ thử nghiệm: VietQR/SePay Sandbox + COD tại trạm. */
export const PAYMENT_METHODS = ["VIETQR_SEPAY", "COD"] as const;
export const PaymentMethodSchema = z.enum(PAYMENT_METHODS);
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;

/** Trạng thái thanh toán của đơn tổng. */
export const PAYMENT_STATUSES = [
  "PENDING",
  "PAID",
  "EXPIRED",
  "REFUNDED",
] as const;
export const PaymentStatusSchema = z.enum(PAYMENT_STATUSES);
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;

/** Trạng thái tổng thể của đơn khách hàng. */
export const ORDER_STATUSES = [
  "PENDING_PAYMENT",
  "CONFIRMED",
  "PREPARING",
  "COLLECTING",
  "AT_STATION",
  "COMPLETED",
  "FALLBACK_DROPPED",
  "CANCELLED",
] as const;
export const OrderStatusSchema = z.enum(ORDER_STATUSES);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

/** Trạng thái chuẩn bị riêng của từng quán (vendor_order). */
export const VENDOR_PREP_STATUSES = [
  "PENDING",
  "ACCEPTED",
  "READY",
  "SHORTAGE",
  "CANCELLED",
] as const;
export const VendorPrepStatusSchema = z.enum(VENDOR_PREP_STATUSES);
export type VendorPrepStatus = z.infer<typeof VendorPrepStatusSchema>;

/** Lựa chọn bồi hoàn khi thiếu món sau xác nhận (khách tự chọn, không ép đổi món). */
export const COMPENSATION_CHOICES = [
  "REFUND",
  "VOUCHER",
  "REPLACE",
  "NONE",
] as const;
export const CompensationChoiceSchema = z.enum(COMPENSATION_CHOICES);
export type CompensationChoice = z.infer<typeof CompensationChoiceSchema>;

/** Đơn vị nhận tiền của vendor_order (nền tảng thu hộ hay quán thu trực tiếp). */
export const PAYMENT_RECIPIENT_TYPES = ["PLATFORM", "VENDOR"] as const;
export const PaymentRecipientTypeSchema = z.enum(PAYMENT_RECIPIENT_TYPES);
export type PaymentRecipientType = z.infer<typeof PaymentRecipientTypeSchema>;

/** Trạng thái thẻ nhận hàng tại trạm sân trường. */
export const PICKUP_TICKET_STATUSES = [
  "WAITING_AT_STATION",
  "REMINDED",
  "RECEIVED",
  "DROPPED_OFF_FALLBACK",
  "UNDELIVERABLE",
] as const;
export const PickupTicketStatusSchema = z.enum(PICKUP_TICKET_STATUSES);
export type PickupTicketStatus = z.infer<typeof PickupTicketStatusSchema>;

/** 3 bước nghiệp vụ của Shipper trong 1 đợt giao. */
export const DELIVERY_TASK_TYPES = [
  "COLLECT",
  "STATION_HANDOVER",
  "FALLBACK_DROP",
] as const;
export const DeliveryTaskTypeSchema = z.enum(DELIVERY_TASK_TYPES);
export type DeliveryTaskType = z.infer<typeof DeliveryTaskTypeSchema>;

/** Mã đơn ngắn 3 chữ số trong đợt (VD: "042" hiển thị là #042 trên tem giấy). */
export const OrderShortCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{3}$/, "Mã đơn ngắn phải gồm đúng 3 chữ số (VD: 042)");
export type OrderShortCode = z.infer<typeof OrderShortCodeSchema>;

/** Mã nhận hàng 4 ký tự tại trạm: Ngăn A-F + 3 chữ số (VD: "B482"). */
export const PickupCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-F]\d{3}$/, "Mã nhận hàng phải theo định dạng <Ngăn A-F><3 chữ số> (VD: B482)");
export type PickupCode = z.infer<typeof PickupCodeSchema>;

/** Mã xác minh phụ 4 chữ số dùng đối chiếu khi giao hàng tại trạm. */
export const VerifyPinSchema = z
  .string()
  .trim()
  .regex(/^\d{4}$/, "Mã xác minh phụ phải gồm đúng 4 chữ số");
export type VerifyPin = z.infer<typeof VerifyPinSchema>;

/**
 * KHUNG TEM GIẤY VIẾT TAY 4 Ô — PRIVACY-BY-DESIGN (Luật 91/2025/QH15):
 * Dùng `.strict()` để khóa cứng cấu trúc, tuyệt đối từ chối mọi trường PII
 * như `member_code` (MSSV), `full_name` hay `phone`.
 */
export const PaperLabelSchema = z
  .object({
    campus_short_code: CampusShortCodeSchema,
    room_code: z
      .string()
      .trim()
      .min(1)
      .max(20)
      .regex(/^[A-Za-z0-9._-]+$/, "Mã phòng không hợp lệ"),
    order_short_code: OrderShortCodeSchema,
    package_index: z.number().int().min(1).max(20),
    package_total: z.number().int().min(1).max(20),
  })
  .strict()
  .refine((label) => label.package_index <= label.package_total, {
    message: "Số thứ tự kiện không được lớn hơn tổng số kiện",
    path: ["package_index"],
  });
export type PaperLabel = z.infer<typeof PaperLabelSchema>;

export const OrderItemSchema = z
  .object({
    id: UuidSchema,
    vendor_order_id: UuidSchema,
    product_id: UuidSchema,
    product_name: z.string().trim().min(1).max(140),
    qty: z.number().int().min(1).max(50),
    unit_price: VndAmountSchema,
    capacity_units_total: z.number().int().min(1).max(200),
    customer_note: z.string().trim().max(200).nullable(),
    missing_qty: z.number().int().min(0).max(50).default(0),
    compensation_choice: CompensationChoiceSchema.default("NONE"),
  })
  .refine((item) => item.missing_qty <= item.qty, {
    message: "Số lượng thiếu không được vượt quá số lượng đặt",
    path: ["missing_qty"],
  });
export type OrderItem = z.infer<typeof OrderItemSchema>;

export const VendorOrderSchema = z.object({
  id: UuidSchema,
  order_id: UuidSchema,
  vendor_id: UuidSchema,
  short_code: OrderShortCodeSchema,
  package_count: z.number().int().min(1).max(20),
  subtotal: VndAmountSchema,
  /** Snapshot tỷ lệ hoa hồng tại thời điểm đặt đơn (VD: 0.05 = 5%, kho LHU = 0). */
  commission_rate_snapshot: CommissionRateSchema,
  commission_amount: VndAmountSchema,
  net_vendor_amount: VndAmountSchema,
  payment_recipient_type: PaymentRecipientTypeSchema,
  confirm_mode: VendorConfirmationModeSchema.nullable(),
  confirmed_by: UuidSchema.nullable(),
  confirmed_at: IsoDateTimeSchema.nullable(),
  prep_status: VendorPrepStatusSchema,
  fulfillment_mode: z.enum(["STATION_BATCH", "CAMPUS_MEETUP"]).optional(),
  seller_handed_over_at: IsoDateTimeSchema.nullable().optional(),
  buyer_confirmed_at: IsoDateTimeSchema.nullable().optional(),
  paper_labels: z.array(PaperLabelSchema).min(1),
  items: z.array(OrderItemSchema).min(1),
});
export type VendorOrder = z.infer<typeof VendorOrderSchema>;

export const VendorOrderFeedItemSchema = VendorOrderSchema.extend({
  created_at: IsoDateTimeSchema,
  slot_id: UuidSchema,
  slot_label: z.string().nullable().optional(),
  collect_start_at: z.string().nullable().optional(),
  order_status: OrderStatusSchema,
  payment_status: PaymentStatusSchema,
  vendor_short_name: z.string(),
});
export type VendorOrderFeedItem = z.infer<typeof VendorOrderFeedItemSchema>;

export const OrderSchema = z.object({
  id: UuidSchema,
  short_code: OrderShortCodeSchema,
  customer_id: UuidSchema,
  delivery_mode: DeliveryModeSchema,
  campus_id: UuidSchema,
  station_id: UuidSchema.nullable(),
  fallback_location_id: UuidSchema.nullable(),
  allow_fallback_drop: z.boolean(),
  slot_id: UuidSchema,
  items_subtotal: VndAmountSchema,
  discount_amount: VndAmountSchema.default(0),
  promotion_code: PromotionCodeSchema.nullable(),
  shipping_fee: VndAmountSchema,
  total_amount: VndAmountSchema,
  payment_method: PaymentMethodSchema,
  payment_status: PaymentStatusSchema,
  order_status: OrderStatusSchema,
  payment_id: UuidSchema.nullable().optional(),
  transfer_content: z.string().nullable().optional(),
  payment_expires_at: IsoDateTimeSchema.nullable().optional(),
  customer_phone_snapshot: z.string().nullable().optional(),
  vendor_orders: z.array(VendorOrderSchema).min(1),
  created_at: IsoDateTimeSchema,
});
export type Order = z.infer<typeof OrderSchema>;

export const PickupTicketSchema = z
  .object({
    id: UuidSchema,
    order_id: UuidSchema,
    station_id: UuidSchema,
    slot_id: UuidSchema,
    compartment: CompartmentCodeSchema,
    pickup_code: PickupCodeSchema,
    verify_pin: VerifyPinSchema,
    status: PickupTicketStatusSchema,
    /** Ảnh chụp điểm đặt phòng dự phòng (không chụp mặt người/MSSV). */
    fallback_photo_url: SafeHttpUrlSchema.nullable(),
    handed_over_at: IsoDateTimeSchema.nullable(),
  })
  .refine((ticket) => ticket.pickup_code.startsWith(ticket.compartment), {
    message: "Ký tự đầu của mã nhận hàng phải khớp với mã ngăn trạm (A-F)",
    path: ["pickup_code"],
  });
export type PickupTicket = z.infer<typeof PickupTicketSchema>;

export const DeliveryTaskSchema = z.object({
  id: UuidSchema,
  slot_id: UuidSchema,
  shipper_id: UuidSchema,
  task_type: DeliveryTaskTypeSchema,
  vendor_order_id: UuidSchema,
  verified_label_ok: z.boolean(),
  completed_at: IsoDateTimeSchema.nullable(),
});
export type DeliveryTask = z.infer<typeof DeliveryTaskSchema>;

/** 4 mốc trạng thái thực địa của Shipper (Checkpoint Tracking qua SSE, không GPS nền). */
export const SHIPPER_CHECKPOINT_TYPES = [
  "COLLECTING_AT_VENDOR",
  "COLLECTED_VENDOR",
  "HEADING_TO_STATION",
  "AT_STATION",
] as const;
export const ShipperCheckpointTypeSchema = z.enum(SHIPPER_CHECKPOINT_TYPES);
export type ShipperCheckpointType = z.infer<typeof ShipperCheckpointTypeSchema>;

export const ShipperCheckpointSchema = z.object({
  shipper_id: UuidSchema,
  checkpoint_type: ShipperCheckpointTypeSchema,
  target_id: UuidSchema,
  target_kind: z.enum(["VENDOR", "STATION"]),
  target_name: z.string().trim().min(1).max(160),
  label: z.string().trim().min(1).max(200),
  lat: LatitudeSchema.nullable(),
  lng: LongitudeSchema.nullable(),
  basket_used_units: z.number().int().min(0),
  basket_capacity_units: z.number().int().min(1),
  updated_at: IsoDateTimeSchema,
});
export type ShipperCheckpoint = z.infer<typeof ShipperCheckpointSchema>;

export const RecordShipperCheckpointRequestSchema = z.object({
  shipper_id: UuidSchema.nullable().optional(),
  checkpoint_type: ShipperCheckpointTypeSchema,
  target_id: UuidSchema,
  slot_id: UuidSchema.nullable().optional(),
  basket_used_units: z.number().int().min(0).max(500).nullable().optional(),
  note: z.string().trim().max(160).nullable().optional(),
});
export type RecordShipperCheckpointRequest = z.infer<typeof RecordShipperCheckpointRequestSchema>;

/** DTO tạo đơn đa nguồn từ giỏ hàng Customer PWA (có idempotency_key chống double-submit). */
export const CreateOrderItemInputSchema = z.object({
  product_id: UuidSchema,
  qty: z.number().int().min(1).max(20),
  customer_note: z.string().trim().max(200).optional(),
});
export type CreateOrderItemInput = z.infer<typeof CreateOrderItemInputSchema>;

export const CreateOrderRequestSchema = z.object({
  idempotency_key: IdempotencyKeySchema,
  delivery_mode: DeliveryModeSchema,
  campus_id: UuidSchema,
  station_id: UuidSchema.nullable(),
  fallback_location_id: UuidSchema.nullable(),
  allow_fallback_drop: z.boolean().default(false),
  slot_id: UuidSchema,
  payment_method: PaymentMethodSchema,
  promotion_code: PromotionCodeSchema.optional(),
  items: z.array(CreateOrderItemInputSchema).min(1).max(30),
});
export type CreateOrderRequest = z.infer<typeof CreateOrderRequestSchema>;
