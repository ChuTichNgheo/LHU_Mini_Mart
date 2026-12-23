import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import {
  DEFAULT_STATION_COMPARTMENTS,
  evaluateBasketCapacity,
} from "@lhu-mini-mart/lhu-delivery-engine";
import type {
  Campus,
  CompartmentCode,
  PickupStation,
  ShipperCheckpointType,
  Vendor,
} from "@lhu-mini-mart/shared-types";
import {
  AlertTriangle,
  BellRing,
  Bike,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ClipboardList,
  LogOut,
  MapPin,
  Navigation,
  Package,
  QrCode,
  Search,
  ShieldCheck,
  Store,
  Truck,
} from "lucide-react";
import { toast as sonnerToast } from "sonner";
import { IS_SANDBOX_ALLOWED, useAuth } from "../../lib/auth-context";
import { buildGoogleMapsDirectionUrl, formatVnd } from "../../lib/format";
import { useOpsEventStream } from "../../lib/ops-sse";
import {
  SANDBOX_CAMPUSES,
  SANDBOX_SHIPPERS,
  SANDBOX_STATIONS,
  SANDBOX_TICKETS,
  SANDBOX_VENDORS,
  type SandboxPickupTicketView,
} from "../../lib/sandbox-data";
import { playVendorReadyPing } from "../../lib/sound-alerts";
import { formatCheckpointTime } from "../campus-map/map-logic";
import { QrTicketScannerModal, type ParsedBoardingPassQr } from "./QrTicketScannerModal";
import {
  areAllFourLabelStandardsMet,
  buildCompartmentCounts,
  verifyHandoverPin,
  type FourLabelStandards,
} from "./shipper-logic";

type ShipperNavTab = "ORDERS" | "COLLECT" | "STATION";

interface ActiveCheckpointView {
  type: ShipperCheckpointType;
  targetId: string;
  label: string;
  updatedAt: string;
}

export function ShipperPortalPage() {
  const { api, session, enterSandboxRole, logout } = useAuth();
  const isLive = Boolean(session && !session.isSandboxMode);
  const useSandboxData = Boolean(IS_SANDBOX_ALLOWED && session?.isSandboxMode);
  const [activeTab, setActiveTab] = useState<ShipperNavTab>("COLLECT");
  const [showOverdueDrawer, setShowOverdueDrawer] = useState(false);

  const [campuses, setCampuses] = useState<Campus[]>(() =>
    useSandboxData ? SANDBOX_CAMPUSES : []
  );
  const [stations, setStations] = useState<PickupStation[]>(() =>
    useSandboxData ? SANDBOX_STATIONS : []
  );
  const [vendors, setVendors] = useState<Vendor[]>(() =>
    useSandboxData ? SANDBOX_VENDORS : []
  );
  const [activeShipperId, setActiveShipperId] = useState<string | null>(() =>
    useSandboxData ? (SANDBOX_SHIPPERS[0]?.id ?? null) : null
  );
  const [basketCapacity, setBasketCapacity] = useState<number>(() =>
    useSandboxData ? (SANDBOX_SHIPPERS[0]?.basket_capacity_units ?? 30) : 30
  );
  const [basketUsed, setBasketUsed] = useState<number>(() =>
    useSandboxData ? (SANDBOX_SHIPPERS[0]?.current_used_units ?? 26) : 0
  );
  const [selectedStationId, setSelectedStationId] = useState<string>(() =>
    useSandboxData ? (SANDBOX_STATIONS[0]?.id ?? "") : ""
  );

  const [tickets, setTickets] = useState<SandboxPickupTicketView[]>(() =>
    useSandboxData ? SANDBOX_TICKETS : []
  );
  const [collectingVendorIds, setCollectingVendorIds] = useState<Set<string>>(new Set());
  const [collectedVendorIds, setCollectedVendorIds] = useState<Set<string>>(new Set());
  const [activeCheckpoint, setActiveCheckpoint] = useState<ActiveCheckpointView | null>(null);
  const [sendingCheckpoint, setSendingCheckpoint] = useState(false);
  const [labelChecks, setLabelChecks] = useState<FourLabelStandards>({
    hasCampusAndRoom: true,
    hasOrderShortCode: true,
    hasPackageRatio: true,
    noStudentPii: true,
  });

  useEffect(() => {
    if (!isLive) return;
    let cancelled = false;
    Promise.all([
      api.listCampuses(),
      api.listStations(),
      api.listVendors(),
      api.listShippers(),
    ])
      .then(([campusList, stationList, vendorList, shipperList]) => {
        if (cancelled) return;
        setCampuses(campusList);
        setStations(stationList);
        if (stationList.length > 0) {
          setSelectedStationId((prev) =>
            stationList.some((st) => st.id === prev) ? prev : stationList[0]!.id
          );
        }
        setVendors(vendorList);
        const matchedShipper =
          shipperList.find((s) => s.user_id === session?.user.id) ?? shipperList[0];
        if (matchedShipper) {
          setActiveShipperId(matchedShipper.id);
          setBasketCapacity(matchedShipper.basket_capacity_units);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          sonnerToast.error(
            err instanceof Error ? err.message : "Không thể tải dữ liệu tuyến giao từ máy chủ."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [api, isLive, session?.user.id]);

  // Station A-F + QR Scanner
  const [selectedCompartment, setSelectedCompartment] = useState<CompartmentCode | "ALL">("ALL");
  const [codeQuery, setCodeQuery] = useState("");
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [pinErrors, setPinErrors] = useState<Record<string, string>>({});
  const [scannerOpen, setScannerOpen] = useState(false);

  // Fallback upload WebP
  const [uploadingFallbackId, setUploadingFallbackId] = useState<string | null>(null);
  const [readyVendorIds, setReadyVendorIds] = useState<Set<string>>(new Set());

  useOpsEventStream({
    enabled: isLive,
    streamUrl: api.core.getOpsStreamUrl(),
    accessToken: session?.accessToken ?? null,
    onEvent: (evt) => {
      if (evt.event === "VENDOR_ORDER_READY") {
        playVendorReadyPing();
        const vendorId = typeof evt.data.vendor_id === "string" ? evt.data.vendor_id : "";
        const code = typeof evt.data.short_code === "string" ? evt.data.short_code : "";
        if (vendorId) {
          setReadyVendorIds((prev) => new Set(prev).add(vendorId));
        }
        sonnerToast.success(
          code ? `Quán vừa đóng túi xong đơn #${code}! Tới lấy ngay!` : "Quán vừa báo đóng túi xong!"
        );
      }
    },
  });

  const shipperDisplayName = isLive
    ? session?.user.full_name || "Shipper LHU"
    : SANDBOX_SHIPPERS[0]!.display_name;

  const selectedStation = useMemo(
    () => stations.find((st) => st.id === selectedStationId) ?? stations[0] ?? null,
    [stations, selectedStationId]
  );

  const selectedStationCampusCode = useMemo(() => {
    if (!selectedStation) return "3";
    return campuses.find((c) => c.id === selectedStation.campus_id)?.short_code ?? "3";
  }, [campuses, selectedStation]);

  const basketEval = useMemo(
    () =>
      evaluateBasketCapacity({
        items: [{ qty: 1, capacity_units: 1 }],
        currentUsedUnits: Math.max(0, basketUsed - 1),
        maxBasketUnits: basketCapacity,
      }),
    [basketUsed, basketCapacity]
  );

  const basketPct = basketEval.ok ? Math.round(basketEval.utilizationRatio * 100) : 0;
  const basketWarning = basketEval.ok && basketEval.isWarning;

  const compartmentCounts = useMemo(() => buildCompartmentCounts(tickets), [tickets]);

  const stationTickets = useMemo(() => {
    const q = codeQuery.trim().toUpperCase();
    return tickets.filter((t) => {
      if (t.status !== "WAITING_AT_STATION" && t.status !== "REMINDED") return false;
      if (selectedCompartment !== "ALL" && t.compartment !== selectedCompartment) return false;
      if (q && !t.pickup_code.includes(q) && !t.order_short_code.includes(q)) return false;
      return true;
    });
  }, [tickets, selectedCompartment, codeQuery]);

  const overdueTickets = useMemo(
    () =>
      tickets.filter(
        (t) => t.is_overdue && (t.status === "WAITING_AT_STATION" || t.status === "REMINDED")
      ),
    [tickets]
  );

  const allStandardsOk = areAllFourLabelStandardsMet(labelChecks);

  async function sendCheckpoint(
    checkpointType: ShipperCheckpointType,
    targetId: string,
    fallbackLabel: string
  ) {
    setSendingCheckpoint(true);
    try {
      let label = fallbackLabel;
      let updatedAt = new Date().toISOString();
      if (isLive) {
        const res = await api.recordShipperCheckpoint({
          shipper_id: activeShipperId,
          checkpoint_type: checkpointType,
          target_id: targetId,
          basket_used_units: basketUsed,
        });
        label = res.label;
        updatedAt = res.updated_at;
        setBasketUsed(res.basket_used_units);
        setBasketCapacity(res.basket_capacity_units);
      }
      setActiveCheckpoint({
        type: checkpointType,
        targetId,
        label,
        updatedAt,
      });
      sonnerToast.success(`Đã cập nhật mốc: ${label}`);
    } catch (err) {
      sonnerToast.error(
        err instanceof Error ? err.message : "Không thể cập nhật mốc trạng thái Shipper"
      );
    } finally {
      setSendingCheckpoint(false);
    }
  }

  async function handleStartCollecting(vendorId: string, shortName: string) {
    setCollectingVendorIds((prev) => new Set(prev).add(vendorId));
    await sendCheckpoint("COLLECTING_AT_VENDOR", vendorId, `Đang gom tại ${shortName}`);
  }

  async function handleMarkCollected(vendorId: string, shortName: string) {
    if (!allStandardsOk) {
      sonnerToast.error("Vui lòng xác nhận đủ 4 kiểm tra tem giấy trước khi nhận hàng!");
      return;
    }
    setCollectedVendorIds((prev) => new Set(prev).add(vendorId));
    await sendCheckpoint("COLLECTED_VENDOR", vendorId, `Đã lấy xong tại ${shortName}`);
  }

  async function handleHeadingToStation() {
    if (!selectedStation) return;
    await sendCheckpoint(
      "HEADING_TO_STATION",
      selectedStation.id,
      `Đang về Trạm CS ${selectedStationCampusCode}`
    );
    setActiveTab("STATION");
  }

  async function handleArriveAtStation() {
    if (!selectedStation) return;
    await sendCheckpoint(
      "AT_STATION",
      selectedStation.id,
      `Đang đứng Trạm CS ${selectedStationCampusCode} phát hàng`
    );
  }

  async function handleHandover(ticket: SandboxPickupTicketView) {
    const entered = pinInputs[ticket.id] ?? "";
    const check = verifyHandoverPin(ticket.verify_pin, entered);
    if (!check.ok) {
      setPinErrors((prev) => ({ ...prev, [ticket.id]: check.reason }));
      return;
    }
    setPinErrors((prev) => {
      const next = { ...prev };
      delete next[ticket.id];
      return next;
    });

    if (isLive) {
      await api.handoverTicket(ticket.id, entered.trim());
    }

    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticket.id
          ? { ...t, status: "RECEIVED", handed_over_at: new Date().toISOString() }
          : t
      )
    );
    sonnerToast.success(
      ticket.payment_method === "COD"
        ? `Đã thu COD ${formatVnd(ticket.cod_amount)} và bàn giao mã ${ticket.pickup_code}.`
        : `Đã bàn giao thành công mã ${ticket.pickup_code} cho sinh viên.`
    );
  }

  function handleSendReminder(ticket: SandboxPickupTicketView) {
    setTickets((prev) =>
      prev.map((t) => (t.id === ticket.id ? { ...t, status: "REMINDED" } : t))
    );
    sonnerToast.info(`Đã gửi nhắc nhận hàng 1 chạm cho mã ${ticket.pickup_code}.`);
  }

  function handleQrDetected(parsed: ParsedBoardingPassQr) {
    setSelectedCompartment("ALL");
    setCodeQuery(parsed.pickupCode);
    const matched = tickets.find((t) => t.pickup_code === parsed.pickupCode);
    if (matched && parsed.verifyPin) {
      setPinInputs((prev) => ({ ...prev, [matched.id]: parsed.verifyPin! }));
    }
    setActiveTab("STATION");
    sonnerToast.success(
      parsed.verifyPin
        ? `Đã quét mã ${parsed.pickupCode} và điền sẵn PIN ${parsed.verifyPin}!`
        : `Đã tìm thấy vé ${parsed.pickupCode}`
    );
  }

  async function handleFallbackPhotoUpload(
    ticket: SandboxPickupTicketView,
    e: ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFallbackId(ticket.id);
    try {
      let photoUrl = URL.createObjectURL(file);
      if (isLive) {
        const uploaded = await api.core.uploadMedia(file, file.name, "fallback");
        photoUrl = uploaded.url;
        await api.fallbackDropTicket(ticket.id, photoUrl);
      }
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticket.id
            ? { ...t, status: "DROPPED_OFF_FALLBACK", fallback_photo_url: photoUrl }
            : t
        )
      );
      sonnerToast.success(
        `Đã gửi ảnh giao phòng dự phòng ${ticket.fallback_room} (ẩn danh, không lộ MSSV).`
      );
    } catch (err) {
      sonnerToast.error(err instanceof Error ? err.message : "Tải ảnh phòng dự phòng thất bại");
    } finally {
      setUploadingFallbackId(null);
      e.target.value = "";
    }
  }

  return (
    <div className="min-h-dvh bg-[#F5F7FA] pb-20 text-[#111827] lg:pb-8">
      {/* SOLID #0A4396 HEADER */}
      <header className="sticky top-0 z-30 shadow-xs">
        <div className="bg-[#0A4396] text-white">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src="/icon.svg"
                alt="LHU Mini Mart"
                width={34}
                height={34}
                className="h-[34px] w-[34px] shrink-0 rounded-lg ring-1 ring-white/25"
              />
              <div className="min-w-0 leading-tight">
                <div className="truncate text-[17px] font-bold tracking-tight text-white">
                  LHU Quản lý
                </div>
                <div className="mt-0.5 truncate text-xs text-white/80">
                  Đợt Trưa · 12:00 · {shipperDisplayName}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-[#111827]">
                <span className="h-2 w-2 rounded-full bg-[#16A34A]" aria-hidden="true" />
                Đang chạy
              </span>
              <button
                type="button"
                onClick={() => logout()}
                aria-label="Đăng xuất"
                title="Đăng xuất"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white transition hover:bg-white/20"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Desktop Underlined Navigation Bar */}
        <div className="hidden border-b border-[#E2E8F0] bg-white lg:block">
          <div className="mx-auto grid max-w-3xl grid-cols-3 text-center" role="tablist">
            {(
              [
                { id: "ORDERS", label: `Đơn hàng (${tickets.length})` },
                { id: "COLLECT", label: "Thu gom tại quán" },
                { id: "STATION", label: `Giao nhận Trạm A–F (${stationTickets.length})` },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative py-3 text-[13px] transition ${
                    active ? "font-semibold text-[#0A4396]" : "font-medium text-[#64748B]"
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[#0A4396]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 py-4">
        {/* Basket Capacity & Live Checkpoint Summary Strip */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-[#64748B]">Sức chứa giỏ xe quy đổi</div>
              <div className="mt-0.5 font-mono text-lg font-bold text-[#111827] tabular-nums">
                {basketUsed}/{basketCapacity} đv ({basketPct}%)
              </div>
            </div>
            {basketWarning && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-1 text-xs font-semibold text-[#B45309]">
                <AlertTriangle className="h-3.5 w-3.5" />
                Gần đầy (≥ 85%)
              </span>
            )}
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
            <div
              className={`h-full rounded-full transition-all ${
                basketPct >= 95 ? "bg-[#DC2626]" : basketWarning ? "bg-[#D97706]" : "bg-[#0A4396]"
              }`}
              style={{ width: `${Math.min(100, basketPct)}%` }}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <Bike className="h-4 w-4 shrink-0 text-[#0A4396]" aria-hidden="true" />
              <span className="truncate font-semibold text-[#111827]">
                {activeCheckpoint
                  ? activeCheckpoint.label
                  : "Chưa báo mốc — bấm trạng thái bên dưới khi tới Quán hoặc Trạm"}
              </span>
            </div>
            <span className="shrink-0 font-mono text-[11px] font-medium text-[#64748B]">
              {activeCheckpoint
                ? `Lúc ${formatCheckpointTime(activeCheckpoint.updatedAt)}`
                : "Cập nhật trực tiếp"}
            </span>
          </div>

          {IS_SANDBOX_ALLOWED && session?.isSandboxMode && (
            <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2.5 text-xs">
              <span className="text-[#64748B]">Chuyển góc nhìn nhanh:</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => enterSandboxRole("ADMIN")}
                  className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 font-semibold text-[#0A4396] hover:bg-[#EBF3FF]"
                >
                  Admin
                </button>
                <button
                  type="button"
                  onClick={() => enterSandboxRole("VENDOR")}
                  className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 font-semibold text-[#0A4396] hover:bg-[#EBF3FF]"
                >
                  Quán
                </button>
              </div>
            </div>
          )}
        </section>

        {/* TAB: ĐƠN HÀNG (Tổng quan danh sách vé trong chuyến) */}
        {activeTab === "ORDERS" && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#111827]">
                Tất cả đơn trên tuyến ({tickets.length})
              </h2>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0A4396] px-3 text-xs font-semibold text-white hover:bg-[#08357A]"
              >
                <QrCode className="h-4 w-4" />
                Quét QR
              </button>
            </div>

            {tickets.map((ticket) => (
              <div
                key={ticket.id}
                className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-lg bg-[#0A4396] px-2.5 py-1 font-mono text-xl font-bold text-white tabular-nums">
                      {ticket.pickup_code}
                    </span>
                    <div>
                      <div className="text-xs font-bold text-[#0A4396]">
                        Ngăn {ticket.compartment} · CS {ticket.campus_short_code} · #
                        {ticket.order_short_code}
                      </div>
                      <div className="text-xs text-[#64748B]">{ticket.summary}</div>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      ticket.status === "RECEIVED"
                        ? "bg-[#DCFCE7] text-[#16A34A]"
                        : ticket.is_overdue
                          ? "bg-[#FEF2F2] text-[#DC2626]"
                          : "bg-[#FEF3C7] text-[#B45309]"
                    }`}
                  >
                    {ticket.status === "RECEIVED"
                      ? "Đã giao"
                      : ticket.is_overdue
                        ? "Quá giờ"
                        : "Chờ phát"}
                  </span>
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCompartment(ticket.compartment);
                      setActiveTab("STATION");
                    }}
                    className="h-10 flex-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#111827] hover:border-[#0A4396] hover:text-[#0A4396]"
                  >
                    Mở tại Trạm Ngăn {ticket.compartment}
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* TAB: THU GOM TẠI QUÁN (Bước 1) */}
        {activeTab === "COLLECT" && (
          <div className="space-y-4">
            {/* Checklist 4 điểm kiểm tra tem giấy Privacy-by-Design */}
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-4">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#111827]">
                <ClipboardCheck className="h-4 w-4 text-[#0A4396]" />
                Kiểm tra tem dán túi (Bắt buộc trước khi nhận)
              </h2>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    ["hasCampusAndRoom", "1. Đúng Cơ sở (1–6/D/K/T) & Mã nhận"],
                    ["hasOrderShortCode", "2. Rõ Mã đơn 3 số (#042)"],
                    ["hasPackageRatio", "3. Đúng số kiện (1/2, 2/2)"],
                    ["noStudentPii", "4. KHÔNG lộ MSSV / Họ tên / SĐT"],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#111827]"
                  >
                    <input
                      type="checkbox"
                      checked={labelChecks[key]}
                      onChange={(e) =>
                        setLabelChecks((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="h-4.5 w-4.5 shrink-0 accent-[#0A4396]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </section>

            {/* Danh sách Quán cần thu gom */}
            <section className="space-y-3">
              {vendors.slice(0, 5).map((vendor) => {
                const collecting = collectingVendorIds.has(vendor.id);
                const done = collectedVendorIds.has(vendor.id);
                const metric = useSandboxData
                  ? SANDBOX_VENDORS.find((sv) => sv.id === vendor.id)
                  : undefined;

                return (
                  <div
                    key={vendor.id}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="text-[15px] font-bold text-[#111827]">{vendor.name}</div>
                          {readyVendorIds.has(vendor.id) && (
                            <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-semibold text-[#16A34A]">
                              Quán vừa đóng túi xong
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-[#64748B]">
                          {metric
                            ? `Sẵn sàng lấy: ${metric.completed_orders_today} đơn`
                            : `Trạng thái: ${vendor.vendor_status}`}
                        </div>
                      </div>

                      {vendor.map_y !== null && vendor.map_x !== null && (
                        <a
                          href={buildGoogleMapsDirectionUrl(vendor.map_y, vendor.map_x)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#0A4396] hover:border-[#0A4396] hover:bg-[#EBF3FF]"
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          Chỉ đường
                        </a>
                      )}
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={sendingCheckpoint || done}
                        onClick={() => void handleStartCollecting(vendor.id, vendor.short_name)}
                        className={`touch-ops rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                          collecting && !done
                            ? "border-[#0A4396] bg-[#EBF3FF] text-[#0A4396]"
                            : "border-[#E2E8F0] bg-white text-[#111827] hover:border-[#0A4396]"
                        } disabled:opacity-55`}
                      >
                        {collecting && !done ? "● Đang gom tại Quán" : "Đang gom tại Quán"}
                      </button>

                      <button
                        type="button"
                        disabled={sendingCheckpoint || done}
                        onClick={() => void handleMarkCollected(vendor.id, vendor.short_name)}
                        className={`touch-ops rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                          done
                            ? "bg-[#DCFCE7] text-[#16A34A]"
                            : "bg-[#0A4396] text-white hover:bg-[#08357A]"
                        }`}
                      >
                        {done ? "✓ Đã lấy xong" : "Đã lấy xong"}
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Mốc chuyển sang Trạm phát hàng */}
              {selectedStation ? (
                <div className="rounded-xl border border-[#BFDBFE] bg-[#EBF3FF] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0A4396]">
                      Chuyển sang Trạm phát hàng
                    </span>
                    {stations.length > 1 && (
                      <select
                        aria-label="Chọn trạm đích"
                        value={selectedStationId}
                        onChange={(e) => setSelectedStationId(e.target.value)}
                        className="h-8 rounded-lg border border-[#93C5FD] bg-white px-2.5 text-xs font-semibold text-[#111827]"
                      >
                        {stations.map((st) => {
                          const csCode =
                            campuses.find((c) => c.id === st.campus_id)?.short_code ?? "?";
                          return (
                            <option key={st.id} value={st.id}>
                              Trạm CS {csCode} — {st.name}
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={sendingCheckpoint}
                    onClick={() => void handleHeadingToStation()}
                    className="touch-vendor mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#0A4396] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#08357A] disabled:opacity-60"
                  >
                    <Bike className="h-4.5 w-4.5" aria-hidden="true" />
                    Đang về Trạm CS {selectedStationCampusCode}
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
                  Chưa có Trạm Ngăn A–F nào trên hệ thống. Vui lòng báo Quản trị viên khởi tạo
                  Trạm &amp; Đợt giao tại mục Phân bổ.
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB: GIAO NHẬN TẠI TRẠM A–F (Bước 2 + Quá giờ phụ) */}
        {activeTab === "STATION" && (
          <div className="space-y-4">
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-4">
              {selectedStation && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
                    <MapPin className="h-4 w-4 text-[#0A4396]" aria-hidden="true" />
                    <span>
                      {selectedStation.name} (CS {selectedStationCampusCode})
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={sendingCheckpoint}
                    onClick={() => void handleArriveAtStation()}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                      activeCheckpoint?.type === "AT_STATION" &&
                      activeCheckpoint.targetId === selectedStation.id
                        ? "bg-[#16A34A] text-white"
                        : "bg-[#0A4396] text-white hover:bg-[#08357A]"
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {activeCheckpoint?.type === "AT_STATION" &&
                    activeCheckpoint.targetId === selectedStation.id
                      ? "Đang đứng Trạm phát hàng"
                      : "Báo đang đứng Trạm phát hàng"}
                  </button>
                </div>
              )}

              {/* Lưới 6 ngăn A-F */}
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#111827]">
                  Chọn ngăn A–F
                </h2>
                <button
                  type="button"
                  onClick={() => setSelectedCompartment("ALL")}
                  className="text-xs font-semibold text-[#0A4396] hover:underline"
                >
                  Xem tất cả
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {DEFAULT_STATION_COMPARTMENTS.map((comp) => {
                  const count = compartmentCounts[comp];
                  const active = selectedCompartment === comp;
                  return (
                    <button
                      key={comp}
                      type="button"
                      onClick={() => setSelectedCompartment(active ? "ALL" : comp)}
                      className={`touch-ops flex flex-col items-center justify-center rounded-xl border py-2 transition ${
                        active
                          ? "border-[#0A4396] bg-[#0A4396] text-white"
                          : count > 0
                            ? "border-[#0A4396] bg-[#EBF3FF] text-[#0A4396]"
                            : "border-[#E2E8F0] bg-[#F8FAFC] text-[#94A3B8]"
                      }`}
                    >
                      <span className="font-mono text-lg font-bold">{comp}</span>
                      <span className="font-mono text-[11px] font-semibold tabular-nums">
                        {count} đơn
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Search + QR Scanner */}
              <div className="mt-3 flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#94A3B8]" />
                  <input
                    type="text"
                    value={codeQuery}
                    onChange={(e) => setCodeQuery(e.target.value)}
                    placeholder="Tìm mã nhận (VD: B482)..."
                    className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pr-4 pl-10 font-mono text-sm font-semibold text-[#111827] placeholder:font-sans placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:bg-white focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="touch-ops inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[#0A4396] px-3.5 text-xs font-semibold text-white transition hover:bg-[#08357A]"
                >
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  Quét QR
                </button>
              </div>
            </section>

            {/* High-Contrast Outdoor Sunlight Pickup Cards */}
            <section className="space-y-3">
              {stationTickets.length === 0 ? (
                <div className="rounded-xl border border-[#BBF7D0] bg-[#DCFCE7] p-6 text-center text-sm font-semibold text-[#15803D]">
                  Không còn đơn nào chờ phát trong ngăn đang chọn.
                </div>
              ) : (
                stationTickets.map((ticket) => (
                  <div
                    key={ticket.id}
                    className="rounded-xl border-2 border-[#CBD5E1] bg-white p-4 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="rounded-xl bg-[#0A4396] px-3.5 py-2 font-mono text-3xl font-extrabold tracking-tight text-white tabular-nums">
                          {ticket.pickup_code}
                        </span>
                        <div>
                          <div className="text-sm font-bold text-[#0A4396]">
                            Ngăn {ticket.compartment} · CS {ticket.campus_short_code}
                          </div>
                          <div className="text-xs font-medium text-[#64748B]">{ticket.summary}</div>
                        </div>
                      </div>
                      {ticket.payment_method === "COD" ? (
                        <span className="rounded-lg bg-[#FEF3C7] px-2.5 py-1 font-mono text-xs font-bold text-[#B45309] tabular-nums">
                          COD {formatVnd(ticket.cod_amount)}
                        </span>
                      ) : (
                        <span className="rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-xs font-bold text-[#16A34A]">
                          ĐÃ TRẢ VIETQR
                        </span>
                      )}
                    </div>

                    <div className="mt-3.5 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={pinInputs[ticket.id] ?? ""}
                        onChange={(e) =>
                          setPinInputs((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                        }
                        placeholder={`Nhập PIN 4 số xác nhận (mẫu: ${ticket.verify_pin})`}
                        className="h-12 min-h-[48px] w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 font-mono text-base font-bold text-[#111827] placeholder:font-sans placeholder:text-xs placeholder:font-medium placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:bg-white focus:outline-none sm:flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => void handleHandover(ticket)}
                        className="touch-vendor h-12 shrink-0 rounded-xl bg-[#16A34A] px-5 text-sm font-semibold text-white transition hover:bg-[#15803D]"
                      >
                        Xác nhận đã giao
                      </button>
                    </div>

                    {pinErrors[ticket.id] && (
                      <div className="mt-1.5 text-xs font-semibold text-[#DC2626]">
                        {pinErrors[ticket.id]}
                      </div>
                    )}
                  </div>
                ))
              )}
            </section>

            {/* Secondary Action: Quá giờ nhận & Giao phòng dự phòng (Privacy-by-Design) */}
            <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
              <button
                type="button"
                onClick={() => setShowOverdueDrawer((v) => !v)}
                className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
              >
                <div className="flex items-center gap-2">
                  <BellRing
                    className={`h-4 w-4 ${
                      overdueTickets.length > 0 ? "text-[#DC2626]" : "text-[#64748B]"
                    }`}
                  />
                  <span className="text-xs font-bold text-[#111827]">
                    Đơn quá giờ nhận &amp; Giao phòng dự phòng ({overdueTickets.length})
                  </span>
                </div>
                {showOverdueDrawer ? (
                  <ChevronUp className="h-4 w-4 text-[#64748B]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#64748B]" />
                )}
              </button>

              {showOverdueDrawer && (
                <div className="space-y-3 border-t border-[#E2E8F0] p-4">
                  <div className="flex items-start gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px] font-medium text-[#64748B]">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0A4396]" />
                    <span>
                      Ảnh chụp giao phòng dự phòng CHỈ lấy túi hàng &amp; biển số phòng, tuyệt đối
                      không chụp mặt sinh viên hay MSSV.
                    </span>
                  </div>

                  {overdueTickets.length === 0 ? (
                    <div className="rounded-lg bg-[#DCFCE7] p-4 text-center text-xs font-semibold text-[#15803D]">
                      Không có đơn nào quá giờ nhận tại trạm.
                    </div>
                  ) : (
                    overdueTickets.map((ticket) => (
                      <div
                        key={ticket.id}
                        className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-base font-bold text-[#DC2626]">
                            {ticket.pickup_code} · Phòng {ticket.fallback_room}
                          </span>
                          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#DC2626]">
                            Quá giờ
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#64748B]">{ticket.summary}</p>
                        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={() => handleSendReminder(ticket)}
                            className="touch-ops inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D97706] bg-white px-3 py-2 text-xs font-semibold text-[#B45309] hover:bg-[#FEF3C7]"
                          >
                            <BellRing className="h-3.5 w-3.5" />
                            Nhắc sinh viên nhận
                          </button>
                          <label className="touch-ops inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0A4396] px-3 py-2 text-xs font-semibold text-white hover:bg-[#08357A]">
                            <Camera className="h-3.5 w-3.5" />
                            {uploadingFallbackId === ticket.id
                              ? "Đang tải ảnh..."
                              : `Chụp ảnh giao P.${ticket.fallback_room}`}
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              disabled={uploadingFallbackId === ticket.id}
                              onChange={(e) => void handleFallbackPhotoUpload(ticket, e)}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* MOBILE BOTTOM NAVIGATION (3 Tabs on White: Đơn hàng · Thu gom · Giao nhận) */}
      <nav
        aria-label="Thanh điều hướng đáy Shipper"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E2E8F0] bg-white lg:hidden"
      >
        <div className="grid grid-cols-3">
          {(
            [
              { id: "ORDERS", label: "Đơn hàng", icon: ClipboardList },
              { id: "COLLECT", label: "Thu gom", icon: Store },
              { id: "STATION", label: "Giao nhận", icon: Truck },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] transition ${
                  active ? "font-semibold text-[#0A4396]" : "font-medium text-[#64748B]"
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Camera QR Scanner Modal */}
      <QrTicketScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleQrDetected}
      />

      {/* Keep Package icon clean */}
      <span className="sr-only">
        <Package />
      </span>
    </div>
  );
}
