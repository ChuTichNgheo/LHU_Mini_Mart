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
      <div>
        <h1 className="flex items-center gap-2 text-lg font-black text-[#1C1E21] sm:text-xl">
          <Boxes className="h-5 w-5 text-[#FF5A1F]" />
          Kho Bán lẻ SKU &amp; Suất Quán
        </h1>
        <p className="text-sm text-slate-600">
          Tách biệt hoàn toàn Kho LHU bán xuyên suốt theo SKU vs Suất Quán đối tác theo từng đợt.
        </p>
      </div>

      {toast && (
        <div role="status" className="flex items-center gap-2 rounded-xl bg-[#1C1E21] px-4 py-2.5 text-sm font-bold text-white">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF5A1F]" />
          <span>{toast}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:flex">
        <button
          type="button"
          onClick={() => setTab("RETAIL")}
          className={`touch-ops inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold sm:px-4 sm:text-sm ${
            tab === "RETAIL"
              ? "border-[#FF5A1F] bg-[#FF5A1F] text-white"
              : "border-[#E5E7EB] bg-white text-[#4B5563]"
          }`}
        >
          <Boxes className="h-4 w-4 shrink-0" /> Kho LHU (SKU)
        </button>
        <button
          type="button"
          onClick={() => setTab("SLOT_CAPS")}
          className={`touch-ops inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold sm:px-4 sm:text-sm ${
            tab === "SLOT_CAPS"
              ? "border-[#FF5A1F] bg-[#FF5A1F] text-white"
              : "border-[#E5E7EB] bg-white text-[#4B5563]"
          }`}
        >
          <UtensilsCrossed className="h-4 w-4 shrink-0" /> Suất Quán
        </button>
      </div>

      {tab === "RETAIL" ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {skus.map((sku) => {
            const available = sku.stock_qty - sku.held_qty;
            const lowStock = available <= 10;
            return (
              <div key={sku.product_id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-slate-700">
                    {sku.sku}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                      lowStock ? "bg-amber-100 text-amber-950" : "bg-emerald-100 text-emerald-900"
                    }`}
                  >
                    {sku.category_label}
                  </span>
                </div>
                <h2 className="mt-2 text-sm font-black text-slate-950">{sku.product_name}</h2>
                <div className="tabular-nums mt-1 text-xs font-bold text-[#D9410B]">
                  Giá bán: {formatVnd(sku.unit_price)} · HSD: {sku.expiry_date ?? "Không áp dụng"}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-50 p-2 text-center text-xs">
                  <div>
                    <div className="text-slate-500">Tồn kho</div>
                    <div className="tabular-nums font-black text-slate-950">{sku.stock_qty}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Đang giữ</div>
                    <div className="tabular-nums font-black text-amber-800">{sku.held_qty}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Khả dụng</div>
                    <div className="tabular-nums font-black text-emerald-800">{available}</div>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => adjustSkuStock(sku.product_id, -5)}
                    className="touch-ops inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white text-xs font-black text-slate-800 hover:bg-slate-100"
                  >
                    <Minus className="h-3.5 w-3.5" /> 5
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustSkuStock(sku.product_id, 10)}
                    className="touch-ops inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#1C1E21] text-xs font-extrabold text-white hover:bg-[#FF5A1F]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Nhập +10
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {caps.map((cap) => {
            const remaining = cap.max_portions - cap.sold_portions - cap.held_portions;
            return (
              <div key={cap.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-extrabold text-[#D9410B]">{cap.vendor_name}</div>
                <h2 className="text-base font-black text-slate-950">{cap.product_name}</h2>
                <div className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-slate-50 p-2 text-center text-xs">
                  <div>
                    <div className="text-slate-500">Giới hạn</div>
                    <div className="tabular-nums font-black text-slate-950">{cap.max_portions}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Đã bán</div>
                    <div className="tabular-nums font-black text-[#D9410B]">{cap.sold_portions}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Giữ chỗ</div>
                    <div className="tabular-nums font-black text-amber-800">{cap.held_portions}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Còn lại</div>
                    <div className="tabular-nums font-black text-emerald-800">{remaining}</div>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleAdjustCap(cap.id, -5)}
                    className="touch-ops flex-1 rounded-xl border border-slate-300 bg-white text-xs font-black text-slate-800 hover:bg-slate-100"
                  >
                    Giảm −5 suất
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdjustCap(cap.id, 10)}
                    className="touch-ops flex-1 rounded-xl bg-emerald-700 text-xs font-black text-white hover:bg-emerald-800"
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
