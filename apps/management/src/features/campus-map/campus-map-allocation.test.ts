import { describe, expect, it } from "vitest";
import { DeliveryFeeRulesSchema } from "@lhu-mini-mart/shared-types";
import { buildGoogleMapsDirectionUrl } from "../../lib/format";
import { SANDBOX_CAMPUSES, SANDBOX_SHIPPERS, SANDBOX_VENDORS } from "../../lib/sandbox-data";
import {
  buildVendorBadge,
  computeAdminHotAlerts,
  filterCampusesForMap,
  filterVendorsForMap,
} from "./map-logic";

describe("T12 — Bản đồ Riêng LHU (9 điểm) & Phân bổ Động", () => {
  it("tạo đúng badge trạng thái 2 lớp theo định dạng Tên ngắn · X/Y", () => {
    const badge = buildVendorBadge(SANDBOX_VENDORS[0]!);
    expect(badge.compactText).toBe("Cơm Cô A · 8/12");
    expect(badge.statusLabel).toBe("Đang mở");
  });

  it("lọc chế độ SHIPPER chỉ giữ các cơ sở ACTIVE (ẩn 4 điểm LOCKED)", () => {
    const activeOnly = filterCampusesForMap(SANDBOX_CAMPUSES, {
      mode: "SHIPPER",
      campusStatusFilter: "ALL",
      vendorStatusFilter: "ALL",
      zoneIdFilter: "ALL",
    });
    expect(activeOnly.length).toBe(5);
    expect(activeOnly.every((c) => c.status === "ACTIVE")).toBe(true);
  });

  it("lọc quán theo trạng thái Lớp 2 độc lập với Lớp 1", () => {
    const overloaded = filterVendorsForMap(SANDBOX_VENDORS, {
      mode: "ADMIN",
      campusStatusFilter: "ALL",
      vendorStatusFilter: "OVERLOADED",
      zoneIdFilter: "ALL",
    });
    expect(overloaded.length).toBe(1);
    expect(overloaded[0]?.short_name).toBe("Bánh Mì B");
  });

  it("tính cảnh báo nóng cho quán quá 5p và giỏ xe Shipper >= 85%", () => {
    const alerts = computeAdminHotAlerts(SANDBOX_VENDORS, SANDBOX_SHIPPERS);
    expect(alerts.some((a) => a.actionType === "HYBRID_CALL")).toBe(true);
    expect(alerts.some((a) => a.actionType === "BASKET_ALERT")).toBe(true);
  });

  it("sinh URL chỉ đường Google Maps 0đ chuẩn tọa độ & validate biểu phí 2 cấp", () => {
    const url = buildGoogleMapsDirectionUrl(10.9554, 106.7955);
    expect(url).toContain("https://www.google.com/maps/dir/?api=1&destination=10.9554,106.7955");

    const parsed = DeliveryFeeRulesSchema.safeParse({
      batch_base_fee_vnd: 3000,
      batch_same_vendor_extra_vnd: 2000,
      batch_different_vendor_extra_vnd: 3000,
      express_enabled: false,
      express_base_km: 2,
      express_base_fee_vnd: 12000,
      express_extra_per_km_vnd: 3000,
    });
    expect(parsed.success).toBe(true);
  });
});
