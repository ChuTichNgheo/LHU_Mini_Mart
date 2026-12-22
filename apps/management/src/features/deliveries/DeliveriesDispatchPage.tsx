import { useMemo, useState } from "react";
import {
  generatePickupCode,
  generateVerifyPin,
  selectBalancedCompartment,
} from "@lhu-mini-mart/lhu-delivery-engine";
import {
  ArrowLeft,
  Bike,
  Check,
  CheckCheck,
  CheckCircle2,
  Layers,
  MapPin,
  PlusCircle,
  Ticket,
  Truck,
  X,
} from "lucide-react";
import {
  SANDBOX_CAMPUSES,
  SANDBOX_SHIPPERS,
  SANDBOX_STATIONS,
  SANDBOX_TICKETS,
  type SandboxPickupTicketView,
} from "../../lib/sandbox-data";
import { formatCampusCardCode, toggleCampusSelection } from "../campus-map/map-logic";
import { buildCompartmentCounts } from "../shipper-portal/shipper-logic";

interface DeliveriesDispatchPageProps {
  readonly onBackToAllocation?: () => void;
}

export function DeliveriesDispatchPage({ onBackToAllocation }: DeliveriesDispatchPageProps = {}) {
  const [tickets, setTickets] = useState<SandboxPickupTicketView[]>(SANDBOX_TICKETS);
  const [selectedCampusIds, setSelectedCampusIds] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const campusByShortCode = useMemo(
    () => new Map(SANDBOX_CAMPUSES.map((c) => [c.short_code, c])),
    []
  );
  const campusById = useMemo(
    () => new Map(SANDBOX_CAMPUSES.map((c) => [c.id, c])),
    []
  );

  const filteredTickets = useMemo(() => {
    if (selectedCampusIds.length === 0) return tickets;
    const selectedCodes = new Set(
      SANDBOX_CAMPUSES.filter((c) => selectedCampusIds.includes(c.id)).map((c) => c.short_code)
    );
    return tickets.filter((t) => selectedCodes.has(t.campus_short_code));
  }, [tickets, selectedCampusIds]);

  const routeGroups = useMemo(() => {
    const groups = new Map<
      string,
      {
        campusId: string;
        shortCode: SandboxPickupTicketView["campus_short_code"];
        campusName: string;
        stationName: string;
        shippers: string[];
        tickets: SandboxPickupTicketView[];
      }
    >();

    for (const ticket of filteredTickets) {
      const campus = campusByShortCode.get(ticket.campus_short_code);
      const campusId = campus?.id ?? ticket.campus_short_code;
      const existing = groups.get(campusId);
      if (existing) {
        existing.tickets.push(ticket);
        continue;
      }
      const station =
        SANDBOX_STATIONS.find((s) => s.id === ticket.station_id) ??
        SANDBOX_STATIONS.find((s) => s.campus_id === campusId);
      const assignedShippers = SANDBOX_SHIPPERS.filter((sh) =>
        campus ? sh.campus_ids.includes(campus.id) : false
      ).map((sh) => sh.display_name.split("—")[0]?.trim() || sh.display_name);

      groups.set(campusId, {
        campusId,
        shortCode: ticket.campus_short_code,
        campusName: campus?.name ?? `Cơ sở ${ticket.campus_short_code}`,
        stationName: station?.name ?? "Trạm nhận hàng LHU",
        shippers: assignedShippers,
        tickets: [ticket],
      });
    }

    return Array.from(groups.values());
  }, [filteredTickets, campusByShortCode]);

  function handleIssueNextBalancedTicket() {
    const targetStation =
      SANDBOX_STATIONS.find((s) => selectedCampusIds.includes(s.campus_id)) ??
      SANDBOX_STATIONS[0]!;
    const targetCampus = campusById.get(targetStation.campus_id);
    const campusShortCode = (targetCampus?.short_code ?? "3") as SandboxPickupTicketView["campus_short_code"];

    const counts = buildCompartmentCounts(tickets);
    const compartment = selectBalancedCompartment(counts, targetStation.compartments);
    const existingCodes = new Set(tickets.map((t) => t.pickup_code));
    const gen = generatePickupCode({ compartment, existingCodes });
    if (!gen.ok) {
      setToast(gen.message);
      return;
    }

    const pin = generateVerifyPin();
    const nextOrderNum = String(44 + tickets.length).padStart(3, "0");
    const newTicket: SandboxPickupTicketView = {
      id: `88880000-0000-4000-8000-${String(Date.now()).slice(-12)}`,
      order_id: `55550000-0000-4000-8000-${String(Date.now()).slice(-12)}`,
      station_id: targetStation.id,
      slot_id: tickets[0]!.slot_id,
      compartment: gen.compartment,
      pickup_code: gen.pickupCode,
      verify_pin: pin,
      status: "WAITING_AT_STATION",
      fallback_photo_url: null,
      handed_over_at: null,
      order_short_code: nextOrderNum,
      campus_short_code: campusShortCode,
      fallback_room: campusShortCode === "1" ? "A105" : "B201",
      payment_method: "VIETQR_SEPAY",
      cod_amount: 0,
      is_overdue: false,
      summary: `Đơn #${nextOrderNum} — Tự động phân bổ vào ngăn ít tải nhất (CS ${campusShortCode})`,
    };

    setTickets((prev) => [newTicket, ...prev]);
    setToast(
      `Đã cấp mã ${gen.pickupCode} (Ngăn ${gen.compartment} · CS ${campusShortCode}) · PIN ${pin}.`
    );
    window.setTimeout(() => setToast(null), 4000);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div>
          {onBackToAllocation && (
            <button
              type="button"
              onClick={onBackToAllocation}
              className="mb-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#0A4396] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Quay lại Cơ sở &amp; Trạm
            </button>
          )}
          <h1 className="flex items-center gap-2 text-lg font-bold text-[#111827]">
            <Truck className="h-5 w-5 text-[#0A4396]" />
            Điều phối Tuyến theo Cơ sở &amp; Cấp ngăn A–F
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B] sm:text-sm">
            Lọc tuyến theo cơ sở LHU và tự động cân bằng tải vào 6 ngăn A–F.
          </p>
        </div>
        <button
          type="button"
          onClick={handleIssueNextBalancedTicket}
          className="touch-ops inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0A4396] px-4 text-xs font-semibold text-white transition hover:bg-[#08357A] sm:w-auto"
        >
          <PlusCircle className="h-4 w-4" />
          Cấp mã ngăn tự động (Cân bằng A–F)
        </button>
      </div>

      {/* Bộ lọc đa cơ sở */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[#111827]">
            Lọc tuyến theo Cơ sở
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCampusIds(SANDBOX_CAMPUSES.map((c) => c.id))}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-[11px] font-semibold text-[#111827] hover:border-[#0A4396] hover:text-[#0A4396]"
            >
              <Layers className="h-3 w-3" /> Tất cả
            </button>
            <button
              type="button"
              onClick={() =>
                setSelectedCampusIds(
                  SANDBOX_CAMPUSES.filter((c) => c.status === "ACTIVE").map((c) => c.id)
                )
              }
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 text-[11px] font-semibold text-[#16A34A]"
            >
              <CheckCheck className="h-3 w-3" /> Đang mở
            </button>
            <button
              type="button"
              onClick={() => setSelectedCampusIds([])}
              disabled={selectedCampusIds.length === 0}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[11px] font-semibold text-[#64748B] disabled:opacity-40"
            >
              <X className="h-3 w-3" /> Bỏ chọn
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {SANDBOX_CAMPUSES.map((c) => {
            const active = selectedCampusIds.includes(c.id);
            const count = tickets.filter((t) => t.campus_short_code === c.short_code).length;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCampusIds((prev) => toggleCampusSelection(prev, c.id))}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
                  active
                    ? "border-[#0A4396] bg-[#0A4396] text-white"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#111827] hover:border-[#0A4396]"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    c.status === "ACTIVE"
                      ? "bg-[#16A34A]"
                      : c.status === "COMING_SOON"
                        ? "bg-[#D97706]"
                        : "bg-[#94A3B8]"
                  }`}
                />
                <span>{formatCampusCardCode(c.short_code)}</span>
                <span
                  className={`rounded-full px-1.5 font-mono text-[10px] ${
                    active ? "bg-white/20 text-white" : "bg-white text-[#64748B]"
                  }`}
                >
                  {count}
                </span>
                {active && <Check className="h-3 w-3" />}
              </button>
            );
          })}
        </div>
      </section>

      {toast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl bg-[#16A34A] px-4 py-2.5 text-xs font-semibold text-white sm:text-sm"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {routeGroups.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-xs font-medium text-[#64748B]">
          Chưa có vé nhận hàng nào thuộc nhóm cơ sở đang lọc.
        </div>
      ) : (
        <div className="space-y-4">
          {routeGroups.map((group) => (
            <section
              key={group.campusId}
              className="rounded-xl border border-[#E2E8F0] bg-white p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#0A4396] px-2.5 py-1 font-mono text-xs font-bold text-white">
                    <MapPin className="h-3.5 w-3.5" />
                    {formatCampusCardCode(group.shortCode)}
                  </span>
                  <div>
                    <div className="text-sm font-bold text-[#111827]">{group.campusName}</div>
                    <div className="text-[11px] text-[#64748B]">{group.stationName}</div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF3FF] px-2.5 py-1 text-[11px] font-semibold text-[#0A4396]">
                    <Bike className="h-3.5 w-3.5" />
                    {group.shippers.length > 0
                      ? group.shippers.join(", ")
                      : "Chưa gán Shipper"}
                  </span>
                  <span className="rounded-full bg-[#F1F5F9] px-2.5 py-1 font-mono text-[11px] font-bold text-[#111827]">
                    {group.tickets.length} đơn
                  </span>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {group.tickets.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#0A4396] px-2.5 py-1 font-mono text-base font-bold text-white tabular-nums">
                        <Ticket className="h-4 w-4" /> {t.pickup_code}
                      </span>
                      <span className="rounded-full bg-[#EBF3FF] px-2.5 py-0.5 text-xs font-semibold text-[#0A4396]">
                        Ngăn {t.compartment}
                      </span>
                    </div>
                    <div className="mt-2 text-xs font-semibold text-[#111827]">{t.summary}</div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#64748B]">
                      <span>Phòng dự phòng: {t.fallback_room}</span>
                      <span>Trạng thái: {t.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
