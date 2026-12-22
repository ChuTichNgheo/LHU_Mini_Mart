"use client";

import type { Category, DeliverySlot, Product } from "@lhu-mini-mart/shared-types";
import {
  ArrowRight,
  Box,
  Cookie,
  CupSoda,
  Gift,
  NotebookText,
  RefreshCw,
  SearchX,
  ShoppingCart,
  Soup,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useApiClient } from "@/components/api-provider";
import { VndFlow } from "@/components/vnd-flow";
import { useCampusPicker } from "@/features/campus-map/campus-picker-context";
import { useCart } from "@/features/cart/cart-context";
import { useFeatureFlags } from "@/features/config/feature-flags-context";
import { ProductCard } from "@/features/products/product-card";
import { ProductQuickSheet } from "@/features/products/product-quick-sheet";
import { trackAddToCart } from "@/lib/analytics";
import { triggerHaptic } from "@/lib/haptics";
import type { StorefrontBootstrapData } from "@/lib/seo-server";

type CategoryRailKey = "food" | "drinks" | "snacks" | "stationery" | "kho-lhu" | "combo";

interface RailItem {
  key: CategoryRailKey;
  label: string;
  icon: LucideIcon;
}

const CATEGORY_RAIL_ITEMS: readonly RailItem[] = [
  { key: "food", label: "Cơm & Đồ ăn", icon: Soup },
  { key: "drinks", label: "Nước uống", icon: CupSoda },
  { key: "snacks", label: "Ăn vặt", icon: Cookie },
  { key: "stationery", label: "Học tập", icon: NotebookText },
  { key: "kho-lhu", label: "Kho LHU", icon: Box },
  { key: "combo", label: "Combo", icon: Gift },
];

function computeCutoffCountdown(cutoffHHmm: string): string {
  const [hh, mm] = cutoffHHmm.split(":").map((n) => Number(n));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return "18:45";

  const now = new Date();
  const target = new Date(now);
  target.setHours(hh, mm, 0, 0);
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  const diffSec = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  const pad = (v: number) => String(v).padStart(2, "0");

  if (hours > 0) {
    return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

function matchesRailItem(
  product: Product,
  railKey: CategoryRailKey,
  categorySlugById: Map<string, string>
): boolean {
  const catSlug = (categorySlugById.get(product.category_id) ?? "").toLowerCase();
  const nameLower = product.name.toLowerCase();
  const tagsLower = (product.tags ?? []).join(" ").toLowerCase();

  switch (railKey) {
    case "food":
      return (
        catSlug.includes("food") ||
        catSlug.includes("do-an") ||
        product.source_type === "PARTNER_FOOD"
      );
    case "drinks":
      return (
        catSlug.includes("drink") ||
        catSlug.includes("nuoc") ||
        nameLower.includes("trà") ||
        nameLower.includes("nước")
      );
    case "snacks":
      return (
        catSlug.includes("snack") ||
        catSlug.includes("vat") ||
        nameLower.includes("snack") ||
        nameLower.includes("bánh tráng")
      );
    case "stationery":
      return (
        catSlug.includes("stationery") ||
        catSlug.includes("hoc-tap") ||
        catSlug.includes("van-phong") ||
        nameLower.includes("bút") ||
        nameLower.includes("giấy")
      );
    case "kho-lhu":
      return product.source_type === "LHU_RETAIL";
    case "combo":
      return (
        nameLower.includes("combo") ||
        tagsLower.includes("combo") ||
        tagsLower.includes("phòng thi") ||
        tagsLower.includes("bán chạy")
      );
  }
}

interface ProductCatalogProps {
  initialData?: StorefrontBootstrapData;
}

export function ProductCatalog({ initialData }: ProductCatalogProps) {
  const api = useApiClient();
  const { flags } = useFeatureFlags();
  const { selectedCampus, isSelectedCampusLocked, openPicker, hydrateCampuses } = useCampusPicker();
  const { items, totals, addItem, updateQty, openCart, searchQuery, setSearchQuery } = useCart();

  const [slots, setSlots] = useState<DeliverySlot[]>(initialData?.slots ?? []);
  const [categories, setCategories] = useState<Category[]>(initialData?.categories ?? []);
  const [allCatalogProducts, setAllCatalogProducts] = useState<Product[]>(
    initialData?.products ?? []
  );
  const [loadError, setLoadError] = useState<boolean>(Boolean(initialData?.loadError));
  const [loading, setLoading] = useState<boolean>(!initialData);
  const [selectedRail, setSelectedRail] = useState<CategoryRailKey | null>(null);
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [countdownText, setCountdownText] = useState<string>("18:45");

  useEffect(() => {
    if (initialData?.campuses) {
      hydrateCampuses(initialData.campuses);
    }
  }, [initialData?.campuses, hydrateCampuses]);

  const loadLiveCatalog = useCallback(async () => {
    try {
      const [campusList, slotList, catList, allProds] = await Promise.all([
        api.listCampuses(),
        api.listSlots(),
        api.listCategories(),
        api.listProducts(),
      ]);
      hydrateCampuses(campusList);
      setSlots(slotList);
      setCategories(catList);
      setAllCatalogProducts(allProds);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [api, hydrateCampuses]);

  useEffect(() => {
    void loadLiveCatalog();
  }, [loadLiveCatalog]);

  useEffect(() => {
    const onFocus = () => void loadLiveCatalog();
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void loadLiveCatalog();
      }
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [loadLiveCatalog]);

  const activeSlot = useMemo(
    () => slots.find((s) => s.is_active) ?? slots[0] ?? null,
    [slots]
  );

  const cutoffTime = activeSlot?.order_cutoff_at ?? "11:30";
  const slotDisplayLabel = activeSlot?.label ? `${activeSlot.label} ${activeSlot.pickup_start_at ?? "12:00"}` : "Đợt Trưa 12:00";

  useEffect(() => {
    setCountdownText(computeCutoffCountdown(cutoffTime));
    const timer = window.setInterval(() => {
      setCountdownText(computeCutoffCountdown(cutoffTime));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cutoffTime]);

  const categoryById = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const categorySlugById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, c.slug);
    }
    return map;
  }, [categories]);

  const visibleProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCatalogProducts.filter((p) => {
      if (!flags.enable_student_shop && p.source_type === "STUDENT_SHOP") {
        return false;
      }
      if (selectedRail && !matchesRailItem(p, selectedRail, categorySlugById)) {
        return false;
      }
      if (q) {
        const haystack = `${p.name} ${p.description ?? ""} ${(p.tags ?? []).join(" ")}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [allCatalogProducts, flags.enable_student_shop, selectedRail, categorySlugById, searchQuery]);

  const qtyByProductId = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of items) {
      map.set(line.product.id, line.qty);
    }
    return map;
  }, [items]);

  const campusCode = selectedCampus?.short_code ?? "—";
  const activeRailLabel = selectedRail
    ? CATEGORY_RAIL_ITEMS.find((i) => i.key === selectedRail)?.label ?? null
    : null;

  function handleQuickAdd(product: Product) {
    if (isSelectedCampusLocked) {
      toast.error("Cơ sở bạn đang chọn đang tạm khóa. Vui lòng chuyển cơ sở trước khi đặt món.");
      openPicker();
      return;
    }
    addItem(product, 1);
    trackAddToCart(product, 1);
    toast.success(`Đã thêm ${product.name}`, {
      action: {
        label: "Xem giỏ",
        onClick: () => openCart(),
      },
    });
  }

  function handleConfirmQuickSheet(product: Product, qty: number, note: string) {
    if (isSelectedCampusLocked) {
      toast.error("Cơ sở bạn đang chọn đang tạm khóa. Vui lòng chuyển cơ sở trước khi đặt món.");
      openPicker();
      return;
    }
    addItem(product, qty, note || undefined);
    trackAddToCart(product, qty);
    toast.success(`Đã thêm ${qty} × ${product.name}`, {
      description: note ? `Ghi chú: ${note}` : undefined,
      action: {
        label: "Xem giỏ",
        onClick: () => openCart(),
      },
    });
  }

  return (
    <div className="bg-white">
      <h1 className="sr-only">
        LHU Mini Mart — Siêu thị &amp; Đồ ăn Sinh viên ĐH Lạc Hồng
      </h1>

      {/* 1. Ultra-thin Batch Status Strip (#EBF3FF + #0A4396, tabular-nums) */}
      <div
        role="status"
        className="w-full bg-[#EBF3FF] px-3 py-2 text-center text-[12px] font-medium text-[#0A4396] lg:py-2.5 lg:text-[13px]"
      >
        <p className="tabular-nums truncate lg:hidden">
          {slotDisplayLabel} · Ship 3.000đ · Khóa đơn sau {countdownText}
        </p>
        <p className="tabular-nums hidden lg:block">
          {slotDisplayLabel} &nbsp;·&nbsp; Nhận tại Trạm CS {campusCode} &nbsp;·&nbsp; Ship 3.000đ
          &nbsp;·&nbsp; Khóa đơn sau {countdownText}
        </p>
      </div>

      {/* 2. 2-Column Split Ordering Layout (Left Vertical Rail + Right Pure White Product Grid) */}
      <div className="mx-auto flex max-w-7xl items-start bg-white">
        {/* Left Vertical Category Rail */}
        <aside
          aria-label="Danh mục sản phẩm"
          className="sticky top-[56px] w-[84px] shrink-0 border-r border-[#F1F5F9] bg-white px-1.5 py-2.5 lg:top-[64px] lg:w-[116px] lg:px-2.5 lg:py-4"
        >
          <nav className="flex flex-col gap-1.5">
            {CATEGORY_RAIL_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = selectedRail === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    triggerHaptic("tap");
                    setSelectedRail((prev) => (prev === item.key ? null : item.key));
                  }}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-2.5 text-center transition active:scale-95 ${
                    isActive
                      ? "bg-[#EBF3FF] font-semibold text-[#0A4396]"
                      : "font-medium text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#111827]"
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 ${isActive ? "text-[#0A4396]" : "text-[#64748B]"}`}
                    strokeWidth={isActive ? 2 : 1.65}
                    aria-hidden="true"
                  />
                  <span className="text-[11px] leading-tight lg:text-xs">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Product Grid (2 columns mobile / 4 columns desktop) */}
        <section
          aria-label="Danh sách sản phẩm"
          className="min-w-0 flex-1 bg-white px-3 py-3 lg:px-6 lg:py-5"
        >
          {(activeRailLabel || searchQuery.trim()) && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2 text-xs">
              <span className="font-medium text-[#64748B]">
                {activeRailLabel ? (
                  <strong className="font-semibold text-[#111827]">{activeRailLabel}</strong>
                ) : (
                  "Kết quả tìm kiếm"
                )}
                {searchQuery.trim() ? ` · “${searchQuery.trim()}”` : ""} ·{" "}
                <span className="tabular-nums">{visibleProducts.length} món</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedRail(null);
                  setSearchQuery("");
                }}
                className="font-semibold text-[#0A4396] hover:underline"
              >
                Xem tất cả
              </button>
            </div>
          )}

          {loading && allCatalogProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] px-5 py-12 text-center text-sm text-[#64748B]">
              Đang tải thực đơn mới nhất từ máy chủ...
            </div>
          ) : loadError && allCatalogProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] px-5 py-12 text-center">
              <SearchX className="h-9 w-9 text-[#94A3B8]" strokeWidth={1.6} aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-[#111827]">
                Không thể kết nối máy chủ thực đơn
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Vui lòng kiểm tra kết nối mạng hoặc thử tải lại dữ liệu live.
              </p>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  void loadLiveCatalog();
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#0A4396] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#08357A]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Tải lại
              </button>
            </div>
          ) : visibleProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] px-5 py-12 text-center">
              <SearchX className="h-9 w-9 text-[#94A3B8]" strokeWidth={1.6} aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-[#111827]">
                {allCatalogProducts.length === 0
                  ? "Hiện chưa có sản phẩm đang mở bán"
                  : "Chưa tìm thấy sản phẩm phù hợp"}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                {allCatalogProducts.length === 0
                  ? "Sản phẩm mới từ Quản lý sẽ tự động hiển thị tại đây ngay khi mở bán."
                  : "Thử chọn danh mục khác hoặc xem toàn bộ thực đơn đợt trưa LHU."}
              </p>
              {(activeRailLabel || searchQuery.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRail(null);
                    setSearchQuery("");
                  }}
                  className="mt-4 rounded-full bg-[#0A4396] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#08357A]"
                >
                  Xem tất cả món
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
              {visibleProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  category={categoryById.get(product.category_id)}
                  qtyInCart={qtyByProductId.get(product.id) ?? 0}
                  onOpenDetail={(p) => setActiveProduct(p)}
                  onQuickAdd={handleQuickAdd}
                  onUpdateQty={updateQty}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 3. Mobile Floating Cart Bar positioned cleanly above Bottom Nav */}
      {totals.itemsCount > 0 && (
        <div className="fixed inset-x-3 bottom-[72px] z-30 mx-auto max-w-md lg:hidden">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("tap");
              openCart();
            }}
            className="flex h-12 w-full items-center justify-between gap-3 rounded-2xl bg-[#0A4396] px-4 text-white shadow-lg transition hover:bg-[#08357A] active:scale-[0.98]"
          >
            <span className="flex items-center gap-2.5">
              <span className="tabular-nums flex h-6 min-w-[24px] items-center justify-center rounded-full bg-[#FFD600] px-1.5 text-xs font-bold text-[#111827]">
                {totals.itemsCount}
              </span>
              <ShoppingCart className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span className="tabular-nums text-sm font-bold">
                <VndFlow value={totals.finalTotalVnd} />
              </span>
            </span>

            <span className="inline-flex items-center gap-1 text-xs font-semibold">
              Xem giỏ hàng
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
            </span>
          </button>
        </div>
      )}

      {/* Product Quick-Sheet */}
      <ProductQuickSheet
        product={activeProduct}
        category={activeProduct ? categoryById.get(activeProduct.category_id) : undefined}
        open={activeProduct !== null}
        onOpenChange={(open) => {
          if (!open) setActiveProduct(null);
        }}
        onConfirmAdd={handleConfirmQuickSheet}
      />
    </div>
  );
}
