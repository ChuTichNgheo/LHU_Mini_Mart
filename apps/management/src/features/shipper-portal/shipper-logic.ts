import { DEFAULT_STATION_COMPARTMENTS } from "@lhu-mini-mart/lhu-delivery-engine";
import { VerifyPinSchema, type CompartmentCode } from "@lhu-mini-mart/shared-types";
import type { SandboxPickupTicketView } from "../../lib/sandbox-data";

export interface FourLabelStandards {
  readonly hasCampusAndRoom: boolean;
  readonly hasOrderShortCode: boolean;
  readonly hasPackageRatio: boolean;
  readonly noStudentPii: boolean;
}

/**
 * Shipper phải xác nhận đủ 4 tiêu chuẩn tem giấy trước khi bấm nhận hàng từ quán.
 */
export function areAllFourLabelStandardsMet(checks: FourLabelStandards): boolean {
  return (
    checks.hasCampusAndRoom &&
    checks.hasOrderShortCode &&
    checks.hasPackageRatio &&
    checks.noStudentPii
  );
}

/**
 * Đếm số đơn đang chờ lấy ở từng ngăn A–F cho màn hình Trạm Phát hàng.
 */
export function buildCompartmentCounts(
  tickets: readonly SandboxPickupTicketView[]
): Record<CompartmentCode, number> {
  const counts: Record<CompartmentCode, number> = {
    A: 0,
    B: 0,
    C: 0,
    D: 0,
    E: 0,
    F: 0,
  };

  for (const comp of DEFAULT_STATION_COMPARTMENTS) {
    counts[comp] = 0;
  }

  for (const ticket of tickets) {
    if (ticket.status === "WAITING_AT_STATION" || ticket.status === "REMINDED") {
      counts[ticket.compartment] = (counts[ticket.compartment] ?? 0) + 1;
    }
  }

  return counts;
}

/**
 * Đối chiếu mã xác minh phụ 4 chữ số trên điện thoại sinh viên khi giao hàng tại trạm.
 */
export function verifyHandoverPin(
  expectedPin: string,
  enteredPin: string
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  const parsed = VerifyPinSchema.safeParse(enteredPin.trim());
  if (!parsed.success) {
    return { ok: false, reason: "Mã xác minh phụ phải gồm đúng 4 chữ số." };
  }
  if (parsed.data !== expectedPin) {
    return { ok: false, reason: "Mã xác minh phụ không khớp với màn hình sinh viên." };
  }
  return { ok: true };
}
