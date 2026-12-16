import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl, { type StyleSpecification } from "maplibre-gl";
import {
  ExternalLink,
  Flame,
  Layers,
  Lock,
  MapPin,
  Moon,
  Navigation,
  PhoneCall,
  Radar,
  Route,
  Store,
  Sun,
  Unlock,
  X,
} from "lucide-react";
import type { Campus, VendorStatus } from "@lhu-mini-mart/shared-types";
import { buildGoogleMapsDirectionUrl } from "../../lib/format";
import type { SandboxVendorWithMetrics } from "../../lib/sandbox-data";
import {
  buildHeatmapGeoJson,
  buildPickupRoutesGeoJson,
  buildSlaRadarGeoJson,
  buildVendorBadge,
} from "./map-logic";

type MapTheme = "light" | "dark";

interface MapLayerToggles {
  campuses: boolean;
  vendors: boolean;
  heatmap: boolean;
  routes: boolean;
  slaRadar: boolean;
}

interface LhuCampusMapProps {
  readonly campuses: readonly Campus[];
  readonly vendors: readonly SandboxVendorWithMetrics[];
  readonly theme?: MapTheme;
  readonly onThemeChange?: (next: MapTheme) => void;
  readonly onToggleCampusStatus?: (campus: Campus) => void;
  readonly onUpdateVendorStatus?: (vendorId: string, nextStatus: VendorStatus) => void;
  readonly onHybridConfirmVendor?: (vendorId: string) => void;
}

function createMapStyle(theme: MapTheme): StyleSpecification {
  const isDark = theme === "dark";
  return {
    version: 8,
    name: isDark ? "LHU Tactical Dark" : "LHU Cool Blueprint Light",
    sources: {
      "base-tiles": {
        type: "raster",
        tiles: isDark
          ? [
              "https://a.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png",
              "https://b.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png",
            ]
          : ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        attribution: "© OpenStreetMap / CARTO · MapLibre GL JS",
      },
    },
    layers: [
      {
        id: "base-layer",
        type: "raster",
        source: "base-tiles",
        paint: isDark
          ? { "raster-contrast": 0.12, "raster-brightness-max": 0.85 }
          : {
              "raster-saturation": -0.7,
              "raster-contrast": -0.08,
              "raster-brightness-min": 0.22,
            },
      },
    ],
  };
}

const LHU_CENTER: [number, number] = [106.7955, 10.9558];

const VENDOR_MARKER_OFFSETS: ReadonlyArray<[number, number]> = [
  [0, -26],
  [0, 24],
  [28, -16],
  [-28, 18],
];

export function LhuCampusMap({
  campuses,
  vendors,
  theme: controlledTheme,
  onThemeChange,
  onToggleCampusStatus,
  onUpdateVendorStatus,
  onHybridConfirmVendor,
}: LhuCampusMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  const [internalTheme, setInternalTheme] = useState<MapTheme>("dark");
  const activeTheme = controlledTheme ?? internalTheme;

  const [webglFallback, setWebglFallback] = useState(false);
  const [compactLabels, setCompactLabels] = useState(true);
  const [layers, setLayers] = useState<MapLayerToggles>({
    campuses: true,
    vendors: true,
    heatmap: true,
    routes: true,
    slaRadar: true,
  });
  const [selectedVendorId, setSelectedVendorId] = useState<string | null>(null);
  const [selectedCampusId, setSelectedCampusId] = useState<string | null>(null);

  const selectedVendor = useMemo(
    () => vendors.find((v) => v.id === selectedVendorId) ?? null,
    [vendors, selectedVendorId]
  );

  const selectedCampus = useMemo(
    () => campuses.find((c) => c.id === selectedCampusId) ?? null,
    [campuses, selectedCampusId]
  );

  const heatmapGeoJson = useMemo(() => buildHeatmapGeoJson(campuses, vendors), [campuses, vendors]);
  const routesGeoJson = useMemo(
    () => buildPickupRoutesGeoJson(campuses, vendors),
    [campuses, vendors]
  );
  const slaGeoJson = useMemo(() => buildSlaRadarGeoJson(vendors), [vendors]);

  function handleToggleTheme() {
    const next: MapTheme = activeTheme === "dark" ? "light" : "dark";
    setInternalTheme(next);
    onThemeChange?.(next);
  }

  // Khởi tạo / đổi style MapLibre GL JS khi theme thay đổi
  useEffect(() => {
    if (!containerRef.current) return;

    try {
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: createMapStyle(activeTheme),
        center: LHU_CENTER,
        zoom: 14.5,
        minZoom: 13.2,
        maxZoom: 18,
      });

      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
      mapRef.current = map;

      return () => {
        for (const m of markersRef.current) m.remove();
        markersRef.current = [];
        map.remove();
        mapRef.current = null;
      };
    } catch {
      setWebglFallback(true);
      return undefined;
    }
  }, [activeTheme]);

  // Đồng bộ 3 lớp GeoJSON native (Heatmap, Tuyến gom, Radar SLA)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || webglFallback) return;

    const applyGeoJsonLayers = () => {
      // 1. Heatmap mật độ đơn
      const heatSrc = map.getSource("lhu-heatmap") as maplibregl.GeoJSONSource | undefined;
      if (heatSrc) {
        heatSrc.setData(heatmapGeoJson as unknown as GeoJSON.GeoJSON);
      } else {
        map.addSource("lhu-heatmap", {
          type: "geojson",
          data: heatmapGeoJson as unknown as GeoJSON.GeoJSON,
        });
        map.addLayer({
          id: "lhu-heatmap-layer",
          type: "heatmap",
          source: "lhu-heatmap",
          paint: {
            "heatmap-weight": ["get", "weight"],
            "heatmap-intensity": 1.15,
            "heatmap-radius": 38,
            "heatmap-opacity": 0.55,
            "heatmap-color": [
              "interpolate",
              ["linear"],
              ["heatmap-density"],
              0,
              "rgba(31,122,114,0)",
              0.3,
              "rgba(31,122,114,0.45)",
              0.65,
              "rgba(217,138,31,0.7)",
              1,
              "rgba(216,90,42,0.92)",
            ],
          },
        });
      }
      if (map.getLayer("lhu-heatmap-layer")) {
        map.setLayoutProperty(
          "lhu-heatmap-layer",
          "visibility",
          layers.heatmap ? "visible" : "none"
        );
      }

      // 2. Tuyến gom Shipper (LineString nét đứt)
      const routeSrc = map.getSource("lhu-routes") as maplibregl.GeoJSONSource | undefined;
      if (routeSrc) {
        routeSrc.setData(routesGeoJson as unknown as GeoJSON.GeoJSON);
      } else {
        map.addSource("lhu-routes", {
          type: "geojson",
          data: routesGeoJson as unknown as GeoJSON.GeoJSON,
        });
        map.addLayer({
          id: "lhu-routes-layer",
          type: "line",
          source: "lhu-routes",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": activeTheme === "dark" ? "#F8B08E" : "#D85A2A",
            "line-width": 2.5,
            "line-dasharray": [2, 2],
            "line-opacity": 0.85,
          },
        });
      }
      if (map.getLayer("lhu-routes-layer")) {
        map.setLayoutProperty(
          "lhu-routes-layer",
          "visibility",
          layers.routes ? "visible" : "none"
        );
      }

      // 3. Radar SLA cảnh báo đỏ (quán trễ >5p)
      const slaSrc = map.getSource("lhu-sla-radar") as maplibregl.GeoJSONSource | undefined;
      if (slaSrc) {
        slaSrc.setData(slaGeoJson as unknown as GeoJSON.GeoJSON);
      } else {
        map.addSource("lhu-sla-radar", {
          type: "geojson",
          data: slaGeoJson as unknown as GeoJSON.GeoJSON,
        });
        map.addLayer({
          id: "lhu-sla-radar-layer",
          type: "circle",
          source: "lhu-sla-radar",
          paint: {
            "circle-radius": 26,
            "circle-color": "rgba(220,38,38,0.22)",
            "circle-stroke-width": 2,
            "circle-stroke-color": "#EF4444",
          },
        });
      }
      if (map.getLayer("lhu-sla-radar-layer")) {
        map.setLayoutProperty(
          "lhu-sla-radar-layer",
          "visibility",
          layers.slaRadar ? "visible" : "none"
        );
      }
    };

    if (map.isStyleLoaded()) {
      applyGeoJsonLayers();
    } else {
      map.once("load", applyGeoJsonLayers);
    }
  }, [activeTheme, heatmapGeoJson, layers.heatmap, layers.routes, layers.slaRadar, routesGeoJson, slaGeoJson, webglFallback]);

  // Đồng bộ 2 lớp Marker tương tác (9 Cơ sở & Quán/Shop)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || webglFallback) return;

    for (const m of markersRef.current) m.remove();
    markersRef.current = [];

    if (layers.campuses) {
      for (const campus of campuses) {
        const el = document.createElement("button");
        el.type = "button";
        el.className =
          campus.status === "ACTIVE"
            ? "flex items-center gap-1 rounded-full border-2 border-[#D85A2A] bg-[#16213E] px-2.5 py-0.5 text-[11px] font-black text-white shadow-md hover:scale-105 transition cursor-pointer"
            : "flex items-center gap-1 rounded-full border border-[#C2D1E3] bg-[#FAF9F5]/90 px-2 py-0.5 text-[10px] font-bold text-[#52607A] shadow-xs cursor-pointer";
        el.textContent =
          campus.status === "ACTIVE" ? `CS ${campus.short_code}` : `🔒 CS ${campus.short_code}`;
        el.title = `${campus.name} (${campus.status})`;
        el.onclick = () => {
          setSelectedVendorId(null);
          setSelectedCampusId(campus.id);
        };

        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([campus.map_x, campus.map_y])
          .addTo(map);
        markersRef.current.push(marker);
      }
    }

    if (layers.vendors) {
      vendors.forEach((vendor, index) => {
        const badge = buildVendorBadge(vendor);
        const el = document.createElement("button");
        el.type = "button";
        const labelText = compactLabels
          ? `${vendor.completed_orders_today}/${vendor.total_orders_today}`
          : badge.compactText;
        el.className = `flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-extrabold shadow-md hover:scale-105 transition cursor-pointer ${badge.bgClass}`;
        el.innerHTML = `<span style="width:7px;height:7px;border-radius:9999px;background:${badge.dotColor};display:inline-block;flex-shrink:0;"></span><span>${labelText}</span>`;
        el.title = `${vendor.name} — ${badge.statusLabel}`;
        el.onclick = () => {
          setSelectedCampusId(null);
          setSelectedVendorId(vendor.id);
        };

        const offset = VENDOR_MARKER_OFFSETS[index % VENDOR_MARKER_OFFSETS.length]!;
        const marker = new maplibregl.Marker({ element: el, offset })
          .setLngLat([vendor.map_x, vendor.map_y])
          .addTo(map);
        markersRef.current.push(marker);
      });
    }
  }, [campuses, vendors, webglFallback, compactLabels, layers.campuses, layers.vendors, activeTheme]);

  const isDark = activeTheme === "dark";

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border shadow-sm ${
        isDark
          ? "border-[#2A3B63] bg-[#0F172A]"
          : "border-[#D8E2EE] bg-[#FAF9F5]"
      }`}
    >
      {/* Thanh công cụ Tech Map v2: 5 lớp GeoJSON + Dark/Light + Thu gọn nhãn */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5 text-[11px] ${
          isDark
            ? "border-[#233256] bg-[#16213E] text-[#D5DFEE]"
            : "border-[#D8E2EE] bg-[#FAF9F5] text-[#16213E]"
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 font-extrabold uppercase tracking-wider text-[#D85A2A]">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />5 Lớp:
          </span>
          {(
            [
              ["campuses", "9 Cơ sở", MapPin],
              ["vendors", "Quán/Shop", Store],
              ["heatmap", "Heatmap", Flame],
              ["routes", "Tuyến gom", Route],
              ["slaRadar", `SLA (${slaGeoJson.features.length})`, Radar],
            ] as const
          ).map(([key, label, Icon]) => {
            const on = layers[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => setLayers((prev) => ({ ...prev, [key]: !prev[key] }))}
                className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-bold transition ${
                  on
                    ? key === "slaRadar" && slaGeoJson.features.length > 0
                      ? "border-red-500 bg-red-600 text-white"
                      : "border-[#D85A2A] bg-[#D85A2A] text-white"
                    : isDark
                      ? "border-white/15 bg-white/5 text-[#A6B6D4] hover:text-white"
                      : "border-[#D8E2EE] bg-white text-[#52607A]"
                }`}
              >
                <Icon className="h-3 w-3" aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCompactLabels((v) => !v)}
            className={`h-7 rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
              isDark
                ? "border-white/15 bg-white/8 text-white hover:border-[#D85A2A]"
                : "border-[#D8E2EE] bg-white text-[#16213E] hover:border-[#16213E]"
            }`}
          >
            {compactLabels ? "Hiện tên quán" : "Thu gọn"}
          </button>

          <button
            type="button"
            onClick={handleToggleTheme}
            className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
              isDark
                ? "border-[#F6DCA8]/30 bg-[#F6DCA8]/15 text-[#FBBF24]"
                : "border-[#16213E] bg-[#16213E] text-[#FAF9F5]"
            }`}
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {isDark ? "Light" : "Dark"}
          </button>
        </div>
      </div>

      {/* Bản đồ MapLibre hoặc Fallback tương tác */}
      {!webglFallback ? (
        <div ref={containerRef} className="h-[460px] w-full sm:h-[540px]" />
      ) : (
        <div className="flex h-[460px] flex-col justify-between bg-[#EDF3FA] p-4 sm:h-[540px]">
          <div className="text-xs font-bold text-[#52607A]">
            Chế độ sơ đồ tương tác (trình duyệt không bật WebGL) — 9 điểm LHU &amp; Quán đối tác:
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {campuses.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSelectedVendorId(null);
                  setSelectedCampusId(c.id);
                }}
                className={`rounded-xl border-2 p-2.5 text-left text-xs font-extrabold ${
                  c.status === "ACTIVE"
                    ? "border-[#D85A2A] bg-[#FFF1EB] text-[#16213E]"
                    : "border-[#D8E2EE] bg-[#FAF9F5] text-[#52607A]"
                }`}
              >
                <div>
                  CS {c.short_code} · {c.status}
                </div>
                <div className="mt-0.5 truncate font-normal">{c.name}</div>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {vendors.map((v) => {
              const b = buildVendorBadge(v);
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setSelectedCampusId(null);
                    setSelectedVendorId(v.id);
                  }}
                  className={`rounded-xl border-2 px-3 py-1.5 text-xs font-extrabold ${b.bgClass}`}
                >
                  {b.compactText}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Map-as-Control-Plane: Popup điều khiển Quán trực tiếp trên bản đồ */}
      {selectedVendor && (
        <div className="absolute right-3 bottom-3 left-3 z-20 rounded-2xl border-2 border-[#16213E] bg-[#FAF9F5] p-4 text-[#16213E] shadow-2xl sm:left-auto sm:w-96">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#D85A2A]">
                <Store className="h-4 w-4" aria-hidden="true" />
                {selectedVendor.vendor_type === "LHU_INTERNAL"
                  ? "Kho nội bộ LHU"
                  : selectedVendor.vendor_type === "STUDENT_SHOP"
                    ? "Shop Sinh viên LHU"
                    : "Quán đối tác"}
              </div>
              <h3 className="text-base font-black text-[#16213E]">{selectedVendor.name}</h3>
            </div>
            <button
              type="button"
              onClick={() => setSelectedVendorId(null)}
              aria-label="Đóng chi tiết quán"
              className="rounded-lg p-1 text-[#52607A] hover:bg-[#EDF3FA]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold text-[#52607A]">
            <span>
              Tiến độ:{" "}
              <strong className="text-[#16213E]">
                {selectedVendor.completed_orders_today}/{selectedVendor.total_orders_today} đơn
              </strong>
            </span>
            <span>·</span>
            <span>SĐT: {selectedVendor.contact_phone_masked}</span>
          </div>

          {onUpdateVendorStatus && (
            <div className="mt-3 grid grid-cols-3 gap-1.5">
              {(["OPEN", "OVERLOADED", "PAUSED"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onUpdateVendorStatus(selectedVendor.id, st)}
                  className={`h-9 rounded-xl border text-[11px] font-extrabold transition ${
                    selectedVendor.vendor_status === st
                      ? "border-[#16213E] bg-[#16213E] text-white"
                      : "border-[#D8E2EE] bg-white text-[#52607A] hover:border-[#16213E]"
                  }`}
                >
                  {st === "OPEN" ? "Mở bán" : st === "OVERLOADED" ? "Quá tải" : "Tạm nghỉ"}
                </button>
              ))}
            </div>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2">
            {onHybridConfirmVendor && (
              <button
                type="button"
                onClick={() => onHybridConfirmVendor(selectedVendor.id)}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#D85A2A] px-3 text-xs font-extrabold text-white transition hover:bg-[#BF481C]"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                Gọi Hybrid
              </button>
            )}
            <a
              href={buildGoogleMapsDirectionUrl(selectedVendor.map_y, selectedVendor.map_x)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#D8E2EE] bg-white px-3 text-xs font-extrabold text-[#16213E] hover:border-[#16213E]"
            >
              <Navigation className="h-3.5 w-3.5 text-[#1F7A72]" />
              Google Maps
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      )}

      {/* Map-as-Control-Plane: Popup điều khiển Cơ sở trực tiếp trên bản đồ */}
      {selectedCampus && (
        <div className="absolute right-3 bottom-3 left-3 z-20 rounded-2xl border-2 border-[#16213E] bg-[#FAF9F5] p-4 text-[#16213E] shadow-2xl sm:left-auto sm:w-88">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#1F7A72]">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                Cơ sở {selectedCampus.short_code} · Lớp 1
              </div>
              <h3 className="text-base font-black text-[#16213E]">{selectedCampus.name}</h3>
            </div>
            <button
              type="button"
              onClick={() => setSelectedCampusId(null)}
              aria-label="Đóng chi tiết cơ sở"
              className="rounded-lg p-1 text-[#52607A] hover:bg-[#EDF3FA]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-1.5 text-xs text-[#52607A]">
            Khu vực Đại học Lạc Hồng, Biên Hòa · Trạng thái{" "}
            <strong className="text-[#16213E]">{selectedCampus.status}</strong>
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2">
            {onToggleCampusStatus && (
              <button
                type="button"
                onClick={() => onToggleCampusStatus(selectedCampus)}
                className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold text-white transition ${
                  selectedCampus.status === "ACTIVE"
                    ? "bg-[#16213E] hover:bg-red-700"
                    : "bg-[#1F7A72] hover:bg-[#175F58]"
                }`}
              >
                {selectedCampus.status === "ACTIVE" ? (
                  <>
                    <Lock className="h-3.5 w-3.5" /> Tạm khóa CS
                  </>
                ) : (
                  <>
                    <Unlock className="h-3.5 w-3.5" /> Mở bán CS
                  </>
                )}
              </button>
            )}
            <a
              href={buildGoogleMapsDirectionUrl(selectedCampus.map_y, selectedCampus.map_x)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#D8E2EE] bg-white px-3 text-xs font-extrabold text-[#16213E] hover:border-[#16213E]"
            >
              <Navigation className="h-3.5 w-3.5 text-[#D85A2A]" />
              Chỉ đường
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
