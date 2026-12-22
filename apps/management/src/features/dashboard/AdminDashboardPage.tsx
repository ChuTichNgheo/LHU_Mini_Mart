import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  Layers,
  Lock,
  Plus,
  Printer,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import type {
  Campus,
  CampusPreset,
  CampusStatus,
  MapBoundsConfig,
  Order,
  PickupStation,
  ShipperCheckpoint,
  VendorStatus,
} from "@lhu-mini-mart/shared-types";
import { toast } from "sonner";
import { useAdminOps } from "../../lib/admin-ops-context";
import { IS_SANDBOX_ALLOWED, useAuth } from "../../lib/auth-context";
import { formatVnd, minutesSince } from "../../lib/format";
import { useOpsEventStream } from "../../lib/ops-sse";
import {
  SANDBOX_CAMPUS_PRESETS,
  SANDBOX_SETTLEMENT_BATCH,
  SANDBOX_SETTLEMENTS,
  SANDBOX_SHIPPERS,
  SANDBOX_STATIONS,
  SANDBOX_VENDOR_ORDERS,
  SANDBOX_VENDORS,
  type SandboxVendorOrderCard,
  type SandboxVendorWithMetrics,
} from "../../lib/sandbox-data";
import { playSlaAlertTone } from "../../lib/sound-alerts";
import { printThermalLabels } from "../../lib/thermal-print";
import { LhuCampusMap, type PinSaveEvent } from "../campus-map/LhuCampusMap";
import {
  computeCampusActiveOrderCounts,
  filterShippersByCampuses,
  filterStationsByCampuses,
  filterVendorsByCampuses,
  formatCampusCardCode,
  formatShipperCampusSummary,
  isCampusPresetActive,
  parseShipperCheckpointSseEvent,
  toggleCampusSelection,
  type ShipperMapInput,
} from "../campus-map/map-logic";
import { buildSettlementCsv, downloadCsvFile } from "../finance/finance-export";
import { isHybridAlertTriggered } from "../vendor-portal/vendor-logic";
import { OrderInspectorDrawer } from "./OrderInspectorDrawer";

type OrderTableFilter = "ALL" | "PENDING" | "ACCEPTED" | "READY";

const PAGE_SIZE = 6;

const CAMPUS_STATUS_META: Record<
  CampusStatus,
  { dotClass: string; label: string; idleText: string }
> = {
  ACTIVE: {
    dotClass: "bg-[#16A34A]",
    label: "Đang mở",
    idleText: "0 đơn",
  },
  LOCKED: {
    dotClass: "bg-[#94A3B8]",
    label: "Tạm khóa",
    idleText: "Khóa",
  },
  COMING_SOON: {
    dotClass: "bg-[#D97706]",
    label: "Sắp mở",
    idleText: "Sắp mở",
  },
};

function mapLiveOrdersToCards(
  liveOrders: Order[],
  vendorNameById: Map<string, string>
): SandboxVendorOrderCard[] {
  const cards: SandboxVendorOrderCard[] = [];
  for (const order of liveOrders) {
    for (const vo of order.vendor_orders) {
      cards.push({
        ...vo,
        created_at: order.created_at,
        vendor_short_name: vendorNameById.get(vo.vendor_id) ?? "Đối tác LHU",
      });
    }
  }
  return cards;
}

function formatStationPickupCell(order: SandboxVendorOrderCard): string {
  const primary = order.paper_labels[0];
  if (!primary) return "CS 3";
  const campusLabel =
    primary.campus_short_code === "K" ? "KTX" : `CS ${primary.campus_short_code}`;
  return `${campusLabel} · ${primary.room_code}`;
}

function formatPrimaryCampusShort(campusIds: readonly string[], campuses: readonly Campus[]): string {
  const first = campuses.find((c) => campusIds.includes(c.id));
  if (!first) return "CS 3";
  return first.short_code === "K" ? "KTX" : `CS ${first.short_code}`;
}

/**
 * TRANG CHỦ ADMIN — BẢNG ĐIỀU PHỐI ĐƠN LIVE (Royal Blue Ops)
 * Hiển thị 4 thẻ KPI, Bảng danh sách đơn đợt với 1-tap Tiếp quản SLA > 5p,
 * thẻ Shipper đang gom và thẻ Đối soát đợt này (95/5) xuất CSV.
 */
export function AdminDashboardPage() {
  const { api, session } = useAuth();
  const isLive = Boolean(session && !session.isSandboxMode);
  const useSandboxData = Boolean(IS_SANDBOX_ALLOWED && session?.isSandboxMode);
  const { campuses, setCampuses, searchQuery, setSlaBreachCount, setSseConnected } = useAdminOps();

  const [orders, setOrders] = useState<SandboxVendorOrderCard[]>(() =>
    useSandboxData ? SANDBOX_VENDOR_ORDERS : []
  );
  const [vendors, setVendors] = useState<SandboxVendorWithMetrics[]>(() =>
    useSandboxData ? SANDBOX_VENDORS : []
  );
  const [shippers, setShippers] = useState<ShipperMapInput[]>(() =>
    useSandboxData ? SANDBOX_SHIPPERS : []
  );
  const [filterTab, setFilterTab] = useState<OrderTableFilter>("ALL");
  const [page, setPage] = useState(1);
  const [inspectedOrderId, setInspectedOrderId] = useState<string | null>(null);
  const [takingOverId, setTakingOverId] = useState<string | null>(null);

  const loadLiveDispatch = useCallback(async () => {
    if (!isLive) return;
    try {
      const [campusesRes, vendorsRes, shippersRes, ordersRes] = await Promise.all([
        api.listCampuses(),
        api.listVendors(),
        api.listShippers(),
        api.listOrders(),
      ]);

      setCampuses(campusesRes);

      const vendorNameById = new Map<string, string>();
      const mappedVendors: SandboxVendorWithMetrics[] = vendorsRes.map((v) => {
        vendorNameById.set(v.id, v.short_name || v.name);
        return {
          ...v,
          completed_orders_today: 0,
          total_orders_today: 0,
          pending_over_5m_count: 0,
          contact_phone_masked: "Liên hệ quán",
        };
      });
      setVendors(mappedVendors);

      setShippers(
        shippersRes.map((s, idx) => ({
          ...s,
          display_name: `Shipper ${String(idx + 1).padStart(2, "0")}`,
          current_used_units: 0,
        }))
      );

      setOrders(mapLiveOrdersToCards(ordersRes, vendorNameById));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Không thể đồng bộ dữ liệu điều phối từ máy chủ."
      );
    }
  }, [api, isLive, setCampuses]);

  useEffect(() => {
    void loadLiveDispatch();
  }, [loadLiveDispatch]);

  const handleShipperCheckpoint = useCallback((cp: ShipperCheckpoint) => {
    setShippers((prev) =>
      prev.map((s) =>
        s.id === cp.shipper_id
          ? {
              ...s,
              status: "ON_DUTY",
              current_used_units: cp.basket_used_units,
              basket_capacity_units: cp.basket_capacity_units,
              checkpoint_type: cp.checkpoint_type,
              checkpoint_target_id: cp.target_id,
              checkpoint_target_kind: cp.target_kind,
              checkpoint_label: cp.label,
              checkpoint_lng: cp.lng,
              checkpoint_lat: cp.lat,
              checkpoint_updated_at: cp.updated_at,
            }
          : s
      )
    );
  }, []);

  const { connected } = useOpsEventStream({
    enabled: isLive,
    streamUrl: api.core.getOpsStreamUrl(),
    accessToken: session?.accessToken ?? null,
    onEvent: (evt) => {
      const cp = parseShipperCheckpointSseEvent(evt);
      if (cp) {
        handleShipperCheckpoint(cp);
        return;
      }
      if (evt.event === "SLA_BREACH" || evt.event === "ORDER_EXPIRED") {
        playSlaAlertTone();
        void loadLiveDispatch();
        return;
      }
      if (
        evt.event === "ORDER_CREATED" ||
        evt.event === "PAYMENT_VERIFIED" ||
        evt.event === "VENDOR_ORDER_READY" ||
        evt.event === "CAMPUS_UPDATED"
      ) {
        void loadLiveDispatch();
      }
    },
  });

  useEffect(() => {
    setSseConnected(connected);
  }, [connected, setSseConnected]);

  // Tính toán các chỉ số KPI thời gian thực
  const kpi = useMemo(() => {
    const total = orders.length;
    const pending = orders.filter((o) => o.prep_status === "PENDING");
    const confirmedCount = orders.filter(
      (o) => o.prep_status === "ACCEPTED" || o.prep_status === "READY"
    ).length;
    const overdueOrders = pending.filter((o) => isHybridAlertTriggered(o));
    const oldestOverdue = overdueOrders[0] ?? null;

    const usedUnits = shippers.reduce((sum, s) => sum + (s.current_used_units ?? 0), 0);
    const maxUnits = shippers.reduce((sum, s) => sum + s.basket_capacity_units, 0) || 30;
    const activeShippers = shippers.filter((s) => s.status !== "OFFLINE").length;

    return {
      total,
      confirmedCount,
      pendingCount: pending.length,
      overdueCount: overdueOrders.length,
      oldestOverdue,
      usedUnits,
      maxUnits,
      basketPct: Math.min(100, Math.round((usedUnits / Math.max(1, maxUnits)) * 100)),
      activeShippers,
    };
  }, [orders, shippers]);

  useEffect(() => {
    setSlaBreachCount(kpi.overdueCount);
  }, [kpi.overdueCount, setSlaBreachCount]);

  // Lọc đơn theo tab và ô tìm kiếm trên Top Bar
  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (filterTab !== "ALL" && order.prep_status !== filterTab) return false;
      if (!q) return true;
      const stationCell = formatStationPickupCell(order).toLowerCase();
      return (
        order.short_code.toLowerCase().includes(q) ||
        order.vendor_short_name.toLowerCase().includes(q) ||
        stationCell.includes(q) ||
        order.items.some((it) => it.product_name.toLowerCase().includes(q))
      );
    });
  }, [orders, filterTab, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedOrders = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredOrders.slice(start, start + PAGE_SIZE);
  }, [filteredOrders, safePage]);

  useEffect(() => {
    setPage(1);
  }, [filterTab, searchQuery]);

  const inspectedOrder = useMemo(
    () => orders.find((o) => o.id === inspectedOrderId) ?? null,
    [orders, inspectedOrderId]
  );

  // Tóm tắt đối soát 95/5 đợt hiện tại
  const settlementSummary = useMemo(() => {
    const settlementSource = useSandboxData ? SANDBOX_SETTLEMENTS : [];
    const gross = settlementSource.reduce((sum, s) => sum + s.gross_completed_amount, 0);
    const netPartner = settlementSource.reduce((sum, s) => sum + s.net_payable_amount, 0);
    const commission = settlementSource.reduce((sum, s) => sum + s.commission_deducted, 0);
    const completedOrderCount = orders.filter((o) => o.prep_status === "READY").length;
    const activePartnerCount = vendors.filter((v) => v.vendor_status === "OPEN").length;
    return {
      gross,
      netPartner,
      commission,
      completedOrderCount,
      activePartnerCount,
    };
  }, [orders, useSandboxData, vendors]);

  async function handleTakeoverOrder(order: SandboxVendorOrderCard) {
    setTakingOverId(order.id);
    try {
      if (isLive) {
        await api.confirmVendorOrder(order.id);
      }
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                prep_status: "ACCEPTED",
                confirm_mode: "LHU_ASSISTED",
                confirmed_at: new Date().toISOString(),
              }
            : o
        )
      );
      toast.success(`Admin đã tiếp quản & xác nhận đơn #${order.short_code}.`);
      setInspectedOrderId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể tiếp quản đơn hàng.");
    } finally {
      setTakingOverId(null);
    }
  }

  function handleExportCsv() {
    if (!useSandboxData) {
      toast.info("Vui lòng mở mục Đối soát để xuất báo cáo trực tiếp từ dữ liệu thật.");
      return;
    }
    const csv = buildSettlementCsv(SANDBOX_SETTLEMENTS);
    downloadCsvFile(csv, `doi-soat-${SANDBOX_SETTLEMENT_BATCH.batch_code}.csv`);
    toast.success(`Đã xuất file đối soát ${SANDBOX_SETTLEMENT_BATCH.batch_code}.csv`);
  }

  const startIdx = filteredOrders.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endIdx = Math.min(filteredOrders.length, safePage * PAGE_SIZE);

  return (
    <div className="space-y-5">
      {/* TOP ROW: 4 Flat White KPI Cards */}
      <section
        aria-label="Chỉ số vận hành đợt hiện tại"
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
      >
        {/* KPI 1: Tổng đơn */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Tổng đơn</div>
          <div className="mt-2 font-mono text-3xl font-bold tracking-tight text-[#111827] tabular-nums">
            {kpi.total}
          </div>
          <div className="mt-1.5 text-xs font-medium text-[#64748B]">
            {kpi.confirmedCount} đã xác nhận · {kpi.pendingCount} mới
          </div>
        </div>

        {/* KPI 2: Chờ quán nhận */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Chờ quán nhận</div>
          <div className="mt-2 font-mono text-3xl font-bold tracking-tight text-[#D97706] tabular-nums">
            {kpi.pendingCount}
          </div>
          <div className="mt-1.5">
            <span className="inline-flex items-center rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
              {kpi.pendingCount > 0 ? "Cần xử lý" : "Đã nhận hết"}
            </span>
          </div>
        </div>

        {/* KPI 3: Quá 5 phút (SLA Alert) */}
        <div
          className={`rounded-xl border p-4 transition ${
            kpi.overdueCount > 0
              ? "border-[#DC2626] bg-[#FEF2F2]"
              : "border-[#E2E8F0] bg-white"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-semibold ${
                kpi.overdueCount > 0 ? "text-[#DC2626]" : "text-[#64748B]"
              }`}
            >
              Quá 5 phút
            </span>
            <AlertCircle
              className={`h-4 w-4 ${
                kpi.overdueCount > 0 ? "text-[#DC2626]" : "text-[#94A3B8]"
              }`}
              aria-hidden="true"
            />
          </div>
          <div
            className={`mt-2 font-mono text-3xl font-bold tracking-tight tabular-nums ${
              kpi.overdueCount > 0 ? "text-[#DC2626]" : "text-[#111827]"
            }`}
          >
            {kpi.overdueCount}
          </div>
          <div
            className={`mt-1.5 truncate text-xs font-medium ${
              kpi.overdueCount > 0 ? "text-[#B91C1C]" : "text-[#64748B]"
            }`}
          >
            {kpi.oldestOverdue
              ? `Đơn #${kpi.oldestOverdue.short_code} trễ ${minutesSince(kpi.oldestOverdue.created_at)}p`
              : "Không có đơn trễ SLA"}
          </div>
        </div>

        {/* KPI 4: Giỏ xe */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs font-medium text-[#64748B]">Giỏ xe</div>
          <div className="mt-2 font-mono text-2xl font-bold tracking-tight text-[#111827] tabular-nums">
            {kpi.usedUnits}/{kpi.maxUnits} đv
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
            <div
              className="h-full rounded-full bg-[#0A4396] transition-all"
              style={{ width: `${kpi.basketPct}%` }}
            />
          </div>
          <div className="mt-1.5 text-xs font-medium text-[#64748B]">
            {kpi.activeShippers} shipper đang gom
          </div>
        </div>
      </section>

      {/* BOTTOM 2-COLUMN SPLIT (8 cols Left / 4 cols Right) */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* LEFT (8/12): Danh sách đơn đợt */}
        <section
          aria-label="Danh sách đơn đợt"
          className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white lg:col-span-8"
        >
          <div className="border-b border-[#E2E8F0] px-5 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-base font-bold text-[#111827]">Danh sách đơn đợt</h1>
              <button
                type="button"
                onClick={() => {
                  const labels = filteredOrders.flatMap((o) => o.paper_labels);
                  if (labels.length === 0) {
                    toast.info("Chưa có đơn hàng nào để in tem.");
                    return;
                  }
                  const ok = printThermalLabels(labels, "LHU MINI MART");
                  if (ok) toast.success(`Đã gửi ${labels.length} tem nhiệt 4 ô tới máy in.`);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#111827] transition hover:border-[#0A4396] hover:bg-[#EBF3FF] hover:text-[#0A4396]"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                In tem đợt
              </button>
            </div>

            {/* Underlined #0A4396 Filter Tabs */}
            <div className="mt-3 flex items-center gap-5 overflow-x-auto" role="tablist">
              {(
                [
                  { id: "ALL", label: "Tất cả" },
                  { id: "PENDING", label: "Chờ nhận" },
                  { id: "ACCEPTED", label: "Đang làm" },
                  { id: "READY", label: "Đã xong" },
                ] as const
              ).map((tab) => {
                const active = filterTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilterTab(tab.id)}
                    className={`relative shrink-0 pb-2.5 text-[13px] transition ${
                      active
                        ? "font-semibold text-[#0A4396]"
                        : "font-medium text-[#64748B] hover:text-[#111827]"
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span
                        className="absolute inset-x-0 bottom-0 h-[2px] rounded-t-full bg-[#0A4396]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* High-contrast Orders Table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                  <th className="px-5 py-3">Mã đơn</th>
                  <th className="px-3 py-3">Trạm / Mã nhận</th>
                  <th className="px-3 py-3">Nguồn hàng</th>
                  <th className="px-3 py-3 text-right">Tổng tiền</th>
                  <th className="px-3 py-3">Trạng thái</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {pagedOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-xs text-[#64748B]">
                      Không tìm thấy đơn hàng nào khớp bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  pagedOrders.map((order) => {
                    const waitMins = minutesSince(order.created_at);
                    const isOverdue = isHybridAlertTriggered(order);
                    const isPending = order.prep_status === "PENDING";
                    const isAccepted = order.prep_status === "ACCEPTED";
                    const isReady = order.prep_status === "READY";

                    return (
                      <tr
                        key={order.id}
                        className="transition hover:bg-[#F8FAFC]"
                      >
                        <td className="px-5 py-3.5 font-mono font-semibold text-[#111827] tabular-nums">
                          #{order.short_code}
                        </td>
                        <td className="px-3 py-3.5 font-mono text-xs font-medium text-[#334155] tabular-nums">
                          {formatStationPickupCell(order)}
                        </td>
                        <td className="px-3 py-3.5 font-medium text-[#111827]">
                          {order.vendor_short_name}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono font-semibold text-[#111827] tabular-nums">
                          {formatVnd(order.subtotal)}
                        </td>
                        <td className="px-3 py-3.5">
                          {isOverdue ? (
                            <span className="inline-flex items-center rounded-full bg-[#FEF2F2] px-2.5 py-0.5 text-xs font-semibold text-[#DC2626]">
                              Quá {waitMins}p
                            </span>
                          ) : isPending ? (
                            <span className="inline-flex items-center rounded-full bg-[#EBF3FF] px-2.5 py-0.5 text-xs font-semibold text-[#0A4396]">
                              Chờ nhận
                            </span>
                          ) : isAccepted ? (
                            <span className="inline-flex items-center rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-semibold text-[#B45309]">
                              Đang làm
                            </span>
                          ) : isReady ? (
                            <span className="inline-flex items-center rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-xs font-semibold text-[#16A34A]">
                              Đã xong
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-xs font-semibold text-[#64748B]">
                              {order.prep_status}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {isOverdue ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={takingOverId === order.id}
                                onClick={() => void handleTakeoverOrder(order)}
                                className="inline-flex h-8 items-center justify-center rounded-lg bg-[#0A4396] px-3 text-xs font-semibold text-white transition hover:bg-[#08357A] disabled:opacity-60"
                              >
                                {takingOverId === order.id ? "Đang xử lý..." : "Tiếp quản"}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setInspectedOrderId(order.id)}
                              className="text-xs font-semibold text-[#0A4396] transition hover:text-[#08357A] hover:underline"
                            >
                              Chi tiết
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] px-5 py-3 text-xs text-[#64748B]">
            <span>
              Hiển thị {startIdx}–{endIdx} trên {filteredOrders.length} đơn · Trang {safePage}/
              {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Trang trước"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#111827] transition hover:border-[#0A4396] hover:text-[#0A4396] disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Trang sau"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#111827] transition hover:border-[#0A4396] hover:text-[#0A4396] disabled:opacity-40"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT (4/12): 2 Stacked White Cards */}
        <aside className="space-y-5 lg:col-span-4">
          {/* Card 1: Shipper đang gom */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="text-[15px] font-bold text-[#111827]">Shipper đang gom</h2>
            <div className="mt-4 space-y-4">
              {shippers.map((sh) => {
                const used = sh.current_used_units ?? 0;
                const cap = Math.max(1, sh.basket_capacity_units);
                const pct = Math.min(100, Math.round((used / cap) * 100));
                const shortName = sh.display_name.split("—")[0]?.trim() || sh.display_name;
                const campusTag = formatPrimaryCampusShort(sh.campus_ids, campuses);

                return (
                  <div key={sh.id}>
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-[#111827]">{shortName}</span>
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-[#64748B] tabular-nums">
                        {used}/{cap} đv · {campusTag} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          pct >= 85 ? "bg-[#D97706]" : "bg-[#0A4396]"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Card 2: Đối soát đợt này (95/5) */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="text-[15px] font-bold text-[#111827]">Đối soát đợt này (95/5)</h2>
            <dl className="mt-4 space-y-2.5 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#64748B]">Tổng doanh thu</dt>
                <dd className="font-mono font-bold text-[#111827] tabular-nums">
                  {formatVnd(settlementSummary.gross)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#64748B]">95% Trả đối tác</dt>
                <dd className="font-mono font-semibold text-[#111827] tabular-nums">
                  {formatVnd(settlementSummary.netPartner)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#64748B]">5% Phí sàn</dt>
                <dd className="font-mono font-semibold text-[#16A34A] tabular-nums">
                  {formatVnd(settlementSummary.commission)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5">
                <dt className="text-[#64748B]">Đơn hoàn thành</dt>
                <dd className="font-mono font-semibold text-[#111827] tabular-nums">
                  {settlementSummary.completedOrderCount} đơn · {settlementSummary.activePartnerCount} quán
                </dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={handleExportCsv}
              className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#0A4396] px-4 text-xs font-semibold text-white transition hover:bg-[#08357A]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Xuất CSV
            </button>
          </section>
        </aside>
      </div>

      {/* Order Inspector Drawer */}
      <OrderInspectorDrawer
        order={inspectedOrder}
        onClose={() => setInspectedOrderId(null)}
        onHybridConfirm={(id) => {
          const target = orders.find((o) => o.id === id);
          if (target) {
            void handleTakeoverOrder(target);
          }
        }}
      />
    </div>
  );
}

function slugifyPresetId(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42);
  return `${base || "nhom"}-${String(Date.now()).slice(-4)}`;
}

/**
 * BẢN ĐỒ ĐIỀU PHỐI LHU (MapLibre V3)
 * Chỉ hiển thị trong sidebar khi Feature Flag `enable_admin_map_home === true`.
 */
export function AdminMapPage() {
  const { api, session } = useAuth();
  const isLive = Boolean(session && !session.isSandboxMode);
  const useSandboxData = Boolean(IS_SANDBOX_ALLOWED && session?.isSandboxMode);
  const { campuses, setCampuses } = useAdminOps();

  const [stations, setStations] = useState<PickupStation[]>(() =>
    useSandboxData ? SANDBOX_STATIONS : []
  );
  const [vendors, setVendors] = useState<SandboxVendorWithMetrics[]>(() =>
    useSandboxData ? SANDBOX_VENDORS : []
  );
  const [shippers, setShippers] = useState<ShipperMapInput[]>(() =>
    useSandboxData ? SANDBOX_SHIPPERS : []
  );
  const [presets, setPresets] = useState<CampusPreset[]>(() =>
    useSandboxData ? SANDBOX_CAMPUS_PRESETS : []
  );
  const [mapBounds, setMapBounds] = useState<MapBoundsConfig | null>(null);
  const [orders] = useState<SandboxVendorOrderCard[]>(() =>
    useSandboxData ? SANDBOX_VENDOR_ORDERS : []
  );

  const [selectedCampusIds, setSelectedCampusIds] = useState<string[]>([]);
  const [bulkStatusTarget, setBulkStatusTarget] = useState<CampusStatus>("ACTIVE");
  const [bulkApplying, setBulkApplying] = useState(false);

  const [showPresetForm, setShowPresetForm] = useState(false);
  const [newPresetName, setNewPresetName] = useState("");
  const [savingPreset, setSavingPreset] = useState(false);

  const loadMapData = useCallback(async () => {
    if (!isLive) return;
    try {
      const [campusesRes, stationsRes, vendorsRes, shippersRes, presetsRes, boundsRes] =
        await Promise.all([
          api.listCampuses(),
          api.listStations(),
          api.listVendors(),
          api.listShippers(),
          api.listCampusPresets().catch(() => [] as CampusPreset[]),
          api.getMapBounds().catch(() => null),
        ]);
      if (campusesRes.length > 0) setCampuses(campusesRes);
      setStations(stationsRes);
      setVendors(
        vendorsRes.map((v) => ({
          ...v,
          completed_orders_today: 0,
          total_orders_today: 0,
          pending_over_5m_count: 0,
          contact_phone_masked: "Liên hệ quán",
        }))
      );
      if (shippersRes.length > 0) {
        setShippers(
          shippersRes.map((s, idx) => ({
            ...s,
            display_name: `Shipper ${String(idx + 1).padStart(2, "0")}`,
            current_used_units: 0,
          }))
        );
      }
      setPresets(presetsRes);
      if (boundsRes) setMapBounds(boundsRes);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể tải dữ liệu bản đồ LHU.");
    }
  }, [api, isLive, setCampuses]);

  useEffect(() => {
    void loadMapData();
  }, [loadMapData]);

  const visibleVendors = useMemo(
    () => filterVendorsByCampuses(vendors, selectedCampusIds),
    [vendors, selectedCampusIds]
  );
  const visibleStations = useMemo(
    () => filterStationsByCampuses(stations, selectedCampusIds),
    [stations, selectedCampusIds]
  );
  const visibleShippers = useMemo(
    () => filterShippersByCampuses(shippers, selectedCampusIds),
    [shippers, selectedCampusIds]
  );

  const campusOrderCounts = useMemo(() => {
    const orderCodes = orders
      .map((o) => o.paper_labels[0]?.campus_short_code)
      .filter((code): code is NonNullable<typeof code> => Boolean(code));
    return computeCampusActiveOrderCounts(campuses, vendors, orderCodes);
  }, [campuses, vendors, orders]);

  async function handleApplyBulkCampusStatus() {
    if (selectedCampusIds.length === 0) return;
    if (!isLive && !useSandboxData) {
      toast.error("Cần đăng nhập Quản trị (LIVE) để cập nhật trạng thái cơ sở.");
      return;
    }
    setBulkApplying(true);
    try {
      if (isLive) {
        const updated = await api.bulkUpdateCampusStatus({
          campus_ids: selectedCampusIds,
          status: bulkStatusTarget,
        });
        const updatedById = new Map(updated.map((c) => [c.id, c]));
        setCampuses((prev) => prev.map((c) => updatedById.get(c.id) ?? c));
      } else {
        const selectedSet = new Set(selectedCampusIds);
        setCampuses((prev) =>
          prev.map((c) => (selectedSet.has(c.id) ? { ...c, status: bulkStatusTarget } : c))
        );
      }
      toast.success(
        `Đã chuyển ${selectedCampusIds.length} cơ sở sang trạng thái ${CAMPUS_STATUS_META[bulkStatusTarget].label}.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể cập nhật hàng loạt cơ sở.");
    } finally {
      setBulkApplying(false);
    }
  }

  async function handleSaveNewPreset(e: FormEvent) {
    e.preventDefault();
    const trimmed = newPresetName.trim();
    if (!trimmed || selectedCampusIds.length === 0) {
      toast.error("Nhập tên nhóm và chọn ít nhất 1 cơ sở.");
      return;
    }
    const nextPreset: CampusPreset = {
      id: slugifyPresetId(trimmed),
      name: trimmed,
      campus_ids: [...selectedCampusIds],
      description: formatShipperCampusSummary(selectedCampusIds, campuses),
    };
    const nextList = [...presets, nextPreset];
    setSavingPreset(true);
    try {
      if (isLive) {
        const saved = await api.updateCampusPresets(nextList);
        setPresets(saved);
      } else {
        setPresets(nextList);
      }
      setNewPresetName("");
      setShowPresetForm(false);
      toast.success(`Đã lưu nhóm "${trimmed}".`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể lưu nhóm cơ sở.");
    } finally {
      setSavingPreset(false);
    }
  }

  async function handleDeletePreset(presetId: string) {
    const nextList = presets.filter((p) => p.id !== presetId);
    try {
      if (isLive) {
        const saved = await api.updateCampusPresets(nextList);
        setPresets(saved);
      } else {
        setPresets(nextList);
      }
      toast.success("Đã xóa nhóm cơ sở.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể xóa nhóm cơ sở.");
    }
  }

  async function handleToggleCampusStatus(campus: Campus) {
    if (!isLive && !useSandboxData) {
      toast.error("Cần đăng nhập Quản trị (LIVE) để cập nhật trạng thái cơ sở.");
      return;
    }
    const nextStatus: CampusStatus = campus.status === "ACTIVE" ? "LOCKED" : "ACTIVE";
    try {
      if (isLive) {
        const updated = await api.updateCampusStatus(campus.id, nextStatus);
        setCampuses((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      } else {
        setCampuses((prev) =>
          prev.map((c) => (c.id === campus.id ? { ...c, status: nextStatus } : c))
        );
      }
      toast.success(`Đã chuyển CS ${campus.short_code} sang ${CAMPUS_STATUS_META[nextStatus].label}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể đổi trạng thái cơ sở.");
    }
  }

  async function handleUpdateVendorStatus(vendorId: string, nextStatus: VendorStatus) {
    try {
      if (isLive) await api.updateVendorStatus(vendorId, nextStatus);
      setVendors((prev) =>
        prev.map((v) => (v.id === vendorId ? { ...v, vendor_status: nextStatus } : v))
      );
      toast.success(`Đã cập nhật trạng thái quán sang ${nextStatus}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể đổi trạng thái quán.");
    }
  }

  function handlePinSaved(update: PinSaveEvent) {
    if (update.kind === "CAMPUS") {
      setCampuses((prev) =>
        prev.map((c) =>
          c.id === update.id
            ? { ...c, map_x: update.map_x, map_y: update.map_y, is_pinned: update.is_pinned }
            : c
        )
      );
    } else if (update.kind === "STATION") {
      setStations((prev) =>
        prev.map((s) =>
          s.id === update.id
            ? { ...s, map_x: update.map_x, map_y: update.map_y, is_pinned: update.is_pinned }
            : s
        )
      );
    } else {
      setVendors((prev) =>
        prev.map((v) =>
          v.id === update.id
            ? { ...v, map_x: update.map_x, map_y: update.map_y, is_pinned: update.is_pinned }
            : v
        )
      );
    }
  }

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      {/* Cột chọn 9 Cơ sở LHU */}
      <aside className="space-y-4 lg:col-span-4 xl:col-span-3">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-sm font-bold text-[#111827]">Chọn cơ sở điều phối</h1>
              <p className="text-xs text-[#64748B]">Đồng bộ trực tiếp với bản đồ LHU</p>
            </div>
            {selectedCampusIds.length > 0 && (
              <span className="rounded-full bg-[#0A4396] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                {selectedCampusIds.length}/9
              </span>
            )}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCampusIds(campuses.map((c) => c.id))}
              className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-[11px] font-semibold text-[#111827] hover:border-[#0A4396] hover:text-[#0A4396]"
            >
              <Layers className="h-3 w-3" />
              Tất cả
            </button>
            <button
              type="button"
              onClick={() =>
                setSelectedCampusIds(campuses.filter((c) => c.status === "ACTIVE").map((c) => c.id))
              }
              className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#BBF7D0] bg-[#DCFCE7] px-2 text-[11px] font-semibold text-[#16A34A]"
            >
              <CheckCheck className="h-3 w-3" />
              Đang mở
            </button>
            <button
              type="button"
              onClick={() => setSelectedCampusIds([])}
              disabled={selectedCampusIds.length === 0}
              className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 text-[11px] font-semibold text-[#64748B] disabled:opacity-40"
            >
              <X className="h-3 w-3" />
              Bỏ chọn
            </button>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {campuses.map((campus) => {
              const isSelected = selectedCampusIds.includes(campus.id);
              const meta = CAMPUS_STATUS_META[campus.status];
              const orderCount = campusOrderCounts[campus.id] ?? 0;
              return (
                <button
                  key={campus.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() =>
                    setSelectedCampusIds((prev) => toggleCampusSelection(prev, campus.id))
                  }
                  className={`relative flex flex-col items-center justify-center rounded-xl border px-1.5 py-2.5 text-center transition ${
                    isSelected
                      ? "border-[#0A4396] bg-[#EBF3FF]"
                      : "border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#94A3B8]"
                  }`}
                >
                  {isSelected && (
                    <span className="absolute top-1.5 right-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#0A4396] text-white">
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    </span>
                  )}
                  <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                  <span className="mt-1 text-xs font-bold text-[#111827]">
                    {formatCampusCardCode(campus.short_code)}
                  </span>
                  <span className="mt-0.5 font-mono text-[10px] text-[#64748B]">
                    {campus.status === "ACTIVE" || orderCount > 0
                      ? `${orderCount} đơn`
                      : meta.idleText}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Presets */}
          <div className="mt-3 border-t border-[#E2E8F0] pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {presets.map((preset) => {
                const active = isCampusPresetActive(preset, selectedCampusIds);
                return (
                  <div
                    key={preset.id}
                    className={`inline-flex items-center rounded-full border text-[11px] font-semibold ${
                      active
                        ? "border-[#0A4396] bg-[#0A4396] text-white"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#111827]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedCampusIds(
                          active
                            ? []
                            : preset.campus_ids.filter((id) => campuses.some((c) => c.id === id))
                        )
                      }
                      className="px-2.5 py-1"
                    >
                      {preset.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`Xóa nhóm ${preset.name}`}
                      onClick={() => void handleDeletePreset(preset.id)}
                      className="pr-2 pl-0.5 opacity-70 hover:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setShowPresetForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#64748B] hover:border-[#0A4396] hover:text-[#0A4396]"
              >
                <Plus className="h-3 w-3" />
                Lưu nhóm
              </button>
            </div>

            {showPresetForm && (
              <form
                onSubmit={(e) => void handleSaveNewPreset(e)}
                className="mt-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5"
              >
                <label className="flex items-center gap-1 text-[11px] font-semibold text-[#111827]">
                  <BookmarkPlus className="h-3.5 w-3.5 text-[#0A4396]" />
                  Lưu {selectedCampusIds.length} cơ sở đang chọn
                </label>
                <div className="mt-1.5 flex gap-1.5">
                  <input
                    type="text"
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    placeholder="VD: Ca trưa Bửu Long..."
                    className="h-8 min-w-0 flex-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#111827] focus:border-[#0A4396] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingPreset || selectedCampusIds.length === 0}
                    className="h-8 shrink-0 rounded-lg bg-[#0A4396] px-2.5 text-[11px] font-semibold text-white hover:bg-[#08357A] disabled:opacity-50"
                  >
                    Lưu
                  </button>
                </div>
              </form>
            )}
          </div>

          {selectedCampusIds.length >= 1 && (
            <div className="mt-3 border-t border-[#E2E8F0] pt-3">
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F5F7FA] p-1">
                <button
                  type="button"
                  onClick={() => setBulkStatusTarget("ACTIVE")}
                  className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg text-xs font-semibold ${
                    bulkStatusTarget === "ACTIVE"
                      ? "bg-white text-[#16A34A] shadow-xs"
                      : "text-[#64748B]"
                  }`}
                >
                  <Unlock className="h-3.5 w-3.5" />
                  Mở ({selectedCampusIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => setBulkStatusTarget("LOCKED")}
                  className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg text-xs font-semibold ${
                    bulkStatusTarget === "LOCKED"
                      ? "bg-white text-[#111827] shadow-xs"
                      : "text-[#64748B]"
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  Khóa ({selectedCampusIds.length})
                </button>
              </div>
              <button
                type="button"
                disabled={bulkApplying}
                onClick={() => void handleApplyBulkCampusStatus()}
                className="mt-2 h-9 w-full rounded-lg bg-[#0A4396] text-xs font-semibold text-white hover:bg-[#08357A] disabled:opacity-50"
              >
                {bulkApplying ? "Đang cập nhật..." : "Áp dụng hàng loạt"}
              </button>
            </div>
          )}
        </section>
      </aside>

      {/* Bản đồ MapLibre V3 */}
      <div className="lg:col-span-8 xl:col-span-9">
        <LhuCampusMap
          campuses={campuses}
          vendors={visibleVendors}
          stations={visibleStations}
          shippers={visibleShippers}
          selectedCampusIds={selectedCampusIds}
          mapBounds={mapBounds}
          onToggleCampusStatus={(c) => void handleToggleCampusStatus(c)}
          onUpdateVendorStatus={(vid, st) => void handleUpdateVendorStatus(vid, st)}
          onPinSaved={handlePinSaved}
          onMapBoundsSaved={(next) => setMapBounds(next)}
        />
      </div>
    </div>
  );
}
