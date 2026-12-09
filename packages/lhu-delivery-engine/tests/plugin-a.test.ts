import { describe, expect, it } from "vitest";
import {
  buildPaperLabels,
  calculateBatchShippingFee,
  calculateExpressShippingFee,
  calculateItemsCapacityUnits,
  calculateShippingFee,
  DEFAULT_DELIVERY_FEE_RULES,
  DEFAULT_LHU_CAMPUS_PRESETS,
  evaluateBasketCapacity,
  generatePickupCode,
  generateVerifyPin,
  isValidLhuCampusCode,
  selectBalancedCompartment,
  validateFallbackLocation,
  validateOrderEligibility,
} from "../src/index.js";

const ZONE_A_ID = "11111111-1111-4111-8111-111111111111";
const ZONE_B_ID = "22222222-2222-4222-8222-222222222222";
const CAMPUS_3_ID = "33333333-3333-4333-8333-333333333333";
const CAMPUS_4_ID = "44444444-4444-4444-8444-444444444444";
const VENDOR_PARTNER_ID = "55555555-5555-4555-8555-555555555555";
const VENDOR_LHU_ID = "66666666-6666-4666-8666-666666666666";

describe("Plugin A — LHU Campus Delivery & Locker", () => {
  describe("1. Validate 9 địa điểm LHU (1-6, D, K, T) & Trạng thái 2 lớp", () => {
    it("khai báo chuẩn 9 địa điểm LHU với Vùng A (3,K,D), Vùng B (1,2) mở và 4,5,6,T khóa", () => {
      expect(DEFAULT_LHU_CAMPUS_PRESETS).toHaveLength(9);

      const activeCodes = DEFAULT_LHU_CAMPUS_PRESETS.filter(
        (c) => c.default_status === "ACTIVE"
      ).map((c) => c.short_code);
      expect(activeCodes).toEqual(["1", "2", "3", "D", "K"]);

      const lockedCodes = DEFAULT_LHU_CAMPUS_PRESETS.filter(
        (c) => c.default_status === "LOCKED"
      ).map((c) => c.short_code);
      expect(lockedCodes).toEqual(["4", "5", "6", "T"]);

      expect(isValidLhuCampusCode("K")).toBe(true);
      expect(isValidLhuCampusCode("9")).toBe(false);
    });

    it("tách bạch Lớp 1 (Cơ sở) và Lớp 2 (Quán) + cho phép Kho LHU phục vụ liên vùng", () => {
      const campus3Active = {
        id: CAMPUS_3_ID,
        short_code: "3" as const,
        name: "Cơ sở 3",
        zone_id: ZONE_A_ID,
        status: "ACTIVE" as const,
      };
      const campus4Locked = {
        id: CAMPUS_4_ID,
        short_code: "4" as const,
        name: "Cơ sở 4",
        zone_id: null,
        status: "LOCKED" as const,
      };
      const partnerZoneA = {
        id: VENDOR_PARTNER_ID,
        name: "Cơm Cô A",
        vendor_type: "PARTNER" as const,
        zone_id: ZONE_A_ID,
        vendor_status: "OPEN" as const,
      };

      // Hợp lệ hoàn toàn
      expect(
        validateOrderEligibility({ campus: campus3Active, vendor: partnerZoneA })
      ).toMatchObject({ eligible: true, reasonCode: "OK" });

      // Lớp 1 khóa (Cơ sở 4 LOCKED dù quán OPEN)
      expect(
        validateOrderEligibility({ campus: campus4Locked, vendor: partnerZoneA })
      ).toMatchObject({ eligible: false, reasonCode: "CAMPUS_LOCKED" });

      // Lớp 2 quá tải (Cơ sở 3 ACTIVE nhưng quán OVERLOADED)
      expect(
        validateOrderEligibility({
          campus: campus3Active,
          vendor: { ...partnerZoneA, vendor_status: "OVERLOADED" },
        })
      ).toMatchObject({ eligible: false, reasonCode: "VENDOR_OVERLOADED" });

      // Quán đối tác khác vùng bị chặn
      expect(
        validateOrderEligibility({
          campus: campus3Active,
          vendor: { ...partnerZoneA, zone_id: ZONE_B_ID },
        })
      ).toMatchObject({ eligible: false, reasonCode: "ZONE_MISMATCH" });

      // Kho LHU (`LHU_INTERNAL`) được phép phục vụ liên vùng mặc định
      expect(
        validateOrderEligibility({
          campus: campus3Active,
          vendor: {
            id: VENDOR_LHU_ID,
            name: "Kho LHU Mini Mart",
            vendor_type: "LHU_INTERNAL",
            zone_id: ZONE_B_ID,
            vendor_status: "OPEN",
          },
        })
      ).toMatchObject({ eligible: true, reasonCode: "OK" });
    });

    it("chặn phòng LAB và phòng bị khóa theo khung giờ thi", () => {
      // Phòng LAB mặc định bị chặn dù delivery_enabled = true
      expect(
        validateFallbackLocation(
          {
            campus_id: CAMPUS_3_ID,
            room_code: "LAB-CNTT-01",
            location_type: "LAB",
            delivery_enabled: true,
            blocked_time_windows: [],
          },
          CAMPUS_3_ID
        )
      ).toMatchObject({ eligible: false, reasonCode: "LOCATION_LAB_FORBIDDEN" });

      // Phòng học bị khóa giờ thi 09:00-11:00
      const classroom = {
        campus_id: CAMPUS_3_ID,
        room_code: "B304",
        location_type: "CLASSROOM" as const,
        delivery_enabled: true,
        blocked_time_windows: [{ start: "09:00", end: "11:00", reason: "Giờ thi cuối kỳ" }],
      };
      expect(validateFallbackLocation(classroom, CAMPUS_3_ID, "09:30")).toMatchObject({
        eligible: false,
        reasonCode: "LOCATION_TIME_BLOCKED",
      });
      expect(validateFallbackLocation(classroom, CAMPUS_3_ID, "12:30")).toMatchObject({
        eligible: true,
        reasonCode: "OK",
      });
    });
  });

  describe("2. Phí giao hàng 2 cấp độ (BATCH 3k/+2k/+3k & EXPRESS 12k/2km + 3k/km)", () => {
    it("tính đúng phí BATCH: 3k đơn đầu, +2k cùng quán, +3k khác quán", () => {
      // 1 đơn duy nhất (dù mua nhiều món) -> đúng 3.000đ
      const single = calculateBatchShippingFee({
        mode: "BATCH",
        primaryVendorId: "vendor-a",
      });
      expect(single).toMatchObject({
        ok: true,
        baseFeeVnd: 3000,
        sameVendorExtraCount: 0,
        differentVendorExtraCount: 0,
        totalShippingFeeVnd: 3000,
      });

      // Đơn đầu + 1 đơn bổ sung cùng quán (+2k) + 2 đơn bổ sung khác quán (+6k) = 11.000đ
      const multi = calculateShippingFee({
        mode: "BATCH",
        primaryVendorId: "vendor-a",
        additionalOrderVendorIds: ["vendor-a", "vendor-b", "lhu-warehouse"],
      });
      expect(multi).toMatchObject({
        ok: true,
        baseFeeVnd: 3000,
        sameVendorExtraCount: 1,
        sameVendorExtraVnd: 2000,
        differentVendorExtraCount: 2,
        differentVendorExtraVnd: 6000,
        totalShippingFeeVnd: 11000,
      });
    });

    it("khóa EXPRESS ở bản thử nghiệm và tính đúng làm tròn lên từng km khi Admin bật", () => {
      // Mặc định express_enabled = false -> bị khóa
      expect(
        calculateExpressShippingFee({ mode: "EXPRESS", distanceKm: 2.5 })
      ).toMatchObject({ ok: false, code: "EXPRESS_LOCKED" });

      const expressEnabledRules = { ...DEFAULT_DELIVERY_FEE_RULES, express_enabled: true };

      // <= 2km -> 12.000đ
      expect(
        calculateExpressShippingFee({ mode: "EXPRESS", distanceKm: 1.8 }, expressEnabledRules)
      ).toMatchObject({ ok: true, extraDistanceKm: 0, totalShippingFeeVnd: 12000 });

      expect(
        calculateExpressShippingFee({ mode: "EXPRESS", distanceKm: 2 }, expressEnabledRules)
      ).toMatchObject({ ok: true, extraDistanceKm: 0, totalShippingFeeVnd: 12000 });

      // 2.1km -> làm tròn lên +1km = 15.000đ
      expect(
        calculateExpressShippingFee({ mode: "EXPRESS", distanceKm: 2.1 }, expressEnabledRules)
      ).toMatchObject({ ok: true, extraDistanceKm: 1, totalShippingFeeVnd: 15000 });

      // 3.2km -> làm tròn lên +2km = 18.000đ
      expect(
        calculateExpressShippingFee({ mode: "EXPRESS", distanceKm: 3.2 }, expressEnabledRules)
      ).toMatchObject({ ok: true, extraDistanceKm: 2, totalShippingFeeVnd: 18000 });
    });
  });

  describe("3. Sức chứa giỏ xe quy đổi (Cơm = 2đv, Nước/Snack/VPP = 1đv)", () => {
    it("tính đúng đơn vị sức chứa, cảnh báo ở >= 85% và chặn vượt 100%", () => {
      const units = calculateItemsCapacityUnits([
        { qty: 2, capacity_units: 2 }, // 2 hộp cơm = 4đv
        { qty: 3, capacity_units: 1 }, // 3 nước/vpp = 3đv
      ]);
      expect(units).toBe(7);

      // 20 + 6 = 26/30 (86.67%) -> canAccept = true, isWarning = true
      expect(
        evaluateBasketCapacity({
          items: [{ qty: 3, capacity_units: 2 }],
          currentUsedUnits: 20,
          maxBasketUnits: 30,
        })
      ).toMatchObject({
        ok: true,
        incomingUnits: 6,
        projectedUnits: 26,
        remainingUnitsAfter: 4,
        isWarning: true,
        canAccept: true,
      });

      // 26 + 5 = 31/30 -> canAccept = false
      expect(
        evaluateBasketCapacity({
          items: [
            { qty: 2, capacity_units: 2 },
            { qty: 1, capacity_units: 1 },
          ],
          currentUsedUnits: 26,
          maxBasketUnits: 30,
        })
      ).toMatchObject({
        ok: true,
        projectedUnits: 31,
        remainingUnitsAfter: 0,
        isWarning: true,
        canAccept: false,
      });
    });
  });

  describe("4. Phân ngăn A-F, Sinh mã 4 ký tự (B482) chống trùng & Tem giấy 4 ô", () => {
    it("chọn ngăn ít đơn nhất và sinh 100 mã liên tiếp không trùng nhau", () => {
      const chosen = selectBalancedCompartment({ A: 5, B: 2, C: 4, D: 2, E: 6, F: 3 });
      expect(chosen).toBe("B");

      const existing = new Set<string>();
      for (let i = 0; i < 100; i += 1) {
        const res = generatePickupCode({ compartment: "B", existingCodes: existing });
        expect(res.ok).toBe(true);
        if (res.ok) {
          expect(res.pickupCode).toMatch(/^B\d{3}$/);
          expect(existing.has(res.pickupCode)).toBe(false);
          existing.add(res.pickupCode);
        }
      }
      expect(existing.size).toBe(100);
    });

    it("fallback tuyến tính khi mã ngẫu nhiên trùng và báo lỗi khi hết 1000 mã ngăn", () => {
      // Ép RNG luôn trả 482 nhưng B482 đã tồn tại -> phải tìm ra mã kế tiếp B483
      const res = generatePickupCode({
        compartment: "B",
        existingCodes: new Set(["B482"]),
        maxAttempts: 3,
        rng: () => 482,
      });
      expect(res).toEqual({ ok: true, compartment: "B", pickupCode: "B483" });

      // Đầy cả 1000 mã trong ngăn F
      const fullSet = new Set<string>();
      for (let n = 0; n < 1000; n += 1) {
        fullSet.add(`F${String(n).padStart(3, "0")}`);
      }
      expect(
        generatePickupCode({ compartment: "F", existingCodes: fullSet, maxAttempts: 5 })
      ).toMatchObject({ ok: false, code: "COMPARTMENT_EXHAUSTED" });
    });

    it("sinh verify_pin 4 chữ số và Tem giấy 4 ô chuẩn Privacy-by-Design", () => {
      const pin = generateVerifyPin();
      expect(pin).toMatch(/^\d{4}$/);

      const labels = buildPaperLabels({
        campusShortCode: "3",
        roomCode: "B304",
        orderShortCode: "042",
        packageCount: 2,
      });
      expect(labels).toEqual([
        {
          campus_short_code: "3",
          room_code: "B304",
          order_short_code: "042",
          package_index: 1,
          package_total: 2,
        },
        {
          campus_short_code: "3",
          room_code: "B304",
          order_short_code: "042",
          package_index: 2,
          package_total: 2,
        },
      ]);
    });
  });
});
