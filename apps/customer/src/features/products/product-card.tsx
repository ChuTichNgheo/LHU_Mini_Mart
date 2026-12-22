"use client";

import type { Category, Product } from "@lhu-mini-mart/shared-types";
import { Plus } from "lucide-react";
import { resolveCategoryVisual } from "@/components/category-tokens";
import { formatVnd } from "@/features/cart/cart-logic";
import { triggerHaptic } from "@/lib/haptics";

interface ProductCardProps {
  product: Product;
  category?: Category;
  qtyInCart: number;
  onOpenDetail: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onUpdateQty?: (productId: string, nextQty: number) => void;
}

/**
 * Thẻ sản phẩm siêu tối giản (Royal Blue Minimalist):
 * - Không viền nặng, không phủ badge lên ảnh.
 * - Ảnh vuông 1:1 bo góc 12px (rounded-xl); không có ảnh hiện nền #F5F7FA + icon nét mảnh.
 * - Tên 2 dòng + Giá in đậm (tabular-nums) bên trái + Nút tròn #FFD600 "+" bên phải.
 * - Khi hết hàng: làm mờ ảnh, hiện dòng "Hết hàng" (#64748B) và làm mờ/vô hiệu nút "+".
 */
export function ProductCard({
  product,
  category,
  qtyInCart,
  onOpenDetail,
  onQuickAdd,
}: ProductCardProps) {
  const visual = resolveCategoryVisual(category?.slug ?? product.name);
  const PlaceholderIcon = visual.icon;
  const isOutOfStock = !product.is_active;

  return (
    <article className="group flex flex-col bg-white">
      {/* Ảnh vuông 1:1 bo tròn 12px — tuyệt đối sạch, không badge đè ảnh */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic("tap");
          onOpenDetail(product);
        }}
        className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#F5F7FA] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A4396]"
      >
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={product.name}
            loading="lazy"
            className={`h-full w-full object-cover transition duration-300 ${
              isOutOfStock ? "opacity-50" : "group-hover:scale-[1.03]"
            }`}
          />
        ) : (
          <div
            className={`flex h-full w-full items-center justify-center ${
              isOutOfStock ? "opacity-45" : ""
            }`}
          >
            <PlaceholderIcon
              className="h-10 w-10 text-[#94A3B8]"
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </div>
        )}
      </button>

      {/* Tên sản phẩm + Giá + Nút Quick-Add #FFD600 */}
      <div className="mt-2 flex flex-1 flex-col">
        <button
          type="button"
          onClick={() => {
            triggerHaptic("tap");
            onOpenDetail(product);
          }}
          className="text-left focus:outline-none"
        >
          <h3 className="line-clamp-2 text-[13px] font-medium leading-snug text-[#111827] transition group-hover:text-[#0A4396] sm:text-sm">
            {product.name}
          </h3>
        </button>

        {isOutOfStock && (
          <p className="mt-0.5 text-[11px] font-medium text-[#64748B]">Hết hàng</p>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <p
            className={`tabular-nums text-[14px] font-bold tracking-tight sm:text-[15px] ${
              isOutOfStock ? "text-[#94A3B8]" : "text-[#111827]"
            }`}
          >
            {formatVnd(product.base_price)}
          </p>

          <button
            type="button"
            disabled={isOutOfStock}
            onClick={() => {
              if (isOutOfStock) return;
              triggerHaptic("success");
              onQuickAdd(product);
            }}
            aria-label={
              isOutOfStock
                ? `${product.name} tạm hết hàng`
                : `Thêm ${product.name} vào giỏ`
            }
            className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
              isOutOfStock
                ? "cursor-not-allowed bg-[#FFD600]/35 text-[#94A3B8]"
                : "bg-[#FFD600] text-[#111827] hover:bg-[#F2C900] active:scale-90"
            }`}
          >
            <Plus className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
            {qtyInCart > 0 && !isOutOfStock && (
              <span className="tabular-nums absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#0A4396] px-1 text-[10px] font-bold text-white">
                {qtyInCart}
              </span>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
