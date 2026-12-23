import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import {
  AlertTriangle,
  Bike,
  Check,
  Crosshair,
  ExternalLink,
  Flame,
  Layers,
  LocateFixed,
  Lock,
  MapPin,
  MapPinOff,
  Minus,
  Moon,
  Navigation,
  Package,
  PhoneCall,
  Pin,
  Plus,
  Radar,
  Route,
  SlidersHorizontal,
  Store,
  Sun,
  Unlock,
  X,
} from "lucide-react";
import type {
  Campus,
  MapBoundsConfig,
  MapPinUpdate,
  PickupStation,
  ShipperCheckpoint,
  VendorStatus,
} from "@lhu-mini-mart/shared-types";
import { toast } from "sonner";
import { useAuth } from "../../lib/auth-context";
import { useOpsEventStream } from "../../lib/ops-sse";
import type { SandboxVendorWithMetrics } from "../../lib/sandbox-data";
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
  computeFitBoundsForCampuses,
  computeSpotlightRing,
  createLhuVectorStyle,
  filterPinnedCampuses,
  filterPinnedStations,
  filterPinnedVendors,
  formatCampusShortBadge,
  formatCheckpointTime,
  isValidWgs84,
  MAP_THEME_PALETTES,
  parseGoogleMapsCoordinates,
  parseShipperCheckpointSseEvent,
  resolveMapBoundsConfig,
  type MapTheme,
  type PinTargetKind,
  type ShipperMapCheckpoint,
  type ShipperMapInput,
} from "./map-logic";

interface MapLayerToggles {
  campuses: boolean;
  stations: boolean;
  vendors: boolean;
  routes: boolean;
  shippers: boolean;
  slaRadar: boolean;
  heatmap: boolean;
}

export interface PinSaveEvent {
  readonly kind: PinTargetKind;
  readonly id: string;
  readonly map_x: number | null;
  readonly map_y: number | null;
  readonly is_pinned: boolean;
}

export interface LhuCampusMapProps {
  readonly campuses: readonly Campus[];
  readonly vendors: readonly SandboxVendorWithMetrics[];
  readonly stations?: readonly PickupStation[];
  readonly shippers?: readonly ShipperMapInput[];
  readonly selectedCampusIds?: readonly string[];
  readonly mapBounds?: MapBoundsConfig | null;
  readonly theme?: MapTheme;
  readonly onThemeChange?: (next: MapTheme) => void;
  readonly onToggleCampusStatus?: (campus: Campus) => void;
  readonly onUpdateVendorStatus?: (vendorId: string, nextStatus: VendorStatus) => void;
  readonly onHybridConfirmVendor?: (vendorId: string) => void;
  readonly onPinSaved?: (update: PinSaveEvent) => Promise<void> | void;
  readonly onMapBoundsSaved?: (next: MapBoundsConfig) => Promise<void> | void;
  readonly pinStudioOpen?: boolean;
  readonly onPinStudioOpenChange?: (open: boolean) => void;
  readonly onShipperCheckpoint?: (checkpoint: ShipperCheckpoint) => void;
}

type ActiveSelection =
  | { kind: "VENDOR"; id: string }
  | { kind: "CAMPUS"; id: string }
  | { kind: "STATION"; id: string }
  | { kind: "SHIPPER"; id: string }
  | null;

type PinStudioTab = "PIN" | "BOUNDS";

const VENDOR_BADGE_OFFSETS: ReadonlyArray<[number, number]> = [
  [0, -24],
  [0, 24],
  [30, -14],
  [-30, 14],
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function makePinOverrideKey(kind: PinTargetKind, id: string): string {
  return `${kind}:${id}`;
}

export function LhuCampusMap({
  campuses,
  vendors,
  stations = [],
  shippers = [],
  selectedCampusIds,
  mapBounds: propMapBounds,
  theme: controlledTheme,
  onThemeChange,
  onToggleCampusStatus,
  onUpdateVendorStatus,
  onHybridConfirmVendor,
  onPinSaved,
  onMapBoundsSaved,
  pinStudioOpen: controlledPinStudioOpen,
  onPinStudioOpenChange,
  onShipperCheckpoint,
}: LhuCampusMapProps) {
  const { api, session } = useAuth();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const pinMarkerRef = useRef<maplibregl.Marker | null>(null);
  const lastAppliedThemeRef = useRef<MapTheme | null>(null);

  // Mặc định Warm Cream Light theo thiết kế V3
  const [internalTheme, setInternalTheme] = useState<MapTheme>("light");
  const activeTheme = controlledTheme ?? internalTheme;
  const isDark = activeTheme === "dark";

  const [internalPinStudioOpen, setInternalPinStudioOpen] = useState(false);
  const isPinStudioOpen = controlledPinStudioOpen ?? internalPinStudioOpen;

  const setPinStudioOpen = useCallback(
    (next: boolean) => {
      setInternalPinStudioOpen(next);
      onPinStudioOpenChange?.(next);
    },
    [onPinStudioOpenChange]
  );

  const [pinStudioTab, setPinStudioTab] = useState<PinStudioTab>("PIN");
  const [pinKindFilter, setPinKindFilter] = useState<"ALL" | PinTargetKind>("ALL");
  const [pinOverrides, setPinOverrides] = useState<Record<string, MapPinUpdate>>({});
  const [localMapBounds, setLocalMapBounds] = useState<MapBoundsConfig | null>(null);
  const [liveShipperCheckpoints, setLiveShipperCheckpoints] = useState<
    Record<string, ShipperCheckpoint>
  >({});

  // Tải mốc trạng thái Shipper mới nhất khi mở bản đồ (live mode)
  useEffect(() => {
    if (!session || session.isSandboxMode) return;
    let cancelled = false;
    api.core
      .listShipperCheckpoints()
      .then((list) => {
        if (cancelled || list.length === 0) return;
        const mapById: Record<string, ShipperCheckpoint> = {};
        for (const cp of list) {
          mapById[cp.shipper_id] = cp;
        }
        setLiveShipperCheckpoints((prev) => ({ ...mapById, ...prev }));
      })
      .catch(() => {
        // Không chặn bản đồ nếu chưa có checkpoint nào trong phiên
      });
    return () => {
      cancelled = true;
    };
  }, [api, session]);

  // Lắng nghe SSE SHIPPER_CHECKPOINT để tự di chuyển huy hiệu Shipper tới đúng ghim Quán/Trạm (KHÔNG GPS nền)
  useOpsEventStream({
    enabled: Boolean(session && !session.isSandboxMode),
    streamUrl: api.core.getOpsStreamUrl(),
    accessToken: session?.accessToken ?? null,
    onEvent: (evt) => {
      const cp = parseShipperCheckpointSseEvent(evt);
      if (!cp) return;
      setLiveShipperCheckpoints((prev) => ({
        ...prev,
        [cp.shipper_id]: cp,
      }));
      onShipperCheckpoint?.(cp);
    },
  });

  const [webglFallback, setWebglFallback] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [layersPopoverOpen, setLayersPopoverOpen] = useState(false);
  const [showVendorNames, setShowVendorNames] = useState(false);
  const [layers, setLayers] = useState<MapLayerToggles>({
    campuses: true,
    stations: true,
    vendors: true,
    routes: true,
    shippers: true,
    slaRadar: true,
    heatmap: false,
  });

  const [activeSelection, setActiveSelection] = useState<ActiveSelection>(null);
  const [hoverVendorId, setHoverVendorId] = useState<string | null>(null);
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Pin Studio Draft State
  const [pinTargetKey, setPinTargetKey] = useState<string>("");
  const [draftCoord, setDraftCoord] = useState<{ lng: number; lat: number } | null>(null);
  const [coordInput, setCoordInput] = useState("");
  const [coordParseError, setCoordParseError] = useState<string | null>(null);
  const [savingPin, setSavingPin] = useState(false);

  // Map Bounds Editor State
  const activeMapBounds = localMapBounds ?? propMapBounds ?? null;
  const resolvedBounds = useMemo(() => resolveMapBoundsConfig(activeMapBounds), [activeMapBounds]);
  const [boundsDraft, setBoundsDraft] = useState(() => ({
    swLng: String(resolvedBounds.maxBounds[0][0]),
    swLat: String(resolvedBounds.maxBounds[0][1]),
    neLng: String(resolvedBounds.maxBounds[1][0]),
    neLat: String(resolvedBounds.maxBounds[1][1]),
    minZoom: String(resolvedBounds.minZoom),
    maxZoom: String(resolvedBounds.maxZoom),
    centerLng: String(resolvedBounds.center[0]),
    centerLat: String(resolvedBounds.center[1]),
    zoom: String(resolvedBounds.zoom),
  }));
  const [savingBounds, setSavingBounds] = useState(false);

  // Tải cấu hình map_bounds thật từ backend khi đang chạy live (nếu parent chưa truyền)
  useEffect(() => {
    if (propMapBounds !== undefined || !session || session.isSandboxMode) return;
    let cancelled = false;
    api.core
      .getMapBounds()
      .then((cfg) => {
        if (!cancelled) setLocalMapBounds(cfg);
      })
      .catch(() => {
        // Fallback mặc định ĐH Lạc Hồng nếu chưa cấu hình
      });
    return () => {
      cancelled = true;
    };
  }, [api, propMapBounds, session]);

  // Đồng bộ form boundsDraft khi resolvedBounds thay đổi
  useEffect(() => {
    setBoundsDraft({
      swLng: String(resolvedBounds.maxBounds[0][0]),
      swLat: String(resolvedBounds.maxBounds[0][1]),
      neLng: String(resolvedBounds.maxBounds[1][0]),
      neLat: String(resolvedBounds.maxBounds[1][1]),
      minZoom: String(resolvedBounds.minZoom),
      maxZoom: String(resolvedBounds.maxZoom),
      centerLng: String(resolvedBounds.center[0]),
      centerLat: String(resolvedBounds.center[1]),
      zoom: String(resolvedBounds.zoom),
    });
  }, [resolvedBounds]);

  // Áp dụng optimistic overrides sau khi Admin lưu ghim trong Pin Studio
  const effectiveCampuses = useMemo(
    () =>
      campuses.map((c) => {
        const ov = pinOverrides[makePinOverrideKey("CAMPUS", c.id)];
        return ov ? { ...c, map_x: ov.map_x, map_y: ov.map_y, is_pinned: ov.is_pinned } : c;
      }),
    [campuses, pinOverrides]
  );

  const effectiveStations = useMemo(
    () =>
      stations.map((s) => {
        const ov = pinOverrides[makePinOverrideKey("STATION", s.id)];
        return ov ? { ...s, map_x: ov.map_x, map_y: ov.map_y, is_pinned: ov.is_pinned } : s;
      }),
    [stations, pinOverrides]
  );

  const effectiveVendors = useMemo(
    () =>
      vendors.map((v) => {
        const ov = pinOverrides[makePinOverrideKey("VENDOR", v.id)];
        return ov ? { ...v, map_x: ov.map_x, map_y: ov.map_y, is_pinned: ov.is_pinned } : v;
      }),
    [vendors, pinOverrides]
  );

  // Chỉ giữ đúng điểm đã gắn ghim hợp lệ để vẽ lên bản đồ
  const pinnedCampuses = useMemo(
    () => filterPinnedCampuses(effectiveCampuses),
    [effectiveCampuses]
  );
  const pinnedStations = useMemo(
    () => filterPinnedStations(effectiveStations),
    [effectiveStations]
  );
  const pinnedVendors = useMemo(
    () => filterPinnedVendors(effectiveVendors),
    [effectiveVendors]
  );

  const campusCodeById = useMemo(
    () => new Map(effectiveCampuses.map((c) => [c.id, c.short_code])),
    [effectiveCampuses]
  );

  const selectedCampusIdSet = useMemo(
    () => new Set(selectedCampusIds ?? []),
    [selectedCampusIds]
  );

  // Pin Studio items (ưu tiên chưa cắm ghim lên đầu)
  const pinStudioItems = useMemo(
    () => buildPinStudioItems(effectiveCampuses, effectiveStations, effectiveVendors),
    [effectiveCampuses, effectiveStations, effectiveVendors]
  );

  const filteredPinItems = useMemo(
    () =>
      pinKindFilter === "ALL"
        ? pinStudioItems
        : pinStudioItems.filter((item) => item.kind === pinKindFilter),
    [pinKindFilter, pinStudioItems]
  );

  const unpinnedCount = useMemo(
    () => pinStudioItems.filter((i) => !i.is_pinned).length,
    [pinStudioItems]
  );

  const activePinItem = useMemo(() => {
    const exactInFiltered = filteredPinItems.find(
      (i) => makePinOverrideKey(i.kind, i.id) === pinTargetKey
    );
    return exactInFiltered ?? filteredPinItems[0] ?? pinStudioItems[0] ?? null;
  }, [filteredPinItems, pinStudioItems, pinTargetKey]);

  // Đồng bộ target mặc định và draft tọa độ khi mở Pin Studio hoặc đổi đối tượng
  useEffect(() => {
    if (!isPinStudioOpen || !activePinItem) return;
    const key = makePinOverrideKey(activePinItem.kind, activePinItem.id);
    if (pinTargetKey !== key) {
      setPinTargetKey(key);
    }
    const lng = isValidWgs84(activePinItem.map_x, activePinItem.map_y)
      ? activePinItem.map_x!
      : resolvedBounds.center[0];
    const lat = isValidWgs84(activePinItem.map_x, activePinItem.map_y)
      ? activePinItem.map_y!
      : resolvedBounds.center[1];
    setDraftCoord({ lng, lat });
    setCoordInput(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
    setCoordParseError(null);
  }, [isPinStudioOpen, activePinItem, pinTargetKey, resolvedBounds.center]);

  // GeoJSON data layers
  const spotlightRing = useMemo(
    () => computeSpotlightRing(effectiveCampuses, selectedCampusIds, activeMapBounds),
    [effectiveCampuses, selectedCampusIds, activeMapBounds]
  );
  const spotlightMaskGeoJson = useMemo(
    () => buildSpotlightMaskGeoJson(spotlightRing),
    [spotlightRing]
  );
  const spotlightOutlineGeoJson = useMemo(
    () => buildSpotlightOutlineGeoJson(spotlightRing),
    [spotlightRing]
  );
  const heatmapGeoJson = useMemo(
    () => buildHeatmapGeoJson(effectiveCampuses, effectiveVendors),
    [effectiveCampuses, effectiveVendors]
  );
  const routesGeoJson = useMemo(
    () => buildPickupRoutesGeoJson(effectiveCampuses, effectiveVendors, effectiveStations),
    [effectiveCampuses, effectiveVendors, effectiveStations]
  );
  const slaGeoJson = useMemo(
    () => buildSlaRadarGeoJson(effectiveVendors),
    [effectiveVendors]
  );
  const effectiveShippers = useMemo(
    () =>
      applyShipperCheckpointsToMapInputs(
        shippers,
        liveShipperCheckpoints,
        effectiveVendors,
        effectiveStations
      ),
    [shippers, liveShipperCheckpoints, effectiveVendors, effectiveStations]
  );

  const shipperCheckpoints = useMemo(
    () =>
      buildShipperCheckpoints(
        effectiveShippers,
        effectiveCampuses,
        effectiveStations,
        effectiveVendors
      ),
    [effectiveShippers, effectiveCampuses, effectiveStations, effectiveVendors]
  );

  // Selected entities for floating Popover
  const selectedVendor = useMemo(() => {
    if (activeSelection?.kind === "VENDOR") {
      return effectiveVendors.find((v) => v.id === activeSelection.id) ?? null;
    }
    return null;
  }, [activeSelection, effectiveVendors]);

  const hoveredVendor = useMemo(() => {
    if (activeSelection || !hoverVendorId || isPinStudioOpen) return null;
    return effectiveVendors.find((v) => v.id === hoverVendorId) ?? null;
  }, [activeSelection, effectiveVendors, hoverVendorId, isPinStudioOpen]);

  const selectedCampus = useMemo(() => {
    if (activeSelection?.kind === "CAMPUS") {
      return effectiveCampuses.find((c) => c.id === activeSelection.id) ?? null;
    }
    return null;
  }, [activeSelection, effectiveCampuses]);

  const selectedStation = useMemo(() => {
    if (activeSelection?.kind === "STATION") {
      return effectiveStations.find((s) => s.id === activeSelection.id) ?? null;
    }
    return null;
  }, [activeSelection, effectiveStations]);

  const selectedShipper = useMemo<ShipperMapCheckpoint | null>(() => {
    if (activeSelection?.kind === "SHIPPER") {
      return shipperCheckpoints.find((s) => s.id === activeSelection.id) ?? null;
    }
    return null;
  }, [activeSelection, shipperCheckpoints]);

  function handleToggleTheme() {
    const next: MapTheme = activeTheme === "dark" ? "light" : "dark";
    setInternalTheme(next);
    onThemeChange?.(next);
  }

  function handleOpenPinForEntity(kind: PinTargetKind, id: string) {
    setActiveSelection(null);
    setPinTargetKey(makePinOverrideKey(kind, id));
    setPinStudioTab("PIN");
    setPinStudioOpen(true);
  }

  // Khởi tạo MapLibre GL JS đúng 1 lần (chuyển theme mượt bằng setStyle, không recreate map)
  useEffect(() => {
    if (!containerRef.current) return;

    try {
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: createLhuVectorStyle(activeTheme),
        center: resolvedBounds.center,
        zoom: resolvedBounds.zoom,
        minZoom: resolvedBounds.minZoom,
        maxZoom: resolvedBounds.maxZoom,
        maxBounds: resolvedBounds.maxBounds,
        attributionControl: false,
      });

      map.addControl(
        new maplibregl.AttributionControl({ compact: true }),
        "bottom-left"
      );

      map.on("load", () => {
        setMapReady(true);
      });

      map.on("mousemove", (evt) => {
        setCursorCoords({
          lat: Number(evt.lngLat.lat.toFixed(4)),
          lng: Number(evt.lngLat.lng.toFixed(4)),
        });
      });

      lastAppliedThemeRef.current = activeTheme;
      mapRef.current = map;

      return () => {
        for (const m of markersRef.current) m.remove();
        markersRef.current = [];
        pinMarkerRef.current?.remove();
        pinMarkerRef.current = null;
        map.remove();
        mapRef.current = null;
        setMapReady(false);
      };
    } catch {
      setWebglFallback(true);
      return undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Chuyển đổi style Light/Dark mượt mà giữ nguyên vị trí camera
  useEffect(() => {
    const map = mapRef.current;
    if (!map || webglFallback) return;
    if (lastAppliedThemeRef.current === activeTheme) return;

    lastAppliedThemeRef.current = activeTheme;
    map.setStyle(createLhuVectorStyle(activeTheme));
  }, [activeTheme, webglFallback]);

  // Đồng bộ khóa camera maxBounds / minZoom / maxZoom khi cấu hình map_bounds thay đổi
  useEffect(() => {
    const map = mapRef.current;
    if (!map || webglFallback) return;
    map.setMinZoom(resolvedBounds.minZoom);
    map.setMaxZoom(resolvedBounds.maxZoom);
    map.setMaxBounds(resolvedBounds.maxBounds);
  }, [resolvedBounds, webglFallback]);

  // Tự động fitBounds mượt khi selectedCampusIds thay đổi từ bên ngoài
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || webglFallback || isPinStudioOpen) return;
    if (!selectedCampusIds) return;

    const bounds = computeFitBoundsForCampuses(
      effectiveCampuses,
      selectedCampusIds,
      activeMapBounds
    );
    if (!bounds) return;

    map.fitBounds(bounds, {
      padding: { top: 64, bottom: 64, left: 64, right: 88 },
      maxZoom: 16.4,
      duration: 650,
    });
  }, [
    selectedCampusIds,
    effectiveCampuses,
    activeMapBounds,
    mapReady,
    webglFallback,
    isPinStudioOpen,
  ]);

  // Đồng bộ toàn bộ lớp GeoJSON (Spotlight Mask, Spotlight Outline, Heatmap, Tuyến gom #16A34A, SLA Radar)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || webglFallback) return;

    const palette = MAP_THEME_PALETTES[activeTheme];

    const applyOverlayLayers = () => {
      // 1. Inverted Polygon Mask (Vùng Sáng Spotlight)
      const maskSrc = map.getSource("lhu-spotlight-mask") as maplibregl.GeoJSONSource | undefined;
      if (maskSrc) {
        maskSrc.setData(spotlightMaskGeoJson as unknown as GeoJSON.GeoJSON);
      } else {
        map.addSource("lhu-spotlight-mask", {
          type: "geojson",
          data: spotlightMaskGeoJson as unknown as GeoJSON.GeoJSON,
        });
        map.addLayer({
          id: "lhu-spotlight-mask-layer",
          type: "fill",
          source: "lhu-spotlight-mask",
          paint: {
            "fill-color": palette.spotlightMask,
            "fill-opacity": palette.spotlightMaskOpacity,
          },
        });
      }
      if (map.getLayer("lhu-spotlight-mask-layer")) {
        map.setPaintProperty("lhu-spotlight-mask-layer", "fill-color", palette.spotlightMask);
        map.setPaintProperty(
          "lhu-spotlight-mask-layer",
          "fill-opacity",
          palette.spotlightMaskOpacity
        );
      }

      // 2. Đường viền nét đứt mảnh quanh vùng sáng Spotlight
      const outlineSrc = map.getSource("lhu-spotlight-outline") as
        | maplibregl.GeoJSONSource
        | undefined;
      if (outlineSrc) {
        outlineSrc.setData(spotlightOutlineGeoJson as unknown as GeoJSON.GeoJSON);
      } else {
        map.addSource("lhu-spotlight-outline", {
          type: "geojson",
          data: spotlightOutlineGeoJson as unknown as GeoJSON.GeoJSON,
        });
        map.addLayer({
          id: "lhu-spotlight-outline-layer",
          type: "line",
          source: "lhu-spotlight-outline",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": palette.spotlightBorder,
            "line-width": activeTheme === "dark" ? 1.8 : 1.4,
            "line-dasharray": [4, 4],
            "line-opacity": 0.9,
          },
        });
      }
      if (map.getLayer("lhu-spotlight-outline-layer")) {
        map.setPaintProperty(
          "lhu-spotlight-outline-layer",
          "line-color",
          palette.spotlightBorder
        );
      }

      // 3. Heatmap mật độ đơn (tùy chọn)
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
            "heatmap-intensity": 1.05,
            "heatmap-radius": 36,
            "heatmap-opacity": 0.45,
            "heatmap-color": [
              "interpolate",
              ["linear"],
              ["heatmap-density"],
              0,
              "rgba(31,122,114,0)",
              0.3,
              "rgba(31,122,114,0.4)",
              0.65,
              "rgba(217,138,31,0.68)",
              1,
              "rgba(216,90,42,0.88)",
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

      // 4. Tuyến gom Shipper: đường nét đứt xanh ngọc (#16A34A) nối Quán -> Trạm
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
            "line-color": palette.routeLine,
            "line-width": 2.4,
            "line-dasharray": [2.5, 2.5],
            "line-opacity": 0.88,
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

      // 5. Radar SLA vòng tròn đỏ nhẹ (bổ trợ vòng xung CSS trên marker quán)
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
            "circle-radius": 20,
            "circle-color": "rgba(220,38,38,0.16)",
            "circle-stroke-width": 1.5,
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
      applyOverlayLayers();
    }
    map.on("style.load", applyOverlayLayers);
    return () => {
      map.off("style.load", applyOverlayLayers);
    };
  }, [
    activeTheme,
    spotlightMaskGeoJson,
    spotlightOutlineGeoJson,
    heatmapGeoJson,
    routesGeoJson,
    slaGeoJson,
    layers.heatmap,
    layers.routes,
    layers.slaRadar,
    webglFallback,
  ]);

  // Đồng bộ các Marker 2 tầng chống chồng lấn (Cơ sở, Trạm A-F, Quán/Kho/Shop SV, Shipper Checkpoint)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || webglFallback) return;

    for (const m of markersRef.current) m.remove();
    markersRef.current = [];

    // 1. Cơ sở LHU: Huy hiệu tròn Deep Navy #111827 (xám nhạt nếu LOCKED)
    if (layers.campuses) {
      for (const campus of pinnedCampuses) {
        const isLocked = campus.status === "LOCKED";
        const isFocused = selectedCampusIdSet.has(campus.id);
        const codeLabel = formatCampusShortBadge(campus.short_code);

        const el = document.createElement("button");
        el.type = "button";
        el.className = isLocked
          ? "flex h-8 w-8 items-center justify-center rounded-full border-2 border-white/90 bg-[#CBD5E1] text-[10px] font-black text-[#475569] shadow-sm transition hover:scale-105 cursor-pointer"
          : `flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#111827] text-[10px] font-black tracking-tight text-white shadow-md transition hover:scale-110 cursor-pointer ${
              isFocused ? "ring-2 ring-[#0A4396] ring-offset-1" : ""
            }`;
        el.textContent = codeLabel;
        el.title = `${campus.name} (${campus.status})`;
        el.onclick = (e) => {
          e.stopPropagation();
          setHoverVendorId(null);
          setActiveSelection({ kind: "CAMPUS", id: campus.id });
        };

        const marker = new maplibregl.Marker({ element: el, anchor: "center" })
          .setLngLat([campus.map_x, campus.map_y])
          .addTo(map);
        markersRef.current.push(marker);
      }
    }

    // 2. Trạm nhận hàng Ngăn A–F: Hình vuông bo góc màu Terracotta #0A4396 kèm icon hộp
    if (layers.stations) {
      for (const station of pinnedStations) {
        const csCode = campusCodeById.get(station.campus_id) ?? "";
        const rangeLabel =
          station.compartments.length >= 2
            ? `${station.compartments[0]}–${station.compartments[station.compartments.length - 1]}`
            : station.compartments.join(",");

        const wrapper = document.createElement("button");
        wrapper.type = "button";
        wrapper.className =
          "group flex flex-col items-center gap-0.5 cursor-pointer focus:outline-none";
        wrapper.title = `${station.name} (Ngăn ${rangeLabel})`;
        wrapper.innerHTML = `
          <span class="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-white bg-[#0A4396] text-white shadow-md transition group-hover:scale-110">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7"/></svg>
          </span>
          <span class="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold leading-none shadow-xs ${
            isDark
              ? "bg-[#0F172A]/90 text-[#F8FAFC] border border-[#334155]"
              : "bg-white/95 text-[#111827] border border-[#E2E8F0]"
          }">Trạm ${escapeHtml(csCode ? `CS${csCode}` : "")} (${escapeHtml(rangeLabel)})</span>
        `;
        wrapper.onclick = (e) => {
          e.stopPropagation();
          setHoverVendorId(null);
          setActiveSelection({ kind: "STATION", id: station.id });
        };

        // Lệch nhẹ (-22, -6) để không đè lên huy hiệu CS gần kề
        const marker = new maplibregl.Marker({
          element: wrapper,
          anchor: "center",
          offset: [-26, -8],
        })
          .setLngLat([station.map_x, station.map_y])
          .addTo(map);
        markersRef.current.push(marker);
      }
    }

    // 3. Quán / Kho LHU / Shop SV: Chấm tròn viền trắng + badge siêu gọn 8/12 (+ radar xung đỏ khi quá SLA 5p)
    if (layers.vendors) {
      pinnedVendors.forEach((vendor, index) => {
        const badge = buildVendorBadge(vendor);
        const hasSlaBreach = vendor.pending_over_5m_count > 0 && layers.slaRadar;
        const ratio = `${vendor.completed_orders_today}/${vendor.total_orders_today}`;
        const pillText = showVendorNames ? `${vendor.short_name} · ${ratio}` : ratio;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className =
          "group relative flex items-center gap-1.5 cursor-pointer focus:outline-none";
        btn.title = `${vendor.name} — ${badge.statusLabel} (${ratio})`;

        const dotBg = hasSlaBreach ? "#DC2626" : badge.dotColor;
        const badgeSurface = isDark
          ? hasSlaBreach
            ? "border-red-400/70 bg-[#2A1215]/95 text-red-100"
            : "border-[#334155] bg-[#1E293B]/95 text-[#F1F5F9]"
          : hasSlaBreach
            ? "border-red-300 bg-[#FFF5F5] text-red-900"
            : "border-[#E2E8F0] bg-white/95 text-[#111827]";

        btn.innerHTML = `
          <span class="relative flex h-3.5 w-3.5 shrink-0 items-center justify-center">
            ${hasSlaBreach ? '<span class="lhu-sla-pulse-ring"></span>' : ""}
            <span style="background:${dotBg};" class="relative z-10 block h-3 w-3 rounded-full border-2 border-white shadow-sm transition group-hover:scale-125"></span>
          </span>
          <span class="rounded-full border px-2 py-0.5 font-mono text-[10px] font-extrabold leading-tight shadow-sm transition group-hover:scale-105 ${badgeSurface}">
            ${escapeHtml(pillText)}
          </span>
        `;

        btn.onmouseenter = () => setHoverVendorId(vendor.id);
        btn.onmouseleave = () =>
          setHoverVendorId((curr) => (curr === vendor.id ? null : curr));
        btn.onclick = (e) => {
          e.stopPropagation();
          setHoverVendorId(null);
          setActiveSelection({ kind: "VENDOR", id: vendor.id });
        };

        const offset = VENDOR_BADGE_OFFSETS[index % VENDOR_BADGE_OFFSETS.length]!;
        const marker = new maplibregl.Marker({ element: btn, anchor: "left", offset })
          .setLngLat([vendor.map_x, vendor.map_y])
          .addTo(map);
        markersRef.current.push(marker);
      });
    }

    // 4. Shipper Checkpoint Badge (cập nhật qua SSE mốc thao tác, KHÔNG GPS nền liên tục)
    if (layers.shippers) {
      for (const cp of shipperCheckpoints) {
        const timeText = formatCheckpointTime(cp.updatedAt);
        const el = document.createElement("button");
        el.type = "button";
        el.className =
          "flex items-center gap-1.5 rounded-full border border-white/80 bg-[#16A34A] px-2.5 py-1 text-[10px] font-extrabold text-white shadow-md transition hover:scale-105 cursor-pointer";
        el.title = `${cp.displayName} · ${cp.usedUnits}/${cp.capacityUnits} đv · ${cp.statusText}${
          timeText ? ` (${timeText})` : ""
        }`;
        el.innerHTML = `
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg>
          <span>${escapeHtml(cp.shortName)} · ${cp.usedUnits}/${cp.capacityUnits} đv${
            timeText ? ` · ${escapeHtml(timeText)}` : ""
          }</span>
        `;
        el.onclick = (e) => {
          e.stopPropagation();
          setHoverVendorId(null);
          setActiveSelection({ kind: "SHIPPER", id: cp.id });
        };

        const marker = new maplibregl.Marker({ element: el, anchor: "center" })
          .setLngLat([cp.lng, cp.lat])
          .addTo(map);
        markersRef.current.push(marker);
      }
    }
  }, [
    pinnedCampuses,
    pinnedStations,
    pinnedVendors,
    shipperCheckpoints,
    campusCodeById,
    selectedCampusIdSet,
    layers.campuses,
    layers.stations,
    layers.vendors,
    layers.shippers,
    layers.slaRadar,
    showVendorNames,
    isDark,
    webglFallback,
  ]);

  // Chế độ Cắm Ghim (Pin Studio): Draggable Terracotta Pin + Click trên bản đồ để đặt ghim
  useEffect(() => {
    const map = mapRef.current;
    if (!map || webglFallback) return;

    pinMarkerRef.current?.remove();
    pinMarkerRef.current = null;

    if (!isPinStudioOpen || pinStudioTab !== "PIN" || !draftCoord || !activePinItem) {
      map.getCanvas().style.cursor = "";
      return;
    }

    map.getCanvas().style.cursor = "crosshair";

    const pinEl = document.createElement("div");
    pinEl.className = "flex flex-col items-center pointer-events-auto cursor-grab active:cursor-grabbing";
    pinEl.innerHTML = `
      <div class="mb-1 flex items-center gap-1.5 rounded-xl bg-[#0A4396] px-2.5 py-1.5 text-[11px] font-extrabold text-white shadow-lg whitespace-nowrap">
        <span>Đang cắm: ${escapeHtml(activePinItem.label.split("—")[0]?.trim() || activePinItem.label)}</span>
        <span class="font-mono text-[10px] opacity-90">(${draftCoord.lat.toFixed(4)}, ${draftCoord.lng.toFixed(4)})</span>
      </div>
      <div class="flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-white bg-[#0A4396] text-white shadow-xl">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>
      </div>
    `;

    const pinMarker = new maplibregl.Marker({
      element: pinEl,
      anchor: "bottom",
      draggable: true,
    })
      .setLngLat([draftCoord.lng, draftCoord.lat])
      .addTo(map);

    pinMarker.on("dragend", () => {
      const pos = pinMarker.getLngLat();
      const nextLng = Number(pos.lng.toFixed(6));
      const nextLat = Number(pos.lat.toFixed(6));
      setDraftCoord({ lng: nextLng, lat: nextLat });
      setCoordInput(`${nextLat}, ${nextLng}`);
      setCoordParseError(null);
    });

    pinMarkerRef.current = pinMarker;

    const handleMapClick = (evt: maplibregl.MapMouseEvent) => {
      const nextLng = Number(evt.lngLat.lng.toFixed(6));
      const nextLat = Number(evt.lngLat.lat.toFixed(6));
      setDraftCoord({ lng: nextLng, lat: nextLat });
      setCoordInput(`${nextLat}, ${nextLng}`);
      setCoordParseError(null);
    };

    map.on("click", handleMapClick);

    return () => {
      map.off("click", handleMapClick);
      map.getCanvas().style.cursor = "";
      pinMarker.remove();
      if (pinMarkerRef.current === pinMarker) {
        pinMarkerRef.current = null;
      }
    };
  }, [isPinStudioOpen, pinStudioTab, draftCoord, activePinItem, webglFallback]);

  function handleCoordInputChange(raw: string) {
    setCoordInput(raw);
    if (!raw.trim()) {
      setCoordParseError(null);
      return;
    }
    const parsed = parseGoogleMapsCoordinates(raw);
    if (!parsed) {
      setCoordParseError("Nhập dạng 10.9554, 106.7982 hoặc dán link Google Maps chứa @lat,lng");
      return;
    }
    setCoordParseError(null);
    setDraftCoord({ lng: parsed.lng, lat: parsed.lat });
    mapRef.current?.flyTo({
      center: [parsed.lng, parsed.lat],
      zoom: Math.max(mapRef.current.getZoom(), 16),
      duration: 500,
    });
  }

  async function handleSavePin() {
    if (!activePinItem || !draftCoord) return;
    if (!isValidWgs84(draftCoord.lng, draftCoord.lat)) {
      toast.error("Tọa độ WGS84 chưa hợp lệ.");
      return;
    }

    const payload: MapPinUpdate = {
      map_x: draftCoord.lng,
      map_y: draftCoord.lat,
      is_pinned: true,
    };

    setSavingPin(true);
    try {
      if (session && !session.isSandboxMode) {
        if (activePinItem.kind === "CAMPUS") {
          await api.core.pinCampus(activePinItem.id, payload);
        } else if (activePinItem.kind === "STATION") {
          await api.core.pinStation(activePinItem.id, payload);
        } else {
          await api.core.pinVendor(activePinItem.id, payload);
        }
      }

      const key = makePinOverrideKey(activePinItem.kind, activePinItem.id);
      setPinOverrides((prev) => ({ ...prev, [key]: payload }));

      await onPinSaved?.({
        kind: activePinItem.kind,
        id: activePinItem.id,
        map_x: payload.map_x,
        map_y: payload.map_y,
        is_pinned: true,
      });

      toast.success(`Đã lưu vị trí ghim cho ${activePinItem.label}`, {
        description: `Tọa độ ${draftCoord.lat.toFixed(5)}, ${draftCoord.lng.toFixed(5)}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể lưu vị trí ghim.";
      toast.error(msg);
    } finally {
      setSavingPin(false);
    }
  }

  async function handleUnpinTarget() {
    if (!activePinItem) return;
    const payload: MapPinUpdate = { map_x: null, map_y: null, is_pinned: false };
    setSavingPin(true);
    try {
      if (session && !session.isSandboxMode) {
        if (activePinItem.kind === "CAMPUS") {
          await api.core.pinCampus(activePinItem.id, payload);
        } else if (activePinItem.kind === "STATION") {
          await api.core.pinStation(activePinItem.id, payload);
        } else {
          await api.core.pinVendor(activePinItem.id, payload);
        }
      }
      const key = makePinOverrideKey(activePinItem.kind, activePinItem.id);
      setPinOverrides((prev) => ({ ...prev, [key]: payload }));
      await onPinSaved?.({
        kind: activePinItem.kind,
        id: activePinItem.id,
        map_x: null,
        map_y: null,
        is_pinned: false,
      });
      toast.success(`Đã gỡ ghim ${activePinItem.label} khỏi bản đồ.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể gỡ ghim.";
      toast.error(msg);
    } finally {
      setSavingPin(false);
    }
  }

  function handleCaptureCurrentViewportBounds() {
    const map = mapRef.current;
    if (!map) return;
    const center = map.getCenter();
    const zoom = Number(map.getZoom().toFixed(2));
    const b = map.getBounds();
    setBoundsDraft((prev) => ({
      ...prev,
      centerLng: center.lng.toFixed(5),
      centerLat: center.lat.toFixed(5),
      zoom: String(zoom),
      swLng: b.getWest().toFixed(5),
      swLat: b.getSouth().toFixed(5),
      neLng: b.getEast().toFixed(5),
      neLat: b.getNorth().toFixed(5),
    }));
    toast.info("Đã lấy khung nhìn hiện tại vào biểu mẫu Map Bounds.");
  }

  async function handleSaveMapBounds() {
    const swLng = Number(boundsDraft.swLng);
    const swLat = Number(boundsDraft.swLat);
    const neLng = Number(boundsDraft.neLng);
    const neLat = Number(boundsDraft.neLat);
    const centerLng = Number(boundsDraft.centerLng);
    const centerLat = Number(boundsDraft.centerLat);
    const zoom = Number(boundsDraft.zoom);
    const minZoom = Number(boundsDraft.minZoom);
    const maxZoom = Number(boundsDraft.maxZoom);

    if (
      !isValidWgs84(swLng, swLat) ||
      !isValidWgs84(neLng, neLat) ||
      !isValidWgs84(centerLng, centerLat) ||
      swLng >= neLng ||
      swLat >= neLat ||
      !Number.isFinite(minZoom) ||
      !Number.isFinite(maxZoom) ||
      minZoom > maxZoom
    ) {
      toast.error("Thông số khung bản đồ (bounds / zoom) chưa hợp lệ.");
      return;
    }

    const nextConfig: MapBoundsConfig = {
      center_lng: centerLng,
      center_lat: centerLat,
      zoom: Number.isFinite(zoom) ? zoom : 15,
      min_zoom: minZoom,
      max_zoom: maxZoom,
      bounds: [
        [swLng, swLat],
        [neLng, neLat],
      ],
      polygon: activeMapBounds?.polygon ?? resolvedBounds.polygon,
    };

    setSavingBounds(true);
    try {
      if (session && !session.isSandboxMode) {
        await api.core.updateMapBounds(nextConfig);
      }
      setLocalMapBounds(nextConfig);
      await onMapBoundsSaved?.(nextConfig);
      toast.success("Đã lưu cấu hình khung bản đồ (map_bounds) vào site_settings.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể lưu map_bounds.";
      toast.error(msg);
    } finally {
      setSavingBounds(false);
    }
  }

  function handleZoom(delta: number) {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ zoom: map.getZoom() + delta, duration: 240 });
  }

  function handleResetCamera() {
    const map = mapRef.current;
    if (!map) return;
    const bounds = computeFitBoundsForCampuses(
      effectiveCampuses,
      selectedCampusIds,
      activeMapBounds
    );
    if (bounds) {
      map.fitBounds(bounds, {
        padding: { top: 64, bottom: 64, left: 64, right: 88 },
        maxZoom: 16.4,
        duration: 550,
      });
    } else {
      map.flyTo({
        center: resolvedBounds.center,
        zoom: resolvedBounds.zoom,
        duration: 550,
      });
    }
  }

  function handleFocusShippers() {
    setLayers((prev) => ({ ...prev, shippers: true }));
    const first = shipperCheckpoints[0];
    if (first && mapRef.current) {
      mapRef.current.flyTo({ center: [first.lng, first.lat], zoom: 16, duration: 500 });
      setActiveSelection({ kind: "SHIPPER", id: first.id });
    } else {
      toast.info("Chưa có Shipper đang hoạt động trên bản đồ.");
    }
  }

  const surfacePanelClass = isDark
    ? "border-[#334155] bg-[#0F172A]/95 text-[#F1F5F9]"
    : "border-[#E2E8F0] bg-[#FFFFFF]/95 text-[#111827]";

  const floatingBtnClass = isDark
    ? "border-[#334155] bg-[#0F172A]/90 text-[#E2E8F0] hover:border-[#16A34A] hover:bg-[#1E293B]"
    : "border-[#E2E8F0] bg-white/95 text-[#111827] hover:border-[#111827]";

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border shadow-sm ${
        isDark ? "border-[#2A3B63] bg-[#0F172A]" : "border-[#E2E8F0] bg-[#F4EFE6]"
      }`}
    >
      {/* Bản đồ MapLibre V3 hoặc Fallback tương tác */}
      {!webglFallback ? (
        <div
          ref={containerRef}
          className="h-[500px] w-full sm:h-[580px]"
          onClick={() => {
            if (!isPinStudioOpen) {
              setActiveSelection(null);
              setLayersPopoverOpen(false);
            }
          }}
        />
      ) : (
        <div
          className={`flex h-[500px] flex-col justify-between p-4 sm:h-[580px] ${
            isDark ? "bg-[#0F172A] text-[#E2E8F0]" : "bg-[#F4EFE6] text-[#111827]"
          }`}
        >
          <div className="text-xs font-bold opacity-80">
            Chế độ sơ đồ tương tác (trình duyệt chưa bật WebGL) — Chỉ hiển thị điểm đã gắn ghim:
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {pinnedCampuses.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveSelection({ kind: "CAMPUS", id: c.id })}
                className={`rounded-xl border-2 p-2.5 text-left text-xs font-extrabold ${
                  c.status === "ACTIVE"
                    ? "border-[#111827] bg-white text-[#111827]"
                    : "border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B]"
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
            {pinnedVendors.map((v) => {
              const b = buildVendorBadge(v);
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setActiveSelection({ kind: "VENDOR", id: v.id })}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold ${b.bgClass}`}
                >
                  {b.compactText}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Floating Toolbar góc trên-phải (chuẩn phác thảo Warm Cream & Dark Slate) */}
      <div className="pointer-events-none absolute top-3 right-3 z-20 flex flex-col items-end gap-2">
        {/* Cụm nút Zoom & Căn giữa & Sáng/Tối & Lớp */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleTheme}
            title={isDark ? "Chuyển nền Sáng Warm Cream" : "Chuyển nền Tối Dark Slate"}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-extrabold shadow-sm backdrop-blur-sm transition cursor-pointer ${floatingBtnClass}`}
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5 text-[#FBBF24]" />
                <span>Sáng</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[#111827]" />
                <span>Tối</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setLayersPopoverOpen((v) => !v)}
            title="Bật/tắt lớp bản đồ"
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-extrabold shadow-sm backdrop-blur-sm transition cursor-pointer ${
              layersPopoverOpen
                ? "border-[#0A4396] bg-[#0A4396] text-white"
                : floatingBtnClass
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Lớp</span>
          </button>

          <div
            className={`flex items-center overflow-hidden rounded-xl border shadow-sm backdrop-blur-sm ${
              isDark ? "border-[#334155] bg-[#0F172A]/90" : "border-[#E2E8F0] bg-white/95"
            }`}
          >
            <button
              type="button"
              onClick={() => handleZoom(1)}
              aria-label="Phóng to bản đồ"
              className="flex h-9 w-8 items-center justify-center transition hover:bg-black/5 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleZoom(-1)}
              aria-label="Thu nhỏ bản đồ"
              className="flex h-9 w-8 items-center justify-center border-l border-current/10 transition hover:bg-black/5 cursor-pointer"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetCamera}
              aria-label="Căn giữa vùng LHU"
              title="Căn giữa vùng LHU"
              className="flex h-9 w-8 items-center justify-center border-l border-current/10 transition hover:bg-black/5 cursor-pointer"
            >
              <Crosshair className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Nút Chế độ Cắm Ghim (Pin Studio) */}
        <button
          type="button"
          onClick={() => {
            const next = !isPinStudioOpen;
            setPinStudioOpen(next);
            if (next) {
              setActiveSelection(null);
              setLayersPopoverOpen(false);
            }
          }}
          className={`pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold shadow-sm backdrop-blur-sm transition cursor-pointer ${
            isPinStudioOpen
              ? "border-[#0A4396] bg-[#0A4396] text-white"
              : floatingBtnClass
          }`}
        >
          <Pin className="h-3.5 w-3.5" />
          <span>{isPinStudioOpen ? "Cắm ghim (Đang bật)" : "Chế độ Cắm Ghim"}</span>
          {unpinnedCount > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-black ${
                isPinStudioOpen
                  ? "bg-white/20 text-white"
                  : "bg-[#EBF3FF] text-[#0A4396]"
              }`}
            >
              {unpinnedCount}
            </span>
          )}
        </button>

        {/* Nút Định vị Shipper */}
        <button
          type="button"
          onClick={handleFocusShippers}
          className={`pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold shadow-sm backdrop-blur-sm transition cursor-pointer ${floatingBtnClass}`}
        >
          <LocateFixed className="h-3.5 w-3.5 text-[#16A34A]" />
          <span>Định vị Shipper ({shipperCheckpoints.length})</span>
        </button>

        {/* Popover chọn lớp hiển thị */}
        {layersPopoverOpen && (
          <div
            className={`pointer-events-auto mt-1 w-56 rounded-2xl border p-3 text-xs shadow-xl backdrop-blur-md ${surfacePanelClass}`}
          >
            <div className="mb-2 flex items-center justify-between font-extrabold uppercase tracking-wider opacity-75">
              <span>Lớp bản đồ V3</span>
              <button
                type="button"
                onClick={() => setLayersPopoverOpen(false)}
                className="rounded p-0.5 hover:bg-black/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-1.5">
              {(
                [
                  ["campuses", `Cơ sở LHU (${pinnedCampuses.length})`, MapPin],
                  ["stations", `Trạm Ngăn A–F (${pinnedStations.length})`, Package],
                  ["vendors", `Quán / Kho / Shop (${pinnedVendors.length})`, Store],
                  ["routes", `Tuyến gom (${routesGeoJson.features.length})`, Route],
                  ["shippers", `Shipper mốc (${shipperCheckpoints.length})`, Bike],
                  ["slaRadar", `Radar SLA (${slaGeoJson.features.length})`, Radar],
                  ["heatmap", "Heatmap mật độ", Flame],
                ] as const
              ).map(([key, label, Icon]) => {
                const on = layers[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setLayers((prev) => ({ ...prev, [key]: !prev[key] }))}
                    className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left font-bold transition cursor-pointer ${
                      on
                        ? isDark
                          ? "bg-[#16A34A]/25 text-[#5EEAD4]"
                          : "bg-[#DCFCE7] text-[#15803D]"
                        : "opacity-65 hover:opacity-100"
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </span>
                    {on && <Check className="h-3.5 w-3.5" />}
                  </button>
                );
              })}

              <div className="border-t border-current/10 pt-1.5">
                <button
                  type="button"
                  onClick={() => setShowVendorNames((v) => !v)}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left font-bold hover:bg-black/5 cursor-pointer"
                >
                  <span>Hiện tên quán trên badge</span>
                  <span className="font-mono text-[10px] font-black text-[#0A4396]">
                    {showVendorNames ? "BẬT" : "GỌN"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Panel Chế độ Cắm Ghim (Pin Studio) nổi bên trái */}
      {isPinStudioOpen && (
        <aside
          className={`absolute top-3 bottom-3 left-3 z-20 flex w-[310px] max-w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-md ${surfacePanelClass}`}
        >
          <div className="flex items-center justify-between border-b border-current/10 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#0A4396]" />
              <span className="text-xs font-black uppercase tracking-wider">
                Chế độ Cắm Ghim (Pin Studio)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPinStudioOpen(false)}
              aria-label="Đóng Pin Studio"
              className="rounded-lg p-1 opacity-75 hover:bg-black/10 hover:opacity-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 2 tab: Cắm ghim điểm | Khung bản đồ map_bounds */}
          <div className="grid grid-cols-2 gap-1 border-b border-current/10 p-2">
            <button
              type="button"
              onClick={() => setPinStudioTab("PIN")}
              className={`inline-flex h-8 items-center justify-center gap-1 rounded-xl text-[11px] font-extrabold transition cursor-pointer ${
                pinStudioTab === "PIN"
                  ? "bg-[#0A4396] text-white"
                  : "opacity-75 hover:bg-black/5"
              }`}
            >
              <Pin className="h-3.5 w-3.5" />
              Cắm điểm ({unpinnedCount} mới)
            </button>
            <button
              type="button"
              onClick={() => setPinStudioTab("BOUNDS")}
              className={`inline-flex h-8 items-center justify-center gap-1 rounded-xl text-[11px] font-extrabold transition cursor-pointer ${
                pinStudioTab === "BOUNDS"
                  ? "bg-[#0A4396] text-white"
                  : "opacity-75 hover:bg-black/5"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Khung bản đồ
            </button>
          </div>

          {pinStudioTab === "PIN" ? (
            <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
              {/* Lọc nhanh loại đối tượng */}
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ["ALL", "Tất cả"],
                    ["CAMPUS", "Cơ sở"],
                    ["STATION", "Trạm"],
                    ["VENDOR", "Quán"],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setPinKindFilter(k)}
                    className={`h-7 rounded-lg border text-[10px] font-extrabold transition cursor-pointer ${
                      pinKindFilter === k
                        ? "border-[#0A4396] bg-[#EBF3FF] text-[#0A4396]"
                        : isDark
                          ? "border-[#334155] bg-[#1E293B] text-[#CBD5E1]"
                          : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {/* Chọn đối tượng (ưu tiên Chưa cắm ghim ở đầu) */}
              <div>
                <label className="mb-1 block text-[11px] font-extrabold opacity-80">
                  Điểm đang chỉnh (ưu tiên chưa cắm ghim)
                </label>
                <select
                  value={activePinItem ? makePinOverrideKey(activePinItem.kind, activePinItem.id) : ""}
                  disabled={filteredPinItems.length === 0}
                  onChange={(e) => {
                    const nextKey = e.target.value;
                    setPinTargetKey(nextKey);
                    const found = pinStudioItems.find(
                      (i) => makePinOverrideKey(i.kind, i.id) === nextKey
                    );
                    if (found && isValidWgs84(found.map_x, found.map_y)) {
                      mapRef.current?.flyTo({
                        center: [found.map_x!, found.map_y!],
                        zoom: Math.max(mapRef.current.getZoom(), 15.6),
                        duration: 450,
                      });
                    }
                  }}
                  className={`h-9 w-full rounded-xl border px-2.5 text-xs font-bold focus:border-[#0A4396] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 ${
                    isDark
                      ? "border-[#334155] bg-[#1E293B] text-white"
                      : "border-[#E2E8F0] bg-white text-[#111827]"
                  }`}
                >
                  {filteredPinItems.length === 0 && (
                    <option value="">Chưa có điểm nào trong nhóm này</option>
                  )}
                  {filteredPinItems.some((i) => !i.is_pinned) && (
                    <optgroup label="Chưa cắm ghim (Ưu tiên)">
                      {filteredPinItems
                        .filter((i) => !i.is_pinned)
                        .map((item) => (
                          <option
                            key={makePinOverrideKey(item.kind, item.id)}
                            value={makePinOverrideKey(item.kind, item.id)}
                          >
                            [Chưa ghim] {item.label}
                          </option>
                        ))}
                    </optgroup>
                  )}
                  {filteredPinItems.some((i) => i.is_pinned) && (
                    <optgroup label="Đã cắm ghim">
                      {filteredPinItems
                        .filter((i) => i.is_pinned)
                        .map((item) => (
                          <option
                            key={makePinOverrideKey(item.kind, item.id)}
                            value={makePinOverrideKey(item.kind, item.id)}
                          >
                            [Đã ghim] {item.label}
                          </option>
                        ))}
                    </optgroup>
                  )}
                </select>
                {activePinItem && (
                  <p className="mt-1 text-[11px] opacity-75">{activePinItem.sublabel}</p>
                )}
              </div>

              {/* Dán tọa độ hoặc link Google Maps */}
              <div>
                <label className="mb-1 block text-[11px] font-extrabold opacity-80">
                  Tọa độ Google Maps (lat, lng) hoặc Link
                </label>
                <input
                  type="text"
                  value={coordInput}
                  onChange={(e) => handleCoordInputChange(e.target.value)}
                  placeholder="10.9554, 106.7982 hoặc link @lat,lng"
                  className={`h-9 w-full rounded-xl border px-2.5 font-mono text-xs font-semibold focus:border-[#0A4396] focus:outline-none ${
                    isDark
                      ? "border-[#334155] bg-[#1E293B] text-white placeholder:text-slate-400"
                      : "border-[#E2E8F0] bg-white text-[#111827] placeholder:text-[#94A3B8]"
                  }`}
                />
                {coordParseError ? (
                  <p className="mt-1 text-[11px] font-semibold text-red-500">
                    {coordParseError}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] opacity-70">
                    Kéo ghim Terracotta trên bản đồ, bấm trực tiếp vào vị trí, hoặc dán link Google Maps.
                  </p>
                )}
              </div>

              {/* Nút hành động Lưu / Gỡ ghim / Hủy */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingPin || !activePinItem || !draftCoord}
                  onClick={() => void handleSavePin()}
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0A4396] px-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#08357A] disabled:opacity-50 cursor-pointer"
                >
                  <Check className="h-4 w-4" />
                  {savingPin ? "Đang lưu..." : "Lưu vị trí"}
                </button>
                {activePinItem?.is_pinned && (
                  <button
                    type="button"
                    disabled={savingPin}
                    onClick={() => void handleUnpinTarget()}
                    title="Gỡ ghim khỏi bản đồ"
                    className={`inline-flex h-10 items-center justify-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition cursor-pointer ${
                      isDark
                        ? "border-red-500/40 text-red-300 hover:bg-red-500/15"
                        : "border-red-200 text-red-700 hover:bg-red-50"
                    }`}
                  >
                    <MapPinOff className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPinStudioOpen(false)}
                  className={`h-10 rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
                    isDark
                      ? "border-[#334155] text-[#CBD5E1] hover:bg-white/5"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#111827]"
                  }`}
                >
                  Hủy
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5 text-xs">
              <p className="text-[11px] leading-relaxed opacity-75">
                Khóa vùng camera hiển thị mặc định cho khu vực ĐH Lạc Hồng (lưu vào{" "}
                <code className="font-mono font-bold">site_settings.map_bounds</code>).
              </p>

              <button
                type="button"
                onClick={handleCaptureCurrentViewportBounds}
                className={`inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                  isDark
                    ? "border-[#16A34A] bg-[#16A34A]/20 text-[#5EEAD4]"
                    : "border-[#16A34A] bg-[#DCFCE7] text-[#15803D]"
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" />
                Lấy khung nhìn bản đồ hiện tại
              </button>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] font-bold opacity-75">Tây Nam (SW Lat)</span>
                  <input
                    type="text"
                    value={boundsDraft.swLat}
                    onChange={(e) => setBoundsDraft((p) => ({ ...p, swLat: e.target.value }))}
                    className={`h-8 w-full rounded-lg border px-2 font-mono text-[11px] ${
                      isDark ? "border-[#334155] bg-[#1E293B]" : "border-[#E2E8F0] bg-white"
                    }`}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold opacity-75">Tây Nam (SW Lng)</span>
                  <input
                    type="text"
                    value={boundsDraft.swLng}
                    onChange={(e) => setBoundsDraft((p) => ({ ...p, swLng: e.target.value }))}
                    className={`h-8 w-full rounded-lg border px-2 font-mono text-[11px] ${
                      isDark ? "border-[#334155] bg-[#1E293B]" : "border-[#E2E8F0] bg-white"
                    }`}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold opacity-75">Đông Bắc (NE Lat)</span>
                  <input
                    type="text"
                    value={boundsDraft.neLat}
                    onChange={(e) => setBoundsDraft((p) => ({ ...p, neLat: e.target.value }))}
                    className={`h-8 w-full rounded-lg border px-2 font-mono text-[11px] ${
                      isDark ? "border-[#334155] bg-[#1E293B]" : "border-[#E2E8F0] bg-white"
                    }`}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold opacity-75">Đông Bắc (NE Lng)</span>
                  <input
                    type="text"
                    value={boundsDraft.neLng}
                    onChange={(e) => setBoundsDraft((p) => ({ ...p, neLng: e.target.value }))}
                    className={`h-8 w-full rounded-lg border px-2 font-mono text-[11px] ${
                      isDark ? "border-[#334155] bg-[#1E293B]" : "border-[#E2E8F0] bg-white"
                    }`}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold opacity-75">Min Zoom</span>
                  <input
                    type="number"
                    step="0.5"
                    value={boundsDraft.minZoom}
                    onChange={(e) => setBoundsDraft((p) => ({ ...p, minZoom: e.target.value }))}
                    className={`h-8 w-full rounded-lg border px-2 font-mono text-[11px] ${
                      isDark ? "border-[#334155] bg-[#1E293B]" : "border-[#E2E8F0] bg-white"
                    }`}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] font-bold opacity-75">Max Zoom</span>
                  <input
                    type="number"
                    step="0.5"
                    value={boundsDraft.maxZoom}
                    onChange={(e) => setBoundsDraft((p) => ({ ...p, maxZoom: e.target.value }))}
                    className={`h-8 w-full rounded-lg border px-2 font-mono text-[11px] ${
                      isDark ? "border-[#334155] bg-[#1E293B]" : "border-[#E2E8F0] bg-white"
                    }`}
                  />
                </label>
              </div>

              <button
                type="button"
                disabled={savingBounds}
                onClick={() => void handleSaveMapBounds()}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#111827] px-3 text-xs font-extrabold text-white transition hover:bg-[#0A4396] disabled:opacity-50 cursor-pointer"
              >
                <Check className="h-4 w-4" />
                {savingBounds ? "Đang lưu khung..." : "Lưu khung map_bounds"}
              </button>
            </div>
          )}

          {/* Footer tóm tắt nhanh */}
          <div className="border-t border-current/10 px-3.5 py-2 text-[11px] font-semibold opacity-75">
            Đã ghim: {pinnedCampuses.length} cơ sở · {pinnedStations.length} trạm ·{" "}
            {pinnedVendors.length} quán
          </div>
        </aside>
      )}

      {/* Hover Preview nhỏ gọn cho Quán khi rê chuột (không khóa thao tác) */}
      {hoveredVendor && (
        <div
          className={`pointer-events-none absolute top-3 left-3 z-20 max-w-xs rounded-2xl border px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-md ${surfacePanelClass}`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-black">{hoveredVendor.name}</span>
            {hoveredVendor.pending_over_5m_count > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold text-red-700">
                <AlertTriangle className="h-3 w-3" />
                Trễ &gt;5p ({hoveredVendor.pending_over_5m_count})
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[11px] opacity-75">
            Tiến độ: {hoveredVendor.completed_orders_today}/{hoveredVendor.total_orders_today} đơn ·
            Bấm để xem thao tác Hybrid &amp; Google Maps
          </div>
        </div>
      )}

      {/* Popover chi tiết Quán / Kho / Shop SV (khi click) */}
      {selectedVendor && (
        <div
          className={`absolute right-3 bottom-10 left-3 z-20 rounded-2xl border p-4 shadow-2xl backdrop-blur-md sm:left-auto sm:w-96 ${surfacePanelClass}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase text-[#0A4396]">
                  <Store className="h-3.5 w-3.5" aria-hidden="true" />
                  {selectedVendor.vendor_type === "LHU_INTERNAL"
                    ? "Kho nội bộ LHU"
                    : selectedVendor.vendor_type === "STUDENT_SHOP"
                      ? "Shop Sinh viên LHU"
                      : "Quán đối tác"}
                </span>
                {selectedVendor.pending_over_5m_count > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-extrabold text-[#B91C1C]">
                    <AlertTriangle className="h-3 w-3" />
                    Trễ &gt; 5p ({selectedVendor.pending_over_5m_count} đơn)
                  </span>
                )}
              </div>
              <h3 className="mt-0.5 text-base font-black">{selectedVendor.name}</h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveSelection(null)}
              aria-label="Đóng chi tiết quán"
              className="rounded-lg p-1 opacity-70 hover:bg-black/10 hover:opacity-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold opacity-80">
            <span>
              Tiến độ:{" "}
              <strong className="font-mono">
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
                  className={`h-8 rounded-xl border text-[11px] font-extrabold transition cursor-pointer ${
                    selectedVendor.vendor_status === st
                      ? "border-[#0A4396] bg-[#0A4396] text-white"
                      : isDark
                        ? "border-[#334155] bg-[#1E293B] text-[#CBD5E1]"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:border-[#111827]"
                  }`}
                >
                  {st === "OPEN" ? "Mở bán" : st === "OVERLOADED" ? "Quá tải" : "Tạm nghỉ"}
                </button>
              ))}
            </div>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                if (onHybridConfirmVendor) {
                  onHybridConfirmVendor(selectedVendor.id);
                } else {
                  toast.info(`Liên hệ quán ${selectedVendor.short_name} (${selectedVendor.contact_phone_masked})`);
                }
              }}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#111827] px-3 text-xs font-extrabold text-white transition hover:bg-[#0A4396] cursor-pointer"
            >
              <PhoneCall className="h-3.5 w-3.5" />
              Gọi quán (Hybrid)
            </button>
            {isValidWgs84(selectedVendor.map_x, selectedVendor.map_y) && (
              <a
                href={buildGoogleMapsSearchUrl(selectedVendor.map_y!, selectedVendor.map_x!)}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition ${
                  isDark
                    ? "border-[#334155] bg-[#1E293B] text-white hover:border-[#16A34A]"
                    : "border-[#E2E8F0] bg-white text-[#111827] hover:border-[#111827]"
                }`}
              >
                <Navigation className="h-3.5 w-3.5 text-[#16A34A]" />
                Google Maps
                <ExternalLink className="h-3 w-3 opacity-60" />
              </a>
            )}
          </div>
        </div>
      )}

      {/* Popover chi tiết Cơ sở LHU */}
      {selectedCampus && (
        <div
          className={`absolute right-3 bottom-10 left-3 z-20 rounded-2xl border p-4 shadow-2xl backdrop-blur-md sm:left-auto sm:w-88 ${surfacePanelClass}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-[#16A34A]">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                Cơ sở {selectedCampus.short_code} · Trạng thái {selectedCampus.status}
              </div>
              <h3 className="mt-0.5 text-base font-black">{selectedCampus.name}</h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveSelection(null)}
              aria-label="Đóng chi tiết cơ sở"
              className="rounded-lg p-1 opacity-70 hover:bg-black/10 hover:opacity-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            {onToggleCampusStatus && (
              <button
                type="button"
                onClick={() => onToggleCampusStatus(selectedCampus)}
                className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold text-white transition cursor-pointer ${
                  selectedCampus.status === "ACTIVE"
                    ? "bg-[#111827] hover:bg-red-700"
                    : "bg-[#16A34A] hover:bg-[#15803D]"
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
            {isValidWgs84(selectedCampus.map_x, selectedCampus.map_y) && (
              <a
                href={buildGoogleMapsSearchUrl(selectedCampus.map_y!, selectedCampus.map_x!)}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition ${
                  isDark
                    ? "border-[#334155] bg-[#1E293B] text-white"
                    : "border-[#E2E8F0] bg-white text-[#111827] hover:border-[#111827]"
                }`}
              >
                <Navigation className="h-3.5 w-3.5 text-[#0A4396]" />
                Google Maps
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleOpenPinForEntity("CAMPUS", selectedCampus.id)}
            className="mt-2 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#0A4396]/60 text-[11px] font-extrabold text-[#0A4396] hover:bg-[#0A4396]/10 cursor-pointer"
          >
            <Pin className="h-3 w-3" />
            Điều chỉnh vị trí ghim cơ sở này
          </button>
        </div>
      )}

      {/* Popover chi tiết Trạm nhận hàng Ngăn A–F */}
      {selectedStation && (
        <div
          className={`absolute right-3 bottom-10 left-3 z-20 rounded-2xl border p-4 shadow-2xl backdrop-blur-md sm:left-auto sm:w-88 ${surfacePanelClass}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-[#0A4396]">
                <Package className="h-3.5 w-3.5" />
                Trạm nhận hàng Ngăn {selectedStation.compartments.join("–")}
              </div>
              <h3 className="mt-0.5 text-base font-black">{selectedStation.name}</h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveSelection(null)}
              aria-label="Đóng chi tiết trạm"
              className="rounded-lg p-1 opacity-70 hover:bg-black/10 hover:opacity-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleOpenPinForEntity("STATION", selectedStation.id)}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#0A4396] px-3 text-xs font-extrabold text-white hover:bg-[#08357A] cursor-pointer"
            >
              <Pin className="h-3.5 w-3.5" />
              Chỉnh vị trí
            </button>
            {isValidWgs84(selectedStation.map_x, selectedStation.map_y) && (
              <a
                href={buildGoogleMapsSearchUrl(selectedStation.map_y!, selectedStation.map_x!)}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold ${
                  isDark
                    ? "border-[#334155] bg-[#1E293B] text-white"
                    : "border-[#E2E8F0] bg-white text-[#111827]"
                }`}
              >
                <Navigation className="h-3.5 w-3.5 text-[#16A34A]" />
                Google Maps
              </a>
            )}
          </div>
        </div>
      )}

      {/* Popover chi tiết Shipper Checkpoint */}
      {selectedShipper && (
        <div
          className={`absolute right-3 bottom-10 left-3 z-20 rounded-2xl border p-4 shadow-2xl backdrop-blur-md sm:left-auto sm:w-88 ${surfacePanelClass}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase text-[#16A34A]">
                <Bike className="h-3.5 w-3.5" />
                Shipper Checkpoint · {selectedShipper.status}
              </div>
              <h3 className="mt-0.5 text-sm font-black">{selectedShipper.displayName}</h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveSelection(null)}
              aria-label="Đóng chi tiết shipper"
              className="rounded-lg p-1 opacity-70 hover:bg-black/10 hover:opacity-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1.5 text-xs font-semibold opacity-80">{selectedShipper.statusText}</p>
          <div className="mt-1 flex items-center justify-between text-[11px] opacity-70">
            <span>Mốc thao tác SSE (không GPS nền)</span>
            {selectedShipper.updatedAt && (
              <span className="font-mono font-bold text-[#16A34A]">
                Cập nhật {formatCheckpointTime(selectedShipper.updatedAt)}
              </span>
            )}
          </div>
          <div className="mt-2.5">
            <div className="flex justify-between text-[11px] font-bold">
              <span>Giỏ xe quy đổi</span>
              <span className="font-mono">
                {selectedShipper.usedUnits}/{selectedShipper.capacityUnits} đv (
                {selectedShipper.utilizationPct}%)
              </span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-black/10">
              <div
                className={`h-full rounded-full ${
                  selectedShipper.utilizationPct >= 85 ? "bg-[#0A4396]" : "bg-[#16A34A]"
                }`}
                style={{ width: `${Math.min(100, selectedShipper.utilizationPct)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Thanh tọa độ gọn góc dưới-phải */}
      <div
        className={`pointer-events-none absolute right-3 bottom-2.5 z-10 flex items-center gap-2 rounded-lg border px-2.5 py-1 font-mono text-[10px] font-bold backdrop-blur-sm ${
          isDark
            ? "border-[#334155] bg-[#0F172A]/85 text-[#94A3B8]"
            : "border-[#E2E8F0] bg-white/85 text-[#64748B]"
        }`}
      >
        <span>LHU Map V3</span>
        <span>·</span>
        <span>
          {cursorCoords
            ? `${cursorCoords.lat.toFixed(4)}, ${cursorCoords.lng.toFixed(4)}`
            : `${resolvedBounds.center[1].toFixed(4)}, ${resolvedBounds.center[0].toFixed(4)}`}
        </span>
      </div>
    </div>
  );
}
