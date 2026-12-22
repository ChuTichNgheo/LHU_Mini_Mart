"use client";

import type { Product } from "@lhu-mini-mart/shared-types";
import { Plus, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { resolveCategoryVisual } from "@/components/category-tokens";
import { useCart } from "@/features/cart/cart-context";
import { formatVnd } from "@/features/cart/cart-logic";
import { trackAddToCart } from "@/lib/analytics";
import { triggerHaptic } from "@/lib/haptics";

interface ShoppableProductCardProps {
  product: Product;
}

export function ShoppableProductCard({ product }: ShoppableProductCardProps) {
  const { addItem } = useCart();
  const visual = resolveCategoryVisual(product.name);
  const PlaceholderIcon = visual.icon;
  const slug = product.slug ?? product.id;

  return (
    <div className="my-4 flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-3.5 sm:flex-row sm:items-center">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
          {product.image_url ? (
            <img
              src={product.image_url}
              alt={product.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <PlaceholderIcon className="h-6 w-6 text-[#94A3B8]" strokeWidth={1.6} />
          )}
        </div>
        <div className="min-w-0">
          <span className="inline-block rounded-full bg-[#EBF3FF] px-2 py-0.5 text-[10px] font-semibold text-[#0A4396]">
            {product.source_type === "PARTNER_FOOD" ? "Quán đối tác · 0% đội giá" : "Kho LHU · Có sẵn"}
          </span>
          <Link
            href={`/san-pham/${slug}`}
            className="mt-0.5 block truncate text-sm font-bold text-[#111827] hover:text-[#0A4396]"
          >
            {product.name}
          </Link>
          <p className="tabular-nums text-sm font-bold text-[#0A4396]">
            {formatVnd(product.base_price)}
          </p>
        </div>
      </div>

      <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
        <Link
          href={`/san-pham/${slug}`}
          className="inline-flex h-10 flex-1 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111827] hover:border-[#0A4396] sm:flex-initial"
        >
          Chi tiết
        </Link>
        <button
          type="button"
          onClick={() => {
            addItem(product, 1);
            trackAddToCart(product, 1);
            triggerHaptic("success");
            toast.success(`Đã thêm ${product.name} vào giỏ!`);
          }}
          className="inline-flex h-10 flex-1 items-center justify-center gap-1 rounded-xl bg-[#0A4396] px-3.5 text-xs font-semibold text-white transition hover:bg-[#08357A] active:scale-95 sm:flex-initial"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
          <ShoppingBag className="h-3.5 w-3.5" strokeWidth={2} />
          Thêm ngay
        </button>
      </div>
    </div>
  );
}
