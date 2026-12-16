import { describe, expect, it } from "vitest";
import { parseSseFrame } from "../../lib/ops-sse";
import { SANDBOX_CAMPUSES, SANDBOX_VENDORS } from "../../lib/sandbox-data";
import {
  buildHeatmapGeoJson,
  buildPickupRoutesGeoJson,
  buildSlaRadarGeoJson,
} from "../campus-map/map-logic";
import { parseBoardingPassQr } from "../shipper-portal/QrTicketScannerModal";

describe("wave5 ops utilities", () => {
  it("parses SSE event frames and ignores keepalive comments", () => {
    expect(parseSseFrame(": keepalive")).toBeNull();
    const evt = parseSseFrame(
      'event: VENDOR_ORDER_READY\ndata: {"vendor_id":"v1","short_code":"042"}'
    );
    expect(evt).not.toBeNull();
    expect(evt?.event).toBe("VENDOR_ORDER_READY");
    expect(evt?.data.short_code).toBe("042");
  });

  it("parses Boarding Pass QR payloads and short pickup codes", () => {
    expect(parseBoardingPassQr("LHU:B482:9012")).toEqual({
      pickupCode: "B482",
      verifyPin: "9012",
    });
    expect(parseBoardingPassQr("c105")).toEqual({
      pickupCode: "C105",
    });
    expect(parseBoardingPassQr("INVALID")).toBeNull();
  });

  it("builds valid GeoJSON collections for Heatmap, Pickup Routes, and SLA Radar", () => {
    const heat = buildHeatmapGeoJson(SANDBOX_CAMPUSES, SANDBOX_VENDORS);
    expect(heat.type).toBe("FeatureCollection");
    expect(heat.features.length).toBeGreaterThan(0);

    const routes = buildPickupRoutesGeoJson(SANDBOX_CAMPUSES, SANDBOX_VENDORS);
    expect(routes.type).toBe("FeatureCollection");
    expect(routes.features.length).toBeGreaterThan(0);
    expect(routes.features[0]?.geometry.type).toBe("LineString");

    const sla = buildSlaRadarGeoJson(SANDBOX_VENDORS);
    expect(sla.type).toBe("FeatureCollection");
    expect(sla.features.every((f) => Number(f.properties.overdue_count) > 0)).toBe(true);
  });
});
