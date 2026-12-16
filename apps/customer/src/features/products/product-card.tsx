"use client";

import type { Category, Product } from "@lhu-mini-mart/shared-types";
import NumberFlow from "@number-flow/react";
import {
  BowlFood,
  Fire,
  Minus,
  Plus,
  Star,
  Storefront,
} from "@phosphor-icons/react";
import Link from "next/link";
import { resolveCategoryVisual } from "@/components/category-tokens";
import { formatVnd } from "@/features/cart/cart-logic";
import { triggerHaptic } from "@/lib/haptics";

interface ProductCardProps {
  product: Product;
  category?: Category;
  qtyInCart: number;
  onOpenDetail: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onUpdateQty: (productId: string, nextQty: number) => void;
}

/**
 * Thẻ sản phẩm Warm Cream nổi trên nền Cool Blueprint,
 * tích hợp 3D Clay Isometric fallback + Technical Mono tags chuẩn CYAN MART / OmniFlow.
 */
export function ProductCard({
  product,
  category,
  qtyInCart,
  onOpenDetail,
  onQuickAdd,
  onUpdateQty,
}: ProductCardProps) {
  const isPartnerFood = product.source_type === "PARTNER_FOOD";
  const visual = resolveCategoryVisual(category?.slug ?? product.name);
  const rating = product.rating_avg ?? 4.9;
  const soldToday = product.sold_today ?? 0;

  return (
    <article className="clay-surface group relative flex flex-col overflow-hidden rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] transition duration-200 hover:-translate-y-0.5 hover:border-[#16213E]/35">
      {/* Header mono mảnh phía trên ảnh */}
      <div className="flex items-center justify-between gap-1.5 px-3 pt-2.5">
        <span
          className={`font-mono-code inline-flex items-center gap-1 truncate rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${
            isPartnerFood
              ? "border-[#F6DCA8] bg-[#FEF6E7] text-[#9A5E0A]"
              : "border-[#D8E2EE] bg-white text-[#52607A]"
          }`}
        >
          {isPartnerFood ? (
            <>
              <BowlFood size={11} weight="fill" className="shrink-0 text-[#D98A1F]" />
              <span>QUÁN · 0%</span>
            </>
          ) : (
            <>
              <Storefront size={11} weight="duotone" className="shrink-0 text-[#1F7A72]" />
              <span>{product.sku ?? "KHO LHU"}</span>
            </>
          )}
        </span>

        <span className="font-mono-code inline-flex shrink-0 items-center gap-0.5 rounded-md border border-[#D8E2EE] bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#16213E]">
          <Star size={10} weight="fill" className="text-[#D98A1F]" />
          {rating.toFixed(1)}
        </span>
      </div>

      {/* Khu vực ảnh 4:3 — Ảnh thật hoặc 3D Clay Isometric sắc nét */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          triggerHaptic("tap");
          onOpenDetail(product);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenDetail(product);
          }
        }}
        className="relative mx-2.5 mt-2 aspect-[4/3] cursor-pointer overflow-hidden rounded-2xl bg-[#FAF9F5]"
      >
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]"
          />
        ) : (
          <img
            src={visual.clayImage}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-contain p-1 transition duration-300 group-hover:scale-[1.05]"
          />
        )}

        {isPartnerFood && soldToday > 0 && (
          <span className="font-mono-code absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-full border border-[#F6DCA8] bg-white/92 px-2 py-0.5 text-[10px] font-bold text-[#9A5E0A] shadow-2xs backdrop-blur-xs">
            <Fire size={10} weight="fill" className="text-[#D85A2A]" />
            {soldToday} đã đặt
          </span>
        )}
      </div>

      {/* Nội dung thẻ */}
      <div className="flex flex-1 flex-col p-3 pt-2.5">
        <Link
          href={`/san-pham/${product.slug ?? product.id}`}
          className="text-left"
        >
          <h3 className="font-display line-clamp-2 text-[13.5px] font-extrabold leading-snug text-[#16213E] group-hover:text-[#D85A2A] sm:text-[14px]">
            {product.name}
          </h3>
          {product.description && (
            <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#52607A]">
              {product.description}
            </p>
          )}
        </Link>

        {/* Preview chip ghi chú nhanh hoặc tag */}
        {isPartnerFood && product.quick_notes && product.quick_notes.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1">
            {product.quick_notes.slice(0, 2).map((note) => (
              <span
                key={note}
                className="rounded-md border border-[#E5E2D9] bg-[#F1EFE9] px-1.5 py-0.5 text-[10px] font-semibold text-[#52607A]"
              >
                {note}
              </span>
            ))}
          </div>
        ) : !isPartnerFood && product.tags && product.tags.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1">
            {product.tags.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${visual.badgeClass}`}
              >
                {tag}
              </span>
            ))}
          </div>
        ) : null}

        {/* Chân thẻ: Giá mono đậm + Nút + 1 chạm màu theo ngành hàng */}
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div>
            <p className="font-mono-code text-[15px] font-extrabold tracking-tight text-[#16213E]">
              {formatVnd(product.base_price)}
            </p>
            <p className="text-[10px] font-medium text-[#8492A6]">
              {isPartnerFood ? "Đợt 11:30" : "Giao kèm đơn"}
            </p>
          </div>

          {qtyInCart === 0 ? (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("success");
                onQuickAdd(product);
              }}
              aria-label={`Thêm ${product.name} vào giỏ`}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-xs transition active:scale-90 sm:h-10 sm:w-10 ${visual.ctaBgClass}`}
            >
              <Plus size={17} weight="bold" aria-hidden="true" />
            </button>
          ) : (
            <div className="flex h-9 items-center gap-0.5 rounded-xl bg-[#16213E] px-1 text-white sm:h-10">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("tap");
                  onUpdateQty(product.id, qtyInCart - 1);
                }}
                aria-label={`Giảm số lượng ${product.name}`}
                className="flex h-7 w-7 items-center justify-center rounded-lg transition hover:bg-white/15 active:scale-90 sm:h-8 sm:w-8"
              >
                <Minus size={13} weight="bold" />
              </button>
              <span className="font-mono-code min-w-[18px] text-center text-xs font-extrabold">
                <NumberFlow value={qtyInCart} />
              </span>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("tap");
                  onUpdateQty(product.id, qtyInCart + 1);
                }}
                aria-label={`Tăng số lượng ${product.name}`}
                className="flex h-7 w-7 items-center justify-center rounded-lg transition hover:bg-white/15 active:scale-90 sm:h-8 sm:w-8"
              >
                <Plus size={13} weight="bold" />
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
