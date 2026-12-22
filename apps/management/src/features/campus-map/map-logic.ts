import type { StyleSpecification } from "maplibre-gl";
import { evaluateBasketCapacity } from "@lhu-mini-mart/lhu-delivery-engine";
import type {
  Campus,
  CampusPreset,
  CampusStatus,
  MapBoundsConfig,
  PickupStation,
  ShipperCheckpoint,
  ShipperCheckpointType,
  ShipperStatus,
  VendorStatus,
} from "@lhu-mini-mart/shared-types";
import type { SandboxVendorWithMetrics } from "../../lib/sandbox-data";

export type MapViewMode = "ADMIN" | "VENDOR" | "SHIPPER";
export type MapTheme = "light" | "dark";
export type PinTargetKind = "CAMPUS" | "STATION" | "VENDOR";

export interface MapFilterState {
  readonly mode: MapViewMode;
  readonly campusStatusFilter: "ALL" | CampusStatus;
  readonly vendorStatusFilter: "ALL" | VendorStatus;
  readonly campusIdFilter: string | "ALL";
}

export interface VendorBadgeInfo {
  readonly dotColor: string;
  readonly bgClass: string;
  readonly statusLabel: string;
  readonly compactText: string;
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

export interface GeoJsonPolygonFeature {
  type: "Feature";
  geometry: { type: "Polygon"; coordinates: Array<Array<[number, number]>> };
  properties: Record<string, string | number | boolean>;
}

export interface GeoJsonFeatureCollection<
  F = GeoJsonPointFeature | GeoJsonLineFeature | GeoJsonPolygonFeature,
> {
  type: "FeatureCollection";
  features: F[];
}

export interface PinnableGeoEntity {
  readonly is_pinned: boolean;
  readonly map_x: number | null;
  readonly map_y: number | null;
}

export interface PinStudioItem {
  readonly kind: PinTargetKind;
  readonly id: string;
  readonly label: string;
  readonly sublabel: string;
  readonly is_pinned: boolean;
  readonly map_x: number | null;
  readonly map_y: number | null;
}

export interface ShipperMapInput {
  readonly id: string;
  readonly display_name: string;
  readonly campus_ids: readonly string[];
  readonly basket_capacity_units: number;
  readonly current_used_units: number;
  readonly status: ShipperStatus;
  readonly checkpoint_type?: ShipperCheckpointType | null;
  readonly checkpoint_target_id?: string | null;
  readonly checkpoint_target_kind?: "VENDOR" | "STATION" | null;
  readonly checkpoint_label?: string;
  readonly checkpoint_lng?: number | null;
  readonly checkpoint_lat?: number | null;
  readonly checkpoint_updated_at?: string | null;
}

export interface ShipperMapCheckpoint {
  readonly id: string;
  readonly shortName: string;
  readonly displayName: string;
  readonly usedUnits: number;
  readonly capacityUnits: number;
  readonly utilizationPct: number;
  readonly status: ShipperStatus;
  readonly statusText: string;
  readonly checkpointType?: ShipperCheckpointType | null;
  readonly targetId?: string | null;
  readonly targetKind?: "VENDOR" | "STATION" | null;
  readonly updatedAt?: string | null;
  readonly lng: number;
  readonly lat: number;
}

/**
 * Fallback mặc định vùng hoạt động Đại học Lạc Hồng (P. Bửu Long, TP. Biên Hòa, Đồng Nai).
 */
export const DEFAULT_LHU_MAP_BOUNDS: MapBoundsConfig = {
  center_lng: 106.7958,
  center_lat: 10.9566,
  zoom: 15.2,
  min_zoom: 13.5,
  max_zoom: 19,
  bounds: [
    [106.779, 10.943],
    [106.813, 10.971],
  ],
  polygon: [
    [106.7908, 10.9524],
    [106.7998, 10.9524],
    [106.8012, 10.9608],
    [106.7938, 10.9612],
    [106.7908, 10.9574],
    [106.7908, 10.9524],
  ],
};

/** Nguồn OpenFreeMap Vector Tiles (OpenMapTiles schema, 0đ, không cần API key). */
export const OPENFREEMAP_VECTOR_SOURCE_URL = "https://tiles.openfreemap.org/planet";
export const OPENFREEMAP_GLYPHS_URL = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";

/** Bảng màu chủ đạo cho Custom MapLibre Vector Style (Light Warm Cream & Dark Slate Navy). */
export const MAP_THEME_PALETTES = {
  light: {
    land: "#F4EFE6",
    building: "#E8E1D3",
    buildingOutline: "#DDD4C4",
    mainRoad: "#FFFFFF",
    mainRoadCasing: "#DDD4C4",
    minorRoad: "#FAF7F1",
    minorRoadCasing: "#E5DDD0",
    river: "#D2E2E6",
    green: "#E2EADB",
    roadLabel: "#665D4F",
    roadLabelHalo: "#FAF7F1",
    riverLabel: "#638490",
    riverLabelHalo: "#E9F2F4",
    spotlightMask: "#F5F7FA",
    spotlightMaskOpacity: 0.82,
    spotlightBorder: "#A89B87",
    routeLine: "#1F7A72",
  },
  dark: {
    land: "#0F172A",
    building: "#1E293B",
    buildingOutline: "#28364A",
    mainRoad: "#334155",
    mainRoadCasing: "#1E293B",
    minorRoad: "#1E293B",
    minorRoadCasing: "#162033",
    river: "#132A3E",
    green: "#13292D",
    roadLabel: "#94A3B8",
    roadLabelHalo: "#0F172A",
    riverLabel: "#6491AB",
    riverLabelHalo: "#132A3E",
    spotlightMask: "#0B1120",
    spotlightMaskOpacity: 0.78,
    spotlightBorder: "#1F7A72",
    routeLine: "#1F7A72",
  },
} as const;

/** Các class đường chính được phép hiện nhãn — ẩn toàn bộ tên hẻm / đường nội bộ nhỏ. */
const MAJOR_ROAD_CLASSES = ["motorway", "trunk", "primary", "secondary", "tertiary"];

/**
 * Kiểm tra cặp tọa độ WGS84 hợp lệ (lng = map_x, lat = map_y).
 */
export function isValidWgs84(
  lng: number | null | undefined,
  lat: number | null | undefined
): boolean {
  return (
    typeof lng === "number" &&
    typeof lat === "number" &&
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

/**
 * Quy tắc sạch bản đồ V3: CHỈ render điểm có `is_pinned === true` và tọa độ WGS84 hợp lệ.
 */
export function isPinnedOnMap<T extends PinnableGeoEntity>(
  entity: T
): entity is T & { readonly is_pinned: true; readonly map_x: number; readonly map_y: number } {
  return entity.is_pinned === true && isValidWgs84(entity.map_x, entity.map_y);
}

export function filterPinnedCampuses(campuses: readonly Campus[]) {
  return campuses.filter(isPinnedOnMap);
}

export function filterPinnedVendors(vendors: readonly SandboxVendorWithMetrics[]) {
  return vendors.filter(isPinnedOnMap);
}

export function filterPinnedStations(stations: readonly PickupStation[]) {
  return stations.filter(isPinnedOnMap);
}

export function formatCampusShortBadge(shortCode: Campus["short_code"]): string {
  return /^\d+$/.test(shortCode) ? `CS${shortCode}` : shortCode;
}

/**
 * Tạo liên kết mở vị trí trên Google Maps 0đ theo đúng chuẩn query lat,lng.
 */
export function buildGoogleMapsSearchUrl(lat: number, lng: number): string {
  const safeLat = Number(lat.toFixed(6));
  const safeLng = Number(lng.toFixed(6));
  return `https://www.google.com/maps/search/?api=1&query=${safeLat},${safeLng}`;
}

/**
 * Tạo Custom MapLibre Vector Style v3 (OpenFreeMap OpenMapTiles schema):
 * - Ẩn 100% lớp POI mặc định của OpenStreetMap (quán ngoài, trường học, bệnh viện, icon tạp, tên hẻm nhỏ).
 * - Chỉ giữ nền đất, mảng xanh, sông Đồng Nai, khối nhà kiến trúc, trục đường chính và nhãn sông/đường chính.
 */
export function createLhuVectorStyle(theme: MapTheme): StyleSpecification {
  const palette = MAP_THEME_PALETTES[theme];
  const isDark = theme === "dark";

  return {
    version: 8,
    name: isDark ? "LHU Dark Slate v3" : "LHU Warm Cream Spotlight v3",
    sources: {
      openmaptiles: {
        type: "vector",
        url: OPENFREEMAP_VECTOR_SOURCE_URL,
      },
    },
    glyphs: OPENFREEMAP_GLYPHS_URL,
    layers: [
      {
        id: "lhu-background",
        type: "background",
        paint: {
          "background-color": palette.land,
        },
      },
      {
        id: "lhu-landcover-green",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        filter: ["in", ["get", "class"], ["literal", ["wood", "grass", "wetland", "farmland"]]],
        paint: {
          "fill-color": palette.green,
          "fill-opacity": isDark ? 0.55 : 0.78,
        },
      },
      {
        id: "lhu-park",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "park",
        paint: {
          "fill-color": palette.green,
          "fill-opacity": isDark ? 0.65 : 0.85,
        },
      },
      {
        id: "lhu-landuse-green",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landuse",
        filter: [
          "in",
          ["get", "class"],
          ["literal", ["park", "cemetery", "pitch", "playground", "stadium", "recreation_ground"]],
        ],
        paint: {
          "fill-color": palette.green,
          "fill-opacity": isDark ? 0.5 : 0.72,
        },
      },
      {
        id: "lhu-water",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "water",
        paint: {
          "fill-color": palette.river,
        },
      },
      {
        id: "lhu-waterway",
        type: "line",
        source: "openmaptiles",
        "source-layer": "waterway",
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": palette.river,
          "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.5, 16, 5],
        },
      },
      {
        id: "lhu-buildings",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 13.5,
        paint: {
          "fill-color": palette.building,
          "fill-outline-color": palette.buildingOutline,
          "fill-opacity": isDark ? 0.9 : 0.95,
        },
      },
      {
        id: "lhu-roads-minor-casing",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 13.8,
        filter: [
          "all",
          ["==", ["geometry-type"], "LineString"],
          ["in", ["get", "class"], ["literal", ["minor", "service"]]],
        ],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": palette.minorRoadCasing,
          "line-width": ["interpolate", ["linear"], ["zoom"], 14, 2.2, 17, 7],
          "line-opacity": 0.75,
        },
      },
      {
        id: "lhu-roads-minor-fill",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 13.8,
        filter: [
          "all",
          ["==", ["geometry-type"], "LineString"],
          ["in", ["get", "class"], ["literal", ["minor", "service"]]],
        ],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": palette.minorRoad,
          "line-width": ["interpolate", ["linear"], ["zoom"], 14, 1.2, 17, 5],
          "line-opacity": 0.85,
        },
      },
      {
        id: "lhu-roads-major-casing",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: [
          "all",
          ["==", ["geometry-type"], "LineString"],
          ["in", ["get", "class"], ["literal", MAJOR_ROAD_CLASSES]],
        ],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": palette.mainRoadCasing,
          "line-width": ["interpolate", ["linear"], ["zoom"], 12, 4.5, 15, 9.5, 18, 17],
        },
      },
      {
        id: "lhu-roads-major-fill",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: [
          "all",
          ["==", ["geometry-type"], "LineString"],
          ["in", ["get", "class"], ["literal", MAJOR_ROAD_CLASSES]],
        ],
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": palette.mainRoad,
          "line-width": ["interpolate", ["linear"], ["zoom"], 12, 3, 15, 7, 18, 14],
        },
      },
      {
        id: "lhu-water-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "water_name",
        layout: {
          "symbol-placement": "line",
          "text-field": ["coalesce", ["get", "name:vi"], ["get", "name"]],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 13, 11, 16, 13.5],
          "text-letter-spacing": 0.08,
        },
        paint: {
          "text-color": palette.riverLabel,
          "text-halo-color": palette.riverLabelHalo,
          "text-halo-width": 1.2,
        },
      },
      {
        id: "lhu-roads-major-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "transportation_name",
        minzoom: 13.5,
        filter: ["in", ["get", "class"], ["literal", MAJOR_ROAD_CLASSES]],
        layout: {
          "symbol-placement": "line",
          "text-field": ["coalesce", ["get", "name:vi"], ["get", "name"]],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 13.5, 10.5, 16.5, 12.5],
          "text-max-angle": 30,
          "symbol-spacing": 320,
        },
        paint: {
          "text-color": palette.roadLabel,
          "text-halo-color": palette.roadLabelHalo,
          "text-halo-width": 1.6,
        },
      },
    ],
  };
}

/**
 * Chuẩn hóa vòng tọa độ khép kín theo chiều ngược kim đồng hồ (CCW) hoặc cùng chiều (CW).
 */
function ensureClosedRing(points: ReadonlyArray<[number, number]>): Array<[number, number]> {
  if (points.length === 0) return [];
  const ring = points.map((p): [number, number] => [p[0], p[1]]);
  const first = ring[0]!;
  const last = ring[ring.length - 1]!;
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([first[0], first[1]]);
  }
  return ring;
}

function signedRingArea(ring: ReadonlyArray<[number, number]>): number {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i]!;
    const [x2, y2] = ring[i + 1]!;
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

/**
 * Tạo đa giác bo tròn mềm mại quanh tập điểm để làm vùng sáng Spotlight đẹp mắt.
 */
function buildRoundedRectRing(
  minLng: number,
  minLat: number,
  maxLng: number,
  maxLat: number,
  padLng: number,
  padLat: number
): Array<[number, number]> {
  const x0 = minLng - padLng;
  const x1 = maxLng + padLng;
  const y0 = minLat - padLat;
  const y1 = maxLat + padLat;
  const rx = Math.min((x1 - x0) * 0.22, 0.0014);
  const ry = Math.min((y1 - y0) * 0.22, 0.0014);
  const steps = 5;

  const corners: Array<{ cx: number; cy: number; startAngle: number; endAngle: number }> = [
    { cx: x1 - rx, cy: y0 + ry, startAngle: -Math.PI / 2, endAngle: 0 },
    { cx: x1 - rx, cy: y1 - ry, startAngle: 0, endAngle: Math.PI / 2 },
    { cx: x0 + rx, cy: y1 - ry, startAngle: Math.PI / 2, endAngle: Math.PI },
    { cx: x0 + rx, cy: y0 + ry, startAngle: Math.PI, endAngle: (3 * Math.PI) / 2 },
  ];

  const ring: Array<[number, number]> = [];
  for (const corner of corners) {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = corner.startAngle + (corner.endAngle - corner.startAngle) * t;
      ring.push([
        Number((corner.cx + Math.cos(angle) * rx).toFixed(6)),
        Number((corner.cy + Math.sin(angle) * ry).toFixed(6)),
      ]);
    }
  }
  return ensureClosedRing(ring);
}

/**
 * Tính đa giác vùng sáng Spotlight bao quanh nhóm cơ sở đang chọn (hoặc toàn vùng LHU mặc định).
 */
export function computeSpotlightRing(
  campuses: readonly Campus[],
  selectedCampusIds?: readonly string[],
  mapBounds?: MapBoundsConfig | null
): Array<[number, number]> {
  const pinnedCampuses = filterPinnedCampuses(campuses);
  const selectedSet = new Set(selectedCampusIds ?? []);
  const focused =
    selectedSet.size > 0
      ? pinnedCampuses.filter((c) => selectedSet.has(c.id))
      : [];

  if (focused.length > 0) {
    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    for (const c of focused) {
      minLng = Math.min(minLng, c.map_x);
      maxLng = Math.max(maxLng, c.map_x);
      minLat = Math.min(minLat, c.map_y);
      maxLat = Math.max(maxLat, c.map_y);
    }
    const padLng = focused.length === 1 ? 0.0022 : 0.0018;
    const padLat = focused.length === 1 ? 0.0019 : 0.0016;
    return buildRoundedRectRing(minLng, minLat, maxLng, maxLat, padLng, padLat);
  }

  if (mapBounds?.polygon && mapBounds.polygon.length >= 3) {
    return ensureClosedRing(mapBounds.polygon);
  }

  if (pinnedCampuses.length > 0) {
    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    for (const c of pinnedCampuses) {
      minLng = Math.min(minLng, c.map_x);
      maxLng = Math.max(maxLng, c.map_x);
      minLat = Math.min(minLat, c.map_y);
      maxLat = Math.max(maxLat, c.map_y);
    }
    return buildRoundedRectRing(minLng, minLat, maxLng, maxLat, 0.0022, 0.0018);
  }

  return ensureClosedRing(DEFAULT_LHU_MAP_BOUNDS.polygon);
}

/**
 * Lớp Inverted Polygon Mask: che mờ phần bản đồ ngoài vùng Spotlight.
 * Outer ring bao trọn thế giới (CCW), inner hole là vùng Spotlight (CW).
 */
export function buildSpotlightMaskGeoJson(
  spotlightRing: ReadonlyArray<[number, number]>
): GeoJsonFeatureCollection<GeoJsonPolygonFeature> {
  const worldRing: Array<[number, number]> = [
    [-180, -85],
    [180, -85],
    [180, 85],
    [-180, 85],
    [-180, -85],
  ];

  const closedHole = ensureClosedRing(spotlightRing);
  if (closedHole.length < 4) {
    return { type: "FeatureCollection", features: [] };
  }

  // GeoJSON RFC 7946: outer ring CCW (area > 0), hole CW (area < 0)
  const holeClockwise = signedRingArea(closedHole) > 0 ? [...closedHole].reverse() : closedHole;

  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [worldRing, holeClockwise],
        },
        properties: { kind: "SPOTLIGHT_MASK" },
      },
    ],
  };
}

/**
 * Đường viền nét đứt mảnh bao quanh vùng sáng Spotlight.
 */
export function buildSpotlightOutlineGeoJson(
  spotlightRing: ReadonlyArray<[number, number]>
): GeoJsonFeatureCollection<GeoJsonLineFeature> {
  const closed = ensureClosedRing(spotlightRing);
  if (closed.length < 4) {
    return { type: "FeatureCollection", features: [] };
  }
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: closed,
        },
        properties: { kind: "SPOTLIGHT_OUTLINE" },
      },
    ],
  };
}

/**
 * Tính khung fitBounds `[sw, ne]` ôm khít nhóm cơ sở đang chọn (hoặc toàn bộ cơ sở đã gắn ghim).
 */
export function computeFitBoundsForCampuses(
  campuses: readonly Campus[],
  selectedCampusIds?: readonly string[],
  mapBounds?: MapBoundsConfig | null
): [[number, number], [number, number]] | null {
  const pinned = filterPinnedCampuses(campuses);
  const selectedSet = new Set(selectedCampusIds ?? []);
  const targets =
    selectedSet.size > 0
      ? pinned.filter((c) => selectedSet.has(c.id))
      : pinned;

  if (targets.length > 0) {
    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    for (const c of targets) {
      minLng = Math.min(minLng, c.map_x);
      maxLng = Math.max(maxLng, c.map_x);
      minLat = Math.min(minLat, c.map_y);
      maxLat = Math.max(maxLat, c.map_y);
    }
    const padLng = targets.length === 1 ? 0.0024 : 0.0018;
    const padLat = targets.length === 1 ? 0.002 : 0.0015;
    return [
      [Number((minLng - padLng).toFixed(6)), Number((minLat - padLat).toFixed(6))],
      [Number((maxLng + padLng).toFixed(6)), Number((maxLat + padLat).toFixed(6))],
    ];
  }

  if (mapBounds?.bounds) {
    return [
      [mapBounds.bounds[0][0], mapBounds.bounds[0][1]],
      [mapBounds.bounds[1][0], mapBounds.bounds[1][1]],
    ];
  }
  return null;
}

/**
 * Chuẩn hóa cấu hình `map_bounds` với fallback mặc định khu vực ĐH Lạc Hồng.
 */
export function resolveMapBoundsConfig(mapBounds?: MapBoundsConfig | null): {
  center: [number, number];
  zoom: number;
  minZoom: number;
  maxZoom: number;
  maxBounds: [[number, number], [number, number]];
  polygon: Array<[number, number]>;
} {
  const base = mapBounds ?? DEFAULT_LHU_MAP_BOUNDS;
  const centerLng = isValidWgs84(base.center_lng, base.center_lat)
    ? base.center_lng
    : DEFAULT_LHU_MAP_BOUNDS.center_lng;
  const centerLat = isValidWgs84(base.center_lng, base.center_lat)
    ? base.center_lat
    : DEFAULT_LHU_MAP_BOUNDS.center_lat;
  const minZoom = base.min_zoom ?? DEFAULT_LHU_MAP_BOUNDS.min_zoom ?? 13.5;
  const maxZoom = Math.max(minZoom + 1, base.max_zoom ?? DEFAULT_LHU_MAP_BOUNDS.max_zoom ?? 19);
  const zoom = Math.min(maxZoom, Math.max(minZoom, base.zoom || DEFAULT_LHU_MAP_BOUNDS.zoom));

  const fallbackBounds = DEFAULT_LHU_MAP_BOUNDS.bounds!;
  const maxBounds: [[number, number], [number, number]] =
    base.bounds &&
    isValidWgs84(base.bounds[0][0], base.bounds[0][1]) &&
    isValidWgs84(base.bounds[1][0], base.bounds[1][1]) &&
    base.bounds[0][0] < base.bounds[1][0] &&
    base.bounds[0][1] < base.bounds[1][1]
      ? [
          [base.bounds[0][0], base.bounds[0][1]],
          [base.bounds[1][0], base.bounds[1][1]],
        ]
      : [
          [fallbackBounds[0][0], fallbackBounds[0][1]],
          [fallbackBounds[1][0], fallbackBounds[1][1]],
        ];

  return {
    center: [centerLng, centerLat],
    zoom,
    minZoom,
    maxZoom,
    maxBounds,
    polygon:
      base.polygon && base.polygon.length >= 3
        ? ensureClosedRing(base.polygon)
        : ensureClosedRing(DEFAULT_LHU_MAP_BOUNDS.polygon),
  };
}

/**
 * Parse tọa độ từ Google Maps dạng `10.9554, 106.7982` hoặc link Google Maps
 * (`@lat,lng`, `!3dlat!4dlng`, `query=lat,lng`, `q=lat,lng`, `destination=lat,lng`).
 */
export function parseGoogleMapsCoordinates(input: string): { lat: number; lng: number } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const validate = (latStr: string, lngStr: string): { lat: number; lng: number } | null => {
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return {
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
    };
  };

  // 1. Ưu tiên tọa độ ghim chính xác trong URL Google Maps (!3dLAT!4dLNG)
  const bangMatch = trimmed.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/i);
  if (bangMatch?.[1] && bangMatch[2]) {
    const parsed = validate(bangMatch[1], bangMatch[2]);
    if (parsed) return parsed;
  }

  // 2. Link Google Maps chứa @lat,lng (VD: /@10.9554,106.7982,17z)
  const atMatch = trimmed.match(/@(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
  if (atMatch?.[1] && atMatch[2]) {
    const parsed = validate(atMatch[1], atMatch[2]);
    if (parsed) return parsed;
  }

  // 3. Query param (?q=lat,lng | query=lat,lng | destination=lat,lng | ll=lat,lng)
  const queryMatch = trimmed.match(
    /(?:[?&](?:q|query|destination|ll)=)(-?\d+(?:\.\d+)?)\s*(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i
  );
  if (queryMatch?.[1] && queryMatch[2]) {
    const parsed = validate(queryMatch[1], queryMatch[2]);
    if (parsed) return parsed;
  }

  // 4. Chuỗi tọa độ trực tiếp: "10.9554, 106.7982" hoặc "(10.9554, 106.7982)" hoặc "10.9554 106.7982"
  const plainMatch = trimmed.match(
    /^\(?\s*(-?\d{1,2}(?:\.\d+)?)\s*(?:°\s*[NS]?)?\s*[,\s;]+\s*(-?\d{1,3}(?:\.\d+)?)\s*(?:°\s*[EW]?)?\s*\)?$/i
  );
  if (plainMatch?.[1] && plainMatch[2]) {
    return validate(plainMatch[1], plainMatch[2]);
  }

  return null;
}

/**
 * Tạo danh sách đối tượng cho Pin Studio: luôn ưu tiên nhóm CHƯA CẮM GHIM lên đầu.
 */
export function buildPinStudioItems(
  campuses: readonly Campus[],
  stations: readonly PickupStation[],
  vendors: readonly SandboxVendorWithMetrics[]
): PinStudioItem[] {
  const campusCodeById = new Map(campuses.map((c) => [c.id, c.short_code]));

  const items: PinStudioItem[] = [
    ...campuses.map((c) => ({
      kind: "CAMPUS" as const,
      id: c.id,
      label: `Cơ sở ${c.short_code} — ${c.name}`,
      sublabel: c.status === "ACTIVE" ? "Cơ sở đang mở" : `Cơ sở (${c.status})`,
      is_pinned: isPinnedOnMap(c),
      map_x: c.map_x,
      map_y: c.map_y,
    })),
    ...stations.map((s) => ({
      kind: "STATION" as const,
      id: s.id,
      label: s.name,
      sublabel: `Trạm CS ${campusCodeById.get(s.campus_id) ?? "?"} · Ngăn ${s.compartments.join("-")}`,
      is_pinned: isPinnedOnMap(s),
      map_x: s.map_x,
      map_y: s.map_y,
    })),
    ...vendors.map((v) => ({
      kind: "VENDOR" as const,
      id: v.id,
      label: `${v.short_name} — ${v.name}`,
      sublabel:
        v.vendor_type === "LHU_INTERNAL"
          ? "Kho nội bộ LHU"
          : v.vendor_type === "STUDENT_SHOP"
            ? "Shop Sinh viên"
            : "Quán đối tác",
      is_pinned: isPinnedOnMap(v),
      map_x: v.map_x,
      map_y: v.map_y,
    })),
  ];

  const kindRank: Record<PinTargetKind, number> = { CAMPUS: 0, STATION: 1, VENDOR: 2 };
  return items.sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) {
      return a.is_pinned ? 1 : -1;
    }
    if (kindRank[a.kind] !== kindRank[b.kind]) {
      return kindRank[a.kind] - kindRank[b.kind];
    }
    return a.label.localeCompare(b.label, "vi");
  });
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
    if (filter.campusIdFilter !== "ALL" && c.id !== filter.campusIdFilter) {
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
    if (filter.campusIdFilter !== "ALL" && !v.campus_ids.includes(filter.campusIdFilter)) {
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
 * 2. Giỏ xe Shipper đạt >= 85% sức chứa quy đổi.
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

/**
 * Lớp GeoJSON Heatmap mật độ đơn hàng (chỉ gồm các điểm đã gắn ghim `is_pinned === true`).
 */
export function buildHeatmapGeoJson(
  campuses: readonly Campus[],
  vendors: readonly SandboxVendorWithMetrics[]
): GeoJsonFeatureCollection<GeoJsonPointFeature> {
  const features: GeoJsonPointFeature[] = [];
  for (const v of filterPinnedVendors(vendors)) {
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
  for (const c of filterPinnedCampuses(campuses)) {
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
 * Lớp GeoJSON Tuyến gom hàng Shipper (đường nét đứt xanh ngọc `#1F7A72`):
 * Nối Quán có đơn (đã gắn ghim) → Trạm nhận hàng Ngăn A–F tương ứng (fallback sang Cơ sở ACTIVE nếu chưa có Trạm).
 */
export function buildPickupRoutesGeoJson(
  campuses: readonly Campus[],
  vendors: readonly SandboxVendorWithMetrics[],
  stations: readonly PickupStation[] = []
): GeoJsonFeatureCollection<GeoJsonLineFeature> {
  const pinnedStations = filterPinnedStations(stations).filter((s) => s.status !== "CLOSED");
  const activeCampuses = filterPinnedCampuses(campuses).filter((c) => c.status === "ACTIVE");
  const campusCodeById = new Map(campuses.map((c) => [c.id, c.short_code]));
  const features: GeoJsonLineFeature[] = [];

  for (const v of filterPinnedVendors(vendors)) {
    if (v.total_orders_today <= 0 || v.vendor_status === "PAUSED") continue;

    // Ưu tiên nối tới Trạm nhận hàng thuộc cơ sở mà quán phục vụ
    const targetStation =
      pinnedStations.find((s) => v.campus_ids.includes(s.campus_id)) ?? pinnedStations[0];

    if (targetStation) {
      features.push({
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: [
            [v.map_x, v.map_y],
            [targetStation.map_x, targetStation.map_y],
          ],
        },
        properties: {
          vendor_id: v.id,
          station_id: targetStation.id,
          campus_code: campusCodeById.get(targetStation.campus_id) ?? "",
          target_kind: "STATION",
          pending_orders: Math.max(0, v.total_orders_today - v.completed_orders_today),
        },
      });
      continue;
    }

    const targetCampus =
      activeCampuses.find((c) => v.campus_ids.includes(c.id)) ?? activeCampuses[0];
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
        target_kind: "CAMPUS",
        pending_orders: Math.max(0, v.total_orders_today - v.completed_orders_today),
      },
    });
  }
  return { type: "FeatureCollection", features };
}

/**
 * Lớp GeoJSON Radar SLA cảnh báo đỏ các quán đã gắn ghim có đơn quá 5 phút chưa xác nhận.
 */
export function buildSlaRadarGeoJson(
  vendors: readonly SandboxVendorWithMetrics[]
): GeoJsonFeatureCollection<GeoJsonPointFeature> {
  return {
    type: "FeatureCollection",
    features: filterPinnedVendors(vendors)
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

const VALID_CHECKPOINT_TYPES = new Set<ShipperCheckpointType>([
  "COLLECTING_AT_VENDOR",
  "COLLECTED_VENDOR",
  "HEADING_TO_STATION",
  "AT_STATION",
]);

/**
 * Chuẩn hóa nhãn mốc trạng thái Shipper tiếng Việt (không dùng GPS nền liên tục).
 */
export function formatShipperCheckpointStageLabel(
  checkpointType: ShipperCheckpointType | null | undefined,
  targetName?: string
): string {
  const target = targetName?.trim();
  switch (checkpointType) {
    case "COLLECTING_AT_VENDOR":
      return target ? `Đang gom tại ${target}` : "Đang gom tại quán";
    case "COLLECTED_VENDOR":
      return target ? `Đã lấy xong tại ${target}` : "Đã lấy xong hàng";
    case "HEADING_TO_STATION":
      return target ? `Đang về ${target}` : "Đang về trạm phát hàng";
    case "AT_STATION":
      return target ? `Đang đứng ${target}` : "Đang đứng trạm phát hàng";
    default:
      return "Đang hoạt động";
  }
}

/**
 * Định dạng giờ cập nhật checkpoint ngắn gọn dạng `HH:mm` (hoặc rỗng nếu chưa có).
 */
export function formatCheckpointTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Parse sự kiện SSE `SHIPPER_CHECKPOINT` (hỗ trợ cả envelope bọc `data.data` từ FastAPI event_bus
 * lẫn payload phẳng trong kiểm thử).
 */
export function parseShipperCheckpointSseEvent(evt: {
  event: string;
  data: Record<string, unknown>;
}): ShipperCheckpoint | null {
  if (evt.event !== "SHIPPER_CHECKPOINT") return null;
  const raw =
    typeof evt.data.data === "object" && evt.data.data !== null
      ? (evt.data.data as Record<string, unknown>)
      : evt.data;

  const shipperId = typeof raw.shipper_id === "string" ? raw.shipper_id : "";
  const checkpointType =
    typeof raw.checkpoint_type === "string" &&
    VALID_CHECKPOINT_TYPES.has(raw.checkpoint_type as ShipperCheckpointType)
      ? (raw.checkpoint_type as ShipperCheckpointType)
      : null;
  const targetId = typeof raw.target_id === "string" ? raw.target_id : "";
  if (!shipperId || !checkpointType || !targetId) return null;

  const targetKind: "VENDOR" | "STATION" =
    raw.target_kind === "VENDOR" || raw.target_kind === "STATION"
      ? raw.target_kind
      : checkpointType === "COLLECTING_AT_VENDOR" || checkpointType === "COLLECTED_VENDOR"
        ? "VENDOR"
        : "STATION";

  const targetName =
    typeof raw.target_name === "string" && raw.target_name.trim()
      ? raw.target_name.trim()
      : targetKind === "VENDOR"
        ? "Quán đối tác"
        : "Trạm phát hàng";

  const label =
    typeof raw.label === "string" && raw.label.trim()
      ? raw.label.trim()
      : formatShipperCheckpointStageLabel(checkpointType, targetName);

  const lat = typeof raw.lat === "number" && Number.isFinite(raw.lat) ? raw.lat : null;
  const lng = typeof raw.lng === "number" && Number.isFinite(raw.lng) ? raw.lng : null;
  const usedUnits =
    typeof raw.basket_used_units === "number" && Number.isFinite(raw.basket_used_units)
      ? Math.max(0, Math.round(raw.basket_used_units))
      : 0;
  const capacityUnits =
    typeof raw.basket_capacity_units === "number" && Number.isFinite(raw.basket_capacity_units)
      ? Math.max(1, Math.round(raw.basket_capacity_units))
      : 30;
  const updatedAt =
    typeof raw.updated_at === "string" && raw.updated_at.trim()
      ? raw.updated_at
      : new Date().toISOString();

  return {
    shipper_id: shipperId,
    checkpoint_type: checkpointType,
    target_id: targetId,
    target_kind: targetKind,
    target_name: targetName,
    label,
    lat,
    lng,
    basket_used_units: usedUnits,
    basket_capacity_units: capacityUnits,
    updated_at: updatedAt,
  };
}

/**
 * Hợp nhất mốc checkpoint SSE mới nhất vào danh sách `ShipperMapInput` để huy hiệu Shipper
 * tự di chuyển tới đúng ghim Quán hoặc Trạm tương ứng kèm thời gian cập nhật.
 */
export function applyShipperCheckpointsToMapInputs(
  shippers: readonly ShipperMapInput[],
  liveCheckpoints: Readonly<Record<string, ShipperCheckpoint>>,
  vendors: readonly SandboxVendorWithMetrics[],
  stations: readonly PickupStation[]
): ShipperMapInput[] {
  const vendorById = new Map(vendors.map((v) => [v.id, v]));
  const stationById = new Map(stations.map((st) => [st.id, st]));

  return shippers.map((s) => {
    const cp = liveCheckpoints[s.id];
    if (!cp) return s;

    let lng = cp.lng;
    let lat = cp.lat;
    if (!isValidWgs84(lng, lat)) {
      if (cp.target_kind === "VENDOR") {
        const v = vendorById.get(cp.target_id);
        if (v && isValidWgs84(v.map_x, v.map_y)) {
          lng = v.map_x;
          lat = v.map_y;
        }
      } else {
        const st = stationById.get(cp.target_id);
        if (st && isValidWgs84(st.map_x, st.map_y)) {
          lng = st.map_x;
          lat = st.map_y;
        }
      }
    }

    return {
      ...s,
      status: s.status === "OFFLINE" ? "ON_DUTY" : "ON_DUTY",
      current_used_units: cp.basket_used_units,
      basket_capacity_units: cp.basket_capacity_units,
      checkpoint_type: cp.checkpoint_type,
      checkpoint_target_id: cp.target_id,
      checkpoint_target_kind: cp.target_kind,
      checkpoint_label: cp.label,
      checkpoint_lng: lng,
      checkpoint_lat: lat,
      checkpoint_updated_at: cp.updated_at,
    };
  });
}

/**
 * Định vị huy hiệu Shipper theo điểm mốc (checkpoint) — không cần GPS liên tục.
 * Ưu tiên tọa độ checkpoint có sẵn (từ SSE) hoặc ghim Quán/Trạm theo `checkpoint_target_id`;
 * nếu chưa có thì bám theo Quán đang gom hoặc Trạm/Cơ sở được phân công.
 */
export function buildShipperCheckpoints(
  shippers: readonly ShipperMapInput[],
  campuses: readonly Campus[],
  stations: readonly PickupStation[],
  vendors: readonly SandboxVendorWithMetrics[]
): ShipperMapCheckpoint[] {
  const pinnedStations = filterPinnedStations(stations);
  const pinnedVendors = filterPinnedVendors(vendors);
  const pinnedCampuses = filterPinnedCampuses(campuses);
  const campusCodeById = new Map(campuses.map((c) => [c.id, c.short_code]));
  const pinnedVendorById = new Map(pinnedVendors.map((v) => [v.id, v]));
  const pinnedStationById = new Map(pinnedStations.map((st) => [st.id, st]));

  const results: ShipperMapCheckpoint[] = [];

  for (const s of shippers) {
    if (s.status === "OFFLINE") continue;
    const shortName = s.display_name.split("—")[0]?.trim() || s.display_name;
    const utilizationPct =
      s.basket_capacity_units > 0
        ? Math.round((s.current_used_units / s.basket_capacity_units) * 100)
        : 0;

    // 1. Ưu tiên tuyệt đối tọa độ checkpoint SSE trực tiếp
    if (
      typeof s.checkpoint_lng === "number" &&
      typeof s.checkpoint_lat === "number" &&
      isValidWgs84(s.checkpoint_lng, s.checkpoint_lat)
    ) {
      results.push({
        id: s.id,
        shortName,
        displayName: s.display_name,
        usedUnits: s.current_used_units,
        capacityUnits: s.basket_capacity_units,
        utilizationPct,
        status: s.status,
        statusText:
          s.checkpoint_label ??
          (s.checkpoint_type
            ? formatShipperCheckpointStageLabel(s.checkpoint_type)
            : s.status === "ON_DUTY"
              ? "Đang giao đợt"
              : "Sẵn sàng"),
        checkpointType: s.checkpoint_type ?? null,
        targetId: s.checkpoint_target_id ?? null,
        targetKind: s.checkpoint_target_kind ?? null,
        updatedAt: s.checkpoint_updated_at ?? null,
        lng: s.checkpoint_lng,
        lat: s.checkpoint_lat,
      });
      continue;
    }

    // 2. Nếu có target_id từ checkpoint nhưng payload chưa kèm lat/lng, tự bắt vào ghim Quán hoặc Trạm
    if (s.checkpoint_target_id) {
      const targetAnchor =
        s.checkpoint_target_kind === "VENDOR"
          ? pinnedVendorById.get(s.checkpoint_target_id)
          : s.checkpoint_target_kind === "STATION"
            ? pinnedStationById.get(s.checkpoint_target_id)
            : pinnedVendorById.get(s.checkpoint_target_id) ??
              pinnedStationById.get(s.checkpoint_target_id);
      if (targetAnchor) {
        results.push({
          id: s.id,
          shortName,
          displayName: s.display_name,
          usedUnits: s.current_used_units,
          capacityUnits: s.basket_capacity_units,
          utilizationPct,
          status: s.status,
          statusText:
            s.checkpoint_label ?? formatShipperCheckpointStageLabel(s.checkpoint_type),
          checkpointType: s.checkpoint_type ?? null,
          targetId: s.checkpoint_target_id,
          targetKind: s.checkpoint_target_kind ?? null,
          updatedAt: s.checkpoint_updated_at ?? null,
          lng: targetAnchor.map_x,
          lat: targetAnchor.map_y,
        });
        continue;
      }
    }

    const matchingStation = pinnedStations.find((st) => s.campus_ids.includes(st.campus_id));
    const matchingVendor = pinnedVendors.find(
      (v) => v.total_orders_today > 0 && v.campus_ids.some((cid) => s.campus_ids.includes(cid))
    );
    const matchingCampus = pinnedCampuses.find((c) => s.campus_ids.includes(c.id));

    if (s.status === "ON_DUTY" && matchingVendor && matchingStation) {
      const midLng = Number(((matchingVendor.map_x + matchingStation.map_x) / 2 + 0.00025).toFixed(6));
      const midLat = Number(((matchingVendor.map_y + matchingStation.map_y) / 2 - 0.00018).toFixed(6));
      const csCode = campusCodeById.get(matchingStation.campus_id) ?? "";
      results.push({
        id: s.id,
        shortName,
        displayName: s.display_name,
        usedUnits: s.current_used_units,
        capacityUnits: s.basket_capacity_units,
        utilizationPct,
        status: s.status,
        statusText:
          s.checkpoint_label ?? `Đang gom tại ${matchingVendor.short_name} → Trạm CS${csCode}`,
        checkpointType: s.checkpoint_type ?? null,
        targetId: s.checkpoint_target_id ?? null,
        targetKind: s.checkpoint_target_kind ?? null,
        updatedAt: s.checkpoint_updated_at ?? null,
        lng: midLng,
        lat: midLat,
      });
      continue;
    }

    const anchor = matchingStation ?? matchingVendor ?? matchingCampus;
    if (!anchor) continue;

    const csCode =
      matchingStation
        ? campusCodeById.get(matchingStation.campus_id) ?? ""
        : matchingCampus?.short_code ?? "";
    results.push({
      id: s.id,
      shortName,
      displayName: s.display_name,
      usedUnits: s.current_used_units,
      capacityUnits: s.basket_capacity_units,
      utilizationPct,
      status: s.status,
      statusText:
        s.checkpoint_label ??
        (s.status === "ON_DUTY"
          ? `Đang gom → Trạm CS${csCode}`
          : `Chờ tại Trạm CS${csCode}`),
      checkpointType: s.checkpoint_type ?? null,
      targetId: s.checkpoint_target_id ?? null,
      targetKind: s.checkpoint_target_kind ?? null,
      updatedAt: s.checkpoint_updated_at ?? null,
      lng: Number((anchor.map_x + 0.0003).toFixed(6)),
      lat: Number((anchor.map_y - 0.00025).toFixed(6)),
    });
  }

  return results;
}

/**
 * Chuẩn hóa nhãn ngắn hiển thị trên thẻ lưới 3×3 Campus-First (`CS 1`..`CS 6`, `CS D`, `CS K`, `CS T`).
 */
export function formatCampusCardCode(shortCode: Campus["short_code"]): string {
  return `CS ${shortCode}`;
}

/**
 * Bật/tắt 1 cơ sở trong danh sách multi-select `selectedCampusIds`.
 */
export function toggleCampusSelection(
  selectedCampusIds: readonly string[],
  campusId: string
): string[] {
  if (selectedCampusIds.includes(campusId)) {
    return selectedCampusIds.filter((id) => id !== campusId);
  }
  return [...selectedCampusIds, campusId];
}

/**
 * Kiểm tra xem 1 preset nhóm cơ sở có đang khớp hoàn toàn với `selectedCampusIds` hiện tại không.
 */
export function isCampusPresetActive(
  preset: Pick<CampusPreset, "campus_ids">,
  selectedCampusIds: readonly string[]
): boolean {
  if (preset.campus_ids.length === 0 || preset.campus_ids.length !== selectedCampusIds.length) {
    return false;
  }
  const selectedSet = new Set(selectedCampusIds);
  return preset.campus_ids.every((id) => selectedSet.has(id));
}

/**
 * Lọc Quán theo danh sách `selectedCampusIds` (rỗng = hiển thị tất cả).
 */
export function filterVendorsByCampuses<T extends { readonly campus_ids: readonly string[] }>(
  vendors: readonly T[],
  selectedCampusIds: readonly string[]
): T[] {
  if (selectedCampusIds.length === 0) return [...vendors];
  const selectedSet = new Set(selectedCampusIds);
  return vendors.filter((v) => v.campus_ids.some((cid) => selectedSet.has(cid)));
}

/**
 * Lọc Trạm nhận hàng theo `selectedCampusIds` (rỗng = hiển thị tất cả).
 */
export function filterStationsByCampuses(
  stations: readonly PickupStation[],
  selectedCampusIds: readonly string[]
): PickupStation[] {
  if (selectedCampusIds.length === 0) return [...stations];
  const selectedSet = new Set(selectedCampusIds);
  return stations.filter((s) => selectedSet.has(s.campus_id));
}

/**
 * Lọc Shipper theo `selectedCampusIds` (rỗng = hiển thị tất cả).
 */
export function filterShippersByCampuses<T extends { readonly campus_ids: readonly string[] }>(
  shippers: readonly T[],
  selectedCampusIds: readonly string[]
): T[] {
  if (selectedCampusIds.length === 0) return [...shippers];
  const selectedSet = new Set(selectedCampusIds);
  return shippers.filter((s) => s.campus_ids.some((cid) => selectedSet.has(cid)));
}

/**
 * Hiển thị danh sách cơ sở Shipper phụ trách dạng `CS 3 · CS D · CS K` theo mô hình Campus-First.
 */
export function formatShipperCampusSummary(
  campusIds: readonly string[],
  campuses: readonly Campus[]
): string {
  const byId = new Map(campuses.map((c) => [c.id, c.short_code]));
  const labels = campusIds
    .map((id) => byId.get(id))
    .filter((code): code is Campus["short_code"] => Boolean(code))
    .map((code) => formatCampusCardCode(code));
  return labels.length > 0 ? labels.join(" · ") : "Chưa gán cơ sở";
}

/**
 * Tính số đơn đang chạy trên từng cơ sở từ dữ liệu Quán & Đơn hàng thực tế để hiện lên lưới 3×3.
 */
export function computeCampusActiveOrderCounts(
  campuses: readonly Campus[],
  vendors: readonly SandboxVendorWithMetrics[],
  orderCampusShortCodes: readonly string[] = []
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const c of campuses) {
    counts[c.id] = 0;
  }

  // Cộng dồn từ số đơn thực tế theo short_code trên tem đơn nếu có
  const idByCode = new Map(campuses.map((c) => [c.short_code, c.id]));
  for (const code of orderCampusShortCodes) {
    const cid = idByCode.get(code as Campus["short_code"]);
    if (cid) {
      counts[cid] = (counts[cid] ?? 0) + 1;
    }
  }

  // Nếu chưa có đơn trực tiếp, phân bổ theo công suất đơn trong ngày của quán phục vụ cơ sở đó
  for (const v of vendors) {
    if (v.total_orders_today <= 0 || v.campus_ids.length === 0) continue;
    const share = Math.max(1, Math.round(v.total_orders_today / v.campus_ids.length));
    for (const cid of v.campus_ids) {
      if (cid in counts) {
        counts[cid] = (counts[cid] ?? 0) + share;
      }
    }
  }

  return counts;
}
