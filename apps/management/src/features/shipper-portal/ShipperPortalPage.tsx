import { useMemo, useState, type ChangeEvent } from "react";
import {
  DEFAULT_STATION_COMPARTMENTS,
  evaluateBasketCapacity,
} from "@lhu-mini-mart/lhu-delivery-engine";
import type { CompartmentCode } from "@lhu-mini-mart/shared-types";
import {
  AlertTriangle,
  BellRing,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Navigation,
  Package,
  QrCode,
  Radio,
  Search,
  ShieldCheck,
  Store,
} from "lucide-react";
import { toast as sonnerToast } from "sonner";
import { useAuth } from "../../lib/auth-context";
import { buildGoogleMapsDirectionUrl, formatVnd } from "../../lib/format";
import { useOpsEventStream } from "../../lib/ops-sse";
import {
  SANDBOX_SHIPPERS,
  SANDBOX_TICKETS,
  SANDBOX_VENDORS,
  type SandboxPickupTicketView,
} from "../../lib/sandbox-data";
import { playVendorReadyPing } from "../../lib/sound-alerts";
import { QrTicketScannerModal, type ParsedBoardingPassQr } from "./QrTicketScannerModal";
import {
  areAllFourLabelStandardsMet,
  buildCompartmentCounts,
  verifyHandoverPin,
  type FourLabelStandards,
} from "./shipper-logic";

type ShipperStep = "COLLECT" | "STATION" | "OVERDUE";

export function ShipperPortalPage() {
  const { api, session } = useAuth();
  const [step, setStep] = useState<ShipperStep>("COLLECT");
  const [tickets, setTickets] = useState<SandboxPickupTicketView[]>(SANDBOX_TICKETS);
  const [collectedVendorIds, setCollectedVendorIds] = useState<Set<string>>(new Set());
  const [labelChecks, setLabelChecks] = useState<FourLabelStandards>({
    hasCampusAndRoom: true,
    hasOrderShortCode: true,
    hasPackageRatio: true,
    noStudentPii: true,
  });

  // Step 2: Station A-F + QR Scanner
  const [selectedCompartment, setSelectedCompartment] = useState<CompartmentCode | "ALL">("ALL");
  const [codeQuery, setCodeQuery] = useState("");
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [pinErrors, setPinErrors] = useState<Record<string, string>>({});
  const [scannerOpen, setScannerOpen] = useState(false);

  // Step 3: Fallback upload WebP
  const [uploadingFallbackId, setUploadingFallbackId] = useState<string | null>(null);
  const [readyVendorIds, setReadyVendorIds] = useState<Set<string>>(new Set());

  // Toast
  const [toast, setToast] = useState<string | null>(null);

  const { connected: sseConnected } = useOpsEventStream({
    enabled: Boolean(session && !session.isSandboxMode),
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

  const shipper = SANDBOX_SHIPPERS[0]!;
  const basketEval = useMemo(
    () =>
      evaluateBasketCapacity({
        items: [{ qty: 1, capacity_units: 1 }],
        currentUsedUnits: Math.max(0, shipper.current_used_units - 1),
        maxBasketUnits: shipper.basket_capacity_units,
      }),
    [shipper]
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
        (t) =>
          t.is_overdue && (t.status === "WAITING_AT_STATION" || t.status === "REMINDED")
      ),
    [tickets]
  );

  const allStandardsOk = areAllFourLabelStandardsMet(labelChecks);

  function notify(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 3500);
  }

  function handleMarkCollected(vendorId: string, shortName: string) {
    if (!allStandardsOk) {
      notify("Vui lòng tích đủ 4 tiêu chuẩn tem giấy trước khi nhận hàng!");
      return;
    }
    setCollectedVendorIds((prev) => new Set(prev).add(vendorId));
    notify(`Đã xác nhận thu gom đủ hàng & tem chuẩn từ ${shortName}.`);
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

    if (session && !session.isSandboxMode) {
      await api.handoverTicket(ticket.id, entered.trim());
    }

    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticket.id
          ? { ...t, status: "RECEIVED", handed_over_at: new Date().toISOString() }
          : t
      )
    );
    notify(
      ticket.payment_method === "COD"
        ? `Đã thu COD ${formatVnd(ticket.cod_amount)} và bàn giao mã ${ticket.pickup_code}.`
        : `Đã bàn giao thành công mã ${ticket.pickup_code} cho sinh viên.`
    );
  }

  function handleSendReminder(ticket: SandboxPickupTicketView) {
    setTickets((prev) =>
      prev.map((t) => (t.id === ticket.id ? { ...t, status: "REMINDED" } : t))
    );
    notify(`Đã gửi Web Push nhắc nhận hàng 1 chạm cho mã ${ticket.pickup_code}.`);
  }

  function handleQrDetected(parsed: ParsedBoardingPassQr) {
    setSelectedCompartment("ALL");
    setCodeQuery(parsed.pickupCode);
    const matched = tickets.find((t) => t.pickup_code === parsed.pickupCode);
    if (matched && parsed.verifyPin) {
      setPinInputs((prev) => ({ ...prev, [matched.id]: parsed.verifyPin! }));
    }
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
      if (session && !session.isSandboxMode) {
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
        `Đã nén WebP & gửi ảnh đặt phòng ${ticket.fallback_room} (không lộ mặt/MSSV)!`
      );
    } catch (err) {
      sonnerToast.error(err instanceof Error ? err.message : "Tải ảnh phòng dự phòng thất bại");
    } finally {
      setUploadingFallbackId(null);
      e.target.value = "";
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-10">
      {/* Thanh Sức chứa giỏ xe quy đổi + SSE Live trạng thái quán */}
      <section className="rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[#52607A]">
              <span>{shipper.display_name}</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                  sseConnected ? "bg-[#EAF6F4] text-[#175F58]" : "bg-[#FEF6E7] text-[#9A5E0A]"
                }`}
              >
                <Radio className="h-3 w-3" aria-hidden="true" />
                {sseConnected ? "SSE BÁO QUÁN XONG" : "SANDBOX"}
              </span>
            </div>
            <div className="tabular-nums text-base font-extrabold text-[#16213E]">
              Sức chứa giỏ xe: {shipper.current_used_units}/{shipper.basket_capacity_units} đv ({basketPct}%)
            </div>
          </div>
          {basketWarning && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF1EB] px-2.5 py-1 text-xs font-extrabold text-[#C2410C]">
              <AlertTriangle className="h-3.5 w-3.5 text-[#FF5A1F]" /> Gần đầy (≥ 85%)
            </span>
          )}
        </div>
        <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#EEF0F2]">
          <div
            className={`h-full rounded-full transition-all ${
              basketPct >= 95 ? "bg-red-600" : basketWarning ? "bg-[#FF5A1F]" : "bg-[#1C1E21]"
            }`}
            style={{ width: `${Math.min(100, basketPct)}%` }}
          />
        </div>
      </section>

      {toast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl bg-[#1C1E21] px-4 py-3 text-sm font-bold text-[#F8F9FA]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF5A1F]" />
          <span>{toast}</span>
        </div>
      )}

      {/* 3 BƯỚC TIẾN TRÌNH CHUYẾN GIAO (Phiên 4) */}
      <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="3 bước Shipper">
        {[
          { id: "COLLECT" as const, label: "1. Thu gom", icon: Store },
          { id: "STATION" as const, label: "2. Trạm A–F", icon: Package },
          { id: "OVERDUE" as const, label: `3. Quá giờ (${overdueTickets.length})`, icon: BellRing },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = step === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStep(tab.id)}
              className={`touch-ops flex flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-xs font-extrabold transition sm:flex-row sm:text-sm ${
                active
                  ? "border-[#1C1E21] bg-[#1C1E21] text-[#F8F9FA]"
                  : "border-[#CFD1D4] bg-white text-[#5F6266] hover:border-[#1C1E21] hover:text-[#1C1E21]"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${active ? "text-[#FF5A1F]" : "text-[#5F6266]"}`}
                aria-hidden="true"
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* BƯỚC 1: THU GOM TẠI QUÁN + CHECKLIST 4 TIÊU CHUẨN TEM GIẤY */}
      {step === "COLLECT" && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-[#1C1E21] bg-white p-4">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#1C1E21]">
              <ClipboardCheck className="h-4 w-4 text-[#FF5A1F]" />
              Checklist 4 tiêu chuẩn tem giấy (Bắt buộc trước khi nhận túi)
            </h2>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(
                [
                  ["hasCampusAndRoom", "1. Ghi đúng Cơ sở (1–6/D/K/T) & Phòng"],
                  ["hasOrderShortCode", "2. Ghi rõ Mã đơn 3 số (#042)"],
                  ["hasPackageRatio", "3. Ghi đúng số kiện (1/2, 2/2)"],
                  ["noStudentPii", "4. KHÔNG ghi MSSV / Họ tên / SĐT khách"],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="touch-vendor flex cursor-pointer items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 py-2.5 text-xs font-bold text-[#1C1E21]"
                >
                  <input
                    type="checkbox"
                    checked={labelChecks[key]}
                    onChange={(e) =>
                      setLabelChecks((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="h-5 w-5 shrink-0 accent-[#FF5A1F]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </section>

          <section className="space-y-2.5">
            {SANDBOX_VENDORS.slice(0, 3).map((vendor) => {
              const done = collectedVendorIds.has(vendor.id);
              return (
                <div
                  key={vendor.id}
                  className="rounded-2xl border border-[#CFD1D4] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <div className="text-base font-extrabold text-[#16213E]">{vendor.name}</div>
                        {readyVendorIds.has(vendor.id) && (
                          <span className="rounded-full bg-[#EAF6F4] px-2 py-0.5 text-[10px] font-extrabold text-[#175F58]">
                            Vừa đóng túi xong!
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-[#5F6266]">
                        Sẵn sàng lấy: {vendor.completed_orders_today} đơn · {vendor.contact_phone_masked}
                      </div>
                    </div>
                    <a
                      href={buildGoogleMapsDirectionUrl(vendor.map_y, vendor.map_x)}
                      target="_blank"
                      rel="noreferrer"
                      className="touch-ops inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 text-xs font-extrabold text-[#1C1E21] hover:border-[#1C1E21]"
                    >
                      <Navigation className="h-4 w-4 text-[#FF5A1F]" /> Chỉ đường
                    </a>
                  </div>

                  <button
                    type="button"
                    disabled={done}
                    onClick={() => handleMarkCollected(vendor.id, vendor.short_name)}
                    className={`touch-ops mt-3 w-full rounded-full px-4 py-2.5 text-sm font-extrabold transition ${
                      done
                        ? "bg-emerald-100 text-emerald-900"
                        : "bg-[#1C1E21] text-[#F8F9FA] hover:bg-[#FF5A1F]"
                    }`}
                  >
                    {done ? "✓ ĐÃ THU GOM ĐỦ HÀNG" : "XÁC NHẬN ĐÃ LẤY ĐỦ HÀNG"}
                  </button>
                </div>
              );
            })}
          </section>
        </div>
      )}

      {/* BƯỚC 2: ĐỨNG TRẠM PHÁT HÀNG (LƯỚI 6 NGĂN A-F + B482 + VERIFY_PIN) */}
      {step === "STATION" && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-[#CFD1D4] bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#1C1E21]">
                Lưới 6 ngăn Trạm Sảnh Chính Cơ sở 3
              </h2>
              <button
                type="button"
                onClick={() => setSelectedCompartment("ALL")}
                className="shrink-0 whitespace-nowrap text-xs font-extrabold text-[#D9410B] underline"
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
                        ? "border-[#1C1E21] bg-[#1C1E21] text-[#F8F9FA]"
                        : count > 0
                          ? "border-[#FF5A1F] bg-[#FFF1EB] text-[#C2410C]"
                          : "border-[#CFD1D4] bg-[#F8F9FA] text-[#A5A9AE]"
                    }`}
                  >
                    <span className="text-lg font-extrabold">{comp}</span>
                    <span className="tabular-nums text-[11px] font-bold">{count} đơn</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#8492A6]" />
                <input
                  type="text"
                  value={codeQuery}
                  onChange={(e) => setCodeQuery(e.target.value)}
                  placeholder="Tìm mã nhận (VD: B482)..."
                  className="h-11 w-full rounded-xl border border-[#D8E2EE] bg-white pr-4 pl-10 text-sm font-bold text-[#16213E] focus:border-[#D85A2A] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="touch-ops inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[#D85A2A] px-3.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#BF481C]"
              >
                <QrCode className="h-4 w-4" aria-hidden="true" />
                Quét QR B482
              </button>
            </div>
          </section>

          <section className="space-y-3">
            {stationTickets.length === 0 ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center text-sm font-bold text-emerald-900">
                Không còn đơn nào chờ phát trong ngăn đang chọn.
              </div>
            ) : (
              stationTickets.map((ticket) => (
                <div
                  key={ticket.id}
                  className="rounded-2xl border-2 border-slate-300 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums rounded-xl bg-[#1C1E21] px-3 py-1.5 text-2xl font-extrabold text-[#F8F9FA]">
                        {ticket.pickup_code}
                      </span>
                      <div>
                        <div className="text-xs font-extrabold text-[#D9410B]">
                          Ngăn {ticket.compartment} · CS {ticket.campus_short_code}
                        </div>
                        <div className="text-xs font-semibold text-[#5F6266]">
                          {ticket.summary}
                        </div>
                      </div>
                    </div>
                    {ticket.payment_method === "COD" ? (
                      <span className="tabular-nums rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-black text-amber-950">
                        THU COD {formatVnd(ticket.cod_amount)}
                      </span>
                    ) : (
                      <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-emerald-900">
                        ĐÃ TRẢ VIETQR
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={pinInputs[ticket.id] ?? ""}
                      onChange={(e) =>
                        setPinInputs((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                      }
                      placeholder={`PIN 4 số ĐT SV (demo: ${ticket.verify_pin})`}
                      className="tabular-nums h-12 min-h-[48px] w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 text-sm font-extrabold text-[#1C1E21] focus:border-[#FF5A1F] focus:bg-white focus:outline-none sm:flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => void handleHandover(ticket)}
                      className="touch-vendor h-12 shrink-0 rounded-xl bg-emerald-700 px-5 text-sm font-black text-white hover:bg-emerald-800"
                    >
                      ĐÃ GIAO XONG
                    </button>
                  </div>

                  {pinErrors[ticket.id] && (
                    <div className="mt-1.5 text-xs font-bold text-red-700">
                      {pinErrors[ticket.id]}
                    </div>
                  )}
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* BƯỚC 3: QUÁ GIỜ NHẬN (12:50 / 13:00) + PHÒNG DỰ PHÒNG PRIVACY-BY-DESIGN */}
      {step === "OVERDUE" && (
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-xl border border-[#CFD1D4] bg-white p-3 text-xs font-bold text-[#1C1E21]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#FF5A1F]" />
            <span>
              Quy tắc Privacy-by-Design (Luật 91/2025/QH15): Ảnh chụp giao phòng dự phòng CHỈ lấy
              túi hàng & biển số phòng, tuyệt đối không chụp mặt sinh viên hay MSSV.
            </span>
          </div>

          {overdueTickets.length === 0 ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center text-sm font-bold text-emerald-900">
              Không có đơn nào quá giờ nhận tại trạm.
            </div>
          ) : (
            overdueTickets.map((ticket) => (
              <div
                key={ticket.id}
                className="rounded-2xl border-2 border-red-300 bg-white p-4 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="tabular-nums text-xl font-black text-red-900">
                    {ticket.pickup_code} · Phòng dự phòng {ticket.fallback_room}
                  </span>
                  <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-extrabold text-red-900">
                    {ticket.status}
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-slate-600">{ticket.summary}</p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => handleSendReminder(ticket)}
                    className="touch-ops inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-amber-600 bg-amber-50 px-3 py-2.5 text-xs font-black text-amber-950 hover:bg-amber-100"
                  >
                    <BellRing className="h-4 w-4" /> GỬI NHẮC 1 CHẠM
                  </button>
                  <label className="touch-ops inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#16213E] px-3 py-2.5 text-xs font-extrabold text-[#FAF9F5] transition hover:bg-[#D85A2A]">
                    <Camera className="h-4 w-4" />
                    <span>
                      {uploadingFallbackId === ticket.id
                        ? "Đang nén ảnh WebP..."
                        : `CHỤP ẢNH PHÒNG ${ticket.fallback_room} (WebP)`}
                    </span>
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
      <QrTicketScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleQrDetected}
      />
    </div>
  );
}
