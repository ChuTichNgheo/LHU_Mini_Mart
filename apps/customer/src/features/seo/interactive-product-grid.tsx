"use client";

import type { Category, Product } from "@lhu-mini-mart/shared-types";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useCart } from "@/features/cart/cart-context";
import { useFeatureFlags } from "@/features/config/feature-flags-context";
import { ProductCard } from "@/features/products/product-card";
import { ProductQuickSheet } from "@/features/products/product-quick-sheet";
import { trackAddToCart } from "@/lib/analytics";

interface InteractiveProductGridProps {
  products: Product[];
  categories: Category[];
}

export function InteractiveProductGrid({
  products,
  categories,
}: InteractiveProductGridProps) {
  const { flags } = useFeatureFlags();
  const { items, addItem, updateQty, openCart } = useCart();
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);

  const visibleProducts = useMemo(
    () =>
      products.filter(
        (p) => flags.enable_student_shop || p.source_type !== "STUDENT_SHOP"
      ),
    [products, flags.enable_student_shop]
  );

  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const qtyByProductId = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of items) {
      map.set(line.product.id, line.qty);
    }
    return map;
  }, [items]);

  function handleQuickAdd(product: Product) {
    addItem(product, 1);
    trackAddToCart(product, 1);
    toast.success(`Đã thêm ${product.name}`, {
      action: { label: "Xem giỏ", onClick: () => openCart() },
    });
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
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

      <ProductQuickSheet
        product={activeProduct}
        category={activeProduct ? categoryById.get(activeProduct.category_id) : undefined}
        open={activeProduct !== null}
        onOpenChange={(open) => {
          if (!open) setActiveProduct(null);
        }}
        onConfirmAdd={(p, qty, note) => {
          addItem(p, qty, note || undefined);
          trackAddToCart(p, qty);
          toast.success(`Đã thêm ${qty} × ${p.name}`, {
            action: { label: "Xem giỏ", onClick: () => openCart() },
          });
        }}
      />
    </>
  );
}
