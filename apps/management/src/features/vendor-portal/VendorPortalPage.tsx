import { useCallback, useEffect, useMemo, useState } from "react";
import type { Category, PaperLabel, Vendor, VendorStatus } from "@lhu-mini-mart/shared-types";
import {
  Bell,
  BellOff,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  LogOut,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  Trash2,
  UtensilsCrossed,
  Wallet,
  X,
} from "lucide-react";
import { toast as sonnerToast } from "sonner";
import { CompactThermalStrip, PaperLabelCard } from "../../components/PaperLabelCard";
import { IS_SANDBOX_ALLOWED, useAuth } from "../../lib/auth-context";
import { useFeatureFlags } from "../../lib/feature-flags-context";
import { formatTimeShort, formatVnd, minutesSince } from "../../lib/format";
import { useOpsEventStream } from "../../lib/ops-sse";
import {
  SANDBOX_VENDOR_MENU_PRODUCTS,
  SANDBOX_VENDOR_ORDERS,
  type SandboxVendorOrderCard,
} from "../../lib/sandbox-data";
import { playNewOrderChime } from "../../lib/sound-alerts";
import { AiMenuCaptureModal } from "./AiMenuCaptureModal";
import {
  VendorProductModal,
  type VendorMenuEditableItem,
  type VendorProductFormSubmit,
} from "./VendorProductModal";
import {
  aggregatePendingDishes,
  isHybridAlertTriggered,
  summarizeVendorEarnings,
} from "./vendor-logic";

type VendorTab = "ORDERS" | "MENU" | "REVENUE";
type OrderFilter = "PENDING" | "ACCEPTED" | "READY";

type VendorMenuItemView = VendorMenuEditableItem;

const SANDBOX_FALLBACK_CATEGORIES: readonly Category[] = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    slug: "food",
    name: "Đồ ăn Quán LHU",
    color_token: "amber",
    icon_name: "utensils",
    sort_order: 1,
    is_core: true,
  },
  {
    id: "11111111-1111-4111-8111-111111111102",
    slug: "drinks",
    name: "Nước uống",
    color_token: "sky",
    icon_name: "cup-soda",
    sort_order: 2,
    is_core: true,
  },
  {
    id: "11111111-1111-4111-8111-111111111103",
    slug: "snacks",
    name: "Đồ ăn vặt",
    color_token: "rose",
    icon_name: "cookie",
    sort_order: 3,
    is_core: true,
  },
];

function MenuThumbnail({
  src,
  alt,
  dimmed,
}: {
  readonly src: string | null | undefined;
  readonly alt: string;
  readonly dimmed: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src && failedSrc !== src);
  return (
    <div
      className={`flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] ${
        dimmed ? "opacity-50" : ""
      }`}
    >
      {showImage ? (
        <img
          src={src!}
          alt={alt}
          loading="lazy"
          onError={() => setFailedSrc(src ?? null)}
          className="h-full w-full object-cover"
        />
      ) : (
        <UtensilsCrossed className="h-7 w-7 text-[#94A3B8]" strokeWidth={1.6} aria-hidden="true" />
      )}
    </div>
  );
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
      className="inline-flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 text-xs font-semibold focus:outline-none"
    >
      <span
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
          available ? "bg-[#16A34A]" : "bg-[#CBD5E1]"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
            available ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </span>
      <span className={`w-7 text-left text-xs font-semibold ${available ? "text-[#16A34A]" : "text-[#64748B]"}`}>
        {available ? "Còn" : "Hết"}
      </span>
    </button>
  );
}

export function VendorPortalPage() {
  const { api, session, enterSandboxRole, logout } = useAuth();
  const { flags } = useFeatureFlags();
  const isLive = Boolean(session && !session.isSandboxMode);

  const [vendorInfo, setVendorInfo] = useState<Vendor | null>(null);
  const [vendorStatus, setVendorStatus] = useState<VendorStatus>("OPEN");
  const [orders, setOrders] = useState<VendorOrderView[]>(() =>
    isLive ? [] : SANDBOX_VENDOR_ORDERS
  );
  const [menuItems, setMenuItems] = useState<VendorMenuItemView[]>(() =>
    isLive ? [] : SANDBOX_VENDOR_MENU_PRODUCTS
  );
  const [categories, setCategories] = useState<Category[]>(() =>
    isLive ? [] : [...SANDBOX_FALLBACK_CATEGORIES]
  );
  const [categoriesLoading, setCategoriesLoading] = useState<boolean>(isLive);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [loadingLive, setLoadingLive] = useState<boolean>(isLive);
  const [accountLockedMessage, setAccountLockedMessage] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<VendorTab>("ORDERS");
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("PENDING");
  const [prepExpanded, setPrepExpanded] = useState(false);
  const [menuSearch, setMenuSearch] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingMenuItem, setEditingMenuItem] = useState<VendorMenuItemView | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VendorMenuItemView | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);
  const [previewLabels, setPreviewLabels] = useState<readonly PaperLabel[] | null>(null);
  const [shortageTarget, setShortageTarget] = useState<{
    orderId: string;
    itemId: string;
    productName: string;
    maxQty: number;
  } | null>(null);

  const vendorId = vendorInfo?.id ?? session?.vendorId ?? "22222222-2222-4222-8222-222222222201";
  const displayVendorName =
    vendorInfo?.short_name ?? vendorInfo?.name ?? session?.vendorName ?? "Cơm Tấm Cô A";

  const soldOutProductIds = useMemo(
    () => new Set(menuItems.filter((m) => !m.is_active).map((m) => m.id)),
    [menuItems]
  );

  const reloadCategories = useCallback(async () => {
    if (!isLive) {
      setCategories([...SANDBOX_FALLBACK_CATEGORIES]);
      setCategoriesError(null);
      return;
    }
    setCategoriesLoading(true);
    setCategoriesError(null);
    try {
      const cats = await api.listCategories();
      setCategories(cats);
      if (cats.length === 0) {
        setCategoriesError("Hệ thống chưa có danh mục món ăn.");
      }
    } catch (err) {
      setCategoriesError(
        err instanceof Error ? err.message : "Không thể tải danh mục món ăn."
      );
    } finally {
      setCategoriesLoading(false);
    }
  }, [api, isLive]);

  const loadLiveVendorData = useCallback(async () => {
    if (!isLive) return;
    setLoadingLive(true);
    setCategoriesLoading(true);
    setCategoriesError(null);
    try {
      const me = await api.getMyVendor();
      setVendorInfo(me);
      setVendorStatus(me.vendor_status);
      setAccountLockedMessage(null);

      const [feed, prods, catsResult] = await Promise.all([
        api.listMyVendorOrders(me.id),
        api.listVendorProducts(me.id, true),
        api.listCategories().then(
          (list) => ({ ok: true as const, list }),
          (err: unknown) => ({ ok: false as const, err })
        ),
      ]);
      setOrders(feed);
      if (catsResult.ok) {
        setCategories(catsResult.list);
        if (catsResult.list.length === 0) {
          setCategoriesError("Hệ thống chưa có danh mục món ăn.");
        }
      } else {
        setCategories([]);
        setCategoriesError(
          catsResult.err instanceof Error
            ? catsResult.err.message
            : "Không thể tải danh mục món ăn."
        );
      }
      setMenuItems(
        prods.map((p) => ({
          id: p.id,
          name: p.name,
          base_price: p.base_price,
          is_active: p.is_active,
          description: p.description,
          category_id: p.category_id,
          image_url: p.image_url,
          gallery_urls: p.gallery_urls ?? [],
          max_portions: p.max_portions ?? null,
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
      setCategoriesLoading(false);
      setLoadingLive(false);
    }
  }, [api, isLive]);

  useEffect(() => {
    void loadLiveVendorData();
  }, [loadLiveVendorData]);

  useOpsEventStream({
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

  const visibleOrders = useMemo(() => {
    const filtered = orders.filter((o) => o.prep_status === orderFilter);
    return [...filtered].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  }, [orderFilter, orders]);

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, c.name);
    }
    return map;
  }, [categories]);

  const dishBatch = useMemo(() => aggregatePendingDishes(orders), [orders]);
  const filteredMenuItems = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    if (!q) return menuItems;
    return menuItems.filter((item) => item.name.toLowerCase().includes(q));
  }, [menuItems, menuSearch]);

  async function handleSaveMenuItem(payload: VendorProductFormSubmit) {
    if (editingMenuItem) {
      if (isLive) {
        const updated = await api.updateVendorProduct(editingMenuItem.id, payload);
        setMenuItems((prev) =>
          prev.map((m) =>
            m.id === updated.id
              ? {
                  id: updated.id,
                  name: updated.name,
                  base_price: updated.base_price,
                  is_active: updated.is_active,
                  description: updated.description,
                  category_id: updated.category_id,
                  image_url: updated.image_url,
                  gallery_urls: updated.gallery_urls ?? [],
                  max_portions: updated.max_portions ?? null,
                }
              : m
          )
        );
      } else {
        setMenuItems((prev) =>
          prev.map((m) => (m.id === editingMenuItem.id ? { ...m, ...payload } : m))
        );
      }
      sonnerToast.success(`Đã cập nhật món "${payload.name}".`);
      return;
    }

    if (isLive) {
      const created = await api.createVendorProduct({
        ...payload,
        vendor_id: vendorInfo?.id,
      });
      setMenuItems((prev) => [
        {
          id: created.id,
          name: created.name,
          base_price: created.base_price,
          is_active: created.is_active,
          description: created.description,
          category_id: created.category_id,
          image_url: created.image_url,
          gallery_urls: created.gallery_urls ?? [],
          max_portions: created.max_portions ?? null,
        },
        ...prev,
      ]);
    } else {
      setMenuItems((prev) => [
        {
          id: `sandbox-${Date.now()}`,
          ...payload,
        },
        ...prev,
      ]);
    }
    sonnerToast.success(`Đã thêm món "${payload.name}" vào thực đơn.`);
  }

  async function handleConfirmDeleteMenuItem() {
    if (!deleteTarget) return;
    setDeletingProduct(true);
    try {
      if (isLive) {
        await api.deleteVendorProduct(deleteTarget.id);
      }
      setMenuItems((prev) => prev.filter((m) => m.id !== deleteTarget.id));
      sonnerToast.success(`Đã xóa món "${deleteTarget.name}" khỏi thực đơn.`);
      setDeleteTarget(null);
    } catch (err) {
      sonnerToast.error(err instanceof Error ? err.message : "Không thể xóa món ăn");
    } finally {
      setDeletingProduct(false);
    }
  }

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
          ? "Quán đã mở nhận đơn."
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
      sonnerToast.success(`Đã nhận đơn #${order.short_code}.`);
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
      sonnerToast.success(`Đơn #${order.short_code} đã đóng túi xong!`);
    } catch (err) {
      sonnerToast.error(err instanceof Error ? err.message : "Không thể cập nhật trạng thái đơn");
    }
  }

  async function setProductAvailability(
    productId: string,
    productName: string,
    nextAvailable: boolean
  ) {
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
        sonnerToast(`Đã báo hết món "${productName}".`, {
          duration: 4500,
          action: {
            label: "Hoàn tác",
            onClick: () => void setProductAvailability(productId, productName, true),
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
        `Đã báo thiếu ${missingQty} phần "${shortageTarget.productName}" về LHU.`
      );
      setShortageTarget(null);
    } catch (err) {
      sonnerToast.error(err instanceof Error ? err.message : "Không thể gửi báo thiếu món");
    }
  }

  const isVendorOpen = vendorStatus === "OPEN" && !accountLockedMessage;

  return (
    <div className="min-h-dvh bg-[#F5F7FA] pb-20 text-[#111827] lg:pb-8">
      {/* SOLID #0A4396 HEADER (Match Mobile Mockup + Clean Desktop) */}
      <header className="sticky top-0 z-30 shadow-xs">
        <div className="bg-[#0A4396] text-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src="/icon.svg"
                alt="LHU Mini Mart"
                width={34}
                height={34}
                className="h-[34px] w-[34px] shrink-0 rounded-lg ring-1 ring-white/25"
              />
              <div className="min-w-0 leading-tight">
                <div className="truncate text-[17px] font-bold tracking-tight text-white">
                  LHU Quản lý
                </div>
                <div className="mt-0.5 truncate text-xs text-white/80">
                  Đợt Trưa · 12:00 · {displayVendorName}
                </div>
              </div>
            </div>

            {/* Desktop Nav Tabs inside Royal Blue Header */}
            <nav
              aria-label="Điều hướng Quán đối tác"
              className="hidden items-center gap-1 rounded-xl bg-white/10 p-1 lg:flex"
            >
              {(
                [
                  { id: "ORDERS", label: `Đơn hàng (${pendingOrders.length + acceptedOrders.length})` },
                  { id: "MENU", label: "Thực đơn" },
                  { id: "REVENUE", label: "Doanh thu" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`h-8 rounded-lg px-3.5 text-xs font-semibold transition ${
                    activeTab === tab.id
                      ? "bg-white text-[#0A4396]"
                      : "text-white/85 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {/* Crisp White Status Pill: ● Đang mở */}
              <button
                type="button"
                disabled={Boolean(accountLockedMessage)}
                onClick={() => void handleToggleVendorOpen()}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-[#111827] shadow-xs transition hover:bg-[#F8FAFC] disabled:opacity-60"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    accountLockedMessage
                      ? "bg-[#DC2626]"
                      : isVendorOpen
                        ? "bg-[#16A34A]"
                        : "bg-[#D97706]"
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {accountLockedMessage
                    ? "Bị khóa"
                    : isVendorOpen
                      ? "Đang mở"
                      : "Tạm nghỉ"}
                </span>
              </button>

              <button
                type="button"
                aria-label={soundEnabled ? "Tắt chuông báo đơn mới" : "Bật chuông báo đơn mới"}
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (next) playNewOrderChime();
                  sonnerToast.info(next ? "Đã bật chuông báo đơn mới" : "Đã tắt chuông báo");
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white transition hover:bg-white/20"
              >
                {soundEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4 opacity-70" />}
              </button>

              {flags.enable_ai_assistant && (
                <button
                  type="button"
                  onClick={() => setShowCameraModal(true)}
                  aria-label="Chụp ảnh món AI"
                  className="hidden h-8 items-center gap-1.5 rounded-lg bg-white/15 px-2.5 text-xs font-semibold text-white transition hover:bg-white/25 sm:inline-flex"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Chụp món AI</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => logout()}
                aria-label="Đăng xuất"
                title="Đăng xuất"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white transition hover:bg-white/20"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* White Underlined #0A4396 Tab Bar for Orders View */}
        {activeTab === "ORDERS" && (
          <div className="border-b border-[#E2E8F0] bg-white">
            <div className="mx-auto grid max-w-5xl grid-cols-3 text-center" role="tablist">
              {(
                [
                  { id: "PENDING", label: `Chờ nhận (${pendingOrders.length})` },
                  { id: "ACCEPTED", label: `Đang làm (${acceptedOrders.length})` },
                  { id: "READY", label: `Đã xong (${completedOrders.length})` },
                ] as const
              ).map((tab) => {
                const active = orderFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setOrderFilter(tab.id)}
                    className={`relative py-3 text-[13px] transition ${
                      active
                        ? "font-semibold text-[#0A4396]"
                        : "font-medium text-[#64748B] hover:text-[#111827]"
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span
                        className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[#0A4396]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Account locked banner */}
      {accountLockedMessage && (
        <div className="mx-auto max-w-5xl px-4 pt-4">
          <div
            role="alert"
            className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs font-semibold text-[#DC2626]"
          >
            {accountLockedMessage}. Vui lòng liên hệ quản trị viên LHU Mini Mart để được hỗ trợ.
          </div>
        </div>
      )}

      {/* MAIN CONTENT */}
      <main className="mx-auto max-w-5xl space-y-3.5 px-4 py-4">
        {/* TAB 1: ĐƠN HÀNG (KDS) */}
        {activeTab === "ORDERS" && (
          <>
            {/* Compact White Prep Summary Strip */}
            <section
              aria-label="Tóm tắt phần cần chuẩn bị"
              className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 shadow-2xs"
            >
              <button
                type="button"
                onClick={() => setPrepExpanded((v) => !v)}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  <ClipboardList className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                  <span className="truncate text-[#111827]">
                    <strong className="font-semibold">Cần chuẩn bị:</strong>{" "}
                    {dishBatch.length > 0 ? (
                      dishBatch.map((d, idx) => (
                        <span key={d.product_id}>
                          {idx > 0 && " · "}
                          <span className="font-mono font-semibold">{d.total_qty}</span>{" "}
                          {d.product_name}
                        </span>
                      ))
                    ) : (
                      <span className="text-[#64748B]">Đã chuẩn bị xong toàn bộ món đợt này</span>
                    )}
                  </span>
                </div>
                {dishBatch.length > 0 &&
                  (prepExpanded ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-[#64748B]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[#64748B]" />
                  ))}
              </button>

              {prepExpanded && dishBatch.length > 0 && (
                <div className="mt-3 space-y-2 border-t border-[#F1F5F9] pt-2.5">
                  {dishBatch.map((dish) => {
                    const available = !soldOutProductIds.has(dish.product_id);
                    return (
                      <div
                        key={dish.product_id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-[#EBF3FF] px-1.5 font-mono font-bold text-[#0A4396]">
                            {dish.total_qty}
                          </span>
                          <span
                            className={`truncate font-semibold text-[#111827] ${
                              !available ? "line-through opacity-50" : ""
                            }`}
                          >
                            {dish.product_name}
                          </span>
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

            {/* Quick Role Switcher in demo mode */}
            {IS_SANDBOX_ALLOWED && session?.isSandboxMode && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs">
                <span className="font-medium text-[#64748B]">Chuyển nhanh góc nhìn:</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => enterSandboxRole("ADMIN")}
                    className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 font-semibold text-[#0A4396] hover:bg-[#EBF3FF]"
                  >
                    Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => enterSandboxRole("SHIPPER")}
                    className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 font-semibold text-[#0A4396] hover:bg-[#EBF3FF]"
                  >
                    Shipper
                  </button>
                </div>
              </div>
            )}

            {/* Order Cards List */}
            {loadingLive ? (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center text-sm font-medium text-[#64748B]">
                Đang tải đơn bếp trực tuyến...
              </div>
            ) : visibleOrders.length === 0 ? (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center">
                <PackageCheck className="mx-auto h-10 w-10 text-[#16A34A]" aria-hidden="true" />
                <div className="mt-2.5 text-sm font-bold text-[#111827]">
                  Không có đơn hàng nào ở mục này
                </div>
                <p className="mt-1 text-xs text-[#64748B]">
                  Khi có sinh viên đặt món, đơn mới sẽ tự động hiển thị kèm âm báo.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                {visibleOrders.map((order) => {
                  const waitMinutes = minutesSince(order.created_at);
                  const isOverdue = isHybridAlertTriggered(order);
                  const isPending = order.prep_status === "PENDING";
                  const isAccepted = order.prep_status === "ACCEPTED";
                  const isReady = order.prep_status === "READY";

                  return (
                    <article
                      key={order.id}
                      className="flex flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs"
                    >
                      {/* Crisp 3px #DC2626 Top Accent Bar for SLA > 5p */}
                      {isOverdue && <div className="h-[3px] w-full bg-[#DC2626]" />}

                      <div className="flex flex-1 flex-col p-4">
                        {/* Header Row: #042 + Status Pill | Total Amount */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="font-mono text-lg font-bold tracking-tight text-[#111827] tabular-nums">
                              #{order.short_code}
                            </span>
                            {isPending && (
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  isOverdue
                                    ? "bg-[#FEF2F2] text-[#DC2626]"
                                    : "bg-[#EBF3FF] text-[#0A4396]"
                                }`}
                              >
                                {isOverdue ? `Quá ${waitMinutes}p` : `Chờ ${waitMinutes}p`}
                              </span>
                            )}
                            {isAccepted && (
                              <span className="inline-flex items-center rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-semibold text-[#B45309]">
                                Đang làm
                              </span>
                            )}
                            {isReady && (
                              <span className="inline-flex items-center rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-xs font-semibold text-[#16A34A]">
                                Đã xong
                              </span>
                            )}
                          </div>

                          <span className="shrink-0 font-mono text-lg font-bold text-[#111827] tabular-nums">
                            {formatVnd(order.subtotal)}
                          </span>
                        </div>

                        {/* 4-box Bordered Thermal Label Strip + Compact In tem */}
                        <div className="mt-3">
                          <CompactThermalStrip
                            labels={order.paper_labels}
                            onInspect={() => setPreviewLabels(order.paper_labels)}
                          />
                        </div>

                        {/* Concise Bullet Item List */}
                        <ul className="mt-3 flex-1 space-y-2">
                          {order.items.map((item) => (
                            <li key={item.id} className="text-sm text-[#111827]">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 leading-snug">
                                  <span className="mr-1.5 text-[#64748B]">•</span>
                                  <span className="mr-1 font-mono font-semibold tabular-nums">
                                    {item.qty}×
                                  </span>
                                  <span className="font-medium">{item.product_name}</span>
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
                                    className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium text-[#64748B] transition hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                                  >
                                    Báo thiếu
                                  </button>
                                )}
                              </div>

                              {item.customer_note && (
                                <div className="mt-1.5 rounded-lg border border-[#FDE68A] bg-[#FEF3C7] px-2.5 py-1.5 text-xs font-medium text-[#92400E]">
                                  Ghi chú: {item.customer_note}
                                </div>
                              )}

                              {item.missing_qty > 0 && (
                                <div className="mt-1 text-xs font-semibold text-[#DC2626]">
                                  Đã báo thiếu {item.missing_qty} phần về LHU.
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>

                        {/* Timestamp */}
                        <div className="mt-3 text-[11px] text-[#64748B]">
                          Đặt lúc{" "}
                          <span className="font-mono font-medium">
                            {formatTimeShort(order.created_at)}
                          </span>{" "}
                          · Gom {order.collect_start_at ?? "11:30"}
                        </div>

                        {/* Full-width Primary CTA (>= 48px) */}
                        <div className="mt-3">
                          {isPending && (
                            <button
                              type="button"
                              onClick={() => void handleConfirmOrder(order)}
                              className="touch-vendor flex h-12 min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0A4396] px-4 text-sm font-semibold text-white transition hover:bg-[#08357A] active:scale-[0.99]"
                            >
                              Nhận đơn ngay
                            </button>
                          )}

                          {isAccepted && (
                            <button
                              type="button"
                              onClick={() => void handleMarkReady(order)}
                              className="touch-vendor flex h-12 min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 text-sm font-semibold text-white transition hover:bg-[#15803D] active:scale-[0.99]"
                            >
                              Đã đóng túi xong
                            </button>
                          )}

                          {isReady && (
                            <div className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#DCFCE7] px-3 text-xs font-semibold text-[#16A34A]">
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
          </>
        )}

        {/* TAB 2: THỰC ĐƠN (CRUD có ảnh + 1-tap Còn/Hết switches) */}
        {activeTab === "MENU" && (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-base font-bold text-[#111827]">
                  Thực đơn quán ({menuItems.length} món)
                </h1>
                <p className="text-xs text-[#64748B]">
                  Giá niêm yết 0% đội giá · Mọi thay đổi đồng bộ ngay sang trang khách hàng.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {flags.enable_ai_assistant && (
                  <button
                    type="button"
                    onClick={() => setShowCameraModal(true)}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#0A4396] transition hover:bg-[#EBF3FF]"
                  >
                    <Camera className="h-4 w-4" />
                    Chụp ảnh món AI
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingMenuItem(null);
                    setProductModalOpen(true);
                  }}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#0A4396] px-4 text-xs font-semibold text-white transition hover:bg-[#08357A] active:scale-[0.98]"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.4} />
                  Thêm món mới
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="search"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Tìm nhanh tên món trong thực đơn..."
                className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white pr-4 pl-10 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:outline-none"
              />
            </div>

            {filteredMenuItems.length === 0 ? (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center">
                <UtensilsCrossed className="mx-auto h-9 w-9 text-[#94A3B8]" strokeWidth={1.6} />
                <div className="mt-2.5 text-sm font-bold text-[#111827]">
                  {menuItems.length === 0
                    ? "Thực đơn quán chưa có món nào"
                    : "Không tìm thấy món phù hợp"}
                </div>
                <p className="mt-1 text-xs text-[#64748B]">
                  {menuItems.length === 0
                    ? "Thêm món đầu tiên kèm ảnh rõ nét để sinh viên dễ đặt ngay."
                    : "Thử tìm bằng từ khóa khác."}
                </p>
                {menuItems.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMenuItem(null);
                      setProductModalOpen(true);
                    }}
                    className="mt-4 inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#0A4396] px-4 text-xs font-semibold text-white transition hover:bg-[#08357A]"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2.4} />
                    Thêm món mới
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {filteredMenuItems.map((item) => {
                  const thumbUrl = item.gallery_urls?.[0] ?? item.image_url ?? null;
                  const categoryLabel = item.category_id
                    ? categoryNameById.get(item.category_id)
                    : undefined;
                  return (
                    <article
                      key={item.id}
                      className="flex flex-col gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-2xs"
                    >
                      <div className="flex items-start gap-3">
                        <MenuThumbnail src={thumbUrl} alt={item.name} dimmed={!item.is_active} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h2
                              className={`line-clamp-2 text-sm font-semibold leading-snug text-[#111827] ${
                                !item.is_active ? "line-through opacity-55" : ""
                              }`}
                            >
                              {item.name}
                            </h2>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {categoryLabel && (
                              <span className="inline-flex rounded-full bg-[#EBF3FF] px-2 py-0.5 text-[10px] font-semibold text-[#0A4396]">
                                {categoryLabel}
                              </span>
                            )}
                            {item.max_portions != null && (
                              <span className="inline-flex rounded-full bg-[#F5F7FA] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#64748B] tabular-nums">
                                {item.max_portions} suất/đợt
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 font-mono text-sm font-bold text-[#0A4396] tabular-nums">
                            {formatVnd(item.base_price)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5">
                        <StockSwitch
                          available={item.is_active}
                          ariaLabel={`Đổi trạng thái bán của ${item.name}`}
                          onToggle={() =>
                            void setProductAvailability(item.id, item.name, !item.is_active)
                          }
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMenuItem(item);
                              setProductModalOpen(true);
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#0A4396] transition hover:bg-[#EBF3FF]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#DC2626] transition hover:bg-[#FEE2E2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Xóa
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: DOANH THU (95/5 Summary) */}
        {activeTab === "REVENUE" && (
          <div className="space-y-4">
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
              <div className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                Thực nhận hôm nay (95% — 0% đội giá)
              </div>
              <div className="mt-1.5 font-mono text-3xl font-bold text-[#16A34A] tabular-nums">
                {formatVnd(earnings.net_vendor_vnd)}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2.5 border-t border-[#F1F5F9] pt-4">
                <div className="rounded-xl bg-[#F8FAFC] p-3 text-center">
                  <div className="text-[11px] font-medium text-[#64748B]">Đơn đã xong</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-[#111827] tabular-nums">
                    {earnings.completed_count}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] p-3 text-center">
                  <div className="text-[11px] font-medium text-[#64748B]">Tổng tiền món</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-[#111827] tabular-nums">
                    {formatVnd(earnings.gross_vnd)}
                  </div>
                </div>
                <div className="rounded-xl bg-[#F8FAFC] p-3 text-center">
                  <div className="text-[11px] font-medium text-[#64748B]">Phí sàn 5%</div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-[#64748B] tabular-nums">
                    −{formatVnd(earnings.commission_vnd)}
                  </div>
                </div>
              </div>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Đơn hoàn thành hôm nay ({completedOrders.length})
              </h2>
              {completedOrders.length === 0 ? (
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-center text-xs font-medium text-[#64748B]">
                  Chưa có đơn hoàn thành nào trong đợt này.
                </div>
              ) : (
                completedOrders.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#111827]">
                        <span className="mr-1.5 font-mono font-bold text-[#0A4396]">
                          #{order.short_code}
                        </span>
                        {order.items.map((i) => `${i.qty}× ${i.product_name}`).join(", ")}
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-[#16A34A]">
                        Đã đóng túi xong · Chờ đối soát cuối đợt
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className="text-sm font-bold text-[#16A34A]">
                        +{formatVnd(order.net_vendor_amount)}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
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

      {/* MOBILE BOTTOM NAVIGATION (3 Tabs on White: Đơn hàng · Thực đơn · Doanh thu) */}
      <nav
        aria-label="Thanh điều hướng đáy Quán đối tác"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E2E8F0] bg-white lg:hidden"
      >
        <div className="grid grid-cols-3">
          {(
            [
              { id: "ORDERS", label: "Đơn hàng", icon: ClipboardList },
              { id: "MENU", label: "Thực đơn", icon: UtensilsCrossed },
              { id: "REVENUE", label: "Doanh thu", icon: Wallet },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] transition ${
                  active ? "font-semibold text-[#0A4396]" : "font-medium text-[#64748B]"
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modal Thêm / Sửa món ăn */}
      {productModalOpen && (
        <VendorProductModal
          api={api}
          isLive={isLive}
          canSeedCategories={session?.user.role === "ADMIN"}
          categories={categories}
          categoriesLoading={categoriesLoading}
          categoriesError={categoriesError}
          onReloadCategories={reloadCategories}
          editingItem={editingMenuItem}
          onClose={() => {
            setProductModalOpen(false);
            setEditingMenuItem(null);
          }}
          onSubmit={handleSaveMenuItem}
        />
      )}

      {/* Modal Xác nhận Xóa mềm món */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận xóa món khỏi thực đơn"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/55 p-4 backdrop-blur-[1px]"
          onClick={() => {
            if (!deletingProduct) setDeleteTarget(null);
          }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-[#111827]">Xóa món khỏi thực đơn?</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
              Món <strong className="text-[#111827]">{deleteTarget.name}</strong> sẽ được ẩn ngay
              khỏi thực đơn và trang khách hàng. Các đơn hàng cũ vẫn được giữ nguyên an toàn.
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingProduct}
                onClick={() => setDeleteTarget(null)}
                className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#111827] hover:bg-[#F5F7FA] disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deletingProduct}
                onClick={() => void handleConfirmDeleteMenuItem()}
                className="h-10 rounded-xl bg-[#DC2626] px-4 text-xs font-semibold text-white transition hover:bg-[#B91C1C] disabled:opacity-60"
              >
                {deletingProduct ? "Đang xóa..." : "Xác nhận xóa"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI Menu Capture Modal (chỉ mở khi flag enable_ai_assistant bật) */}
      {flags.enable_ai_assistant && showCameraModal && (
        <AiMenuCaptureModal
          vendorId={vendorId}
          categories={categories}
          categoriesLoading={categoriesLoading}
          categoriesError={categoriesError}
          onReloadCategories={reloadCategories}
          canSeedCategories={session?.user.role === "ADMIN"}
          isLive={isLive}
          onClose={() => setShowCameraModal(false)}
          onPublished={(count, names) => {
            sonnerToast.success(
              `Đã lưu & mở bán ${count} món vào Thực đơn${names[0] ? `: ${names[0]}` : ""}`
            );
            setActiveTab("MENU");
            void loadLiveVendorData();
          }}
        />
      )}

      {/* Modal phóng to Tem 4 ô */}
      {previewLabels && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem phóng to khung tem 4 ô"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/55 p-4 backdrop-blur-[1px]"
          onClick={() => setPreviewLabels(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#111827]">Khung Tem 4 ô (In nhiệt 58mm)</h3>
              <button
                type="button"
                onClick={() => setPreviewLabels(null)}
                aria-label="Đóng"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F7FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <PaperLabelCard labels={previewLabels} />
          </div>
        </div>
      )}

      {/* Modal Báo thiếu món */}
      {shortageTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Báo thiếu món cho Admin"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/55 p-4 backdrop-blur-[1px]"
          onClick={() => setShortageTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-base font-bold text-[#111827]">Báo thiếu món về LHU</h3>
              <button
                type="button"
                onClick={() => setShortageTarget(null)}
                aria-label="Đóng"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F7FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
              Chọn số phần bị thiếu của món{" "}
              <strong className="text-[#111827]">{shortageTarget.productName}</strong>. Hệ thống sẽ
              báo Admin liên hệ hoàn tiền hoặc gửi ưu đãi cho sinh viên.
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {Array.from({ length: shortageTarget.maxQty }, (_, i) => i + 1).map((qty) => (
                <button
                  key={qty}
                  type="button"
                  onClick={() => void handleConfirmShortage(qty)}
                  className="touch-vendor rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] text-sm font-semibold text-[#DC2626] transition hover:bg-[#DC2626] hover:text-white"
                >
                  Thiếu {qty}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Keep Check icon reference clean if needed */}
      <span className="sr-only">
        <Check />
      </span>
    </div>
  );
}
