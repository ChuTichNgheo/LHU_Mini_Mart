import { z } from "zod";
import {
  IsoDateSchema,
  IsoDateTimeSchema,
  TimeHHmmSchema,
  UuidSchema,
  VndAmountSchema,
} from "./common.js";

/** 9 địa điểm chuẩn hóa của Đại học Lạc Hồng: Cơ sở 1-6, Dược (D), KTX (K), TT GDTC (T). */
export const CAMPUS_SHORT_CODES = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "D",
  "K",
  "T",
] as const;
export const CampusShortCodeSchema = z.enum(CAMPUS_SHORT_CODES);
export type CampusShortCode = z.infer<typeof CampusShortCodeSchema>;

/** Lớp trạng thái 1 — Trạng thái cơ sở (tách biệt hoàn toàn với trạng thái quán). */
export const CAMPUS_STATUSES = ["ACTIVE", "LOCKED", "COMING_SOON"] as const;
export const CampusStatusSchema = z.enum(CAMPUS_STATUSES);
export type CampusStatus = z.infer<typeof CampusStatusSchema>;

/** Loại phòng / điểm nhận dự phòng. Phòng LAB mặc định khóa giao hàng. */
export const PICKUP_LOCATION_TYPES = [
  "CLASSROOM",
  "LAB",
  "LIBRARY",
  "DORM",
] as const;
export const PickupLocationTypeSchema = z.enum(PICKUP_LOCATION_TYPES);
export type PickupLocationType = z.infer<typeof PickupLocationTypeSchema>;

/** Trạng thái hoạt động của trạm nhận hàng sân trường. */
export const STATION_STATUSES = ["OPEN", "PAUSED", "CLOSED"] as const;
export const StationStatusSchema = z.enum(STATION_STATUSES);
export type StationStatus = z.infer<typeof StationStatusSchema>;

/** 6 ngăn phân loại tại trạm nhận hàng sân trường (tạo tiền tố cho mã 4 ký tự VD: B482). */
export const COMPARTMENT_CODES = ["A", "B", "C", "D", "E", "F"] as const;
export const CompartmentCodeSchema = z.enum(COMPARTMENT_CODES);
export type CompartmentCode = z.infer<typeof CompartmentCodeSchema>;

/** Trạng thái hoạt động của Shipper. */
export const SHIPPER_STATUSES = ["AVAILABLE", "ON_DUTY", "OFFLINE"] as const;
export const ShipperStatusSchema = z.enum(SHIPPER_STATUSES);
export type ShipperStatus = z.infer<typeof ShipperStatusSchema>;

export const DeliveryZoneSchema = z.object({
  id: UuidSchema,
  code: z
    .string()
    .trim()
    .regex(/^ZONE_[A-Z0-9_]{1,20}$/, "Mã vùng phải theo dạng ZONE_A, ZONE_B..."),
  name: z.string().trim().min(2).max(100),
  is_active: z.boolean(),
});
export type DeliveryZone = z.infer<typeof DeliveryZoneSchema>;

export const CampusSchema = z.object({
  id: UuidSchema,
  short_code: CampusShortCodeSchema,
  name: z.string().trim().min(2).max(120),
  zone_id: UuidSchema.nullable(),
  status: CampusStatusSchema,
  /** Tọa độ kinh độ / vĩ độ thực tế cho MapLibre GL JS (Admin) hoặc tọa độ chuẩn hóa. */
  map_x: z.number().finite(),
  map_y: z.number().finite(),
});
export type Campus = z.infer<typeof CampusSchema>;

export const TimeWindowBlockSchema = z
  .object({
    start: TimeHHmmSchema,
    end: TimeHHmmSchema,
    reason: z.string().trim().min(1).max(120).optional(),
  })
  .refine((w) => w.end > w.start, {
    message: "Thời điểm kết thúc phải lớn hơn thời điểm bắt đầu",
    path: ["end"],
  });
export type TimeWindowBlock = z.infer<typeof TimeWindowBlockSchema>;

export const PickupLocationSchema = z.object({
  id: UuidSchema,
  campus_id: UuidSchema,
  building: z.string().trim().min(1).max(40),
  room_code: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[A-Za-z0-9._-]+$/, "Mã phòng không chứa ký tự đặc biệt"),
  location_type: PickupLocationTypeSchema,
  delivery_enabled: z.boolean(),
  drop_spot_note: z.string().trim().max(200).nullable(),
  blocked_time_windows: z.array(TimeWindowBlockSchema).default([]),
});
export type PickupLocation = z.infer<typeof PickupLocationSchema>;

export const PickupStationSchema = z.object({
  id: UuidSchema,
  zone_id: UuidSchema,
  campus_id: UuidSchema,
  name: z.string().trim().min(2).max(120),
  compartments: z.array(CompartmentCodeSchema).min(1).max(6),
  status: StationStatusSchema,
  map_x: z.number().finite(),
  map_y: z.number().finite(),
});
export type PickupStation = z.infer<typeof PickupStationSchema>;

export const DeliverySlotSchema = z.object({
  id: UuidSchema,
  code: z.string().trim().min(2).max(32),
  label: z.string().trim().min(2).max(60),
  order_cutoff_at: TimeHHmmSchema,
  collect_start_at: TimeHHmmSchema,
  pickup_start_at: TimeHHmmSchema,
  pickup_end_at: TimeHHmmSchema,
  reminder_at: TimeHHmmSchema,
  is_active: z.boolean(),
});
export type DeliverySlot = z.infer<typeof DeliverySlotSchema>;

export const ShipperSchema = z.object({
  id: UuidSchema,
  user_id: UuidSchema,
  zone_id: UuidSchema,
  basket_capacity_units: z.number().int().min(1).max(200),
  status: ShipperStatusSchema,
});
export type Shipper = z.infer<typeof ShipperSchema>;

/** Cấu hình biểu phí giao hàng động (lưu trong AllocationSnapshot theo từng đợt). */
export const DeliveryFeeRulesSchema = z.object({
  batch_base_fee_vnd: VndAmountSchema.default(3000),
  batch_same_vendor_extra_vnd: VndAmountSchema.default(2000),
  batch_different_vendor_extra_vnd: VndAmountSchema.default(3000),
  express_enabled: z.boolean().default(false),
  express_base_km: z.number().positive().default(2),
  express_base_fee_vnd: VndAmountSchema.default(12000),
  express_extra_per_km_vnd: VndAmountSchema.default(3000),
});
export type DeliveryFeeRules = z.infer<typeof DeliveryFeeRulesSchema>;

/** Bản chụp khóa cấu hình cho một đợt giao cụ thể (chống thay đổi hồi tố đơn đã chốt). */
export const AllocationSnapshotSchema = z.object({
  id: UuidSchema,
  slot_id: UuidSchema,
  service_date: IsoDateSchema,
  zone_config_json: z.record(z.string(), z.unknown()),
  station_config_json: z.record(z.string(), z.unknown()),
  shipper_assignment_json: z.record(z.string(), z.unknown()),
  fee_rules: DeliveryFeeRulesSchema,
  locked_at: IsoDateTimeSchema,
});
export type AllocationSnapshot = z.infer<typeof AllocationSnapshotSchema>;
