import { useCallback, useEffect, useMemo, useState } from "react";
import type { PaperLabel, Vendor, VendorStatus } from "@lhu-mini-mart/shared-types";
import {
  Bell,
  BellOff,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  LogOut,
  PackageCheck,
  PauseCircle,
  PlayCircle,
  Search,
  Store,
  UtensilsCrossed,
  Volume2,
  Wallet,
  X,
} from "lucide-react";
import { toast as sonnerToast } from "sonner";
import { CompactThermalStrip, PaperLabelCard } from "../../components/PaperLabelCard";
import { useAuth } from "../../lib/auth-context";
import { formatTimeShort, formatVnd, minutesSince } from "../../lib/format";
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

type VendorTab = "KITCHEN" | "MENU" | "REVENUE";
type OrderFilter = "ALL" | "PENDING" | "ACCEPTED" | "READY";

interface VendorMenuItemView {
  readonly id: string;
  readonly name: string;
  readonly base_price: number;
  readonly is_active: boolean;
  readonly description?: string | null;
}

interface VendorOrderView extends SandboxVendorOrderCard {
  readonly slot_label?: string | null;
  readonly collect_start_at?: string | null;
}

function StockSwitch({
  available,
  onToggle,
  ariaLabel,
}: {
  readonly available: boolean;
  readonly onToggle: () => void;
  readonly ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={available}
      aria-label={ariaLabel}
      onClick={onToggle}
      className="group inline-flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 text-xs font-bold focus:outline-none"
    >
      <span
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
          available ? "bg-[#1F7A72]" : "bg-[#D6CCBC]"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
            available ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </span>
      <span className={`w-7 text-left text-xs font-bold ${available ? "text-[#175F58]" : "text-[#8492A6]"}`}>
        {available ? "Còn" : "Hết"}
      </span>
    </button>
  );
}

export function VendorPortalPage() {
  const { api, session, enterSandboxRole, logout } = useAuth();
  const isLive = Boolean(session && !session.isSandboxMode);

  const [vendorInfo, setVendorInfo] = useState<Vendor | null>(null);
  const [vendorStatus, setVendorStatus] = useState<VendorStatus>("OPEN");
  const [orders, setOrders] = useState<VendorOrderView[]>(() =>
    isLive ? [] : SANDBOX_VENDOR_ORDERS
  );
  const [menuItems, setMenuItems] = useState<VendorMenuItemView[]>(() =>
    isLive ? [] : SANDBOX_VENDOR_MENU_PRODUCTS
  );
  const [loadingLive, setLoadingLive] = useState<boolean>(isLive);
  const [accountLockedMessage, setAccountLockedMessage] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<VendorTab>("KITCHEN");
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("ALL");
  const [mobilePrepExpanded, setMobilePrepExpanded] = useState(false);
  const [menuSearch, setMenuSearch] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showSoundPopover, setShowSoundPopover] = useState(false);
  const [showMobileAccountSheet, setShowMobileAccountSheet] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [previewLabels, setPreviewLabels] = useState<readonly PaperLabel[] | null>(null);
  const [shortageTarget, setShortageTarget] = useState<{
    orderId: string;
    itemId: string;
    productName: string;
    maxQty: number;
  } | null>(null);

  const vendorId = vendorInfo?.id ?? session?.vendorId ?? "22222222-2222-4222-8222-222222222201";
  const displayVendorName =
    vendorInfo?.name ?? session?.vendorName ?? session?.user.full_name ?? "Cơm Tấm Cô A";
  const shortVendorName = vendorInfo?.short_name ?? "Cơm Tấm Cô A";

  const soldOutProductIds = useMemo(
    () => new Set(menuItems.filter((m) => !m.is_active).map((m) => m.id)),
    [menuItems]
  );

  const loadLiveVendorData = useCallback(async () => {
    if (!isLive) return;
    setLoadingLive(true);
    try {
      const me = await api.getMyVendor();
      setVendorInfo(me);
      setVendorStatus(me.vendor_status);
      setAccountLockedMessage(null);

      const [feed, prods] = await Promise.all([
        api.listMyVendorOrders(me.id),
        api.listVendorProducts(me.id, true),
      ]);
      setOrders(feed);
      setMenuItems(
        prods.map((p) => ({
          id: p.id,
          name: p.name,
          base_price: p.base_price,
          is_active: p.is_active,
          description: p.description,
        }))
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể tải dữ liệu quán";
      if (message.toLowerCase().includes("khóa") || message.toLowerCase().includes("vô hiệu")) {
        setAccountLockedMessage(message);
      } else {
        sonnerToast.error(message);
      }
    } finally {
      setLoadingLive(false);
    }
  }, [api, isLive]);

  useEffect(() => {
    void loadLiveVendorData();
  }, [loadLiveVendorData]);

  const { connected: sseConnected } = useOpsEventStream({
    enabled: isLive && !accountLockedMessage,
    streamUrl: api.core.getOpsStreamUrl(),
    accessToken: session?.accessToken ?? null,
    onEvent: (evt) => {
      if (evt.event === "ORDER_CREATED" || evt.event === "PAYMENT_VERIFIED") {
        if (soundEnabled) playNewOrderChime();
        const code = typeof evt.data.short_code === "string" ? evt.data.short_code : "";
        sonnerToast.success(
          code ? `Có đơn mới #${code}! Bấm Nhận đơn ngay.` : "Có đơn hàng mới vừa tới!"
        );
        void loadLiveVendorData();
      }
    },
  });

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.prep_status === "PENDING"),
    [orders]
  );
  const acceptedOrders = useMemo(
    () => orders.filter((o) => o.prep_status === "ACCEPTED"),
    [orders]
  );
  const completedOrders = useMemo(
    () => orders.filter((o) => o.prep_status === "READY"),
    [orders]
  );
  const todoOrdersCount = pendingOrders.length + acceptedOrders.length;

  const visibleOrders = useMemo(() => {
    const rank = (status: string) => {
      if (status === "PENDING") return 0;
      if (status === "ACCEPTED") return 1;
      if (status === "READY") return 2;
      return 3;
    };
    const filtered =
      orderFilter === "ALL"
        ? orders
        : orders.filter((o) => o.prep_status === orderFilter);
    return [...filtered].sort((a, b) => {
      const diff = rank(a.prep_status) - rank(b.prep_status);
      if (diff !== 0) return diff;
      return Date.parse(a.created_at) - Date.parse(b.created_at);
    });
  }, [orderFilter, orders]);

  const dishBatch = useMemo(() => aggregatePendingDishes(orders), [orders]);
  const totalPendingPortions = useMemo(
    () => dishBatch.reduce((sum, item) => sum + item.total_qty, 0),
    [dishBatch]
  );

  const batchProductIds = useMemo(
    () => new Set(dishBatch.map((d) => d.product_id)),
    [dishBatch]
  );
  const extraMenuProducts = useMemo(
    () => menuItems.filter((p) => !batchProductIds.has(p.id)),
    [batchProductIds, menuItems]
  );

  const filteredMenuItems = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    if (!q) return menuItems;
    return menuItems.filter((item) => item.name.toLowerCase().includes(q));
  }, [menuItems, menuSearch]);

  const earnings = useMemo(() => summarizeVendorEarnings(orders), [orders]);

  async function handleToggleVendorOpen() {
    const nextStatus: VendorStatus = vendorStatus === "OPEN" ? "PAUSED" : "OPEN";
    try {
      if (isLive) {
        const updated = await api.updateVendorStatus(vendorId, nextStatus);
        setVendorStatus(updated.vendor_status);
      } else {
        setVendorStatus(nextStatus);
      }
      sonnerToast.success(
        nextStatus === "OPEN"
          ? "Quán đã mở lại trạng thái nhận đơn."
          : "Quán đã chuyển sang Tạm nghỉ nhận đơn."
      );
    } catch (err) {
      sonnerToast.error(err instanceof Error ? err.message : "Không thể đổi trạng thái quán");
    }
  }

  async function handleConfirmOrder(order: VendorOrderView) {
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
                confirm_mode: "SELF_MANAGED",
                confirmed_at: new Date().toISOString(),
              }
            : o
        )
      );
      sonnerToast.success(`Đã nhận đơn #${order.short_code}. Bắt đầu chuẩn bị nhé!`);
    } catch (err) {
      sonnerToast.error(err instanceof Error ? err.message : "Không thể xác nhận đơn");
    }
  }

  async function handleMarkReady(order: VendorOrderView) {
    try {
      if (isLive) {
        await api.markVendorOrderReady(order.id);
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, prep_status: "READY" } : o))
      );
      sonnerToast.success(`Đơn #${order.short_code} đã đóng túi xong — Shipper đang tới gom!`);
    } catch (err) {
      sonnerToast.error(err instanceof Error ? err.message : "Không thể cập nhật trạng thái đơn");
    }
  }

  async function setProductAvailability(productId: string, productName: string, nextAvailable: boolean) {
    try {
      if (isLive) {
        await api.toggleProductActive(productId, nextAvailable);
      }
      setMenuItems((prev) => {
        const exists = prev.some((m) => m.id === productId);
        if (exists) {
          return prev.map((m) => (m.id === productId ? { ...m, is_active: nextAvailable } : m));
        }
        return [
          ...prev,
          { id: productId, name: productName, base_price: 0, is_active: nextAvailable },
        ];
      });

      if (!nextAvailable) {
        sonnerToast(`Đã khóa bán "${productName}" trên web khách.`, {
          duration: 4500,
          action: {
            label: "Hoàn tác",
            onClick: () => {
              void setProductAvailability(productId, productName, true);
            },
          },
        });
      } else {
        sonnerToast.success(`Đã mở bán lại "${productName}".`);
      }
    } catch (err) {
      sonnerToast.error(err instanceof Error ? err.message : "Không thể cập nhật trạng thái món");
    }
  }

  async function handleConfirmShortage(missingQty: number) {
    if (!shortageTarget) return;
    try {
      if (isLive) {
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
      sonnerToast.info(
        `Đã báo thiếu ${missingQty} phần "${shortageTarget.productName}" về LHU để hỗ trợ hoàn tiền khách.`
      );
      setShortageTarget(null);
    } catch (err) {
      sonnerToast.error(err instanceof Error ? err.message : "Không thể gửi báo thiếu món");
    }
  }

  const isVendorOpen = vendorStatus === "OPEN" && !accountLockedMessage;

  return (
    <div className="min-h-dvh bg-[#F5F1E9] pb-24 text-[#16213E] lg:pb-8">
      {/* TOP BAR — Desktop 1 tầng chuẩn POS/KDS & Mobile gọn 2 dải */}
      <header className="sticky top-0 z-30 border-b border-[#E6DFD3] bg-white/95 backdrop-blur-md">
        {/* Desktop Header */}
        <div className="mx-auto hidden h-16 max-w-7xl items-center justify-between gap-4 px-5 lg:flex">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#16213E] text-white">
                <Store className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="hidden text-sm font-extrabold tracking-tight text-[#16213E] xl:inline">
                LHU Mini Mart
              </span>
            </div>
            <span className="hidden h-6 w-px bg-[#E6DFD3] xl:inline-block" aria-hidden="true" />
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-[#16213E]">
                {displayVendorName}
              </div>
              <button
                type="button"
                disabled={Boolean(accountLockedMessage)}
                onClick={() => void handleToggleVendorOpen()}
                className={`inline-flex items-center gap-1.5 text-[11px] font-bold transition hover:opacity-80 disabled:cursor-not-allowed ${
                  accountLockedMessage
                    ? "text-red-700"
                    : isVendorOpen
                      ? "text-[#1F7A72]"
                      : "text-[#52607A]"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    accountLockedMessage
                      ? "bg-red-600"
                      : isVendorOpen
                        ? "bg-[#1F7A72]"
                        : "bg-[#8492A6]"
                  }`}
                />
                {accountLockedMessage
                  ? "Admin đã tạm khóa tài khoản"
                  : isVendorOpen
                    ? "Đang nhận đơn"
                    : "Đang tạm nghỉ (bấm để mở)"}
              </button>
            </div>
          </div>

          {/* Center Live Batch Pill */}
          <div className="flex items-center gap-2 rounded-full border border-[#E6DFD3] bg-[#FAF8F4] px-3.5 py-1.5 text-xs font-semibold text-[#52607A]">
            <Clock className="h-3.5 w-3.5 text-[#D85A2A]" aria-hidden="true" />
            <span className="text-[#16213E]">Đợt Trưa 12:00</span>
            <span className="text-[#D6CCBC]">•</span>
            <span>Gom hàng 11:30</span>
            <span className="text-[#D6CCBC]">•</span>
            <span className="inline-flex items-center gap-1.5 font-bold text-[#1F7A72]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  sseConnected || !isLive ? "bg-[#1F7A72]" : "bg-[#D98A1F]"
                }`}
              />
              {isLive ? (sseConnected ? "Trực tuyến" : "Đang đồng bộ") : "Trực tuyến"}
            </span>
          </div>

          {/* Right Navigation & Actions */}
          <div className="flex shrink-0 items-center gap-2">
            <nav
              aria-label="Điều hướng Quán đối tác"
              className="flex items-center gap-1 rounded-full border border-[#E6DFD3] bg-[#FAF8F4] p-1"
            >
              {(
                [
                  { id: "KITCHEN", label: `Đơn bếp (${todoOrdersCount})` },
                  { id: "MENU", label: "Thực đơn" },
                  { id: "REVENUE", label: "Doanh thu" },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`h-8 rounded-full px-3.5 text-xs font-extrabold transition ${
                      active
                        ? "bg-[#D85A2A] text-white shadow-2xs"
                        : "text-[#52607A] hover:text-[#16213E]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {/* Sound Popover Trigger */}
            <div className="relative">
              <button
                type="button"
                aria-label="Cài đặt âm báo đơn mới"
                onClick={() => setShowSoundPopover((v) => !v)}
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#E6DFD3] bg-white text-[#16213E] transition hover:border-[#16213E]"
              >
                {soundEnabled ? (
                  <Bell className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <BellOff className="h-4 w-4 text-[#8492A6]" aria-hidden="true" />
                )}
                {soundEnabled && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#D85A2A]" />
                )}
              </button>

              {showSoundPopover && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-[#E6DFD3] bg-white p-3 shadow-lg">
                  <div className="flex items-center justify-between gap-2 pb-2.5 text-xs font-extrabold text-[#16213E]">
                    <span>Âm báo đơn mới</span>
                    <button
                      type="button"
                      onClick={() => setSoundEnabled((v) => !v)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        soundEnabled
                          ? "bg-[#EAF6F4] text-[#175F58]"
                          : "bg-[#F5F1E9] text-[#52607A]"
                      }`}
                    >
                      {soundEnabled ? "Đang BẬT" : "Đang TẮT"}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playNewOrderChime();
                      sonnerToast.info("Đã phát thử âm chuông đơn mới");
                      setShowSoundPopover(false);
                    }}
                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#E6DFD3] bg-[#FAF8F4] text-xs font-bold text-[#16213E] transition hover:border-[#16213E]"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[#D85A2A]" />
                    Nghe thử chuông
                  </button>
                  {session?.isSandboxMode && (
                    <div className="mt-2.5 border-t border-[#EFEAE0] pt-2.5">
                      <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-[#8492A6]">
                        Chuyển vai trò xem nhanh
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => enterSandboxRole("ADMIN")}
                          className="h-8 rounded-lg border border-[#E6DFD3] text-[11px] font-bold text-[#16213E] hover:bg-[#F5F1E9]"
                        >
                          Sang Admin
                        </button>
                        <button
                          type="button"
                          onClick={() => enterSandboxRole("SHIPPER")}
                          className="h-8 rounded-lg border border-[#E6DFD3] text-[11px] font-bold text-[#16213E] hover:bg-[#F5F1E9]"
                        >
                          Sang Shipper
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Single AI Camera Trigger */}
            <button
              type="button"
              onClick={() => setShowCameraModal(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E6DFD3] bg-white px-3 text-xs font-extrabold text-[#16213E] transition hover:border-[#D85A2A] hover:text-[#D85A2A]"
            >
              <Camera className="h-4 w-4 text-[#D85A2A]" aria-hidden="true" />
              <span>Chụp món AI</span>
            </button>

            <button
              type="button"
              onClick={logout}
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E6DFD3] bg-white text-[#52607A] transition hover:border-[#16213E] hover:text-[#16213E]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Mobile Header (2 dải siêu gọn theo mockup) */}
        <div className="lg:hidden">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
            <button
              type="button"
              onClick={() => setShowMobileAccountSheet(true)}
              className="flex min-w-0 items-center gap-2.5 text-left"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#16213E] text-white">
                <Store className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 leading-tight">
                <div className="truncate text-sm font-extrabold text-[#16213E]">
                  {shortVendorName}
                </div>
                <div
                  className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold ${
                    accountLockedMessage
                      ? "text-red-700"
                      : isVendorOpen
                        ? "text-[#1F7A72]"
                        : "text-[#52607A]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      accountLockedMessage
                        ? "bg-red-600"
                        : isVendorOpen
                          ? "bg-[#1F7A72]"
                          : "bg-[#8492A6]"
                    }`}
                  />
                  {accountLockedMessage
                    ? "Đã bị khóa TK"
                    : isVendorOpen
                      ? "Đang nhận đơn"
                      : "Đang tạm nghỉ"}
                </div>
              </div>
            </button>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                aria-label="Âm báo đơn mới"
                onClick={() => setShowMobileAccountSheet(true)}
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#E6DFD3] bg-white text-[#16213E]"
              >
                {soundEnabled ? (
                  <Bell className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <BellOff className="h-4 w-4 text-[#8492A6]" aria-hidden="true" />
                )}
                {soundEnabled && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#D85A2A]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowCameraModal(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E6DFD3] bg-white px-3 text-xs font-extrabold text-[#16213E]"
              >
                <Camera className="h-3.5 w-3.5 text-[#D85A2A]" aria-hidden="true" />
                <span>Chụp AI</span>
              </button>
            </div>
          </div>

          <div className="border-t border-[#EFEAE0] bg-[#FAF8F4] px-3.5 py-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E6DFD3] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#52607A]">
              <Clock className="h-3 w-3 text-[#D85A2A]" aria-hidden="true" />
              <span className="font-bold text-[#16213E]">Đợt Trưa 12:00</span>
              <span>•</span>
              <span>Gom 11:30</span>
              <span>•</span>
              <span className="font-bold text-[#1F7A72]">Trực tuyến</span>
            </div>
          </div>
        </div>
      </header>

      {/* Cảnh báo nếu Admin khóa tài khoản quán */}
      {accountLockedMessage && (
        <div className="mx-auto max-w-7xl px-3.5 pt-4 lg:px-5">
          <div
            role="alert"
            className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-bold text-red-900"
          >
            {accountLockedMessage}. Vui lòng liên hệ quản trị viên LHU Mini Mart để được mở lại.
          </div>
        </div>
      )}

      {/* MAIN CONTENT */}
      <main className="mx-auto max-w-7xl px-3.5 py-4 lg:px-5 lg:py-5">
        {activeTab === "KITCHEN" && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-5">
            {/* MOBILE COLLAPSIBLE PREP SUMMARY */}
            <section
              aria-label="Tổng phần cần nấu trên di động"
              className="rounded-2xl border border-[#E6DFD3] bg-white p-3.5 shadow-[0_1px_2px_rgba(22,33,62,0.03)] lg:hidden"
            >
              <button
                type="button"
                onClick={() => setMobilePrepExpanded((v) => !v)}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#8492A6]">
                    BẾP {shortVendorName.toUpperCase()}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <h2 className="text-sm font-extrabold text-[#16213E]">TỔNG PHẦN CẦN NẤU</h2>
                    <span className="rounded-full bg-[#F5F1E9] px-2 py-0.5 font-mono text-[11px] font-bold text-[#52607A]">
                      {totalPendingPortions} phần
                    </span>
                  </div>
                </div>
                {mobilePrepExpanded ? (
                  <ChevronUp className="h-4 w-4 text-[#52607A]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#52607A]" />
                )}
              </button>

              {!mobilePrepExpanded ? (
                dishBatch.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {dishBatch.map((dish) => (
                      <span
                        key={dish.product_id}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-bold text-[#16213E]"
                      >
                        <span className="flex h-5 min-w-5 items-center justify-center rounded-md bg-[#FFEAD9] px-1 font-mono text-[11px] font-extrabold text-[#B84217]">
                          {dish.total_qty}
                        </span>
                        <span className="max-w-[155px] truncate">{dish.product_name}</span>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[#52607A]">
                    Hiện đã nấu xong toàn bộ món của đợt này.
                  </p>
                )
              ) : (
                <div className="mt-3 space-y-2.5 border-t border-[#EFEAE0] pt-3">
                  {dishBatch.map((dish) => {
                    const available = !soldOutProductIds.has(dish.product_id);
                    return (
                      <div
                        key={dish.product_id}
                        className="flex items-center justify-between gap-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF3E6] font-mono text-base font-extrabold text-[#B84217]">
                            {dish.total_qty}
                          </span>
                          <div className="min-w-0">
                            <div
                              className={`truncate text-sm font-bold text-[#16213E] ${
                                !available ? "line-through opacity-50" : ""
                              }`}
                            >
                              {dish.product_name}
                            </div>
                            <div className="text-[11px] text-[#8492A6]">
                              ({dish.order_count} đơn)
                            </div>
                          </div>
                        </div>
                        <StockSwitch
                          available={available}
                          ariaLabel={`Bật tắt còn hàng cho ${dish.product_name}`}
                          onToggle={() =>
                            void setProductAvailability(dish.product_id, dish.product_name, !available)
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* DESKTOP LEFT STICKY COLUMN: TỔNG PHẦN CẦN NẤU */}
            <aside
              aria-label="Bảng tổng hợp phần cần nấu"
              className="hidden lg:sticky lg:top-20 lg:col-span-4 lg:block xl:col-span-3"
            >
              <div className="rounded-2xl border border-[#E6DFD3] bg-white p-5 shadow-[0_1px_3px_rgba(22,33,62,0.04)]">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#8492A6]">
                  BẾP {shortVendorName.toUpperCase()}
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold tracking-tight text-[#16213E]">
                    TỔNG PHẦN CẦN NẤU
                  </h2>
                  <span className="rounded-full border border-[#EFEAE0] bg-[#FAF8F4] px-2.5 py-0.5 font-mono text-xs font-bold text-[#52607A]">
                    {totalPendingPortions} phần
                  </span>
                </div>

                {dishBatch.length === 0 ? (
                  <p className="mt-4 rounded-xl bg-[#FAF8F4] px-3 py-3 text-xs font-medium text-[#52607A]">
                    Hiện chưa còn phần nào chờ nấu trong đợt này.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-3">
                    {dishBatch.map((dish) => {
                      const available = !soldOutProductIds.has(dish.product_id);
                      return (
                        <li
                          key={dish.product_id}
                          className="flex items-center justify-between gap-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF3E6] font-mono text-lg font-extrabold text-[#B84217] tabular-nums">
                              {dish.total_qty}
                            </span>
                            <div className="min-w-0">
                              <div
                                className={`truncate text-sm font-bold text-[#16213E] ${
                                  !available ? "line-through opacity-50" : ""
                                }`}
                              >
                                {dish.product_name}
                              </div>
                              <div className="text-xs text-[#8492A6]">({dish.order_count} đơn)</div>
                            </div>
                          </div>

                          <StockSwitch
                            available={available}
                            ariaLabel={`Trạng thái còn món ${dish.product_name}`}
                            onToggle={() =>
                              void setProductAvailability(
                                dish.product_id,
                                dish.product_name,
                                !available
                              )
                            }
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}

                {extraMenuProducts.length > 0 && (
                  <div className="mt-5 border-t border-[#EFEAE0] pt-4">
                    <div className="mb-2.5 flex items-center justify-between text-xs">
                      <span className="font-bold text-[#52607A]">Món khác đang bán</span>
                      <span className="font-mono text-[11px] text-[#8492A6]">
                        {extraMenuProducts.length} món
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {extraMenuProducts.map((prod) => {
                        const available = prod.is_active;
                        return (
                          <button
                            key={prod.id}
                            type="button"
                            onClick={() =>
                              void setProductAvailability(prod.id, prod.name, !available)
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                              available
                                ? "border-[#E6DFD3] bg-[#FAF8F4] text-[#16213E] hover:border-[#D85A2A]"
                                : "border-red-200 bg-red-50 text-red-700 line-through"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                available ? "bg-[#D98A1F]" : "bg-red-500"
                              }`}
                            />
                            {prod.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="mt-5 border-t border-[#EFEAE0] pt-4">
                  <div className="text-xs font-bold text-[#16213E]">Trạng thái bếp</div>
                  <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#52607A]">
                    <span className="h-2 w-2 rounded-full bg-[#D98A1F]" />
                    <span>
                      <strong className="font-mono text-[#16213E]">{todoOrdersCount}</strong> đơn
                      đang xử lý ·{" "}
                      <strong className="font-mono text-[#16213E]">{completedOrders.length}</strong>{" "}
                      đơn đã xong hôm nay
                    </span>
                  </div>
                </div>
              </div>
            </aside>

            {/* RIGHT MAIN AREA: FILTER PILLS & ORDER TICKET GRID */}
            <section aria-label="Danh sách đơn bếp" className="lg:col-span-8 xl:col-span-9">
              {/* Filter Pills */}
              <div className="no-scrollbar mb-4 flex items-center gap-2 overflow-x-auto pb-0.5">
                {(
                  [
                    { id: "ALL", label: `Tất cả (${orders.length})` },
                    { id: "PENDING", label: `Chờ nhận (${pendingOrders.length})` },
                    { id: "ACCEPTED", label: `Đang nấu (${acceptedOrders.length})` },
                    { id: "READY", label: `Đã xong (${completedOrders.length})` },
                  ] as const
                ).map((pill) => {
                  const active = orderFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setOrderFilter(pill.id)}
                      className={`h-9 shrink-0 rounded-full px-4 text-xs font-extrabold transition ${
                        active
                          ? "bg-[#D85A2A] text-white shadow-2xs"
                          : "border border-[#E6DFD3] bg-white text-[#52607A] hover:border-[#16213E] hover:text-[#16213E]"
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>

              {loadingLive ? (
                <div className="rounded-2xl border border-[#E6DFD3] bg-white p-10 text-center text-sm font-semibold text-[#52607A]">
                  Đang tải đơn bếp trực tuyến...
                </div>
              ) : visibleOrders.length === 0 ? (
                <div className="rounded-2xl border border-[#E6DFD3] bg-white p-10 text-center">
                  <PackageCheck className="mx-auto h-10 w-10 text-[#1F7A72]" aria-hidden="true" />
                  <div className="mt-2.5 text-base font-extrabold text-[#16213E]">
                    Không có đơn nào ở mục này
                  </div>
                  <p className="mt-1 text-xs text-[#52607A]">
                    Khi có sinh viên đặt món, đơn sẽ tự xuất hiện ngay kèm chuông báo.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {visibleOrders.map((order) => {
                    const waitMinutes = minutesSince(order.created_at);
                    const hybridWarning = isHybridAlertTriggered(order);
                    const isPending = order.prep_status === "PENDING";
                    const isAccepted = order.prep_status === "ACCEPTED";
                    const isReady = order.prep_status === "READY";

                    return (
                      <article
                        key={order.id}
                        className="flex flex-col overflow-hidden rounded-2xl border border-[#E6DFD3] bg-white shadow-[0_1px_3px_rgba(22,33,62,0.04)]"
                      >
                        {/* Vạch mảnh cảnh báo trên đỉnh thẻ khi quá 5p */}
                        {hybridWarning && <div className="h-1 w-full bg-[#E16666]" />}

                        <div className="flex flex-1 flex-col p-4">
                          {/* Ticket Header */}
                          <div className="flex items-center justify-between gap-2 pb-3">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <span className="font-mono text-lg font-extrabold tracking-tight text-[#16213E] tabular-nums">
                                #{order.short_code}
                              </span>

                              {isPending && (
                                <span
                                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                    hybridWarning
                                      ? "bg-[#FDECEC] text-[#B42318]"
                                      : "bg-[#FFF1EB] text-[#B84217]"
                                  }`}
                                >
                                  {hybridWarning
                                    ? `Chờ ${waitMinutes}p • LHU hỗ trợ gọi`
                                    : `Chờ nhận (${waitMinutes}p)`}
                                </span>
                              )}

                              {isAccepted && (
                                <span className="inline-flex items-center rounded-full bg-[#EAF6F4] px-2.5 py-0.5 text-[11px] font-bold text-[#175F58]">
                                  Đang chuẩn bị
                                </span>
                              )}

                              {isReady && (
                                <span className="inline-flex items-center rounded-full bg-[#ECFDF3] px-2.5 py-0.5 text-[11px] font-bold text-[#027A48]">
                                  Đã xong
                                </span>
                              )}
                            </div>

                            <span className="shrink-0 font-mono text-base font-extrabold text-[#16213E] tabular-nums">
                              {formatVnd(order.subtotal)}
                            </span>
                          </div>

                          {/* Dải Tem Giao Hàng 1 dòng gọn (Privacy-by-Design) */}
                          <div className="border-t border-[#EFEAE0] pt-3">
                            <CompactThermalStrip
                              labels={order.paper_labels}
                              onInspect={() => setPreviewLabels(order.paper_labels)}
                            />
                          </div>

                          {/* Danh sách món & Ghi chú khách */}
                          <ul className="mt-3 flex-1 divide-y divide-[#EFEAE0]">
                            {order.items.map((item) => (
                              <li key={item.id} className="py-2.5 first:pt-1 last:pb-1">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0 text-[15px] leading-snug font-extrabold text-[#16213E]">
                                    <span className="mr-1.5 font-mono text-[#D85A2A] tabular-nums">
                                      {item.qty}×
                                    </span>
                                    <span>{item.product_name}</span>
                                  </div>

                                  {!isReady && (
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
                                      className="shrink-0 rounded-lg border border-[#E6DFD3] bg-white px-2.5 py-1 text-[11px] font-bold text-[#52607A] transition hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                                    >
                                      Báo thiếu
                                    </button>
                                  )}
                                </div>

                                {item.customer_note && (
                                  <div className="mt-2 rounded-xl border-l-4 border-[#D98A1F] bg-[#FEF6E7] px-3 py-2 text-xs leading-relaxed font-bold text-[#78350F]">
                                    Ghi chú: {item.customer_note}
                                  </div>
                                )}

                                {item.missing_qty > 0 && (
                                  <div className="mt-1.5 text-[11px] font-bold text-red-700">
                                    Đã báo thiếu {item.missing_qty} phần (Admin đang hoàn tiền
                                    khách).
                                  </div>
                                )}
                              </li>
                            ))}
                          </ul>

                          {/* Thời gian đặt & Đợt giao */}
                          <div className="mt-2 border-t border-[#EFEAE0] pt-2.5 text-[11px] font-medium text-[#8492A6]">
                            Đặt lúc:{" "}
                            <span className="font-mono font-semibold text-[#52607A]">
                              {formatTimeShort(order.created_at)}
                            </span>{" "}
                            • Giao đợt:{" "}
                            <span className="font-semibold text-[#52607A]">
                              {order.collect_start_at ?? "11:30"} (Trưa)
                            </span>
                          </div>

                          {/* Nút CTA lớn >= 48px */}
                          <div className="mt-3">
                            {isPending && (
                              <button
                                type="button"
                                onClick={() => void handleConfirmOrder(order)}
                                className="touch-vendor flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#16213E] px-4 text-sm font-extrabold text-white transition hover:bg-[#1E2E52] active:scale-[0.99]"
                              >
                                <Check className="h-4.5 w-4.5" aria-hidden="true" />
                                Nhận đơn ngay
                              </button>
                            )}

                            {isAccepted && (
                              <button
                                type="button"
                                onClick={() => void handleMarkReady(order)}
                                className="touch-vendor flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1F7A72] px-4 text-sm font-extrabold text-white transition hover:bg-[#175F58] active:scale-[0.99]"
                              >
                                <Check className="h-4.5 w-4.5" aria-hidden="true" />
                                Đã đóng túi xong
                              </button>
                            )}

                            {isReady && (
                              <div className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#BDE3DD] bg-[#EAF6F4] px-3 text-xs font-extrabold text-[#175F58]">
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                                Đã đóng túi xong · Chờ Shipper tới gom
                              </div>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: THỰC ĐƠN & HẾT MÓN */}
        {activeTab === "MENU" && (
          <div className="mx-auto max-w-4xl space-y-4">
            <div className="flex flex-col gap-3 rounded-2xl border border-[#E6DFD3] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-base font-extrabold text-[#16213E] sm:text-lg">
                  Thực đơn quán ({menuItems.length} món)
                </h1>
                <p className="text-xs text-[#52607A]">
                  Giá niêm yết 0% đội giá · Gạt tắt món nào sẽ khóa ngay trên web khách hàng.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCameraModal(true)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#D85A2A] px-4 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#BF481C]"
              >
                <Camera className="h-4 w-4" />
                Chụp ảnh món hôm nay (AI)
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8492A6]" />
              <input
                type="search"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Tìm nhanh tên món trong thực đơn..."
                className="h-11 w-full rounded-2xl border border-[#E6DFD3] bg-white pr-4 pl-10 text-sm text-[#16213E] placeholder:text-[#8492A6] focus:border-[#D85A2A] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filteredMenuItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#E6DFD3] bg-white p-4"
                >
                  <div className="min-w-0">
                    <div
                      className={`truncate text-sm font-extrabold text-[#16213E] ${
                        !item.is_active ? "line-through opacity-50" : ""
                      }`}
                    >
                      {item.name}
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold text-[#D85A2A] tabular-nums">
                      {formatVnd(item.base_price)}
                    </div>
                  </div>
                  <StockSwitch
                    available={item.is_active}
                    ariaLabel={`Đổi trạng thái bán của ${item.name}`}
                    onToggle={() =>
                      void setProductAvailability(item.id, item.name, !item.is_active)
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: DOANH THU & ĐỐI SOÁT 95% */}
        {activeTab === "REVENUE" && (
          <div className="mx-auto max-w-3xl space-y-4">
            <section className="rounded-2xl border border-[#BDE3DD] bg-white p-5 shadow-[0_1px_3px_rgba(22,33,62,0.04)]">
              <div className="text-xs font-bold uppercase tracking-wide text-[#175F58]">
                Tiền quán thực nhận hôm nay (95% — 0% đội giá món)
              </div>
              <div className="mt-1.5 font-mono text-3xl font-extrabold text-[#16213E] tabular-nums sm:text-4xl">
                {formatVnd(earnings.net_vendor_vnd)}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2.5 border-t border-[#EFEAE0] pt-4">
                <div className="rounded-xl bg-[#FAF8F4] p-3 text-center">
                  <div className="text-[11px] font-semibold text-[#52607A]">Đơn đã xong</div>
                  <div className="mt-0.5 font-mono text-lg font-extrabold text-[#16213E] tabular-nums">
                    {earnings.completed_count}
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF8F4] p-3 text-center">
                  <div className="text-[11px] font-semibold text-[#52607A]">Tổng tiền món</div>
                  <div className="mt-0.5 font-mono text-lg font-extrabold text-[#16213E] tabular-nums">
                    {formatVnd(earnings.gross_vnd)}
                  </div>
                </div>
                <div className="rounded-xl bg-[#FAF8F4] p-3 text-center">
                  <div className="text-[11px] font-semibold text-[#52607A]">Hoa hồng 5%</div>
                  <div className="mt-0.5 font-mono text-lg font-extrabold text-[#52607A] tabular-nums">
                    −{formatVnd(earnings.commission_vnd)}
                  </div>
                </div>
              </div>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#52607A]">
                Lịch sử đơn đã hoàn thành ({completedOrders.length})
              </h2>
              {completedOrders.length === 0 ? (
                <div className="rounded-2xl border border-[#E6DFD3] bg-white p-6 text-center text-xs font-semibold text-[#52607A]">
                  Chưa có đơn hoàn thành nào trong hôm nay.
                </div>
              ) : (
                completedOrders.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#E6DFD3] bg-white p-4"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-extrabold text-[#16213E]">
                        <span className="mr-1.5 font-mono text-[#D85A2A]">#{order.short_code}</span>
                        {order.items.map((i) => `${i.qty}× ${i.product_name}`).join(", ")}
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-[#1F7A72]">
                        Đã đóng túi xong · Chờ đối soát cuối đợt
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className="text-base font-extrabold text-[#1F7A72]">
                        +{formatVnd(order.net_vendor_amount)}
                      </div>
                      <div className="text-[11px] text-[#8492A6]">
                        Gốc {formatVnd(order.subtotal)}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </section>
          </div>
        )}
      </main>

      {/* MOBILE FIXED BOTTOM NAVIGATION BAR (3 TAB CHUẨN MERCHANT APP) */}
      <nav
        aria-label="Thanh điều hướng đáy Quán đối tác"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E6DFD3] bg-white/95 backdrop-blur-md lg:hidden"
      >
        <div className="grid grid-cols-3">
          {(
            [
              {
                id: "KITCHEN",
                label: "Đơn bếp",
                icon: UtensilsCrossed,
                badge: todoOrdersCount > 0 ? todoOrdersCount : null,
              },
              { id: "MENU", label: "Thực đơn", icon: BookOpen, badge: null },
              { id: "REVENUE", label: "Doanh thu", icon: Wallet, badge: null },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-bold transition ${
                  active ? "text-[#D85A2A]" : "text-[#52607A]"
                }`}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {item.badge !== null && (
                    <span className="absolute -top-1.5 -right-3 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#D85A2A] px-1 font-mono text-[10px] font-extrabold text-white">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* MODAL AI CHỤP ẢNH MENU (GIỮ NGUYÊN GUARDRAIL 4 LỚP -> DRAFT) */}
      {showCameraModal && (
        <AiMenuCaptureModal
          vendorId={vendorId}
          onClose={() => setShowCameraModal(false)}
          onPublished={(count, names) => {
            sonnerToast.success(`Đã duyệt & mở bán ${count} món từ Bản Nháp: ${names[0] ?? ""}`);
            void loadLiveVendorData();
          }}
        />
      )}

      {/* MODAL PHÓNG TO TEM 4 Ô (CHO QUÁN CHÉP TAY HOẶC XEM QR TRƯỚC KHI IN) */}
      {previewLabels && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem phóng to khung tem 4 ô"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#16213E]/60 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E6DFD3] bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#16213E]">
                Khung Tem 4 ô (Chép tay / In nhiệt)
              </h3>
              <button
                type="button"
                onClick={() => setPreviewLabels(null)}
                aria-label="Đóng"
                className="rounded-lg p-1 text-[#52607A] hover:bg-[#F5F1E9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <PaperLabelCard labels={previewLabels} />
          </div>
        </div>
      )}

      {/* MODAL BÁO THIẾU MÓN */}
      {shortageTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Báo thiếu món cho Admin"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#16213E]/60 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E6DFD3] bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#16213E]">Báo thiếu món về LHU</h3>
              <button
                type="button"
                onClick={() => setShortageTarget(null)}
                aria-label="Đóng"
                className="rounded-lg p-1 text-[#52607A] hover:bg-[#F5F1E9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#52607A]">
              Chọn số phần bị thiếu của món{" "}
              <strong className="text-[#16213E]">{shortageTarget.productName}</strong>. Hệ thống sẽ
              báo Admin liên hệ hoàn tiền hoặc gửi mã giảm giá cho sinh viên (không ép đổi món).
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {Array.from({ length: shortageTarget.maxQty }, (_, i) => i + 1).map((qty) => (
                <button
                  key={qty}
                  type="button"
                  onClick={() => void handleConfirmShortage(qty)}
                  className="touch-vendor rounded-xl border border-red-200 bg-red-50 text-sm font-extrabold text-red-800 transition hover:border-red-400 hover:bg-red-100"
                >
                  Thiếu {qty} phần
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MOBILE ACCOUNT & SETTINGS SHEET */}
      {showMobileAccountSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tài khoản và cài đặt quán"
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#16213E]/50 backdrop-blur-[2px] lg:hidden"
        >
          <div className="w-full rounded-t-3xl border-t border-[#E6DFD3] bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3">
              <div>
                <div className="text-base font-extrabold text-[#16213E]">{displayVendorName}</div>
                <div className="font-mono text-xs text-[#52607A]">{session?.user.email}</div>
              </div>
              <button
                type="button"
                onClick={() => setShowMobileAccountSheet(false)}
                className="rounded-xl p-1.5 text-[#52607A] hover:bg-[#F5F1E9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2.5 border-t border-[#EFEAE0] pt-3">
              <button
                type="button"
                disabled={Boolean(accountLockedMessage)}
                onClick={() => {
                  void handleToggleVendorOpen();
                  setShowMobileAccountSheet(false);
                }}
                className="flex h-12 w-full items-center justify-between rounded-xl border border-[#E6DFD3] bg-[#FAF8F4] px-4 text-sm font-bold text-[#16213E] disabled:opacity-50"
              >
                <span className="inline-flex items-center gap-2">
                  {isVendorOpen ? (
                    <PauseCircle className="h-4.5 w-4.5 text-[#D98A1F]" />
                  ) : (
                    <PlayCircle className="h-4.5 w-4.5 text-[#1F7A72]" />
                  )}
                  {isVendorOpen ? "Tạm nghỉ nhận đơn" : "Mở lại trạng thái nhận đơn"}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSoundEnabled((v) => !v)}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#E6DFD3] bg-white text-xs font-bold text-[#16213E]"
                >
                  {soundEnabled ? <Bell className="h-4 w-4 text-[#1F7A72]" /> : <BellOff className="h-4 w-4" />}
                  {soundEnabled ? "Chuông: BẬT" : "Chuông: TẮT"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playNewOrderChime();
                    sonnerToast.info("Đã phát thử chuông báo đơn mới");
                  }}
                  className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#E6DFD3] bg-white text-xs font-bold text-[#16213E]"
                >
                  <Volume2 className="h-4 w-4 text-[#D85A2A]" />
                  Thử chuông
                </button>
              </div>

              {session?.isSandboxMode && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowMobileAccountSheet(false);
                      enterSandboxRole("ADMIN");
                    }}
                    className="h-10 rounded-xl border border-[#E6DFD3] text-xs font-bold text-[#52607A]"
                  >
                    Chuyển sang Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMobileAccountSheet(false);
                      enterSandboxRole("SHIPPER");
                    }}
                    className="h-10 rounded-xl border border-[#E6DFD3] text-xs font-bold text-[#52607A]"
                  >
                    Chuyển sang Shipper
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={logout}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 text-xs font-extrabold text-red-700"
              >
                <LogOut className="h-4 w-4" />
                Đăng xuất tài khoản quán
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
