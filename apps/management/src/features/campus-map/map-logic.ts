import { evaluateBasketCapacity } from "@lhu-mini-mart/lhu-delivery-engine";
import type { Campus, CampusStatus, VendorStatus } from "@lhu-mini-mart/shared-types";
import type { SandboxVendorWithMetrics } from "../../lib/sandbox-data";

export type MapViewMode = "ADMIN" | "VENDOR" | "SHIPPER";

export interface MapFilterState {
  readonly mode: MapViewMode;
  readonly campusStatusFilter: "ALL" | CampusStatus;
  readonly vendorStatusFilter: "ALL" | VendorStatus;
  readonly zoneIdFilter: string | "ALL";
}

export interface VendorBadgeInfo {
  readonly dotColor: string;
  readonly bgClass: string;
  readonly statusLabel: string;
  readonly compactText: string;
}

/**
 * Tạo nhãn gọn trên đầu marker quán theo đặc tả Phiên 4:
 * `[Màu trạng thái] Tên ngắn · X/Y` (luôn kèm nhãn chữ, chuẩn Color-Not-Only).
 */
export function buildVendorBadge(vendor: SandboxVendorWithMetrics): VendorBadgeInfo {
  const ratioText = `${vendor.completed_orders_today}/${vendor.total_orders_today}`;

  switch (vendor.vendor_status) {
    case "OPEN":
      return {
        dotColor: "#15803d",
        bgClass: "border-emerald-700 bg-emerald-50 text-emerald-950",
        statusLabel: "Đang mở",
        compactText: `${vendor.short_name} · ${ratioText}`,
      };
    case "OVERLOADED":
      return {
        dotColor: "#d97706",
        bgClass: "border-amber-700 bg-amber-50 text-amber-950",
        statusLabel: "Quá tải",
        compactText: `${vendor.short_name} · ${ratioText}`,
      };
    case "PAUSED":
      return {
        dotColor: "#b91c1c",
        bgClass: "border-red-700 bg-red-50 text-red-950",
        statusLabel: "Tạm nghỉ",
        compactText: `${vendor.short_name} · ${ratioText}`,
      };
    case "CLOSED_BY_SLOT":
      return {
        dotColor: "#475569",
        bgClass: "border-slate-500 bg-slate-100 text-slate-800",
        statusLabel: "Đóng đợt",
        compactText: `${vendor.short_name} · ${ratioText}`,
      };
  }
}

export function filterCampusesForMap(
  campuses: readonly Campus[],
  filter: MapFilterState
): Campus[] {
  return campuses.filter((c) => {
    if (filter.mode === "SHIPPER" && c.status !== "ACTIVE") {
      return false;
    }
    if (filter.campusStatusFilter !== "ALL" && c.status !== filter.campusStatusFilter) {
      return false;
    }
    if (filter.zoneIdFilter !== "ALL" && c.zone_id !== filter.zoneIdFilter) {
      return false;
    }
    return true;
  });
}

export function filterVendorsForMap(
  vendors: readonly SandboxVendorWithMetrics[],
  filter: MapFilterState
): SandboxVendorWithMetrics[] {
  return vendors.filter((v) => {
    if (filter.vendorStatusFilter !== "ALL" && v.vendor_status !== filter.vendorStatusFilter) {
      return false;
    }
    if (filter.zoneIdFilter !== "ALL" && v.zone_id !== filter.zoneIdFilter) {
      return false;
    }
    return true;
  });
}

export interface HotAlertItem {
  readonly id: string;
  readonly severity: "CRITICAL" | "WARNING";
  readonly title: string;
  readonly detail: string;
  readonly actionType: "HYBRID_CALL" | "BASKET_ALERT";
  readonly targetId: string;
}

/**
 * Tổng hợp cảnh báo nóng cho cột phải trang Admin Map-First:
 * 1. Quán có đơn chưa nhận > 5 phút (kích hoạt Hybrid Override).
 * 2. Giỏ xe Shipper đạt >= 85% sức chứa quy đổi (tính qua Plugin A).
 */
export function computeAdminHotAlerts(
  vendors: readonly SandboxVendorWithMetrics[],
  shippers: ReadonlyArray<{
    readonly id: string;
    readonly display_name: string;
    readonly current_used_units: number;
    readonly basket_capacity_units: number;
  }>
): HotAlertItem[] {
  const alerts: HotAlertItem[] = [];

  for (const v of vendors) {
    if (v.pending_over_5m_count > 0) {
      alerts.push({
        id: `hybrid-${v.id}`,
        severity: "CRITICAL",
        title: `${v.short_name}: ${v.pending_over_5m_count} đơn quá 5p chưa nhận`,
        detail: `Cần Admin gọi xác nhận Hybrid (${v.contact_phone_masked}) để tránh trễ đợt.`,
        actionType: "HYBRID_CALL",
        targetId: v.id,
      });
    }
  }

  for (const s of shippers) {
    const evalRes = evaluateBasketCapacity({
      items: [{ qty: 1, capacity_units: 1 }],
      currentUsedUnits: Math.max(0, s.current_used_units - 1),
      maxBasketUnits: s.basket_capacity_units,
    });
    if (evalRes.ok && evalRes.isWarning) {
      const pct = Math.round(evalRes.utilizationRatio * 100);
      alerts.push({
        id: `basket-${s.id}`,
        severity: pct >= 95 ? "CRITICAL" : "WARNING",
        title: `${s.display_name} đạt ${pct}% giỏ xe`,
        detail: `Đang chở ${s.current_used_units}/${s.basket_capacity_units} đv quy đổi — chuẩn bị điều phối thêm chuyến hoặc khóa nhận món cồng kềnh.`,
        actionType: "BASKET_ALERT",
        targetId: s.id,
      });
    }
  }

  return alerts;
}

export interface GeoJsonPointFeature {
  type: "Feature";
  geometry: { type: "Point"; coordinates: [number, number] };
  properties: Record<string, string | number | boolean>;
}

export interface GeoJsonLineFeature {
  type: "Feature";
  geometry: { type: "LineString"; coordinates: Array<[number, number]> };
  properties: Record<string, string | number | boolean>;
}

export interface GeoJsonFeatureCollection<F = GeoJsonPointFeature | GeoJsonLineFeature> {
  type: "FeatureCollection";
  features: F[];
}

/**
 * Lớp GeoJSON 3 — Heatmap mật độ đơn hàng theo Quán & Cơ sở LHU đang hoạt động.
 */
export function buildHeatmapGeoJson(
  campuses: readonly Campus[],
  vendors: readonly SandboxVendorWithMetrics[]
): GeoJsonFeatureCollection<GeoJsonPointFeature> {
  const features: GeoJsonPointFeature[] = [];
  for (const v of vendors) {
    if (v.total_orders_today <= 0) continue;
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [v.map_x, v.map_y] },
      properties: {
        weight: Math.min(1, v.total_orders_today / 20),
        orders: v.total_orders_today,
        kind: "VENDOR",
      },
    });
  }
  for (const c of campuses) {
    if (c.status !== "ACTIVE") continue;
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [c.map_x, c.map_y] },
      properties: {
        weight: 0.45,
        orders: 6,
        kind: "CAMPUS",
      },
    });
  }
  return { type: "FeatureCollection", features };
}

/**
 * Lớp GeoJSON 4 — Tuyến gom hàng Shipper từ Quán đang có đơn -> Cơ sở ACTIVE cùng vùng.
 */
export function buildPickupRoutesGeoJson(
  campuses: readonly Campus[],
  vendors: readonly SandboxVendorWithMetrics[]
): GeoJsonFeatureCollection<GeoJsonLineFeature> {
  const activeCampuses = campuses.filter((c) => c.status === "ACTIVE");
  const features: GeoJsonLineFeature[] = [];

  for (const v of vendors) {
    if (v.total_orders_today <= 0 || v.vendor_status === "PAUSED") continue;
    const targetCampus =
      activeCampuses.find((c) => c.zone_id === v.zone_id) ?? activeCampuses[0];
    if (!targetCampus) continue;

    features.push({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: [
          [v.map_x, v.map_y],
          [targetCampus.map_x, targetCampus.map_y],
        ],
      },
      properties: {
        vendor_id: v.id,
        campus_code: targetCampus.short_code,
        pending_orders: Math.max(0, v.total_orders_today - v.completed_orders_today),
      },
    });
  }
  return { type: "FeatureCollection", features };
}

/**
 * Lớp GeoJSON 5 — Radar SLA cảnh báo đỏ các quán có đơn quá 5 phút chưa xác nhận.
 */
export function buildSlaRadarGeoJson(
  vendors: readonly SandboxVendorWithMetrics[]
): GeoJsonFeatureCollection<GeoJsonPointFeature> {
  return {
    type: "FeatureCollection",
    features: vendors
      .filter((v) => v.pending_over_5m_count > 0)
      .map((v) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [v.map_x, v.map_y] as [number, number] },
        properties: {
          vendor_id: v.id,
          name: v.short_name,
          overdue_count: v.pending_over_5m_count,
        },
      })),
  };
}
