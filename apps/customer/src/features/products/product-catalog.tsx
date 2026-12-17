"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import type {
  BudgetFilterTier,
  Category,
  DeliverySlot,
  Product,
} from "@lhu-mini-mart/shared-types";
import NumberFlow from "@number-flow/react";
import {
  ArrowRight,
  Check,
  FadersHorizontal,
  Fire,
  ListBullets,
  ShoppingBag,
  SquaresFour,
  Wallet,
  X,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Drawer } from "vaul";
import { useApiClient } from "@/components/api-provider";
import { resolveCategoryVisual } from "@/components/category-tokens";
import { LhuMascot } from "@/components/lhu-mascot";
import { VndFlow } from "@/components/vnd-flow";
import { useAuth } from "@/features/auth/auth-context";
import { useCampusPicker } from "@/features/campus-map/campus-picker-context";
import { useCart } from "@/features/cart/cart-context";
import { CartDrawer } from "@/features/cart/cart-drawer";
import { CommandSearchDialog } from "@/features/products/command-search-dialog";
import {
  FALLBACK_CAMPUSES,
  FALLBACK_CATEGORIES,
  FALLBACK_PRODUCTS,
  FALLBACK_SLOTS,
} from "@/features/products/fallback-catalog-data";
import { ProductCard } from "@/features/products/product-card";
import { ProductQuickSheet } from "@/features/products/product-quick-sheet";
import { StorefrontHeroBento } from "@/features/products/storefront-hero-bento";
import { TopBars } from "@/features/products/top-bars";
import { trackAddToCart } from "@/lib/analytics";
import { triggerHaptic } from "@/lib/haptics";
import type { StorefrontBootstrapData } from "@/lib/seo-server";

const BUDGET_OPTIONS: Array<{
  tier: BudgetFilterTier;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  {
    tier: "UNDER_20K",
    label: "Dưới 20.000đ",
    shortLabel: "≤20k",
    hint: "Bánh mì, xôi, nước uống & đồ ăn vặt tiết kiệm",
  },
  {
    tier: "FROM_20K_TO_35K",
    label: "Từ 20.000đ – 35.000đ",
    shortLabel: "20–35k",
    hint: "Cơm tấm, cơm gà, bữa trưa no bụng giá gốc",
  },
  {
    tier: "END_OF_MONTH",
    label: "Chế độ Cuối tháng (≤25k)",
    shortLabel: "≤25k",
    hint: "Ưu tiên món no lâu, giá nhẹ túi sinh viên",
  },
];

function computeRemainingMinutes(cutoffHHmm: string): number {
  const [hh, mm] = cutoffHHmm.split(":").map((n) => Number(n));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return 0;
  const now = new Date();
  const target = new Date(now);
  target.setHours(hh, mm, 0, 0);
  const diffMs = target.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diffMs / 60_000));
}

function filterFallbackProducts(
  source: Product[],
  categories: Category[],
  params: {
    categorySlug?: string;
    budgetTier?: BudgetFilterTier | null;
    query?: string;
  }
): Product[] {
  const catSlugById = new Map(categories.map((c) => [c.id, c.slug]));
  const q = params.query?.trim().toLowerCase() ?? "";

  return source.filter((item) => {
    if (params.categorySlug) {
      const slug = catSlugById.get(item.category_id);
      if (slug !== params.categorySlug) return false;
    }
    if (params.budgetTier === "UNDER_20K" && item.base_price > 20000) return false;
    if (
      params.budgetTier === "FROM_20K_TO_35K" &&
      (item.base_price < 20000 || item.base_price > 35000)
    ) {
      return false;
    }
    if (params.budgetTier === "END_OF_MONTH" && item.base_price > 25000) return false;
    if (q) {
      const haystack = `${item.name} ${item.description ?? ""} ${(item.tags ?? []).join(" ")}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

interface ProductCatalogProps {
  initialData?: StorefrontBootstrapData;
}

export function ProductCatalog({ initialData }: ProductCatalogProps) {
  const api = useApiClient();
  const { isAuthenticated } = useAuth();
  const { hydrateCampuses } = useCampusPicker();
  const { items, totals, addItem, updateQty, replaceItems } = useCart();

  const [slots, setSlots] = useState<DeliverySlot[]>(
    initialData?.slots ?? FALLBACK_SLOTS
  );
  const [categories, setCategories] = useState<Category[]>(
    initialData?.categories ?? FALLBACK_CATEGORIES
  );
  const [products, setProducts] = useState<Product[]>(
    initialData?.products ?? FALLBACK_PRODUCTS
  );
  const [allCatalogProducts, setAllCatalogProducts] = useState<Product[]>(
    initialData?.products ?? FALLBACK_PRODUCTS
  );

  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string | null>(null);
  const [selectedBudget, setSelectedBudget] = useState<BudgetFilterTier | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [examModeActive, setExamModeActive] = useState(false);
  const [mobileLayout, setMobileLayout] = useState<"grid" | "list">("grid");

  const [loading, setLoading] = useState(false);
  const [usingFallback, setUsingFallback] = useState(initialData?.usingFallback ?? false);
  const [reordering, setReordering] = useState(false);

  const [cartOpen, setCartOpen] = useState(false);
  const [budgetFilterOpen, setBudgetFilterOpen] = useState(false);
  const [searchDialogOpen, setSearchDialogOpen] = useState(false);
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [minsLeft, setMinsLeft] = useState<number | null>(null);

  useEffect(() => {
    if (initialData?.campuses && initialData.campuses.length > 0) {
      hydrateCampuses(initialData.campuses);
    }
  }, [initialData?.campuses, hydrateCampuses]);

  useEffect(() => {
    // Nếu SSR đã nạp dữ liệu thật thành công, không gọi lại 4 API giống hệt khi mount
    if (initialData && !initialData.usingFallback) {
      return;
    }
    let active = true;
    async function loadBaseData() {
      try {
        const [campusList, slotList, catList, allProds] = await Promise.all([
          api.listCampuses(),
          api.listSlots(),
          api.listCategories(),
          api.listProducts(),
        ]);
        if (!active) return;
        hydrateCampuses(campusList);
        setSlots(slotList);
        setCategories(catList);
        setAllCatalogProducts(allProds);
        setUsingFallback(false);
      } catch {
        if (!active) return;
        hydrateCampuses(FALLBACK_CAMPUSES);
        setSlots(FALLBACK_SLOTS);
        setCategories(FALLBACK_CATEGORIES);
        setAllCatalogProducts(FALLBACK_PRODUCTS);
        setUsingFallback(true);
      }
    }
    void loadBaseData();
    return () => {
      active = false;
    };
  }, [api, hydrateCampuses, initialData]);

  const loadProducts = useCallback(async () => {
    const effectiveSlug = examModeActive ? "stationery" : selectedCategorySlug ?? undefined;
    const hasNoFilter = !effectiveSlug && !selectedBudget && !searchQuery.trim();
    if (hasNoFilter && initialData && !initialData.usingFallback) {
      setProducts(allCatalogProducts);
      setLoading(false);
      return;
    }
    if (usingFallback) {
      setProducts(
        filterFallbackProducts(FALLBACK_PRODUCTS, FALLBACK_CATEGORIES, {
          categorySlug: effectiveSlug,
          budgetTier: selectedBudget,
          query: searchQuery,
        })
      );
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const list = await api.listProducts({
        category_slug: effectiveSlug,
        budget_tier: selectedBudget ?? undefined,
        q: searchQuery.trim() || undefined,
      });
      setProducts(list);
      setUsingFallback(false);
    } catch {
      setUsingFallback(true);
      setProducts(
        filterFallbackProducts(FALLBACK_PRODUCTS, FALLBACK_CATEGORIES, {
          categorySlug: effectiveSlug,
          budgetTier: selectedBudget,
          query: searchQuery,
        })
      );
    } finally {
      setLoading(false);
    }
  }, [
    api,
    usingFallback,
    examModeActive,
    selectedCategorySlug,
    selectedBudget,
    searchQuery,
    initialData,
    allCatalogProducts,
  ]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const categoryById = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const activeSlot = useMemo(
    () => slots.find((s) => s.is_active) ?? slots[0] ?? null,
    [slots]
  );

  const cutoffTime = activeSlot?.order_cutoff_at ?? "11:30";
  useEffect(() => {
    setMinsLeft(computeRemainingMinutes(cutoffTime));
    const timer = window.setInterval(() => {
      setMinsLeft(computeRemainingMinutes(cutoffTime));
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [cutoffTime]);

  const qtyByProductId = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of items) {
      map.set(line.product.id, line.qty);
    }
    return map;
  }, [items]);

  const activeBudgetOption = useMemo(
    () => BUDGET_OPTIONS.find((opt) => opt.tier === selectedBudget) ?? null,
    [selectedBudget]
  );

  async function handleQuickReorder() {
    if (usingFallback) {
      const quickCombo = FALLBACK_PRODUCTS.slice(0, 2).map((p) => ({ product: p, qty: 1 }));
      replaceItems(quickCombo);
      toast.success("Đã nạp combo trưa bán chạy vào giỏ hàng!");
      setCartOpen(true);
      return;
    }
    if (!isAuthenticated) {
      toast.info("Đăng nhập bằng Google LHU để đặt lại đơn gần nhất trong 1 chạm.");
      return;
    }
    setReordering(true);
    try {
      const orders = await api.listOrders();
      const latest = orders[0];
      if (!latest) {
        toast.info("Bạn chưa có đơn hàng trước đó để đặt lại.");
        return;
      }
      const lookup = new Map(allCatalogProducts.map((p) => [p.id, p]));
      const nextLines: Array<{ product: Product; qty: number }> = [];
      for (const vo of latest.vendor_orders) {
        for (const item of vo.items) {
          const found = lookup.get(item.product_id);
          if (found) {
            nextLines.push({ product: found, qty: item.qty });
          }
        }
      }

      if (nextLines.length === 0) {
        toast.info("Chưa tìm thấy món còn mở bán từ đơn trước.");
      } else {
        replaceItems(nextLines);
        triggerHaptic("success");
        toast.success(`Đã thêm lại ${nextLines.length} món quen từ đơn gần nhất!`);
        setCartOpen(true);
      }
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Bạn chưa có đơn hàng trước đó để đặt lại."
      );
    } finally {
      setReordering(false);
    }
  }

  function handleQuickAdd(product: Product) {
    addItem(product, 1);
    trackAddToCart(product, 1);
    toast.success(`Đã thêm ${product.name}`, {
      action: {
        label: "Xem giỏ",
        onClick: () => setCartOpen(true),
      },
    });
  }

  function handleConfirmQuickSheet(product: Product, qty: number, note: string) {
    addItem(product, qty, note || undefined);
    trackAddToCart(product, qty);
    toast.success(`Đã thêm ${qty} × ${product.name}`, {
      description: note ? `Ghi chú: ${note}` : undefined,
      action: {
        label: "Xem giỏ",
        onClick: () => setCartOpen(true),
      },
    });
  }

  return (
    <div className="space-y-2.5 sm:space-y-3.5">
      <h1 className="sr-only">
        LHU Mini Mart — Đồ ăn giá gốc tại quán, nước uống &amp; đồ dùng học tập giao tận 9 cơ sở ĐH Lạc Hồng
      </h1>

      {/* 1. Thanh Tìm kiếm (+ chọn cơ sở trên Desktop; Mobile đã gộp lên Header) */}
      <TopBars searchQuery={searchQuery} onSearchChange={setSearchQuery} />

      {/* 2. Compact Strip 1 dòng: Linh vật + Giờ đợt (duy nhất) + Thời tiết + Lối tắt Phòng thi & Đặt lại */}
      <StorefrontHeroBento
        activeSlot={activeSlot}
        minsLeft={minsLeft}
        examModeActive={examModeActive}
        onToggleExamMode={() => setExamModeActive((prev) => !prev)}
        onQuickReorder={() => void handleQuickReorder()}
        reordering={reordering}
        onSelectCategorySlug={(slug) => {
          setExamModeActive(false);
          setSelectedCategorySlug(slug);
        }}
      />

      {/* 3. Duy nhất 1 hàng: Nút Lọc giá cố định + Dải Danh mục + Nút đổi Grid/List trên Mobile */}
      <section aria-label="Danh mục và bộ lọc sản phẩm" className="space-y-2.5 sm:space-y-3">
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Nút Lọc giá cố định ở đầu hàng */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("tap");
              setBudgetFilterOpen(true);
            }}
            aria-label="Lọc theo mức giá"
            className={`relative inline-flex h-9 shrink-0 items-center gap-1 rounded-full border px-2.5 text-xs font-bold transition active:scale-95 sm:h-10 sm:px-3.5 ${
              selectedBudget
                ? "border-[#D85A2A] bg-[#D85A2A] text-white shadow-2xs"
                : "border-[#E6DFD3] bg-white text-[#16213E] hover:border-[#16213E]"
            }`}
          >
            <FadersHorizontal size={15} weight="bold" aria-hidden="true" />
            <span>{activeBudgetOption ? activeBudgetOption.shortLabel : "Giá"}</span>
          </button>

          {/* Dải Danh mục vuốt ngang 1 hàng duy nhất */}
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:gap-2">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("tap");
                setExamModeActive(false);
                setSelectedCategorySlug(null);
              }}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition active:scale-95 sm:h-10 sm:px-4 ${
                !selectedCategorySlug && !examModeActive
                  ? "border-[#16213E] bg-[#16213E] text-[#FAF9F5] shadow-xs"
                  : "border-[#E6DFD3] bg-white text-[#52607A] hover:border-[#16213E] hover:text-[#16213E]"
              }`}
            >
              <SquaresFour size={14} weight="duotone" />
              Tất cả
            </button>

            {categories.map((cat) => {
              const visual = resolveCategoryVisual(cat.slug);
              const Icon = visual.icon;
              const active = !examModeActive && selectedCategorySlug === cat.slug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic("tap");
                    setExamModeActive(false);
                    setSelectedCategorySlug(active ? null : cat.slug);
                  }}
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition active:scale-95 sm:h-10 sm:px-4 ${
                    active
                      ? "border-[#16213E] bg-[#16213E] text-[#FAF9F5] shadow-xs"
                      : "border-[#E6DFD3] bg-white text-[#16213E] hover:border-[#16213E]"
                  }`}
                >
                  <Icon
                    size={15}
                    weight={active ? "fill" : "duotone"}
                    className={active ? "text-[#F8B08E]" : visual.iconColorClass}
                  />
                  {cat.name}
                </button>
              );
            })}
          </div>

          {/* Nút chuyển đổi 2 cột gọn <-> 1 cột ngang List View trên Mobile */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("tap");
              setMobileLayout((prev) => (prev === "grid" ? "list" : "grid"));
            }}
            aria-label={
              mobileLayout === "grid"
                ? "Chuyển sang danh sách 1 cột ngang"
                : "Chuyển sang lưới 2 cột"
            }
            title={mobileLayout === "grid" ? "Xem dạng danh sách ngang" : "Xem dạng lưới 2 cột"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E6DFD3] bg-white text-[#52607A] transition hover:border-[#16213E] hover:text-[#16213E] active:scale-95 md:hidden"
          >
            {mobileLayout === "grid" ? (
              <ListBullets size={17} weight="bold" aria-hidden="true" />
            ) : (
              <SquaresFour size={17} weight="bold" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Lưới sản phẩm: 2 cột gọn hoặc 1 cột ngang trên Mobile / 4 cột trên Desktop */}
        {loading ? (
          <div
            className={
              mobileLayout === "list"
                ? "grid grid-cols-1 gap-2.5 md:grid-cols-4 md:gap-4"
                : "grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4"
            }
          >
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className={
                  mobileLayout === "list"
                    ? "h-28 animate-pulse rounded-2xl border border-[#E6DFD3] bg-[#EFEAE0] md:h-64 md:rounded-3xl"
                    : "h-56 animate-pulse rounded-2xl border border-[#E6DFD3] bg-[#EFEAE0] sm:h-64 sm:rounded-3xl"
                }
              />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#D6CCBC] bg-white px-6 py-10 text-center">
            <LhuMascot mood="empty" size="md" />
            <p className="font-display mt-3 text-base font-extrabold text-[#16213E]">
              Chưa tìm thấy món đúng bộ lọc này
            </p>
            <p className="mt-1 text-xs text-[#52607A]">
              Thử bỏ bớt điều kiện lọc hoặc xem toàn bộ thực đơn đợt trưa LHU nhé.
            </p>
            <button
              type="button"
              onClick={() => {
                setExamModeActive(false);
                setSelectedCategorySlug(null);
                setSelectedBudget(null);
                setSearchQuery("");
              }}
              className="mt-4 rounded-full bg-[#16213E] px-5 py-2.5 text-xs font-bold text-[#FAF9F5] transition hover:bg-[#D85A2A]"
            >
              Xem tất cả món đang mở
            </button>
          </div>
        ) : (
          <div
            className={
              mobileLayout === "list"
                ? "grid grid-cols-1 gap-2.5 md:grid-cols-4 md:gap-4"
                : "grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4"
            }
          >
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                category={categoryById.get(product.category_id)}
                qtyInCart={qtyByProductId.get(product.id) ?? 0}
                layout={mobileLayout}
                onOpenDetail={(p) => setActiveProduct(p)}
                onQuickAdd={handleQuickAdd}
                onUpdateQty={updateQty}
              />
            ))}
          </div>
        )}
      </section>

      {/* 4. Thanh Giỏ hàng nổi gọn gàng (Floating Cart Bar) đồng bộ dấu chấm vi-VN */}
      {totals.itemsCount > 0 && (
        <div className="fixed inset-x-3.5 bottom-[68px] z-30 mx-auto max-w-md md:bottom-6 md:left-1/2 md:right-auto md:w-full md:-translate-x-1/2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("tap");
              setCartOpen(true);
            }}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#16213E] px-3.5 py-2.5 text-[#FAF9F5] shadow-[0_14px_32px_-10px_rgba(22,33,62,0.5)] transition hover:bg-[#0E172E] active:scale-[0.98]"
          >
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-[#D85A2A] text-white">
                <ShoppingBag size={18} weight="fill" aria-hidden="true" />
                <span className="font-mono-code absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-[#16213E] bg-[#FAF9F5] px-1 text-[10px] font-extrabold text-[#16213E]">
                  <NumberFlow value={totals.itemsCount} />
                </span>
              </span>
              <div className="text-left leading-tight">
                <span className="block text-[10.5px] font-medium text-[#CFC9BC]">
                  Giỏ hàng LHU Mini Mart
                </span>
                <span className="font-mono-code text-sm font-extrabold text-white">
                  <VndFlow value={totals.finalTotalVnd} />
                </span>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 rounded-xl bg-white/12 px-3 py-1.5 text-xs font-extrabold text-white">
              Xem giỏ
              <ArrowRight size={14} weight="bold" />
            </span>
          </button>
        </div>
      )}

      {/* Vaul Bottom Sheet Lọc theo mức giá (tách biệt hẳn khỏi lối tắt & danh mục) */}
      <Drawer.Root open={budgetFilterOpen} onOpenChange={setBudgetFilterOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-50 bg-[#16213E]/50 backdrop-blur-xs" />
          <Drawer.Content
            aria-describedby="budget-filter-desc"
            className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md rounded-t-[28px] border-t border-[#E6DFD3] bg-[#FAF9F5] px-5 pb-7 pt-3 shadow-2xl focus:outline-none"
          >
            <div className="mx-auto mb-3.5 h-1.5 w-12 rounded-full bg-[#CFC9BC]" />
            <div className="flex items-center justify-between">
              <div>
                <Drawer.Title className="font-display text-base font-extrabold text-[#16213E]">
                  Lọc theo túi tiền sinh viên
                </Drawer.Title>
                <p id="budget-filter-desc" className="mt-0.5 text-xs text-[#52607A]">
                  Chọn khoảng giá phù hợp — giá gốc 0% đội giá tại quán.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBudgetFilterOpen(false)}
                aria-label="Đóng bộ lọc giá"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EFEAE0] text-[#52607A]"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {BUDGET_OPTIONS.map((opt) => {
                const active = selectedBudget === opt.tier;
                return (
                  <button
                    key={opt.tier}
                    type="button"
                    onClick={() => {
                      triggerHaptic("tap");
                      setSelectedBudget(active ? null : opt.tier);
                      setBudgetFilterOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition ${
                      active
                        ? "border-[#D85A2A] bg-[#FFF1EB] text-[#16213E]"
                        : "border-[#E6DFD3] bg-white text-[#16213E] hover:border-[#16213E]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          active
                            ? "bg-[#D85A2A] text-white"
                            : "bg-[#FAF8F4] text-[#D85A2A]"
                        }`}
                      >
                        {opt.tier === "END_OF_MONTH" ? (
                          <Fire size={17} weight="fill" />
                        ) : (
                          <Wallet size={17} weight="duotone" />
                        )}
                      </span>
                      <div>
                        <p className="font-display text-sm font-extrabold">{opt.label}</p>
                        <p className="text-[11px] text-[#52607A]">{opt.hint}</p>
                      </div>
                    </div>
                    {active && <Check size={18} weight="bold" className="shrink-0 text-[#D85A2A]" />}
                  </button>
                );
              })}

              {selectedBudget && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("tap");
                    setSelectedBudget(null);
                    setBudgetFilterOpen(false);
                  }}
                  className="mt-1 w-full rounded-2xl border border-[#E6DFD3] bg-[#EFEAE0]/70 py-2.5 text-xs font-extrabold text-[#52607A] transition hover:text-[#16213E]"
                >
                  Xóa lọc giá · Xem tất cả
                </button>
              )}
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      {/* Product Quick-Sheet (Vaul + Chip ghi chú 1 chạm) */}
      <ProductQuickSheet
        product={activeProduct}
        category={activeProduct ? categoryById.get(activeProduct.category_id) : undefined}
        open={activeProduct !== null}
        onOpenChange={(open) => {
          if (!open) setActiveProduct(null);
        }}
        onConfirmAdd={handleConfirmQuickSheet}
      />

      {/* Giỏ hàng Vaul Drawer */}
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        availableProducts={allCatalogProducts}
      />

      {/* Command Search (cmdk Ctrl+K) */}
      <CommandSearchDialog
        open={searchDialogOpen}
        onOpenChange={setSearchDialogOpen}
        products={allCatalogProducts}
        onSelectProduct={(p) => setActiveProduct(p)}
        onSelectBudget={(tier) => setSelectedBudget(tier)}
        onActivateExamMode={() => setExamModeActive(true)}
      />
    </div>
  );
}
