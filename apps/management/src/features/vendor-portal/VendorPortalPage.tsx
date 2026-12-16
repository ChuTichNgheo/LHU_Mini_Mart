import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  BellOff,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  PackageCheck,
  Radio,
  Volume2,
  Wallet,
  XCircle,
} from "lucide-react";
import { toast as sonnerToast } from "sonner";
import { PaperLabelCard } from "../../components/PaperLabelCard";
import { useAuth } from "../../lib/auth-context";
import { formatVnd, minutesSince } from "../../lib/format";
import { useOpsEventStream } from "../../lib/ops-sse";
import { playNewOrderChime } from "../../lib/sound-alerts";
import {
  SANDBOX_VENDOR_MENU_PRODUCTS,
  SANDBOX_VENDOR_ORDERS,
  type SandboxVendorOrderCard,
} from "../../lib/sandbox-data";
import { AiMenuCaptureModal } from "./AiMenuCaptureModal";
import {
  aggregatePendingDishes,
  isHybridAlertTriggered,
  summarizeVendorEarnings,
} from "./vendor-logic";

type VendorTab = "TODO" | "DONE_MONEY";

export function VendorPortalPage() {
  const { api, session } = useAuth();
  const vendorId = session?.vendorId ?? "22222222-2222-4222-8222-222222222201";

  const [activeTab, setActiveTab] = useState<VendorTab>("TODO");
  const [orders, setOrders] = useState<SandboxVendorOrderCard[]>(SANDBOX_VENDOR_ORDERS);
  const [soldOutProductIds, setSoldOutProductIds] = useState<Set<string>>(new Set());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [shortageTarget, setShortageTarget] = useState<{
    orderId: string;
    itemId: string;
    productName: string;
    maxQty: number;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const { connected: sseConnected } = useOpsEventStream({
    enabled: Boolean(session && !session.isSandboxMode),
    streamUrl: api.core.getOpsStreamUrl(),
    accessToken: session?.accessToken ?? null,
    onEvent: (evt) => {
      if (evt.event === "ORDER_CREATED" || evt.event === "PAYMENT_VERIFIED") {
        if (soundEnabled) playNewOrderChime();
        const code = typeof evt.data.short_code === "string" ? evt.data.short_code : "";
        sonnerToast.success(
          code ? `Có đơn mới #${code}! Bấm Nhận đơn ngay nhé cô/chú!` : "Có đơn hàng mới vừa tới!"
        );
      }
    },
  });

  const todoOrders = useMemo(
    () => orders.filter((o) => o.prep_status === "PENDING" || o.prep_status === "ACCEPTED"),
    [orders]
  );

  const completedOrders = useMemo(
    () => orders.filter((o) => o.prep_status === "READY"),
    [orders]
  );

  const dishBatch = useMemo(() => aggregatePendingDishes(orders), [orders]);
  const batchProductIds = useMemo(
    () => new Set(dishBatch.map((d) => d.product_id)),
    [dishBatch]
  );
  const extraMenuProducts = useMemo(
    () => SANDBOX_VENDOR_MENU_PRODUCTS.filter((p) => !batchProductIds.has(p.id)),
    [batchProductIds]
  );
  const earnings = useMemo(() => summarizeVendorEarnings(orders), [orders]);

  function notify(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4000);
  }

  async function handleConfirmOrder(order: SandboxVendorOrderCard) {
    if (session && !session.isSandboxMode) {
      await api.confirmVendorOrder(order.id);
    }
    setOrders((prev) =>
      prev.map((o) =>
        o.id === order.id
          ? {
              ...o,
              prep_status: "ACCEPTED",
              confirm_mode: "SELF_MANAGED",
              confirmed_at: new Date().toISOString(),
            }
          : o
      )
    );
    notify(`Đã nhận đơn #${order.short_code}. Cô/Chú bắt đầu chuẩn bị nhé!`);
  }

  async function handleMarkReady(order: SandboxVendorOrderCard) {
    if (session && !session.isSandboxMode) {
      await api.markVendorOrderReady(order.id);
    }
    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, prep_status: "READY" } : o))
    );
    notify(`Đơn #${order.short_code} đã đóng túi xong — Shipper đang tới lấy!`);
  }

  async function handleToggleSoldOut(productId: string, productName: string) {
    const nextSoldOut = !soldOutProductIds.has(productId);
    if (session && !session.isSandboxMode) {
      await api.toggleProductActive(productId, !nextSoldOut);
    }
    setSoldOutProductIds((prev) => {
      const next = new Set(prev);
      if (nextSoldOut) next.add(productId);
      else next.delete(productId);
      return next;
    });
    notify(
      nextSoldOut
        ? `Đã khóa bán "${productName}" ngay trên web khách hàng.`
        : `Đã mở bán lại "${productName}".`
    );
  }

  async function handleConfirmShortage(missingQty: number) {
    if (!shortageTarget) return;
    if (session && !session.isSandboxMode) {
      await api.reportItemShortage(shortageTarget.itemId, {
        missing_qty: missingQty,
        compensation_choice: "REFUND",
      });
    }
    setOrders((prev) =>
      prev.map((o) =>
        o.id === shortageTarget.orderId
          ? {
              ...o,
              items: o.items.map((item) =>
                item.id === shortageTarget.itemId
                  ? { ...item, missing_qty: missingQty, compensation_choice: "REFUND" }
                  : item
              ),
            }
          : o
      )
    );
    notify(
      `Đã báo thiếu ${missingQty} phần "${shortageTarget.productName}" về Admin để liên hệ bồi hoàn khách.`
    );
    setShortageTarget(null);
  }

  return (
    <div className="mx-auto max-w-2xl pb-24">
      {/* Thanh âm báo Web Audio, SSE Live & trạng thái đợt */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D8E2EE] bg-[#FAF9F5] px-4 py-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[#B84217]">
            <span>Đợt Trưa 12:00 · Gom hàng lúc 11:30</span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                sseConnected ? "bg-[#EAF6F4] text-[#175F58]" : "bg-[#FEF6E7] text-[#9A5E0A]"
              }`}
            >
              <Radio className="h-3 w-3" aria-hidden="true" />
              {sseConnected ? "SSE LIVE" : "SANDBOX"}
            </span>
          </div>
          <div className="text-base font-extrabold text-[#16213E]">
            Còn {todoOrders.length} đơn cần làm · Đã xong {completedOrders.length} đơn
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              playNewOrderChime();
              sonnerToast.info("Đã phát thử chuông đơn mới Web Audio!");
            }}
            className="touch-ops inline-flex items-center gap-1 rounded-full border border-[#D8E2EE] bg-white px-3 py-2 text-xs font-extrabold text-[#16213E] transition hover:border-[#16213E]"
          >
            <Volume2 className="h-4 w-4 text-[#D85A2A]" />
            Thử chuông
          </button>
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className={`touch-ops inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-extrabold transition ${
              soundEnabled
                ? "border-[#16213E] bg-[#16213E] text-[#FAF9F5]"
                : "border-[#D8E2EE] bg-white text-[#52607A]"
            }`}
          >
            {soundEnabled ? (
              <Bell className="h-4 w-4 text-[#F8B08E]" />
            ) : (
              <BellOff className="h-4 w-4" />
            )}
            {soundEnabled ? "Chuông: BẬT" : "Chuông: TẮT"}
          </button>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="mb-3 flex items-center gap-2 rounded-xl bg-[#1C1E21] px-4 py-3 text-sm font-bold text-[#F8F9FA]"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-[#FF5A1F]" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      {/* 2 TAB LỚN — Phương án A (Đã chốt Phiên 3) */}
      <div className="mb-4 grid grid-cols-2 gap-2" role="tablist" aria-label="Tab giao diện Quán">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "TODO"}
          onClick={() => setActiveTab("TODO")}
          className={`touch-vendor flex items-center justify-center gap-1.5 rounded-2xl border px-3 py-3 text-sm font-extrabold transition sm:text-base ${
            activeTab === "TODO"
              ? "border-[#FF5A1F] bg-[#FF5A1F] text-white shadow-xs"
              : "border-[#E5E7EB] bg-white text-[#5F6266] hover:border-[#1C1E21] hover:text-[#1C1E21]"
          }`}
        >
          <Flame
            className={`h-4 w-4 shrink-0 sm:h-5 sm:w-5 ${activeTab === "TODO" ? "text-white" : "text-[#5F6266]"}`}
            aria-hidden="true"
          />
          <span>CẦN LÀM ({todoOrders.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "DONE_MONEY"}
          onClick={() => setActiveTab("DONE_MONEY")}
          className={`touch-vendor flex items-center justify-center gap-1.5 rounded-2xl border px-3 py-3 text-sm font-extrabold transition sm:text-base ${
            activeTab === "DONE_MONEY"
              ? "border-[#1C1E21] bg-[#1C1E21] text-white shadow-xs"
              : "border-[#E5E7EB] bg-white text-[#5F6266] hover:border-[#1C1E21] hover:text-[#1C1E21]"
          }`}
        >
          <Wallet
            className={`h-4 w-4 shrink-0 sm:h-5 sm:w-5 ${activeTab === "DONE_MONEY" ? "text-[#FF5A1F]" : "text-[#5F6266]"}`}
            aria-hidden="true"
          />
          <span>XONG &amp; TIỀN</span>
        </button>
      </div>

      {activeTab === "TODO" ? (
        <div className="space-y-4">
          {/* KHỐI TRÊN: Gom tổng món cần nấu + nút HẾT MÓN NÀY 1 chạm */}
          <section
            aria-label="Gom tổng món cần nấu"
            className="rounded-2xl border-2 border-slate-800 bg-white p-4 shadow-xs"
          >
            <h2 className="text-sm font-black uppercase tracking-wide text-slate-700">
              1. Gom tổng số phần cần nấu ngay
            </h2>
            {dishBatch.length === 0 ? (
              <p className="mt-2 text-sm font-medium text-slate-600">
                Hiện đã nấu xong toàn bộ món của đợt này.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-200">
                {dishBatch.map((dish) => {
                  const isSoldOut = soldOutProductIds.has(dish.product_id);
                  return (
                    <li
                      key={dish.product_id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-lg font-extrabold text-[#1C1E21]">
                          <span className="tabular-nums mr-2 inline-block rounded-lg bg-[#FFF1EB] px-2.5 py-0.5 text-[#C2410C]">
                            {dish.total_qty} phần
                          </span>
                          <span className={isSoldOut ? "line-through opacity-60" : ""}>
                            {dish.product_name}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs font-semibold text-slate-500">
                          Trong {dish.order_count} đơn đang chờ
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleToggleSoldOut(dish.product_id, dish.product_name)}
                        className={`touch-vendor shrink-0 rounded-xl border-2 px-3.5 py-2 text-xs font-black uppercase transition ${
                          isSoldOut
                            ? "border-emerald-700 bg-emerald-50 text-emerald-950"
                            : "border-red-700 bg-red-600 text-white hover:bg-red-700"
                        }`}
                      >
                        {isSoldOut ? "MỞ BÁN LẠI" : "HẾT MÓN NÀY"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Chỉ hiện các món khác chưa có trong khối gom đơn phía trên */}
            {extraMenuProducts.length > 0 && (
              <div className="mt-3 border-t border-slate-200 pt-3">
                <div className="mb-2 text-xs font-bold text-slate-500">Khóa nhanh món khác:</div>
                <div className="flex flex-wrap gap-2">
                  {extraMenuProducts.map((prod) => {
                    const isSoldOut = soldOutProductIds.has(prod.id);
                    return (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => void handleToggleSoldOut(prod.id, prod.name)}
                        className={`inline-flex min-h-[40px] items-center rounded-xl border px-3 py-1.5 text-xs font-bold ${
                          isSoldOut
                            ? "border-red-300 bg-red-50 text-red-900 line-through"
                            : "border-[#E5E7EB] bg-[#F8F9FA] text-[#1C1E21] hover:border-[#1C1E21]"
                        }`}
                      >
                        {prod.name} ({isSoldOut ? "Đã hết" : "Đang bán"})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* KHỐI DƯỚI: Từng thẻ đơn nổi bật Khung 4 ô Tem giấy + 2 nút lớn */}
          <section aria-label="Danh sách từng đơn cần đóng túi" className="space-y-4">
            <h2 className="text-sm font-black uppercase tracking-wide text-slate-700">
              2. Đóng túi & ghi tem giấy từng đơn
            </h2>

            {todoOrders.length === 0 && (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-6 text-center">
                <PackageCheck className="mx-auto h-10 w-10 text-emerald-700" aria-hidden="true" />
                <div className="mt-2 text-lg font-black text-emerald-950">
                  Tuyệt vời! Quán đã xong hết đơn đợt này.
                </div>
              </div>
            )}

            {todoOrders.map((order) => {
              const waitMinutes = minutesSince(order.created_at);
              const hybridWarning = isHybridAlertTriggered(order);
              const isPending = order.prep_status === "PENDING";

              return (
                <article
                  key={order.id}
                  className={`rounded-2xl border-2 bg-white p-4 shadow-xs ${
                    hybridWarning ? "border-red-600" : "border-slate-300"
                  }`}
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums rounded-xl bg-slate-900 px-3 py-1 text-lg font-black text-white">
                        Đơn #{order.short_code}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold ${
                          isPending
                            ? "bg-[#FFF1EB] text-[#C2410C]"
                            : "bg-[#EEF0F2] text-[#1C1E21]"
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {isPending ? `Chờ nhận (${waitMinutes}p)` : "Đang nấu / đóng túi"}
                      </span>
                    </div>

                    <span className="tabular-nums text-base font-black text-slate-900">
                      {formatVnd(order.subtotal)}
                    </span>
                  </div>

                  {hybridWarning && (
                    <div
                      role="alert"
                      className="mb-3 flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-extrabold text-red-900"
                    >
                      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Quá 5 phút chưa bấm Nhận đơn — Hệ thống đã báo Admin hỗ trợ gọi xác nhận (Hybrid).
                    </div>
                  )}

                  {/* Khung 4 ô Tem giấy viết tay (Cấm lộ MSSV) */}
                  <PaperLabelCard labels={order.paper_labels} />

                  {/* Chi tiết món & Ghi chú riêng bôi nền vàng đậm */}
                  <ul className="mt-3 space-y-2.5">
                    {order.items.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-base font-extrabold text-[#1C1E21] sm:text-lg">
                            <span className="tabular-nums mr-1.5 text-[#D9410B]">{item.qty}×</span>
                            {item.product_name}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setShortageTarget({
                                orderId: order.id,
                                itemId: item.id,
                                productName: item.product_name,
                                maxQty: item.qty,
                              })
                            }
                            className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl border border-red-300 bg-white px-3 py-1.5 text-xs font-extrabold text-red-800 hover:bg-red-50"
                          >
                            Báo thiếu
                          </button>
                        </div>

                        {item.customer_note && (
                          <div className="mt-2 rounded-lg border-2 border-amber-500 bg-amber-200 px-3 py-2 text-base font-black text-slate-950">
                            GHI CHÚ KHÁCH: {item.customer_note}
                          </div>
                        )}

                        {item.missing_qty > 0 && (
                          <div className="mt-1.5 text-xs font-extrabold text-red-800">
                            Đã báo thiếu {item.missing_qty} phần (Admin đang xử lý hoàn tiền).
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>

                  {/* 2 NÚT LỚN >= 48px */}
                  <div className="mt-4">
                    {isPending ? (
                      <button
                        type="button"
                        onClick={() => void handleConfirmOrder(order)}
                        className="touch-vendor flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1C1E21] px-5 py-4 text-xl font-extrabold text-[#F8F9FA] transition hover:bg-[#FF5A1F]"
                      >
                        <Check className="h-6 w-6" aria-hidden="true" />
                        NHẬN ĐƠN NGAY
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleMarkReady(order)}
                        className="touch-vendor flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 py-4 text-xl font-black text-white shadow-sm transition hover:bg-emerald-800"
                      >
                        <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                        ĐÃ ĐÓNG TÚI XONG
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        </div>
      ) : (
        /* TAB 2: ĐÃ XONG & TIỀN HÔM NAY (95% thực nhận) */
        <div className="space-y-4">
          <section className="rounded-2xl border-2 border-emerald-700 bg-emerald-50 p-5">
            <div className="text-xs font-extrabold uppercase tracking-wide text-emerald-900">
              Tiền quán thực nhận hôm nay (95% — 0% đội giá món)
            </div>
            <div className="tabular-nums mt-1 text-4xl font-black text-emerald-950">
              {formatVnd(earnings.net_vendor_vnd)}
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-emerald-200 pt-3 text-center">
              <div>
                <div className="text-xs font-semibold text-emerald-900">Đơn đã xong</div>
                <div className="tabular-nums text-lg font-black text-emerald-950">
                  {earnings.completed_count}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-emerald-900">Tổng tiền món</div>
                <div className="tabular-nums text-lg font-black text-emerald-950">
                  {formatVnd(earnings.gross_vnd)}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-emerald-900">Hoa hồng 5%</div>
                <div className="tabular-nums text-lg font-black text-slate-800">
                  −{formatVnd(earnings.commission_vnd)}
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-sm font-black uppercase tracking-wide text-slate-700">
              Lịch sử đơn đã hoàn thành ({completedOrders.length})
            </h2>
            {completedOrders.map((order) => (
              <div
                key={order.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5"
              >
                <div>
                  <div className="font-extrabold text-slate-950">
                    Đơn #{order.short_code} ·{" "}
                    {order.items.map((i) => `${i.qty}× ${i.product_name}`).join(", ")}
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-emerald-800">
                    Đã đóng túi xong · Chờ đối soát cuối đợt
                  </div>
                </div>
                <div className="tabular-nums text-right">
                  <div className="text-base font-black text-emerald-800">
                    +{formatVnd(order.net_vendor_amount)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Gốc {formatVnd(order.subtotal)}
                  </div>
                </div>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* THANH HÀNH ĐỘNG ĐÁY CỐ ĐỊNH — KHÔNG BAO GIỜ ĐÈ LÊN ĐƠN HÀNG HAY GHI CHÚ KHÁCH */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E5E7EB] bg-white/95 px-3 py-2.5 backdrop-blur-md">
        <div className="mx-auto max-w-2xl">
          <button
            type="button"
            onClick={() => setShowCameraModal(true)}
            className="touch-vendor flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FF5A1F] px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#D9410B] active:scale-[0.99] sm:text-base"
          >
            <Camera className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>+ CHỤP MÓN HÔM NAY</span>
          </button>
        </div>
      </div>

      {showCameraModal && (
        <AiMenuCaptureModal
          vendorId={vendorId}
          onClose={() => setShowCameraModal(false)}
          onPublished={(count, names) => {
            notify(`Đã duyệt & mở bán ${count} món từ Bản Nháp: ${names[0] ?? ""}`);
          }}
        />
      )}

      {/* Modal báo thiếu món gửi Admin */}
      {shortageTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Báo thiếu món cho Admin"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-lg font-black text-slate-950">Báo thiếu món cho Admin</h3>
              <button
                type="button"
                onClick={() => setShortageTarget(null)}
                aria-label="Đóng"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-2 text-sm text-slate-700">
              Chọn số phần bị thiếu của món <strong>{shortageTarget.productName}</strong>. Hệ thống
              sẽ báo Admin hoàn tiền hoặc gửi mã giảm giá cho sinh viên (không ép đổi món).
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {Array.from({ length: shortageTarget.maxQty }, (_, i) => i + 1).map((qty) => (
                <button
                  key={qty}
                  type="button"
                  onClick={() => void handleConfirmShortage(qty)}
                  className="touch-vendor rounded-xl border-2 border-red-600 bg-red-50 text-base font-black text-red-900 hover:bg-red-100"
                >
                  Thiếu {qty} phần
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
