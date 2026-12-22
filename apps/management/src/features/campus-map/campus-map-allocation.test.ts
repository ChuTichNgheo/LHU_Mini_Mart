import { describe, expect, it } from "vitest";
import { DeliveryFeeRulesSchema, type Campus, type PickupStation } from "@lhu-mini-mart/shared-types";
import { buildGoogleMapsDirectionUrl } from "../../lib/format";
import {
  SANDBOX_CAMPUS_PRESETS,
  SANDBOX_CAMPUSES,
  SANDBOX_SHIPPERS,
  SANDBOX_STATIONS,
  SANDBOX_VENDORS,
  type SandboxVendorWithMetrics,
} from "../../lib/sandbox-data";
import {
  applyShipperCheckpointsToMapInputs,
  buildGoogleMapsSearchUrl,
  buildHeatmapGeoJson,
  buildPickupRoutesGeoJson,
  buildPinStudioItems,
  buildShipperCheckpoints,
  buildSlaRadarGeoJson,
  buildSpotlightMaskGeoJson,
  buildSpotlightOutlineGeoJson,
  buildVendorBadge,
  computeAdminHotAlerts,
  computeCampusActiveOrderCounts,
  computeFitBoundsForCampuses,
  computeSpotlightRing,
  createLhuVectorStyle,
  filterCampusesForMap,
  filterPinnedCampuses,
  filterPinnedStations,
  filterPinnedVendors,
  filterShippersByCampuses,
  filterStationsByCampuses,
  filterVendorsByCampuses,
  filterVendorsForMap,
  formatCampusCardCode,
  formatCampusShortBadge,
  formatCheckpointTime,
  formatShipperCampusSummary,
  isCampusPresetActive,
  MAP_THEME_PALETTES,
  parseGoogleMapsCoordinates,
  parseShipperCheckpointSseEvent,
  resolveMapBoundsConfig,
  toggleCampusSelection,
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
      campusIdFilter: "ALL",
    });
    expect(activeOnly.length).toBe(5);
    expect(activeOnly.every((c) => c.status === "ACTIVE")).toBe(true);
  });

  it("lọc quán theo trạng thái Lớp 2 độc lập với Lớp 1", () => {
    const overloaded = filterVendorsForMap(SANDBOX_VENDORS, {
      mode: "ADMIN",
      campusStatusFilter: "ALL",
      vendorStatusFilter: "OVERLOADED",
      campusIdFilter: "ALL",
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

    const searchUrl = buildGoogleMapsSearchUrl(10.9554, 106.7982);
    expect(searchUrl).toBe("https://www.google.com/maps/search/?api=1&query=10.9554,106.7982");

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

describe("Bản đồ MapLibre V3 — Custom Vector Style, Spotlight Mask, Pin Studio & Checkpoints", () => {
  it("sinh Custom Vector Style Light (Warm Cream) & Dark (Slate Navy) ẩn 100% lớp POI rác", () => {
    const light = createLhuVectorStyle("light");
    const dark = createLhuVectorStyle("dark");

    expect(light.version).toBe(8);
    expect(light.sources.openmaptiles?.type).toBe("vector");
    expect(dark.sources.openmaptiles?.type).toBe("vector");

    const forbiddenSourceLayers = new Set([
      "poi",
      "housenumber",
      "aerodrome_label",
      "mountain_peak",
      "place",
    ]);

    for (const style of [light, dark]) {
      for (const layer of style.layers) {
        const srcLayer = "source-layer" in layer ? layer["source-layer"] : undefined;
        if (srcLayer) {
          expect(forbiddenSourceLayers.has(srcLayer)).toBe(false);
        }
      }
    }

    const lightBg = light.layers.find((l) => l.id === "lhu-background");
    expect(lightBg?.type === "background" ? lightBg.paint?.["background-color"] : null).toBe(
      MAP_THEME_PALETTES.light.land
    );
    const darkBg = dark.layers.find((l) => l.id === "lhu-background");
    expect(darkBg?.type === "background" ? darkBg.paint?.["background-color"] : null).toBe(
      MAP_THEME_PALETTES.dark.land
    );
    expect(MAP_THEME_PALETTES.light.land).toBe("#F4EFE6");
    expect(MAP_THEME_PALETTES.light.building).toBe("#E8E1D3");
    expect(MAP_THEME_PALETTES.light.river).toBe("#D2E2E6");
    expect(MAP_THEME_PALETTES.light.green).toBe("#E2EADB");
    expect(MAP_THEME_PALETTES.dark.land).toBe("#0F172A");
    expect(MAP_THEME_PALETTES.dark.building).toBe("#1E293B");
    expect(MAP_THEME_PALETTES.dark.spotlightBorder).toBe("#1F7A72");
  });

  it("chỉ giữ đúng điểm is_pinned === true có tọa độ WGS84 hợp lệ (quy tắc sạch bản đồ)", () => {
    const unpinnedCampus: Campus = {
      ...SANDBOX_CAMPUSES[0]!,
      id: "bbbb0000-0000-4000-8000-000000000099",
      is_pinned: false,
      map_x: 106.7955,
      map_y: 10.9554,
    };
    const invalidCoordVendor: SandboxVendorWithMetrics = {
      ...SANDBOX_VENDORS[0]!,
      id: "22222222-2222-4222-8222-222222222299",
      is_pinned: true,
      map_x: 999,
      map_y: 10.9554,
      pending_over_5m_count: 3,
    };
    const unpinnedStation: PickupStation = {
      ...SANDBOX_STATIONS[0]!,
      id: "cccc0000-0000-4000-8000-000000000099",
      is_pinned: false,
    };

    const pinnedCampuses = filterPinnedCampuses([...SANDBOX_CAMPUSES, unpinnedCampus]);
    expect(pinnedCampuses.every((c) => c.is_pinned)).toBe(true);
    expect(pinnedCampuses.some((c) => c.id === unpinnedCampus.id)).toBe(false);

    const pinnedVendors = filterPinnedVendors([...SANDBOX_VENDORS, invalidCoordVendor]);
    expect(pinnedVendors.some((v) => v.id === invalidCoordVendor.id)).toBe(false);

    const pinnedStations = filterPinnedStations([...SANDBOX_STATIONS, unpinnedStation]);
    expect(pinnedStations.some((s) => s.id === unpinnedStation.id)).toBe(false);

    const heat = buildHeatmapGeoJson([...SANDBOX_CAMPUSES, unpinnedCampus], [
      ...SANDBOX_VENDORS,
      invalidCoordVendor,
    ]);
    expect(heat.features.length).toBeGreaterThan(0);

    const sla = buildSlaRadarGeoJson([...SANDBOX_VENDORS, invalidCoordVendor]);
    expect(sla.features.every((f) => f.properties.vendor_id !== invalidCoordVendor.id)).toBe(true);

    expect(formatCampusShortBadge("3")).toBe("CS3");
    expect(formatCampusShortBadge("D")).toBe("D");
    expect(formatCampusShortBadge("K")).toBe("K");
    expect(formatCampusShortBadge("T")).toBe("T");
  });

  it("tạo Inverted Polygon Mask (Spotlight) & fitBounds tự thích ứng theo selectedCampusIds", () => {
    const allRing = computeSpotlightRing(SANDBOX_CAMPUSES, []);
    const mask = buildSpotlightMaskGeoJson(allRing);
    const outline = buildSpotlightOutlineGeoJson(allRing);

    expect(mask.features.length).toBe(1);
    expect(mask.features[0]?.geometry.type).toBe("Polygon");
    // Outer world ring + inner hole ring
    expect(mask.features[0]?.geometry.coordinates.length).toBe(2);
    expect(outline.features.length).toBe(1);

    const cs3Id = SANDBOX_CAMPUSES[2]!.id;
    const cs3Ring = computeSpotlightRing(SANDBOX_CAMPUSES, [cs3Id]);
    const cs3Bounds = computeFitBoundsForCampuses(SANDBOX_CAMPUSES, [cs3Id]);
    const fullBounds = computeFitBoundsForCampuses(SANDBOX_CAMPUSES, []);

    expect(cs3Ring.length).toBeGreaterThan(4);
    expect(cs3Bounds).not.toBeNull();
    expect(fullBounds).not.toBeNull();
    // Khung chọn riêng CS3 phải hẹp hơn khung toàn vùng LHU
    const cs3Width = cs3Bounds![1][0] - cs3Bounds![0][0];
    const fullWidth = fullBounds![1][0] - fullBounds![0][0];
    expect(cs3Width).toBeLessThan(fullWidth);

    const resolved = resolveMapBoundsConfig(null);
    expect(resolved.minZoom).toBeLessThan(resolved.maxZoom);
    expect(resolved.maxBounds[0][0]).toBeLessThan(resolved.maxBounds[1][0]);
  });

  it("parse chuẩn tọa độ Google Maps dạng lat,lng và link Google Maps chứa @lat,lng", () => {
    expect(parseGoogleMapsCoordinates("10.9554, 106.7982")).toEqual({
      lat: 10.9554,
      lng: 106.7982,
    });
    expect(
      parseGoogleMapsCoordinates(
        "https://www.google.com/maps/place/Dai+Hoc+Lac+Hong/@10.955412,106.798234,17z/data=!3m1!4b1"
      )
    ).toEqual({
      lat: 10.955412,
      lng: 106.798234,
    });
    expect(
      parseGoogleMapsCoordinates(
        "https://www.google.com/maps/place/CS3/@10.9500,106.7900,16z/data=!3d10.9554!4d106.7982"
      )
    ).toEqual({
      lat: 10.9554,
      lng: 106.7982,
    });
    expect(
      parseGoogleMapsCoordinates("https://www.google.com/maps/search/?api=1&query=10.9577,106.7966")
    ).toEqual({
      lat: 10.9577,
      lng: 106.7966,
    });
    expect(parseGoogleMapsCoordinates("không phải tọa độ")).toBeNull();
    expect(parseGoogleMapsCoordinates("95.123, 106.79")).toBeNull();
  });

  it("ưu tiên liệt kê mục Chưa cắm ghim lên đầu trong Pin Studio", () => {
    const items = buildPinStudioItems(SANDBOX_CAMPUSES, SANDBOX_STATIONS, SANDBOX_VENDORS);
    const firstPinnedIndex = items.findIndex((i) => i.is_pinned);
    expect(firstPinnedIndex).toBeGreaterThan(0);
    // Toàn bộ phần tử trước firstPinnedIndex đều phải chưa cắm ghim
    expect(items.slice(0, firstPinnedIndex).every((i) => !i.is_pinned)).toBe(true);
    // Toàn bộ phần tử từ firstPinnedIndex trở đi đều đã cắm ghim
    expect(items.slice(firstPinnedIndex).every((i) => i.is_pinned)).toBe(true);
  });

  it("dựng lớp Tuyến gom nối Quán có đơn → Trạm nhận hàng và Shipper Checkpoints", () => {
    const routes = buildPickupRoutesGeoJson(SANDBOX_CAMPUSES, SANDBOX_VENDORS, SANDBOX_STATIONS);
    expect(routes.features.length).toBeGreaterThan(0);
    expect(routes.features.every((f) => f.properties.target_kind === "STATION")).toBe(true);

    const checkpoints = buildShipperCheckpoints(
      SANDBOX_SHIPPERS,
      SANDBOX_CAMPUSES,
      SANDBOX_STATIONS,
      SANDBOX_VENDORS
    );
    expect(checkpoints.length).toBe(2);
    expect(checkpoints[0]?.shortName).toBe("Shipper 01");
    expect(checkpoints[0]?.usedUnits).toBe(26);
    expect(checkpoints[0]?.capacityUnits).toBe(30);
    expect(checkpoints[0]?.statusText).toContain("Đang gom tại");
  });

  it("điều phối Campus-First: chọn nhiều cơ sở, Preset lưu nhanh và lọc đồng bộ quán/trạm/shipper", () => {
    const cs1Id = SANDBOX_CAMPUSES[0]!.id;
    const cs3Id = SANDBOX_CAMPUSES[2]!.id;
    const csKId = SANDBOX_CAMPUSES[7]!.id;

    expect(formatCampusCardCode("3")).toBe("CS 3");
    expect(formatCampusCardCode("D")).toBe("CS D");
    expect(formatCampusCardCode("K")).toBe("CS K");
    expect(formatCampusCardCode("T")).toBe("CS T");

    const added = toggleCampusSelection([], cs3Id);
    expect(added).toEqual([cs3Id]);
    const addedTwo = toggleCampusSelection(added, csKId);
    expect(addedTwo).toEqual([cs3Id, csKId]);
    const removedOne = toggleCampusSelection(addedTwo, cs3Id);
    expect(removedOne).toEqual([csKId]);

    const preset = SANDBOX_CAMPUS_PRESETS[1]!;
    expect(isCampusPresetActive(preset, preset.campus_ids)).toBe(true);
    expect(isCampusPresetActive(preset, [cs1Id])).toBe(false);

    // Lọc đồng bộ quán / trạm / shipper theo selectedCampusIds
    expect(filterVendorsByCampuses(SANDBOX_VENDORS, []).length).toBe(SANDBOX_VENDORS.length);
    const cs1Vendors = filterVendorsByCampuses(SANDBOX_VENDORS, [cs1Id]);
    expect(cs1Vendors.every((v) => v.campus_ids.includes(cs1Id))).toBe(true);
    expect(cs1Vendors.some((v) => v.short_name === "Bún Chị Hoa")).toBe(true);

    const cs1Stations = filterStationsByCampuses(SANDBOX_STATIONS, [cs1Id]);
    expect(cs1Stations.length).toBe(1);
    expect(cs1Stations[0]?.campus_id).toBe(cs1Id);

    const cs3Shippers = filterShippersByCampuses(SANDBOX_SHIPPERS, [cs3Id]);
    expect(cs3Shippers.length).toBe(1);
    expect(formatShipperCampusSummary(cs3Shippers[0]!.campus_ids, SANDBOX_CAMPUSES)).toBe(
      "CS 3 · CS D · CS K"
    );
    expect(formatShipperCampusSummary([], SANDBOX_CAMPUSES)).toBe("Chưa gán cơ sở");

    const orderCounts = computeCampusActiveOrderCounts(SANDBOX_CAMPUSES, SANDBOX_VENDORS, [
      "3",
      "K",
    ]);
    expect(orderCounts[cs3Id]).toBeGreaterThan(0);
    expect(orderCounts[SANDBOX_CAMPUSES[4]!.id]).toBe(0);
  });

  it("nhận SSE SHIPPER_CHECKPOINT và tự di chuyển huy hiệu Shipper từ Quán sang Trạm kèm giờ cập nhật", () => {
    const shipper = SANDBOX_SHIPPERS[0]!;
    const vendor = SANDBOX_VENDORS[0]!;
    const station = SANDBOX_STATIONS[0]!;

    // 1. Sự kiện SSE dạng envelope bọc data.data (chuẩn FastAPI RealtimeEventBus): Đang gom tại Quán
    const vendorEvt = parseShipperCheckpointSseEvent({
      event: "SHIPPER_CHECKPOINT",
      data: {
        event: "SHIPPER_CHECKPOINT",
        channel: "ops:live",
        timestamp: "2026-12-21T04:30:00Z",
        data: {
          shipper_id: shipper.id,
          checkpoint_type: "COLLECTING_AT_VENDOR",
          target_id: vendor.id,
          target_kind: "VENDOR",
          target_name: vendor.short_name,
          label: `Đang gom tại ${vendor.short_name}`,
          lat: vendor.map_y,
          lng: vendor.map_x,
          basket_used_units: 14,
          basket_capacity_units: 30,
          updated_at: "2026-12-21T04:30:00Z",
        },
      },
    });
    expect(vendorEvt).not.toBeNull();
    expect(vendorEvt?.checkpoint_type).toBe("COLLECTING_AT_VENDOR");

    const mergedAtVendor = applyShipperCheckpointsToMapInputs(
      SANDBOX_SHIPPERS,
      { [shipper.id]: vendorEvt! },
      SANDBOX_VENDORS,
      SANDBOX_STATIONS
    );
    const cpsAtVendor = buildShipperCheckpoints(
      mergedAtVendor,
      SANDBOX_CAMPUSES,
      SANDBOX_STATIONS,
      SANDBOX_VENDORS
    );
    const sh1Vendor = cpsAtVendor.find((c) => c.id === shipper.id);
    expect(sh1Vendor?.lng).toBe(vendor.map_x);
    expect(sh1Vendor?.lat).toBe(vendor.map_y);
    expect(sh1Vendor?.usedUnits).toBe(14);
    expect(sh1Vendor?.statusText).toBe(`Đang gom tại ${vendor.short_name}`);
    expect(formatCheckpointTime(sh1Vendor?.updatedAt)).toMatch(/^\d{2}:\d{2}$/);

    // 2. Sự kiện SSE dạng phẳng (không truyền lat/lng -> tự bắt theo ghim Trạm target_id): Đang đứng Trạm
    const stationEvt = parseShipperCheckpointSseEvent({
      event: "SHIPPER_CHECKPOINT",
      data: {
        shipper_id: shipper.id,
        checkpoint_type: "AT_STATION",
        target_id: station.id,
        lat: null,
        lng: null,
        basket_used_units: 22,
        basket_capacity_units: 30,
        updated_at: "2026-12-21T04:55:00Z",
      },
    });
    expect(stationEvt).not.toBeNull();
    const mergedAtStation = applyShipperCheckpointsToMapInputs(
      SANDBOX_SHIPPERS,
      { [shipper.id]: stationEvt! },
      SANDBOX_VENDORS,
      SANDBOX_STATIONS
    );
    const cpsAtStation = buildShipperCheckpoints(
      mergedAtStation,
      SANDBOX_CAMPUSES,
      SANDBOX_STATIONS,
      SANDBOX_VENDORS
    );
    const sh1Station = cpsAtStation.find((c) => c.id === shipper.id);
    expect(sh1Station?.lng).toBe(station.map_x);
    expect(sh1Station?.lat).toBe(station.map_y);
    expect(sh1Station?.usedUnits).toBe(22);
    expect(sh1Station?.checkpointType).toBe("AT_STATION");

    // Bỏ qua sự kiện SSE khác loại
    expect(parseShipperCheckpointSseEvent({ event: "SLA_BREACH", data: {} })).toBeNull();
  });
});
