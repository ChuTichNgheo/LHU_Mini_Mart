import { useCallback, useEffect, useState } from "react";
import {
  Boxes,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { toast as sonnerToast } from "sonner";
import { IS_SANDBOX_ALLOWED, useAuth } from "../../lib/auth-context";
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
  const { api, session } = useAuth();
  const isLive = Boolean(session && !session.isSandboxMode);
  const useSandboxData = Boolean(IS_SANDBOX_ALLOWED && session?.isSandboxMode);

  const [tab, setTab] = useState<"RETAIL" | "SLOT_CAPS">("RETAIL");
  const [loading, setLoading] = useState<boolean>(isLive);
  const [categoriesCount, setCategoriesCount] = useState<number | null>(isLive ? null : 6);
  const [seedingCategories, setSeedingCategories] = useState(false);
  const [skus, setSkus] = useState<SandboxRetailSku[]>(() =>
    useSandboxData ? SANDBOX_RETAIL_SKUS : []
  );
  const [caps, setCaps] = useState<SandboxSlotCapView[]>(() =>
    useSandboxData ? SANDBOX_SLOT_CAPS : []
  );
  const [skuCostByProductId, setSkuCostByProductId] = useState<Record<string, number>>({});
  const [slotIdByCapId, setSlotIdByCapId] = useState<Record<string, string>>({});
  const [serviceDateByCapId, setServiceDateByCapId] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  function notify(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 3000);
  }

  const loadLiveInventory = useCallback(async () => {
    if (!isLive) {
      setSkus(useSandboxData ? SANDBOX_RETAIL_SKUS : []);
      setCaps(useSandboxData ? SANDBOX_SLOT_CAPS : []);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [productsRes, vendorsRes, slotCapsRes, categoriesRes] = await Promise.all([
        api.listProductsAdmin(true),
        api.listVendors(),
        api.listSlotCaps(),
        api.listCategories(),
      ]);
      setCategoriesCount(categoriesRes.length);

      const vendorNameById = new Map(vendorsRes.map((v) => [v.id, v.short_name || v.name]));
      const productById = new Map(productsRes.map((p) => [p.id, p]));

      const retailProducts = productsRes.filter((p) => p.source_type === "LHU_RETAIL");
      const inventoryResults = await Promise.allSettled(
        retailProducts.map((p) => api.getRetailInventory(p.id))
      );

      const nextCosts: Record<string, number> = {};
      const nextSkus: SandboxRetailSku[] = retailProducts.map((p, idx) => {
        const res = inventoryResults[idx];
        const inv = res && res.status === "fulfilled" ? res.value : null;
        if (inv) {
          nextCosts[p.id] = inv.cost_price;
        }
        return {
          product_id: p.id,
          sku: inv?.sku ?? p.sku ?? p.id.slice(0, 8).toUpperCase(),
          product_name: p.name,
          category_label: p.is_active ? "Đang bán" : "Đang ẩn",
          unit_price: p.base_price,
          stock_qty: inv?.stock_qty ?? 0,
          held_qty: inv?.held_qty ?? 0,
          expiry_date: inv?.expiry_date ?? null,
          cost_price: inv?.cost_price ?? 0,
        };
      });
      setSkus(nextSkus);
      setSkuCostByProductId(nextCosts);

      const nextSlotIds: Record<string, string> = {};
      const nextDates: Record<string, string> = {};
      const nextCaps: SandboxSlotCapView[] = slotCapsRes.map((cap) => {
        const prod = productById.get(cap.product_id);
        nextSlotIds[cap.id] = cap.slot_id;
        nextDates[cap.id] = cap.service_date;
        return {
          id: cap.id,
          vendor_id: cap.vendor_id,
          product_id: cap.product_id,
          slot_id: cap.slot_id,
          service_date: cap.service_date,
          vendor_name: vendorNameById.get(cap.vendor_id) ?? "Đối tác LHU",
          product_name: prod?.name ?? `Món #${cap.product_id.slice(0, 6)}`,
          max_portions: cap.max_portions,
          sold_portions: cap.sold_portions,
          held_portions: cap.held_portions,
        };
      });
      setCaps(nextCaps);
      setSlotIdByCapId(nextSlotIds);
      setServiceDateByCapId(nextDates);
    } catch (err) {
      sonnerToast.error(
        err instanceof Error ? err.message : "Không thể tải danh sách sản phẩm & kho từ máy chủ."
      );
    } finally {
      setLoading(false);
    }
  }, [api, isLive, useSandboxData]);

  useEffect(() => {
    void loadLiveInventory();
  }, [loadLiveInventory]);

  async function handleSeedCoreCategories() {
    if (!isLive) return;
    setSeedingCategories(true);
    try {
      const res = await api.seedCoreCategories();
      setCategoriesCount(res.total);
      sonnerToast.success(
        res.created > 0
          ? `Đã khởi tạo ${res.created} danh mục mặc định (tổng ${res.total}).`
          : `Đã đồng bộ đủ ${res.total} danh mục mặc định.`
      );
      await loadLiveInventory();
    } catch (err) {
      sonnerToast.error(
        err instanceof Error ? err.message : "Không thể khởi tạo 6 danh mục mặc định."
      );
    } finally {
      setSeedingCategories(false);
    }
  }

  async function adjustSkuStock(productId: string, delta: number) {
    const current = skus.find((s) => s.product_id === productId);
    if (!current) return;
    const nextStock = Math.max(current.held_qty, current.stock_qty + delta);

    if (!isLive) {
      if (!useSandboxData) {
        sonnerToast.error("Cần đăng nhập Quản trị (LIVE) để cập nhật tồn kho.");
        return;
      }
      setSkus((prev) =>
        prev.map((sku) => (sku.product_id === productId ? { ...sku, stock_qty: nextStock } : sku))
      );
      notify("Đã cập nhật tồn kho SKU bán lẻ Kho LHU.");
      return;
    }

    try {
      const updated = await api.updateRetailInventory(productId, {
        sku: current.sku,
        stock_qty: nextStock,
        cost_price: skuCostByProductId[productId] ?? 0,
        expiry_date: current.expiry_date,
      });
      setSkus((prev) =>
        prev.map((sku) =>
          sku.product_id === productId
            ? {
                ...sku,
                sku: updated.sku,
                stock_qty: updated.stock_qty,
                held_qty: updated.held_qty,
                expiry_date: updated.expiry_date,
              }
            : sku
        )
      );
      notify("Đã lưu tồn kho SKU bán lẻ Kho LHU lên PostgreSQL.");
    } catch (err) {
      sonnerToast.error(err instanceof Error ? err.message : "Không thể cập nhật tồn kho.");
    }
  }

  async function handleAdjustCap(capId: string, delta: number) {
    const current = caps.find((c) => c.id === capId);
    if (!current) return;
    const adjusted = adjustSlotCapSafely(current, delta);

    if (!isLive) {
      if (!useSandboxData) {
        sonnerToast.error("Cần đăng nhập Quản trị (LIVE) để cập nhật giới hạn suất.");
        return;
      }
      setCaps((prev) => prev.map((c) => (c.id === capId ? adjusted : c)));
      notify("Đã cập nhật giới hạn suất đợt (giữ nguyên số suất đã bán).");
      return;
    }

    const slotId = slotIdByCapId[capId];
    const serviceDate = serviceDateByCapId[capId];
    if (!slotId || !serviceDate) {
      sonnerToast.error("Thiếu thông tin đợt giao hoặc ngày áp dụng.");
      return;
    }
    try {
      const updated = await api.upsertSlotCap({
        product_id: current.product_id,
        slot_id: slotId,
        service_date: serviceDate,
        max_portions: adjusted.max_portions,
      });
      setCaps((prev) =>
        prev.map((c) =>
          c.id === capId
            ? {
                ...c,
                max_portions: updated.max_portions,
                sold_portions: updated.sold_portions,
                held_portions: updated.held_portions,
              }
            : c
        )
      );
      notify("Đã cập nhật giới hạn suất đợt (giữ nguyên số suất đã bán).");
    } catch (err) {
      sonnerToast.error(err instanceof Error ? err.message : "Không thể cập nhật suất đợt.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-[#111827]">
            <Boxes className="h-5 w-5 text-[#0A4396]" />
            Kho Bán lẻ SKU &amp; Suất Quán
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B] sm:text-sm">
            Tách biệt hoàn toàn Kho LHU bán xuyên suốt theo SKU và Suất Quán đối tác theo từng đợt.
          </p>
        </div>
        {isLive && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadLiveInventory()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#111827] hover:border-[#0A4396] hover:text-[#0A4396] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Làm mới
          </button>
        )}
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

      {isLive && !loading && categoriesCount === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E] sm:text-sm">
          <span className="min-w-0 flex-1 font-medium">
            Hệ thống chưa có danh mục sản phẩm nào nên Quán đối tác chưa thể đăng món mới.
          </span>
          <button
            type="button"
            disabled={seedingCategories}
            onClick={() => void handleSeedCoreCategories()}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#0A4396] px-3.5 text-xs font-semibold text-white transition hover:bg-[#08357A] disabled:opacity-60"
          >
            {seedingCategories ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Khởi tạo 6 danh mục mặc định
          </button>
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

      {loading ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
          Đang tải danh sách sản phẩm &amp; tồn kho từ máy chủ...
        </div>
      ) : tab === "RETAIL" ? (
        skus.length === 0 ? (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
            Chưa có sản phẩm Kho LHU (LHU_RETAIL) nào trong cơ sở dữ liệu.
          </div>
        ) : (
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
                    onClick={() => void adjustSkuStock(sku.product_id, -5)}
                    className="touch-ops inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#111827] hover:border-[#0A4396] hover:text-[#0A4396]"
                  >
                    <Minus className="h-3.5 w-3.5" /> 5
                  </button>
                  <button
                    type="button"
                    onClick={() => void adjustSkuStock(sku.product_id, 10)}
                    className="touch-ops inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#0A4396] text-xs font-semibold text-white hover:bg-[#08357A]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Nhập +10
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        )
      ) : caps.length === 0 ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
          Chưa có giới hạn suất quán đối tác nào được thiết lập.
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
                    onClick={() => void handleAdjustCap(cap.id, -5)}
                    className="touch-ops flex-1 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#111827] hover:border-[#0A4396] hover:text-[#0A4396]"
                  >
                    Giảm −5 suất
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAdjustCap(cap.id, 10)}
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
