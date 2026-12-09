import {
  CompartmentCodeSchema,
  PaperLabelSchema,
  PickupCodeSchema,
  VerifyPinSchema,
  type CampusShortCode,
  type CompartmentCode,
  type OrderShortCode,
  type PaperLabel,
  type PickupCode,
  type VerifyPin,
} from "@lhu-mini-mart/shared-types";
import { DEFAULT_STATION_COMPARTMENTS } from "../constants.js";

/** Nguồn sinh số ngẫu nhiên an toàn (CSPRNG mặc định, cho phép inject hàm test khi cần). */
export type RandomIntGenerator = (maxExclusive: number) => number;

/**
 * Sinh số nguyên đều trong [0, maxExclusive) bằng Web Crypto CSPRNG
 * (rejection sampling chống modulo bias, hoạt động đồng nhất trên Node >= 20 và trình duyệt).
 */
export function secureRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > 0x1_0000_0000) {
    throw new RangeError("maxExclusive phải là số nguyên dương <= 2^32");
  }

  const webCrypto = (
    globalThis as unknown as {
      crypto?: { getRandomValues<T extends ArrayBufferView>(array: T): T };
    }
  ).crypto;
  if (!webCrypto) {
    throw new Error("Môi trường chạy không hỗ trợ Web Crypto API (crypto.getRandomValues).");
  }

  const limit = Math.floor(0x1_0000_0000 / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  while (true) {
    webCrypto.getRandomValues(buf);
    const value = buf[0] ?? 0;
    if (value < limit) {
      return value % maxExclusive;
    }
  }
}

/**
 * Chọn ngăn có ít đơn nhất trong trạm (A–F) để cân bằng tải cho Shipper đứng phát hàng.
 * Nếu nhiều ngăn bằng nhau, ưu tiên theo thứ tự danh sách `allowedCompartments`.
 */
export function selectBalancedCompartment(
  compartmentLoads: Partial<Record<CompartmentCode, number>>,
  allowedCompartments: readonly CompartmentCode[] = DEFAULT_STATION_COMPARTMENTS
): CompartmentCode {
  if (allowedCompartments.length === 0) {
    throw new Error("Trạm nhận hàng phải có tối thiểu 1 ngăn (A–F).");
  }

  let bestCompartment: CompartmentCode = CompartmentCodeSchema.parse(allowedCompartments[0]);
  let minLoad = Number.POSITIVE_INFINITY;

  for (const comp of allowedCompartments) {
    const validComp = CompartmentCodeSchema.parse(comp);
    const load = compartmentLoads[validComp] ?? 0;
    if (load < minLoad) {
      minLoad = load;
      bestCompartment = validComp;
    }
  }

  return bestCompartment;
}

export interface GeneratePickupCodeInput {
  readonly compartment: CompartmentCode;
  /** Tập các mã đã cấp trong cùng trạm & đợt để đảm bảo không bao giờ trùng lặp. */
  readonly existingCodes: ReadonlySet<string>;
  readonly maxAttempts?: number;
  readonly rng?: RandomIntGenerator;
}

export type GeneratePickupCodeResult =
  | { readonly ok: true; readonly pickupCode: PickupCode; readonly compartment: CompartmentCode }
  | { readonly ok: false; readonly code: "COMPARTMENT_EXHAUSTED"; readonly message: string };

/**
 * Sinh mã nhận hàng 4 ký tự dạng `<Ngăn A-F><3 chữ số>` (VD: `B482`) không trùng trong trạm & đợt.
 * Nếu random thử quá `maxAttempts` lần, tự động quét tuyến tính không gian 000..999 để bảo đảm luôn tìm thấy mã trống.
 */
export function generatePickupCode(
  input: GeneratePickupCodeInput
): GeneratePickupCodeResult {
  const compartment = CompartmentCodeSchema.parse(input.compartment);
  const maxAttempts = input.maxAttempts ?? 64;
  const rng = input.rng ?? secureRandomInt;

  for (let i = 0; i < maxAttempts; i += 1) {
    const suffix = String(rng(1000)).padStart(3, "0");
    const candidate = `${compartment}${suffix}`;
    if (!input.existingCodes.has(candidate)) {
      return {
        ok: true,
        compartment,
        pickupCode: PickupCodeSchema.parse(candidate),
      };
    }
  }

  // Fallback tất định: duyệt từ điểm ngẫu nhiên để tìm mã còn trống nếu ngăn gần đầy
  const startOffset = rng(1000);
  for (let step = 0; step < 1000; step += 1) {
    const num = (startOffset + step) % 1000;
    const candidate = `${compartment}${String(num).padStart(3, "0")}`;
    if (!input.existingCodes.has(candidate)) {
      return {
        ok: true,
        compartment,
        pickupCode: PickupCodeSchema.parse(candidate),
      };
    }
  }

  return {
    ok: false,
    code: "COMPARTMENT_EXHAUSTED",
    message: `Ngăn ${compartment} đã hết toàn bộ 1.000 mã khả dụng trong đợt này.`,
  };
}

/** Sinh mã xác minh phụ 4 chữ số dùng đối chiếu trên điện thoại sinh viên khi bàn giao tại trạm. */
export function generateVerifyPin(rng: RandomIntGenerator = secureRandomInt): VerifyPin {
  const raw = String(rng(10000)).padStart(4, "0");
  return VerifyPinSchema.parse(raw);
}

export interface BuildPaperLabelsInput {
  readonly campusShortCode: CampusShortCode;
  readonly roomCode: string;
  readonly orderShortCode: OrderShortCode;
  readonly packageCount: number;
}

/**
 * Tạo danh sách Tem giấy viết tay 4 ô (`1/N .. N/N`) cho màn hình Quán đối tác.
 * Xác thực qua `PaperLabelSchema.strict()` để bảo đảm Privacy-by-Design (cấm lộ MSSV/tên/SĐT).
 */
export function buildPaperLabels(input: BuildPaperLabelsInput): PaperLabel[] {
  if (!Number.isInteger(input.packageCount) || input.packageCount < 1 || input.packageCount > 20) {
    throw new RangeError("Số kiện trên tem giấy phải là số nguyên từ 1 đến 20.");
  }

  const labels: PaperLabel[] = [];
  for (let idx = 1; idx <= input.packageCount; idx += 1) {
    labels.push(
      PaperLabelSchema.parse({
        campus_short_code: input.campusShortCode,
        room_code: input.roomCode,
        order_short_code: input.orderShortCode,
        package_index: idx,
        package_total: input.packageCount,
      })
    );
  }
  return labels;
}
