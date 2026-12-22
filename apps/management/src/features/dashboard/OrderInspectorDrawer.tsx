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
      className="fixed inset-0 z-50 flex justify-end bg-[#111827]/45 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        aria-label={`Chi tiết đơn hàng #${order.short_code}`}
        className="flex h-full w-full max-w-md flex-col border-l border-[#E2E8F0] bg-[#F5F7FA] text-[#111827] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 bg-[#0A4396] px-5 py-4 text-white">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-white/75">
              CHI TIẾT ĐƠN HÀNG · ẨN DANH
            </p>
            <h2 className="font-mono text-lg font-bold">Đơn hàng #{order.short_code}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết đơn hàng"
            className="rounded-lg bg-white/10 p-2 text-white transition hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Nội dung chi tiết */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
              <div className="text-[10px] font-semibold uppercase text-[#64748B]">Trạng thái bếp</div>
              <div className="mt-1 font-bold text-[#111827]">{order.prep_status}</div>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
              <div className="text-[10px] font-semibold uppercase text-[#64748B]">Thực nhận quán</div>
              <div className="mt-1 font-mono font-bold text-[#16A34A] tabular-nums">
                {formatVnd(order.net_vendor_amount)}
              </div>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
              <div className="text-[10px] font-semibold uppercase text-[#64748B]">Thanh toán</div>
              <div className="mt-1 font-bold text-[#111827]">
                {order.payment_recipient_type === "PLATFORM" ? "VietQR 24/7" : "COD Trạm"}
              </div>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
              <div className="text-[10px] font-semibold uppercase text-[#64748B]">Hoa hồng</div>
              <div className="mt-1 font-mono font-bold text-[#0A4396] tabular-nums">
                {Math.round(order.commission_rate_snapshot * 100)}% ({formatVnd(order.commission_amount)})
              </div>
            </div>
          </div>

          <PaperLabelCard labels={order.paper_labels} showPrintButton />

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="flex items-center justify-between text-xs font-bold uppercase text-[#64748B]">
              <span>Chi tiết món ({order.items.length})</span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium">
                <Clock className="h-3.5 w-3.5" />
                {new Date(order.created_at).toLocaleTimeString("vi-VN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
            <ul className="mt-2.5 divide-y divide-[#F1F5F9] text-xs">
              {order.items.map((it) => (
                <li key={it.id} className="py-2 first:pt-0 last:pb-0">
                  <div className="flex justify-between font-semibold text-[#111827]">
                    <span>
                      {it.qty}× {it.product_name}
                    </span>
                    <span className="font-mono tabular-nums">{formatVnd(it.unit_price * it.qty)}</span>
                  </div>
                  {it.customer_note && (
                    <p className="mt-1 inline-block rounded-lg bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
                      Ghi chú: {it.customer_note}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-[#BBF7D0] bg-[#DCFCE7] p-3 text-[11px] font-medium text-[#15803D]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Dữ liệu khách hàng được ẩn danh theo chuẩn bảo mật. Chỉ hiển thị Cơ sở, Mã nhận và Mã
              đơn 3 chữ số trên tem in nhiệt.
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="grid grid-cols-2 gap-2.5 border-t border-[#E2E8F0] bg-white p-4">
          <button
            type="button"
            onClick={() => printThermalLabels(order.paper_labels, `LHU #${order.short_code}`)}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#111827] transition hover:border-[#0A4396] hover:bg-[#EBF3FF] hover:text-[#0A4396]"
          >
            <Printer className="h-4 w-4" />
            In tem 4 ô
          </button>

          {order.prep_status === "PENDING" && onHybridConfirm ? (
            <button
              type="button"
              onClick={() => onHybridConfirm(order.id)}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#0A4396] px-3 text-xs font-semibold text-white transition hover:bg-[#08357A]"
            >
              <CheckCircle2 className="h-4 w-4" />
              Tiếp quản ngay
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-11 items-center justify-center rounded-xl bg-[#0A4396] px-3 text-xs font-semibold text-white transition hover:bg-[#08357A]"
            >
              Đóng
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
