"use client";

import type { Order, PickupTicket } from "@lhu-mini-mart/shared-types";
import { CheckCircle2, KeyRound, Package, QrCode, ShieldCheck } from "lucide-react";
import { useMemo } from "react";

interface PickupTicketCardProps {
  ticket: PickupTicket;
  order: Order;
  compact?: boolean;
}

function buildTicketVisualCells(seed: string): boolean[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const cells: boolean[] = [];
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const isCorner = (r < 2 && c < 2) || (r < 2 && c > 4) || (r > 4 && c < 2);
      if (isCorner) {
        cells.push(true);
      } else {
        hash = Math.imul(hash ^ (r * 31 + c * 17), 16777619);
        cells.push((hash & 1) === 1);
      }
    }
  }
  return cells;
}

/**
 * Thẻ nhận hàng tại Trạm Ngăn A–F (Royal Blue Minimalist):
 * - Nền trắng sạch, viền & điểm nhấn Royal Blue #0A4396.
 * - Mã nhận 4 ký tự (VD: B482) + Ngăn B + QR nhận diện.
 * - Privacy-by-Design: tuyệt đối không hiển thị MSSV, họ tên đầy đủ hay SĐT.
 */
export function PickupTicketCard({ ticket, order, compact = false }: PickupTicketCardProps) {
  const qrPayload = `LHU:${ticket.pickup_code}:${ticket.verify_pin}`;
  const cells = useMemo(() => buildTicketVisualCells(qrPayload), [qrPayload]);
  const isReceived = ticket.status === "RECEIVED" || order.order_status === "COMPLETED";

  return (
    <div className="relative overflow-hidden rounded-2xl border-2 border-[#0A4396] bg-white text-[#111827] shadow-xs">
      {/* Header Royal Blue */}
      <div className="flex items-center justify-between gap-2 bg-[#0A4396] px-4 py-2.5 text-white">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
          <Package className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          Phiếu nhận hàng · Ngăn {ticket.compartment}
        </span>
        <span className="tabular-nums rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">
          #{order.short_code}
        </span>
      </div>

      {/* Main Code + QR */}
      <div className={compact ? "px-4 py-4" : "px-5 py-5"}>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Mã nhận hàng 4 ký tự
            </p>
            <p
              className={`tabular-nums mt-1 font-bold tracking-[0.14em] text-[#0A4396] ${
                compact ? "text-4xl" : "text-5xl"
              }`}
            >
              {ticket.pickup_code}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#EBF3FF] px-2.5 py-1 text-xs font-semibold text-[#0A4396]">
                Ngăn {ticket.compartment}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F5F7FA] px-2.5 py-1 text-xs font-medium text-[#64748B]">
                <KeyRound className="h-3.5 w-3.5 text-[#0A4396]" strokeWidth={2} aria-hidden="true" />
                PIN:
                <strong className="tabular-nums font-bold text-[#111827]">
                  {ticket.verify_pin}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-center rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-2.5">
            <svg
              viewBox="0 0 70 70"
              className="h-16 w-16"
              role="img"
              aria-label={`Mã QR phiếu nhận hàng ${ticket.pickup_code}`}
            >
              {cells.map((filled, i) => {
                if (!filled) return null;
                const r = Math.floor(i / 7);
                const c = i % 7;
                return (
                  <rect
                    key={i}
                    x={c * 10 + 1}
                    y={r * 10 + 1}
                    width={8}
                    height={8}
                    rx={1.5}
                    fill="#0A4396"
                  />
                );
              })}
            </svg>
            <span className="tabular-nums mt-1 inline-flex items-center gap-0.5 text-[10px] font-bold text-[#0A4396]">
              <QrCode className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              {ticket.pickup_code}
            </span>
          </div>
        </div>
      </div>

      {/* Perforated Divider */}
      <div className="relative flex items-center" aria-hidden="true">
        <span className="-ml-3 h-5 w-5 shrink-0 rounded-full border-r border-[#0A4396] bg-[#F5F7FA]" />
        <div className="mx-1 flex-1 border-t border-dashed border-[#CBD5E1]" />
        <span className="-mr-3 h-5 w-5 shrink-0 rounded-full border-l border-[#0A4396] bg-[#F5F7FA]" />
      </div>

      {/* Footer Privacy-by-Design */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F5F7FA]/60 px-4 py-3 text-xs text-[#64748B]">
        <p>
          Đọc mã <strong className="tabular-nums text-[#0A4396]">{ticket.pickup_code}</strong> +
          PIN tại <strong className="text-[#111827]">Ngăn {ticket.compartment}</strong>.
        </p>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
            isReceived
              ? "bg-emerald-50 text-emerald-700"
              : "bg-[#EBF3FF] text-[#0A4396]"
          }`}
        >
          {isReceived ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              Đã nhận hàng
            </>
          ) : (
            <>
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              Ẩn MSSV · SĐT
            </>
          )}
        </span>
      </div>
    </div>
  );
}
