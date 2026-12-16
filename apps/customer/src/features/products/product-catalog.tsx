"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import type {
  BudgetFilterTier,
  Campus,
  Category,
  DeliverySlot,
  Product,
} from "@lhu-mini-mart/shared-types";
import NumberFlow from "@number-flow/react";
import { ArrowRight, ShoppingBag, SquaresFour } from "@phosphor-icons/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useApiClient } from "@/components/api-provider";
import { resolveCategoryVisual } from "@/components/category-tokens";
import { LhuMascot } from "@/components/lhu-mascot";
import { useAuth } from "@/features/auth/auth-context";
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
  const {
    items,
    totals,
    selectedCampusId,
    setSelectedCampusId,
    addItem,
    updateQty,
    replaceItems,
  } = useCart();

  const [campuses, setCampuses] = useState<Campus[]>(
    initialData?.campuses ?? FALLBACK_CAMPUSES
  );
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

  const [loading, setLoading] = useState(false);
  const [usingFallback, setUsingFallback] = useState(initialData?.usingFallback ?? false);
  const [reordering, setReordering] = useState(false);

  const [cartOpen, setCartOpen] = useState(false);
  const [searchDialogOpen, setSearchDialogOpen] = useState(false);
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [minsLeft, setMinsLeft] = useState<number | null>(null);

  useEffect(() => {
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
        setCampuses(campusList);
        setSlots(slotList);
        setCategories(catList);
        setAllCatalogProducts(allProds);
        setUsingFallback(false);
        if (!selectedCampusId) {
          const firstActive = campusList.find((c) => c.status === "ACTIVE");
          if (firstActive) setSelectedCampusId(firstActive.id);
        }
      } catch {
        if (!active) return;
        setCampuses(FALLBACK_CAMPUSES);
        setSlots(FALLBACK_SLOTS);
        setCategories(FALLBACK_CATEGORIES);
        setAllCatalogProducts(FALLBACK_PRODUCTS);
        setUsingFallback(true);
        if (!selectedCampusId) {
          setSelectedCampusId(FALLBACK_CAMPUSES[0].id);
        }
      }
    }
    void loadBaseData();
    return () => {
      active = false;
    };
  }, [api, selectedCampusId, setSelectedCampusId]);

  const loadProducts = useCallback(async () => {
    const effectiveSlug = examModeActive ? "stationery" : selectedCategorySlug ?? undefined;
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
  }, [api, usingFallback, examModeActive, selectedCategorySlug, selectedBudget, searchQuery]);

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
    <div className="space-y-3 sm:space-y-4">
      {/* 1. Thanh chọn cơ sở (Vaul) & Tìm kiếm tích hợp Ctrl+K / Hỏi AI */}
      <TopBars
        campuses={campuses}
        selectedCampusId={selectedCampusId}
        onSelectCampus={setSelectedCampusId}
        activeSlot={activeSlot}
        minsLeft={minsLeft}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      {/* 2. Hero Bento Phương án B + LhuMascot SVG 60fps + Embla Promo */}
      <StorefrontHeroBento
        activeSlot={activeSlot}
        minsLeft={minsLeft}
        selectedBudget={selectedBudget}
        onSelectBudget={setSelectedBudget}
        examModeActive={examModeActive}
        onToggleExamMode={() => setExamModeActive((prev) => !prev)}
        onQuickReorder={() => void handleQuickReorder()}
        reordering={reordering}
        onSelectCategorySlug={(slug) => {
          setExamModeActive(false);
          setSelectedCategorySlug(slug);
        }}
      />

      {/* 3. Dải Danh mục 4 ngành hàng Phosphor Duotone */}
      <section aria-label="Danh mục sản phẩm" className="space-y-3">
        <div className="no-scrollbar -mx-3.5 flex items-center gap-2 overflow-x-auto px-3.5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("tap");
              setExamModeActive(false);
              setSelectedCategorySlug(null);
            }}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition active:scale-95 sm:h-10 sm:px-4 ${
              !selectedCategorySlug && !examModeActive
                ? "border-[#16213E] bg-[#16213E] text-[#FAF9F5] shadow-xs"
                : "border-[#D8E2EE] bg-[#FAF9F5] text-[#52607A] hover:border-[#16213E] hover:text-[#16213E]"
            }`}
          >
            <SquaresFour size={15} weight="duotone" />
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
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition active:scale-95 sm:h-10 sm:px-4 ${
                  active
                    ? "border-[#16213E] bg-[#16213E] text-[#FAF9F5] shadow-xs"
                    : "border-[#D8E2EE] bg-[#FAF9F5] text-[#16213E] hover:border-[#16213E]"
                }`}
              >
                <Icon
                  size={16}
                  weight={active ? "fill" : "duotone"}
                  className={active ? "text-[#F8B08E]" : visual.iconColorClass}
                />
                {cat.name}
              </button>
            );
          })}
        </div>

        {/* Lưới sản phẩm 2 cột mobile / 4 cột desktop */}
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="h-72 animate-pulse rounded-3xl border border-[#E6E2D8] bg-[#F3F1EC]"
              />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#CFC9BC] bg-white px-6 py-12 text-center">
            <LhuMascot mood="empty" size="md" />
            <p className="font-display mt-3 text-base font-extrabold text-[#141413]">
              Chưa tìm thấy món đúng bộ lọc này
            </p>
            <p className="mt-1 text-xs text-[#575550]">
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
              className="mt-4 rounded-full bg-[#141413] px-5 py-2.5 text-xs font-bold text-[#FAF9F6] transition hover:bg-[#FF5A1F]"
            >
              Xem tất cả món đang mở
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {products.map((product) => (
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

      {/* 4. Thanh Giỏ hàng nổi (Floating Cart Bar) có NumberFlow lăn số cơ học */}
      {totals.itemsCount > 0 && (
        <div className="fixed inset-x-3.5 bottom-[74px] z-30 mx-auto max-w-md md:bottom-6 md:left-1/2 md:right-auto md:w-full md:-translate-x-1/2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("tap");
              setCartOpen(true);
            }}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#16213E] px-4 py-3 text-[#FAF9F5] shadow-[0_18px_40px_-12px_rgba(22,33,62,0.55)] transition hover:bg-[#0E172E] active:scale-[0.98]"
          >
            <div className="flex items-center gap-3">
              <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[#D85A2A] text-white">
                <ShoppingBag size={20} weight="fill" aria-hidden="true" />
                <span className="font-mono-code absolute -right-1.5 -top-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full border-2 border-[#16213E] bg-[#FAF9F5] px-1 text-[10px] font-extrabold text-[#16213E]">
                  <NumberFlow value={totals.itemsCount} />
                </span>
              </span>
              <div className="text-left leading-tight">
                <span className="block text-[11px] font-medium text-[#CFC9BC]">
                  Giỏ hàng LHU Mini Mart
                </span>
                <span className="font-mono-code text-sm font-extrabold text-white">
                  <NumberFlow value={totals.finalTotalVnd} format={{ useGrouping: true }} suffix="đ" />
                </span>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 rounded-xl bg-white/12 px-3 py-2 text-xs font-extrabold text-white">
              Xem giỏ
              <ArrowRight size={14} weight="bold" />
            </span>
          </button>
        </div>
      )}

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
