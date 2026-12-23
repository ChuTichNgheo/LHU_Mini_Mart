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

/** Kinh độ WGS84 (`map_x` = lng): [-180, 180]. */
export const LongitudeSchema = z.number().finite().min(-180).max(180);
/** Vĩ độ WGS84 (`map_y` = lat): [-90, 90]. */
export const LatitudeSchema = z.number().finite().min(-90).max(90);

export const LngLatTupleSchema = z.tuple([LongitudeSchema, LatitudeSchema]);
export type LngLatTuple = z.infer<typeof LngLatTupleSchema>;

/** Payload gắn/gỡ ghim vị trí WGS84 cho Cơ sở, Trạm nhận hàng hoặc Quán/Shop. */
export const MapPinUpdateSchema = z
  .object({
    map_x: LongitudeSchema.nullable(),
    map_y: LatitudeSchema.nullable(),
    is_pinned: z.boolean().default(true),
  })
  .refine((v) => (v.map_x === null) === (v.map_y === null), {
    message: "Cần truyền đủ cả kinh độ (map_x) và vĩ độ (map_y) hoặc để cả hai trống",
  })
  .refine((v) => !v.is_pinned || (v.map_x !== null && v.map_y !== null), {
    message: "Cần cung cấp đủ kinh độ (map_x) và vĩ độ (map_y) khi gắn ghim lên bản đồ",
  });
export type MapPinUpdate = z.infer<typeof MapPinUpdateSchema>;

/** Cấu hình tâm, mức zoom & khung/đa giác bản đồ LHU lưu trong site_settings['map_bounds']. */
export const MapBoundsConfigSchema = z.object({
  center_lng: LongitudeSchema,
  center_lat: LatitudeSchema,
  zoom: z.number().finite().min(1).max(22),
  min_zoom: z.number().finite().min(1).max(22).nullable().optional(),
  max_zoom: z.number().finite().min(1).max(22).nullable().optional(),
  bounds: z.tuple([LngLatTupleSchema, LngLatTupleSchema]).nullable().optional(),
  polygon: z.array(LngLatTupleSchema).default([]),
});
export type MapBoundsConfig = z.infer<typeof MapBoundsConfigSchema>;

/** Nhóm cơ sở lưu nhanh do Admin tự đặt tên (VD: "Cụm chính", "Tối KTX"). */
export const CampusPresetSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(80),
  campus_ids: z.array(UuidSchema).min(1),
  description: z.string().trim().max(200).nullable().optional(),
});
export type CampusPreset = z.infer<typeof CampusPresetSchema>;

export const CampusBulkStatusUpdateSchema = z.object({
  campus_ids: z.array(UuidSchema).min(1).max(50),
  status: CampusStatusSchema,
});
export type CampusBulkStatusUpdate = z.infer<typeof CampusBulkStatusUpdateSchema>;

export const SeedCampusesResultSchema = z.object({
  campuses_created: z.number().int().min(0),
  total_campuses: z.number().int().min(0),
});
export type SeedCampusesResult = z.infer<typeof SeedCampusesResultSchema>;

export const SeedAllocationResultSchema = z.object({
  stations_created: z.number().int().min(0),
  slots_created: z.number().int().min(0),
  total_stations: z.number().int().min(0),
  total_slots: z.number().int().min(0),
});
export type SeedAllocationResult = z.infer<typeof SeedAllocationResultSchema>;

export const CampusSchema = z.object({
  id: UuidSchema,
  short_code: CampusShortCodeSchema,
  name: z.string().trim().min(2).max(120),
  status: CampusStatusSchema,
  /** Kinh độ WGS84 (lng), NULL nếu Admin chưa gắn ghim. */
  map_x: LongitudeSchema.nullable(),
  /** Vĩ độ WGS84 (lat), NULL nếu Admin chưa gắn ghim. */
  map_y: LatitudeSchema.nullable(),
  /** Chỉ những điểm Admin tự gắn ghim mới hiển thị trên bản đồ điều phối. */
  is_pinned: z.boolean(),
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
  campus_id: UuidSchema,
  name: z.string().trim().min(2).max(120),
  compartments: z.array(CompartmentCodeSchema).min(1).max(6),
  status: StationStatusSchema,
  map_x: LongitudeSchema.nullable(),
  map_y: LatitudeSchema.nullable(),
  is_pinned: z.boolean(),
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
  campus_ids: z.array(UuidSchema).default([]),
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

/** Bản chụp khóa cấu hình Shipper ↔ Cơ sở ↔ Trạm cho một đợt giao cụ thể. */
export const AllocationSnapshotSchema = z.object({
  id: UuidSchema,
  slot_id: UuidSchema,
  service_date: IsoDateSchema,
  campus_routes_json: z.record(z.string(), z.unknown()),
  station_config_json: z.record(z.string(), z.unknown()),
  shipper_assignment_json: z.record(z.string(), z.unknown()),
  fee_rules_json: DeliveryFeeRulesSchema,
  locked_at: IsoDateTimeSchema,
});
export type AllocationSnapshot = z.infer<typeof AllocationSnapshotSchema>;
