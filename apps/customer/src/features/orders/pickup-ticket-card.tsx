"use client";

import type { Order, PickupTicket } from "@lhu-mini-mart/shared-types";
import { CheckCircle, Key, Package, QrCode, ShieldCheck } from "@phosphor-icons/react";
import { useMemo } from "react";

interface PickupTicketCardProps {
  ticket: PickupTicket;
  order: Order;
  compact?: boolean;
}

/**
 * Sinh ma trận họa tiết QR nhận diện nhanh từ mã nhận hàng (B482 + PIN)
 * để tạo điểm nhấn thị giác Boarding Pass, không chứa PII.
 */
function buildTicketVisualCells(seed: string): boolean[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const cells: boolean[] = [];
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const isCorner =
        (r < 2 && c < 2) || (r < 2 && c > 4) || (r > 4 && c < 2);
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
 * Thẻ Boarding Pass nhận hàng tại trạm LHU (Ngăn A–F) chuẩn Cool Blueprint × Deep Navy:
 * Nền Deep Navy #16213E, nhấn Terracotta #D85A2A, viền răng cưa + 2 khuyết bán nguyệt,
 * mã 4 ký tự JetBrains Mono siêu rõ ngoài nắng Biên Hòa.
 * Privacy-by-Design: Tuyệt đối không lộ MSSV, họ tên đầy đủ hay SĐT.
 */
export function PickupTicketCard({ ticket, order, compact = false }: PickupTicketCardProps) {
  const qrPayload = `LHU:${ticket.pickup_code}:${ticket.verify_pin}`;
  const cells = useMemo(() => buildTicketVisualCells(qrPayload), [qrPayload]);
  const isReceived = ticket.status === "RECEIVED" || order.order_status === "COMPLETED";

  return (
    <div className="relative overflow-hidden rounded-3xl border border-[#2A3B63] bg-[#16213E] text-[#FAF9F5] shadow-xl">
      {/* Dải màu Terracotta đỉnh thẻ */}
      <div className="flex items-center justify-between gap-2 bg-[#D85A2A] px-5 py-2 text-white">
        <span className="font-mono-code inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider">
          <Package size={15} weight="fill" aria-hidden="true" />
          LHU BOARDING PASS // NGĂN {ticket.compartment}
        </span>
        <span className="font-mono-code rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-extrabold">
          #{order.short_code}
        </span>
      </div>

      {/* Phần trên: Mã 4 ký tự + PIN phụ + QR nhận diện */}
      <div className={`relative ${compact ? "px-4 py-4" : "px-5 py-5"}`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-mono-code text-[10px] font-semibold uppercase tracking-widest text-[#A6B6D4]">
              MÃ NHẬN HÀNG 4 KÝ TỰ
            </p>
            <p
              className={`font-mono-code mt-1 font-black tracking-[0.14em] text-white ${
                compact ? "text-4xl" : "text-5xl"
              }`}
            >
              {ticket.pickup_code}
            </p>
            <div className="mt-2 inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/8 px-3 py-1.5">
              <Key size={14} weight="duotone" className="text-[#FBBF24]" aria-hidden="true" />
              <span className="text-[11px] font-semibold text-[#D5DFEE]">PIN phụ:</span>
              <span className="font-mono-code text-base font-extrabold tracking-widest text-[#FBBF24]">
                {ticket.verify_pin}
              </span>
            </div>
          </div>

          {/* Ô QR gọn sẵn sàng cho Shipper v2 quét */}
          <div className="flex shrink-0 flex-col items-center rounded-2xl bg-[#FAF9F5] p-2.5 text-[#16213E] shadow-sm">
            <svg
              viewBox="0 0 70 70"
              className="h-16 w-16"
              role="img"
              aria-label={`Mã nhận diện vé ${ticket.pickup_code}`}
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
                    fill="#16213E"
                  />
                );
              })}
            </svg>
            <span className="font-mono-code mt-1 inline-flex items-center gap-0.5 text-[9px] font-extrabold text-[#52607A]">
              <QrCode size={10} weight="bold" aria-hidden="true" />
              {ticket.pickup_code}
            </span>
          </div>
        </div>
      </div>

      {/* Đường răng cưa cắt ngang + 2 khuyết bán nguyệt 2 bên */}
      <div className="relative flex items-center" aria-hidden="true">
        <span className="-ml-3 h-6 w-6 shrink-0 rounded-full bg-[#EDF3FA]" />
        <div className="mx-1 flex-1 border-t-2 border-dashed border-white/20" />
        <span className="-mr-3 h-6 w-6 shrink-0 rounded-full bg-[#EDF3FA]" />
      </div>

      {/* Phần chân vé: Hướng dẫn Privacy-by-Design */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-4 pt-3 text-xs text-[#D5DFEE]">
        <p className="leading-relaxed">
          Đọc mã <strong className="font-mono-code text-[#F8B08E]">{ticket.pickup_code}</strong> +
          PIN cho Shipper tại <strong className="text-white">Ngăn {ticket.compartment}</strong>.
        </p>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
            isReceived
              ? "bg-[#1F7A72] text-white"
              : "border border-white/15 bg-white/8 text-[#A6B6D4]"
          }`}
        >
          {isReceived ? (
            <>
              <CheckCircle size={12} weight="fill" aria-hidden="true" />
              Đã bàn giao
            </>
          ) : (
            <>
              <ShieldCheck size={12} weight="duotone" aria-hidden="true" />
              Ẩn MSSV · SĐT
            </>
          )}
        </span>
      </div>
    </div>
  );
}
