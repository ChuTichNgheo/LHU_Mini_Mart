import {
  CampusShortCodeSchema,
  TimeHHmmSchema,
  type Campus,
  type CampusShortCode,
  type PickupLocation,
  type TimeHHmm,
  type Vendor,
} from "@lhu-mini-mart/shared-types";

export type EligibilityReasonCode =
  | "OK"
  | "INVALID_CAMPUS_CODE"
  | "CAMPUS_LOCKED"
  | "CAMPUS_COMING_SOON"
  | "VENDOR_PAUSED"
  | "VENDOR_OVERLOADED"
  | "VENDOR_CLOSED_BY_SLOT"
  | "VENDOR_CAMPUS_MISMATCH"
  | "LOCATION_CAMPUS_MISMATCH"
  | "LOCATION_LAB_FORBIDDEN"
  | "LOCATION_DELIVERY_DISABLED"
  | "LOCATION_TIME_BLOCKED"
  | "INVALID_TIME_FORMAT";

export interface EligibilityResult {
  readonly eligible: boolean;
  readonly reasonCode: EligibilityReasonCode;
  readonly message: string;
}

/** Kiểm tra nhanh mã địa điểm có thuộc 9 điểm chuẩn LHU (1-6, D, K, T) hay không. */
export function isValidLhuCampusCode(code: string): code is CampusShortCode {
  return CampusShortCodeSchema.safeParse(code).success;
}

/**
 * Kiểm tra tính hợp lệ của phòng dự phòng (`pickup_locations`):
 * - Khớp cơ sở đang chọn
 * - Phòng LAB mặc định bị chặn giao hàng
 * - Phải bật `delivery_enabled`
 * - Không rơi vào khung giờ đang bị khóa (VD: giờ thi)
 */
export function validateFallbackLocation(
  location: Pick<
    PickupLocation,
    "campus_id" | "location_type" | "delivery_enabled" | "blocked_time_windows" | "room_code"
  >,
  campusId: string,
  currentTimeHHmm?: TimeHHmm
): EligibilityResult {
  if (location.campus_id !== campusId) {
    return {
      eligible: false,
      reasonCode: "LOCATION_CAMPUS_MISMATCH",
      message: `Phòng ${location.room_code} không thuộc cơ sở đã chọn.`,
    };
  }

  if (location.location_type === "LAB") {
    return {
      eligible: false,
      reasonCode: "LOCATION_LAB_FORBIDDEN",
      message: `Phòng Lab (${location.room_code}) mặc định khóa giao nhận để bảo đảm an toàn thiết bị.`,
    };
  }

  if (!location.delivery_enabled) {
    return {
      eligible: false,
      reasonCode: "LOCATION_DELIVERY_DISABLED",
      message: `Phòng ${location.room_code} hiện đang tắt nhận hàng dự phòng.`,
    };
  }

  if (currentTimeHHmm !== undefined) {
    if (!TimeHHmmSchema.safeParse(currentTimeHHmm).success) {
      return {
        eligible: false,
        reasonCode: "INVALID_TIME_FORMAT",
        message: "Định dạng giờ kiểm tra phải theo chuẩn HH:mm.",
      };
    }

    for (const window of location.blocked_time_windows) {
      if (currentTimeHHmm >= window.start && currentTimeHHmm < window.end) {
        const reasonSuffix = window.reason ? ` (${window.reason})` : "";
        return {
          eligible: false,
          reasonCode: "LOCATION_TIME_BLOCKED",
          message: `Phòng ${location.room_code} bị khóa giao trong khung ${window.start}–${window.end}${reasonSuffix}.`,
        };
      }
    }
  }

  return {
    eligible: true,
    reasonCode: "OK",
    message: "Phòng dự phòng hợp lệ.",
  };
}

export interface ValidateOrderEligibilityInput {
  readonly campus: Pick<Campus, "id" | "short_code" | "name" | "status">;
  readonly vendor: Pick<Vendor, "id" | "name" | "vendor_type" | "campus_ids" | "vendor_status">;
  readonly fallbackLocation?: Pick<
    PickupLocation,
    "campus_id" | "location_type" | "delivery_enabled" | "blocked_time_windows" | "room_code"
  >;
  readonly currentTimeHHmm?: TimeHHmm;
  /** Kho nội bộ LHU (`LHU_INTERNAL`) mặc định được phép phục vụ tất cả cơ sở đang ACTIVE. */
  readonly allowAllCampusesForInternal?: boolean;
}

/**
 * Kiểm tra điều kiện đặt hàng theo mô hình Campus-First & Tách 2 Lớp Trạng thái:
 * - Lớp 1: Trạng thái Cơ sở (`campus.status`: ACTIVE / LOCKED / COMING_SOON)
 * - Lớp 2: Trạng thái Quán (`vendor.vendor_status`: OPEN / PAUSED / OVERLOADED / CLOSED_BY_SLOT)
 * - Khớp danh sách cơ sở phục vụ (`vendor.campus_ids`) và kiểm tra phòng dự phòng nếu khách chọn.
 */
export function validateOrderEligibility(
  input: ValidateOrderEligibilityInput
): EligibilityResult {
  const {
    campus,
    vendor,
    fallbackLocation,
    currentTimeHHmm,
    allowAllCampusesForInternal = true,
  } = input;

  if (!isValidLhuCampusCode(campus.short_code)) {
    return {
      eligible: false,
      reasonCode: "INVALID_CAMPUS_CODE",
      message: `Mã cơ sở "${String(campus.short_code)}" không thuộc 9 điểm hợp lệ của LHU (1–6, D, K, T).`,
    };
  }

  // Lớp 1: Trạng thái Cơ sở
  if (campus.status === "LOCKED") {
    return {
      eligible: false,
      reasonCode: "CAMPUS_LOCKED",
      message: `${campus.name} hiện đang tạm khóa đặt hàng.`,
    };
  }
  if (campus.status === "COMING_SOON") {
    return {
      eligible: false,
      reasonCode: "CAMPUS_COMING_SOON",
      message: `${campus.name} sắp mở phục vụ trong đợt tới.`,
    };
  }

  // Lớp 2: Trạng thái Quán đối tác / Kho / Shop SV
  if (vendor.vendor_status === "PAUSED") {
    return {
      eligible: false,
      reasonCode: "VENDOR_PAUSED",
      message: `${vendor.name} đang tạm nghỉ nhận đơn.`,
    };
  }
  if (vendor.vendor_status === "OVERLOADED") {
    return {
      eligible: false,
      reasonCode: "VENDOR_OVERLOADED",
      message: `${vendor.name} hiện đang quá tải trong đợt này.`,
    };
  }
  if (vendor.vendor_status === "CLOSED_BY_SLOT") {
    return {
      eligible: false,
      reasonCode: "VENDOR_CLOSED_BY_SLOT",
      message: `${vendor.name} đã đóng nhận đơn cho khung giờ này.`,
    };
  }

  // Kiểm tra danh sách cơ sở phục vụ (Campus-First)
  const isInternalAllCampusesAllowed =
    allowAllCampusesForInternal && vendor.vendor_type === "LHU_INTERNAL";
  if (!isInternalAllCampusesAllowed && !vendor.campus_ids.includes(campus.id)) {
    return {
      eligible: false,
      reasonCode: "VENDOR_CAMPUS_MISMATCH",
      message: `${vendor.name} hiện chưa phục vụ tại ${campus.name}.`,
    };
  }

  // Kiểm tra phòng dự phòng nếu khách có chọn
  if (fallbackLocation !== undefined) {
    return validateFallbackLocation(fallbackLocation, campus.id, currentTimeHHmm);
  }

  return {
    eligible: true,
    reasonCode: "OK",
    message: "Cơ sở và quán đều đủ điều kiện nhận đơn.",
  };
}
