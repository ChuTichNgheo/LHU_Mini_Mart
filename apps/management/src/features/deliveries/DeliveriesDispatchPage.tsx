import { useState } from "react";
import {
  generatePickupCode,
  generateVerifyPin,
  selectBalancedCompartment,
} from "@lhu-mini-mart/lhu-delivery-engine";
import { CheckCircle2, PlusCircle, Ticket, Truck } from "lucide-react";
import { SANDBOX_STATIONS, SANDBOX_TICKETS, type SandboxPickupTicketView } from "../../lib/sandbox-data";
import { buildCompartmentCounts } from "../shipper-portal/shipper-logic";

export function DeliveriesDispatchPage() {
  const [tickets, setTickets] = useState<SandboxPickupTicketView[]>(SANDBOX_TICKETS);
  const [toast, setToast] = useState<string | null>(null);

  function handleIssueNextBalancedTicket() {
    const station = SANDBOX_STATIONS[0]!;
    const counts = buildCompartmentCounts(tickets);
    const compartment = selectBalancedCompartment(counts, station.compartments);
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
      station_id: station.id,
      slot_id: tickets[0]!.slot_id,
      compartment: gen.compartment,
      pickup_code: gen.pickupCode,
      verify_pin: pin,
      status: "WAITING_AT_STATION",
      fallback_photo_url: null,
      handed_over_at: null,
      order_short_code: nextOrderNum,
      campus_short_code: "3",
      fallback_room: "B201",
      payment_method: "VIETQR_SEPAY",
      cod_amount: 0,
      is_overdue: false,
      summary: `Đơn #${nextOrderNum} — Điều phối tự động vào ngăn ít tải nhất`,
    };

    setTickets((prev) => [newTicket, ...prev]);
    setToast(`Plugin A đã cấp mã ${gen.pickupCode} (Ngăn ${gen.compartment}) · PIN ${pin}.`);
    window.setTimeout(() => setToast(null), 4000);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-black text-[#1C1E21] sm:text-xl">
            <Truck className="h-5 w-5 text-[#FF5A1F]" />
            Điều phối Đợt giao &amp; Cấp ngăn A–F
          </h1>
          <p className="text-xs text-[#5F6266] sm:text-sm">
            Tự động cân bằng tải vào 6 ngăn A–F theo số đơn hiện có bằng Plugin A.
          </p>
        </div>
        <button
          type="button"
          onClick={handleIssueNextBalancedTicket}
          className="touch-ops inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#FF5A1F] px-4 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#E04810] sm:w-auto"
        >
          <PlusCircle className="h-4 w-4" />
          Cấp mã ngăn tự động (Plugin A)
        </button>
      </div>

      {toast && (
        <div role="status" className="flex items-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-bold text-white">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {tickets.map((t) => (
          <div key={t.id} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="tabular-nums inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-base font-black text-white">
                <Ticket className="h-4 w-4" /> {t.pickup_code}
              </span>
              <span className="rounded-full bg-[#FFF1EB] px-2.5 py-0.5 text-xs font-extrabold text-[#C2410C]">
                Ngăn {t.compartment}
              </span>
            </div>
            <div className="mt-2 text-xs font-bold text-slate-900">{t.summary}</div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
              <span>PIN phụ: ****</span>
              <span>Trạng thái: {t.status}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
