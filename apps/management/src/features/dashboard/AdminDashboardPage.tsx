import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bike,
  Eye,
  Filter,
  Landmark,
  Lock,
  MapPin,
  PhoneCall,
  Printer,
  Radio,
  Unlock,
} from "lucide-react";
import type { Campus, CampusStatus, VendorStatus } from "@lhu-mini-mart/shared-types";
import { toast } from "sonner";
import { useAuth } from "../../lib/auth-context";
import { formatVnd } from "../../lib/format";
import { useOpsEventStream, type OpsStreamEvent } from "../../lib/ops-sse";
import {
  SANDBOX_CAMPUSES,
  SANDBOX_SETTLEMENTS,
  SANDBOX_SHIPPERS,
  SANDBOX_VENDOR_ORDERS,
  SANDBOX_VENDORS,
  SANDBOX_ZONES,
  type SandboxVendorOrderCard,
  type SandboxVendorWithMetrics,
} from "../../lib/sandbox-data";
import { playSlaAlertTone } from "../../lib/sound-alerts";
import { printThermalLabels } from "../../lib/thermal-print";
import { LhuCampusMap } from "../campus-map/LhuCampusMap";
import {
  computeAdminHotAlerts,
  filterCampusesForMap,
  filterVendorsForMap,
  type MapFilterState,
} from "../campus-map/map-logic";
import { OrderInspectorDrawer } from "./OrderInspectorDrawer";

export function AdminDashboardPage() {
  const { api, session } = useAuth();
  const [campuses, setCampuses] = useState<Campus[]>(SANDBOX_CAMPUSES);
  const [vendors, setVendors] = useState<SandboxVendorWithMetrics[]>(SANDBOX_VENDORS);
  const [orders, setOrders] = useState<SandboxVendorOrderCard[]>(SANDBOX_VENDOR_ORDERS);
  const [inspectedOrderId, setInspectedOrderId] = useState<string | null>(null);
  const [liveEvents, setLiveEvents] = useState<OpsStreamEvent[]>([]);

  const [filter, setFilter] = useState<MapFilterState>({
    mode: "ADMIN",
    campusStatusFilter: "ALL",
    vendorStatusFilter: "ALL",
    zoneIdFilter: "ALL",
  });

  const { connected: sseConnected } = useOpsEventStream({
    enabled: Boolean(session && !session.isSandboxMode),
    streamUrl: api.core.getOpsStreamUrl(),
    accessToken: session?.accessToken ?? null,
    onEvent: (evt) => {
      setLiveEvents((prev) => [evt, ...prev].slice(0, 8));
      if (evt.event === "SLA_BREACH" || evt.event === "ORDER_EXPIRED") {
        playSlaAlertTone();
      }
      toast.info(`[SSE] ${evt.event}`, {
        description: JSON.stringify(evt.data).slice(0, 100),
      });
    },
  });

  const visibleCampuses = useMemo(
    () => filterCampusesForMap(campuses, filter),
    [campuses, filter]
  );
  const visibleVendors = useMemo(() => filterVendorsForMap(vendors, filter), [vendors, filter]);
  const hotAlerts = useMemo(
    () => computeAdminHotAlerts(vendors, SANDBOX_SHIPPERS),
    [vendors]
  );
  const inspectedOrder = useMemo(
    () => orders.find((o) => o.id === inspectedOrderId) ?? null,
    [orders, inspectedOrderId]
  );

  const totalNetPayable = useMemo(
    () => SANDBOX_SETTLEMENTS.reduce((sum, s) => sum + s.net_payable_amount, 0),
    []
  );
  const totalCommission = useMemo(
    () => SANDBOX_SETTLEMENTS.reduce((sum, s) => sum + s.commission_deducted, 0),
    []
  );

  async function handleToggleCampusStatus(campus: Campus) {
    const nextStatus: CampusStatus = campus.status === "ACTIVE" ? "LOCKED" : "ACTIVE";
    if (session && !session.isSandboxMode) {
      await api.updateCampusStatus(campus.id, nextStatus);
    }
    setCampuses((prev) =>
      prev.map((c) => (c.id === campus.id ? { ...c, status: nextStatus } : c))
    );
    toast.success(`Đã chuyển CS ${campus.short_code} sang ${nextStatus} (Lớp 1 độc lập).`);
  }

  async function handleUpdateVendorStatus(vendorId: string, nextStatus: VendorStatus) {
    if (session && !session.isSandboxMode) {
      await api.updateVendorStatus(vendorId, nextStatus);
    }
    setVendors((prev) =>
      prev.map((v) => (v.id === vendorId ? { ...v, vendor_status: nextStatus } : v))
    );
    toast.success(`Đã cập nhật trạng thái quán sang ${nextStatus} (Lớp 2).`);
  }

  function handleHybridConfirmVendor(vendorId: string) {
    setVendors((prev) =>
      prev.map((v) => (v.id === vendorId ? { ...v, pending_over_5m_count: 0 } : v))
    );
    toast.success("Đã ghi nhận Admin xác nhận Hybrid & khóa chống xác nhận trùng.");
  }

  function handleHybridConfirmOrder(orderId: string) {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? { ...o, prep_status: "ACCEPTED", confirm_mode: "LHU_ASSISTED" }
          : o
      )
    );
    toast.success("Đã duyệt Hybrid cho đơn hàng và ghi Audit Log.");
    setInspectedOrderId(null);
  }

  function handlePrintQueueAll() {
    const labels = orders.flatMap((o) => o.paper_labels);
    const ok = printThermalLabels(labels, "LHU PRINT QUEUE");
    if (ok) {
      toast.success(`Đã gửi ${labels.length} tem nhiệt 4 ô tới hộp thoại in.`);
    } else {
      toast.error("Trình duyệt đang chặn cửa sổ bật lên (popup) để in tem.");
    }
  }

  return (
    <div className="space-y-4">
      {/* SSE Live Ticker + Print Queue bar */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D8E2EE] bg-[#FAF9F5] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
              sseConnected
                ? "bg-[#EAF6F4] text-[#175F58]"
                : "bg-[#FEF6E7] text-[#9A5E0A]"
            }`}
          >
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            {sseConnected ? "SSE LIVE" : "SANDBOX OPS"}
          </span>
          <span className="truncate font-semibold text-[#52607A]">
            {liveEvents[0]
              ? `Mới nhất: ${liveEvents[0].event} (${new Date(liveEvents[0].receivedAt).toLocaleTimeString("vi-VN")})`
              : "Đang giám sát 9 cơ sở LHU · Nhấn Ctrl+K mở hộp lệnh điều hành nhanh"}
          </span>
        </div>

        <button
          type="button"
          onClick={handlePrintQueueAll}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#16213E] px-3.5 text-xs font-extrabold text-[#FAF9F5] transition hover:bg-[#D85A2A]"
        >
          <Printer className="h-3.5 w-3.5 text-[#F8B08E]" />
          Print Queue ({orders.length} đơn)
        </button>
      </section>

      {/* Bố cục Map-First: Mobile bản đồ đầu tiên; Desktop 3 cột 3-6-3 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* CỘT TRÁI: Bộ lọc 3 chế độ + 9 Điểm LHU */}
        <aside className="order-2 space-y-4 lg:order-1 lg:col-span-3">
          <section className="rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-4">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#16213E]">
              <Filter className="h-4 w-4 text-[#D85A2A]" aria-hidden="true" />
              Bộ lọc 3 chế độ xem
            </h2>

            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              {(["ADMIN", "VENDOR", "SHIPPER"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setFilter((f) => ({ ...f, mode: m }))}
                  className={`h-10 rounded-xl border px-2 text-xs font-extrabold transition ${
                    filter.mode === m
                      ? "border-[#16213E] bg-[#16213E] text-white"
                      : "border-[#D8E2EE] bg-white text-[#52607A] hover:border-[#16213E]"
                  }`}
                >
                  {m === "ADMIN" ? "Admin" : m === "VENDOR" ? "Quán" : "Shipper"}
                </button>
              ))}
            </div>

            <div className="mt-3 space-y-2.5">
              <div>
                <label className="block text-xs font-bold text-[#52607A]">Vùng giao hàng</label>
                <select
                  value={filter.zoneIdFilter}
                  onChange={(e) => setFilter((f) => ({ ...f, zoneIdFilter: e.target.value }))}
                  className="mt-1 h-10 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-xs font-bold text-[#16213E] focus:border-[#D85A2A] focus:outline-none"
                >
                  <option value="ALL">Tất cả vùng (9 cơ sở)</option>
                  {SANDBOX_ZONES.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#52607A]">
                  Lớp 1 — Trạng thái Cơ sở
                </label>
                <select
                  value={filter.campusStatusFilter}
                  onChange={(e) =>
                    setFilter((f) => ({
                      ...f,
                      campusStatusFilter: e.target.value as MapFilterState["campusStatusFilter"],
                    }))
                  }
                  className="mt-1 h-10 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-xs font-bold text-[#16213E] focus:border-[#D85A2A] focus:outline-none"
                >
                  <option value="ALL">Tất cả cơ sở</option>
                  <option value="ACTIVE">Đang mở (ACTIVE)</option>
                  <option value="LOCKED">Tạm khóa (LOCKED)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#52607A]">
                  Lớp 2 — Trạng thái Quán
                </label>
                <select
                  value={filter.vendorStatusFilter}
                  onChange={(e) =>
                    setFilter((f) => ({
                      ...f,
                      vendorStatusFilter: e.target.value as MapFilterState["vendorStatusFilter"],
                    }))
                  }
                  className="mt-1 h-10 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-xs font-bold text-[#16213E] focus:border-[#D85A2A] focus:outline-none"
                >
                  <option value="ALL">Tất cả quán</option>
                  <option value="OPEN">Đang mở (OPEN)</option>
                  <option value="OVERLOADED">Quá tải (OVERLOADED)</option>
                  <option value="PAUSED">Tạm nghỉ (PAUSED)</option>
                </select>
              </div>
            </div>
          </section>

          {/* Công tắc nhanh 9 Cơ sở LHU */}
          <section className="rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-4">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#16213E]">
              <MapPin className="h-4 w-4 text-[#D85A2A]" aria-hidden="true" />9 Điểm LHU (Bật/Khóa)
            </h2>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {campuses.map((c) => {
                const active = c.status === "ACTIVE";
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => void handleToggleCampusStatus(c)}
                    title={`${c.name} — Bấm để ${active ? "tạm khóa" : "mở"}`}
                    className={`flex h-10 items-center justify-center gap-1 rounded-xl border px-2 text-xs font-extrabold transition ${
                      active
                        ? "border-[#16213E] bg-[#16213E] text-white hover:border-[#D85A2A] hover:bg-[#D85A2A]"
                        : "border-[#D8E2EE] bg-white text-[#8492A6] hover:border-[#52607A]"
                    }`}
                  >
                    {active ? (
                      <Unlock className="h-3.5 w-3.5 text-[#F8B08E]" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                    CS {c.short_code}
                  </button>
                );
              })}
            </div>
          </section>
        </aside>

        {/* TRUNG TÂM: Bản đồ Công nghệ LhuCampusMap v2 */}
        <section className="order-1 space-y-4 lg:order-2 lg:col-span-6">
          <LhuCampusMap
            campuses={visibleCampuses}
            vendors={visibleVendors}
            onToggleCampusStatus={(c) => void handleToggleCampusStatus(c)}
            onUpdateVendorStatus={(id, st) => void handleUpdateVendorStatus(id, st)}
            onHybridConfirmVendor={handleHybridConfirmVendor}
          />

          {/* Bảng đơn trong đợt -> bấm mở Order Inspector */}
          <section className="rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#16213E]">
                <Activity className="h-4 w-4 text-[#1F7A72]" aria-hidden="true" />
                Order Inspector · Đơn trong đợt ({orders.length})
              </h2>
              <span className="text-[11px] font-semibold text-[#52607A]">
                Chạm 1 đơn để soi chi tiết &amp; in tem 4 ô
              </span>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {orders.map((ord) => (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => setInspectedOrderId(ord.id)}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[#D8E2EE] bg-white p-3 text-left transition hover:border-[#16213E]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-sm font-black text-[#D85A2A]">
                        #{ord.short_code}
                      </span>
                      <span className="rounded-full bg-[#EDF3FA] px-2 py-0.5 text-[10px] font-extrabold text-[#16213E]">
                        {ord.prep_status}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#52607A]">
                      {ord.items.map((i) => `${i.product_name} ×${i.qty}`).join(", ")}
                    </p>
                  </div>
                  <Eye className="h-4 w-4 shrink-0 text-[#52607A]" />
                </button>
              ))}
            </div>
          </section>
        </section>

        {/* CỘT PHẢI: Cảnh báo nóng + Đối soát 95/5 */}
        <aside className="order-3 space-y-4 lg:col-span-3">
          <section className="rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-4">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#B84C32]">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              Cảnh báo nóng ({hotAlerts.length})
            </h2>

            {hotAlerts.length === 0 ? (
              <p className="mt-2 text-xs font-semibold text-[#175F58]">
                Toàn bộ quán &amp; giỏ xe Shipper đang vận hành ổn định.
              </p>
            ) : (
              <div className="mt-2.5 space-y-2.5">
                {hotAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className={`rounded-2xl border p-3 text-xs ${
                      alert.severity === "CRITICAL"
                        ? "border-[#F8CFC3] bg-[#FFF2EE] text-[#9A3412]"
                        : "border-[#F6DCA8] bg-[#FEF6E7] text-[#9A5E0A]"
                    }`}
                  >
                    <div className="font-extrabold">{alert.title}</div>
                    <p className="mt-1 leading-relaxed opacity-90">{alert.detail}</p>
                    {alert.actionType === "HYBRID_CALL" && (
                      <button
                        type="button"
                        onClick={() => handleHybridConfirmVendor(alert.targetId)}
                        className="mt-2 inline-flex h-8 items-center gap-1 rounded-lg bg-[#D85A2A] px-2.5 text-[11px] font-extrabold text-white hover:bg-[#BF481C]"
                      >
                        <PhoneCall className="h-3 w-3" />
                        Đã gọi &amp; Xác nhận Hybrid
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-4">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#16213E]">
              <Landmark className="h-4 w-4 text-[#1F7A72]" aria-hidden="true" />
              Đối soát 95/5 đợt này
            </h2>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between rounded-xl border border-[#D8E2EE] bg-white px-3 py-2">
                <span className="text-[#52607A]">Trả quán (95%)</span>
                <span className="font-mono font-extrabold text-[#16213E]">
                  {formatVnd(totalNetPayable)}
                </span>
              </div>
              <div className="flex justify-between rounded-xl border border-[#BDE3DD] bg-[#EAF6F4] px-3 py-2">
                <span className="font-bold text-[#175F58]">Hoa hồng sàn (5%)</span>
                <span className="font-mono font-extrabold text-[#175F58]">
                  {formatVnd(totalCommission)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 pt-1 text-[11px] font-semibold text-[#52607A]">
                <Bike className="h-3.5 w-3.5 text-[#D85A2A]" />
                {SANDBOX_SHIPPERS.length} Shipper đang chạy đợt Trưa
              </div>
            </div>
          </section>
        </aside>
      </div>

      <OrderInspectorDrawer
        order={inspectedOrder}
        onClose={() => setInspectedOrderId(null)}
        onHybridConfirm={handleHybridConfirmOrder}
      />
    </div>
  );
}
