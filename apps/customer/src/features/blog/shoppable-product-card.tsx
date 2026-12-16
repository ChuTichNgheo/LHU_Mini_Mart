"use client";

import type { Product } from "@lhu-mini-mart/shared-types";
import { Plus, ShoppingBagOpen } from "@phosphor-icons/react";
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

/**
 * Thẻ sản phẩm mua ngay 1 chạm nhúng giữa bài viết Shoppable Blog ([[product:slug]]).
 */
export function ShoppableProductCard({ product }: ShoppableProductCardProps) {
  const { addItem } = useCart();
  const visual = resolveCategoryVisual(product.name);
  const slug = product.slug ?? product.id;

  return (
    <div className="my-4 flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#D8E2EE] bg-[#EDF3FA]/65 p-3.5 sm:flex-row sm:items-center">
      <div className="flex min-w-0 items-center gap-3">
        <img
          src={product.image_url || visual.clayImage}
          alt={product.name}
          className="h-16 w-16 shrink-0 rounded-xl border border-[#D8E2EE] bg-[#FAF9F5] object-contain p-1"
        />
        <div className="min-w-0">
          <span className="font-mono-code inline-block rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#52607A]">
            {product.source_type === "PARTNER_FOOD" ? "[QUÁN · 0% ĐỘI GIÁ]" : "[KHO LHU · CÓ SẴN]"}
          </span>
          <Link
            href={`/san-pham/${slug}`}
            className="font-display mt-0.5 block truncate text-sm font-extrabold text-[#16213E] hover:text-[#D85A2A]"
          >
            {product.name}
          </Link>
          <p className="font-mono-code text-sm font-extrabold text-[#D85A2A]">
            {formatVnd(product.base_price)}
          </p>
        </div>
      </div>

      <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
        <Link
          href={`/san-pham/${slug}`}
          className="inline-flex h-10 flex-1 items-center justify-center rounded-xl border border-[#D8E2EE] bg-white px-3 text-xs font-bold text-[#16213E] hover:border-[#16213E] sm:flex-initial"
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
          className="inline-flex h-10 flex-1 items-center justify-center gap-1 rounded-xl bg-[#D85A2A] px-3.5 text-xs font-extrabold text-white transition hover:bg-[#BF481C] active:scale-95 sm:flex-initial"
        >
          <Plus size={14} weight="bold" />
          <ShoppingBagOpen size={14} weight="bold" />
          Thêm ngay
        </button>
      </div>
    </div>
  );
}
