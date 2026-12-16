import { CheckCircle2, Clock, Printer, ShieldCheck, X } from "lucide-react";
import { PaperLabelCard } from "../../components/PaperLabelCard";
import { formatVnd } from "../../lib/format";
import type { SandboxVendorOrderCard } from "../../lib/sandbox-data";
import { printThermalLabels } from "../../lib/thermal-print";

interface OrderInspectorDrawerProps {
  readonly order: SandboxVendorOrderCard | null;
  readonly onClose: () => void;
  readonly onHybridConfirm?: (orderId: string) => void;
}

export function OrderInspectorDrawer({
  order,
  onClose,
  onHybridConfirm,
}: OrderInspectorDrawerProps) {
  if (!order) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#16213E]/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <aside
        aria-label={`Order Inspector #${order.short_code}`}
        className="flex h-full w-full max-w-md flex-col border-l border-[#D8E2EE] bg-[#FAF9F5] text-[#16213E] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#D8E2EE] bg-[#16213E] px-5 py-4 text-[#FAF9F5]">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#F8B08E]">
              ORDER INSPECTOR · PRIVACY-BY-DESIGN
            </p>
            <h2 className="text-lg font-black">Đơn hàng #{order.short_code}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng Order Inspector"
            className="rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Nội dung chi tiết */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-2xl border border-[#D8E2EE] bg-white p-3">
              <div className="text-[10px] font-bold uppercase text-[#52607A]">Trạng thái bếp</div>
              <div className="mt-1 font-extrabold text-[#16213E]">{order.prep_status}</div>
            </div>
            <div className="rounded-2xl border border-[#D8E2EE] bg-white p-3">
              <div className="text-[10px] font-bold uppercase text-[#52607A]">Thực nhận quán</div>
              <div className="mt-1 font-extrabold text-[#1F7A72]">
                {formatVnd(order.net_vendor_amount)}
              </div>
            </div>
            <div className="rounded-2xl border border-[#D8E2EE] bg-white p-3">
              <div className="text-[10px] font-bold uppercase text-[#52607A]">Thanh toán</div>
              <div className="mt-1 font-extrabold text-[#16213E]">
                {order.payment_recipient_type === "PLATFORM" ? "VietQR 24/7 (Sàn giữ)" : "COD Trạm"}
              </div>
            </div>
            <div className="rounded-2xl border border-[#D8E2EE] bg-white p-3">
              <div className="text-[10px] font-bold uppercase text-[#52607A]">Hoa hồng snapshot</div>
              <div className="mt-1 font-extrabold text-[#D85A2A]">
                {Math.round(order.commission_rate_snapshot * 100)}% ({formatVnd(order.commission_amount)})
              </div>
            </div>
          </div>

          <PaperLabelCard labels={order.paper_labels} showPrintButton />

          <div className="rounded-2xl border border-[#D8E2EE] bg-white p-4">
            <div className="flex items-center justify-between text-xs font-extrabold uppercase text-[#52607A]">
              <span>Chi tiết món ({order.items.length})</span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold">
                <Clock className="h-3.5 w-3.5" />
                {new Date(order.created_at).toLocaleTimeString("vi-VN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
            <ul className="mt-2.5 divide-y divide-[#EDF3FA] text-xs">
              {order.items.map((it) => (
                <li key={it.id} className="py-2 first:pt-0 last:pb-0">
                  <div className="flex justify-between font-bold text-[#16213E]">
                    <span>
                      {it.product_name} ×{it.qty}
                    </span>
                    <span className="tabular-nums">{formatVnd(it.unit_price * it.qty)}</span>
                  </div>
                  {it.customer_note && (
                    <p className="mt-1 inline-block rounded-lg bg-[#FEF6E7] px-2 py-0.5 text-[11px] font-bold text-[#9A5E0A]">
                      Ghi chú: {it.customer_note}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-start gap-2 rounded-2xl border border-[#BDE3DD] bg-[#EAF6F4] p-3 text-[11px] text-[#175F58]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Dữ liệu khách hàng được che theo Privacy-by-Design. Chỉ hiển thị Cơ sở, Phòng và Mã
              đơn 3 chữ số trên tem in nhiệt.
            </span>
          </div>
        </div>

        {/* Chân Drawer */}
        <div className="grid grid-cols-2 gap-2.5 border-t border-[#D8E2EE] bg-white p-4">
          <button
            type="button"
            onClick={() => printThermalLabels(order.paper_labels, `LHU #${order.short_code}`)}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#16213E] px-3 text-xs font-extrabold text-white transition hover:bg-[#0E172E]"
          >
            <Printer className="h-4 w-4 text-[#F8B08E]" />
            In tem 4 ô
          </button>

          {order.prep_status === "PENDING" && onHybridConfirm ? (
            <button
              type="button"
              onClick={() => onHybridConfirm(order.id)}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#D85A2A] px-3 text-xs font-extrabold text-white transition hover:bg-[#BF481C]"
            >
              <CheckCircle2 className="h-4 w-4" />
              Duyệt Hybrid
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-11 items-center justify-center rounded-xl border border-[#D8E2EE] bg-[#FAF9F5] px-3 text-xs font-extrabold text-[#16213E]"
            >
              Đóng
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
