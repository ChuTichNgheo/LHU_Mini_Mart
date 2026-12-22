import { useState } from "react";
import { Boxes, CheckCircle2, Minus, Plus, UtensilsCrossed } from "lucide-react";
import { formatVnd } from "../../lib/format";
import {
  SANDBOX_RETAIL_SKUS,
  SANDBOX_SLOT_CAPS,
  type SandboxRetailSku,
  type SandboxSlotCapView,
} from "../../lib/sandbox-data";

/**
 * Bất biến Nghiệp vụ #5:
 * Khi mở thêm suất cho món quán đối tác, chỉ tăng `max_portions`,
 * tuyệt đối KHÔNG reset `sold_portions` về 0 và không hạ thấp hơn `sold_portions + held_portions`.
 */
export function adjustSlotCapSafely(
  cap: SandboxSlotCapView,
  delta: number
): SandboxSlotCapView {
  const minAllowed = cap.sold_portions + cap.held_portions;
  const nextMax = Math.max(minAllowed, cap.max_portions + delta);
  return {
    ...cap,
    max_portions: nextMax,
  };
}

export function InventoryPage() {
  const [tab, setTab] = useState<"RETAIL" | "SLOT_CAPS">("RETAIL");
  const [skus, setSkus] = useState<SandboxRetailSku[]>(SANDBOX_RETAIL_SKUS);
  const [caps, setCaps] = useState<SandboxSlotCapView[]>(SANDBOX_SLOT_CAPS);
  const [toast, setToast] = useState<string | null>(null);

  function notify(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 3000);
  }

  function adjustSkuStock(productId: string, delta: number) {
    setSkus((prev) =>
      prev.map((sku) => {
        if (sku.product_id !== productId) return sku;
        const nextStock = Math.max(sku.held_qty, sku.stock_qty + delta);
        return { ...sku, stock_qty: nextStock };
      })
    );
    notify("Đã cập nhật tồn kho SKU bán lẻ Kho LHU.");
  }

  function handleAdjustCap(capId: string, delta: number) {
    setCaps((prev) => prev.map((c) => (c.id === capId ? adjustSlotCapSafely(c, delta) : c)));
    notify("Đã cập nhật giới hạn suất đợt (giữ nguyên số suất đã bán).");
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <h1 className="flex items-center gap-2 text-lg font-bold text-[#111827]">
          <Boxes className="h-5 w-5 text-[#0A4396]" />
          Kho Bán lẻ SKU &amp; Suất Quán
        </h1>
        <p className="mt-0.5 text-xs text-[#64748B] sm:text-sm">
          Tách biệt hoàn toàn Kho LHU bán xuyên suốt theo SKU và Suất Quán đối tác theo từng đợt.
        </p>
      </div>

      {toast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl bg-[#0A4396] px-4 py-2.5 text-sm font-semibold text-white"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:flex">
        <button
          type="button"
          onClick={() => setTab("RETAIL")}
          className={`touch-ops inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-4 text-xs font-semibold transition sm:text-sm ${
            tab === "RETAIL"
              ? "border-[#0A4396] bg-[#0A4396] text-white"
              : "border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#0A4396] hover:text-[#111827]"
          }`}
        >
          <Boxes className="h-4 w-4 shrink-0" /> Kho LHU (SKU)
        </button>
        <button
          type="button"
          onClick={() => setTab("SLOT_CAPS")}
          className={`touch-ops inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-4 text-xs font-semibold transition sm:text-sm ${
            tab === "SLOT_CAPS"
              ? "border-[#0A4396] bg-[#0A4396] text-white"
              : "border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#0A4396] hover:text-[#111827]"
          }`}
        >
          <UtensilsCrossed className="h-4 w-4 shrink-0" /> Suất Quán
        </button>
      </div>

      {tab === "RETAIL" ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {skus.map((sku) => {
            const available = sku.stock_qty - sku.held_qty;
            const lowStock = available <= 10;
            return (
              <div
                key={sku.product_id}
                className="rounded-xl border border-[#E2E8F0] bg-white p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#334155]">
                    {sku.sku}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      lowStock
                        ? "bg-[#FEF3C7] text-[#B45309]"
                        : "bg-[#DCFCE7] text-[#16A34A]"
                    }`}
                  >
                    {sku.category_label}
                  </span>
                </div>
                <h2 className="mt-2 text-sm font-bold text-[#111827]">{sku.product_name}</h2>
                <div className="mt-1 font-mono text-xs font-semibold text-[#0A4396] tabular-nums">
                  Giá bán: {formatVnd(sku.unit_price)} · HSD: {sku.expiry_date ?? "Không áp dụng"}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-[#F8FAFC] p-2.5 text-center text-xs">
                  <div>
                    <div className="text-[#64748B]">Tồn kho</div>
                    <div className="font-mono font-bold text-[#111827] tabular-nums">
                      {sku.stock_qty}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Đang giữ</div>
                    <div className="font-mono font-bold text-[#D97706] tabular-nums">
                      {sku.held_qty}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Khả dụng</div>
                    <div className="font-mono font-bold text-[#16A34A] tabular-nums">
                      {available}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => adjustSkuStock(sku.product_id, -5)}
                    className="touch-ops inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#111827] hover:border-[#0A4396] hover:text-[#0A4396]"
                  >
                    <Minus className="h-3.5 w-3.5" /> 5
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustSkuStock(sku.product_id, 10)}
                    className="touch-ops inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#0A4396] text-xs font-semibold text-white hover:bg-[#08357A]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Nhập +10
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {caps.map((cap) => {
            const remaining = cap.max_portions - cap.sold_portions - cap.held_portions;
            return (
              <div key={cap.id} className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                <div className="text-xs font-semibold text-[#0A4396]">{cap.vendor_name}</div>
                <h2 className="mt-0.5 text-base font-bold text-[#111827]">{cap.product_name}</h2>
                <div className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-[#F8FAFC] p-2.5 text-center text-xs">
                  <div>
                    <div className="text-[#64748B]">Giới hạn</div>
                    <div className="font-mono font-bold text-[#111827] tabular-nums">
                      {cap.max_portions}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Đã bán</div>
                    <div className="font-mono font-bold text-[#0A4396] tabular-nums">
                      {cap.sold_portions}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Giữ chỗ</div>
                    <div className="font-mono font-bold text-[#D97706] tabular-nums">
                      {cap.held_portions}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Còn lại</div>
                    <div className="font-mono font-bold text-[#16A34A] tabular-nums">
                      {remaining}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleAdjustCap(cap.id, -5)}
                    className="touch-ops flex-1 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#111827] hover:border-[#0A4396] hover:text-[#0A4396]"
                  >
                    Giảm −5 suất
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustCap(cap.id, 10)}
                    className="touch-ops flex-1 rounded-xl bg-[#16A34A] text-xs font-semibold text-white hover:bg-[#15803D]"
                  >
                    Mở thêm +10 suất (Không reset đã bán)
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
