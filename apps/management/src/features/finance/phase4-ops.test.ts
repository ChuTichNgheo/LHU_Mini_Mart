import { describe, expect, it } from "vitest";
import { SANDBOX_SETTLEMENTS, SANDBOX_SLOT_CAPS, SANDBOX_TICKETS } from "../../lib/sandbox-data";
import { adjustSlotCapSafely } from "../inventory/InventoryPage";
import {
  areAllFourLabelStandardsMet,
  buildCompartmentCounts,
  verifyHandoverPin,
} from "../shipper-portal/shipper-logic";
import { transitionSettlementPayout } from "./FinanceSettlementPage";

describe("T13 — Shipper 3 bước, Kho Suất & Đối soát 95%/5%", () => {
  it("đếm đúng số đơn chờ lấy trên lưới 6 ngăn A–F và đối chiếu PIN 4 số", () => {
    const counts = buildCompartmentCounts(SANDBOX_TICKETS);
    expect(counts.A).toBe(1);
    expect(counts.B).toBe(1);
    expect(counts.D).toBe(1);
    expect(counts.C).toBe(0);

    expect(verifyHandoverPin("7391", "7391").ok).toBe(true);
    expect(verifyHandoverPin("7391", "9999").ok).toBe(false);
    expect(verifyHandoverPin("7391", "12").ok).toBe(false);
  });

  it("bắt buộc đủ 4 tiêu chuẩn tem giấy (bao gồm không lộ MSSV)", () => {
    expect(
      areAllFourLabelStandardsMet({
        hasCampusAndRoom: true,
        hasOrderShortCode: true,
        hasPackageRatio: true,
        noStudentPii: true,
      })
    ).toBe(true);

    expect(
      areAllFourLabelStandardsMet({
        hasCampusAndRoom: true,
        hasOrderShortCode: true,
        hasPackageRatio: true,
        noStudentPii: false,
      })
    ).toBe(false);
  });

  it("tăng/giảm suất món quán KHÔNG bao giờ reset sold_portions về 0", () => {
    const original = SANDBOX_SLOT_CAPS[0]!;
    const increased = adjustSlotCapSafely(original, 10);
    expect(increased.max_portions).toBe(original.max_portions + 10);
    expect(increased.sold_portions).toBe(original.sold_portions);

    const floored = adjustSlotCapSafely(original, -999);
    expect(floored.max_portions).toBe(original.sold_portions + original.held_portions);
  });

  it("đối soát 95%/5%: chuyển UNPAID -> APPROVED -> PAID và khóa chống chi trả 2 lần", () => {
    const adminId = "11111111-1111-4111-8111-111111111103";
    const unpaid = SANDBOX_SETTLEMENTS[0]!;

    // Không cho PAY trực tiếp khi chưa APPROVED
    expect(transitionSettlementPayout(unpaid, "PAY", adminId, "FT12345").ok).toBe(false);

    // Duyệt UNPAID -> APPROVED
    const approved = transitionSettlementPayout(unpaid, "APPROVE", adminId);
    expect(approved.ok).toBe(true);
    if (!approved.ok) return;

    // Chi trả APPROVED -> PAID
    const paid = transitionSettlementPayout(approved.next, "PAY", adminId, "FT998877");
    expect(paid.ok).toBe(true);
    if (!paid.ok) return;
    expect(paid.next.payout_status).toBe("PAID");
    expect(paid.next.payout_idempotency_key).toBeTruthy();

    // Khóa chống chi trả trùng lần 2
    const duplicate = transitionSettlementPayout(paid.next, "PAY", adminId, "FT998878");
    expect(duplicate.ok).toBe(false);
  });
});
