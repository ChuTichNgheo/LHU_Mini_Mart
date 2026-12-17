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
  layout?: "grid" | "list";
  onOpenDetail: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onUpdateQty: (productId: string, nextQty: number) => void;
}

/**
 * Thẻ sản phẩm Warm Cream tối giản (chuẩn Mobile Above-the-Fold):
 * - Bỏ hàng badge trắng thừa phía trên ảnh (đưa QUÁN·0% và ★ lên góc ảnh).
 * - Bỏ tag ghi chú (Không hành, Ít cơm) — giữ gọn trong Quick Sheet & Cart Drawer.
 * - Bỏ dòng lặp "Đợt 11:30" dưới giá tiền.
 * - Hỗ trợ chế độ 2 cột siêu gọn ("grid") và 1 cột ngang ("list") trên mobile.
 */
export function ProductCard({
  product,
  category,
  qtyInCart,
  layout = "grid",
  onOpenDetail,
  onQuickAdd,
  onUpdateQty,
}: ProductCardProps) {
  const isPartnerFood = product.source_type === "PARTNER_FOOD";
  const isStudentShop = product.source_type === "STUDENT_SHOP";
  const visual = resolveCategoryVisual(category?.slug ?? product.name);
  const rating = product.rating_avg ?? 4.9;
  const soldToday = product.sold_today ?? 0;

  const sourceLabel = isPartnerFood
    ? "QUÁN · 0%"
    : isStudentShop
      ? "SHOP SV"
      : (product.sku ?? "KHO LHU");

  const quantityControl =
    qtyInCart === 0 ? (
      <button
        type="button"
        onClick={() => {
          triggerHaptic("success");
          onQuickAdd(product);
        }}
        aria-label={`Thêm ${product.name} vào giỏ`}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-xs transition active:scale-90 sm:h-9 sm:w-9 ${visual.ctaBgClass}`}
      >
        <Plus size={16} weight="bold" aria-hidden="true" />
      </button>
    ) : (
      <div className="flex h-8 shrink-0 items-center gap-0.5 rounded-xl bg-[#16213E] px-1 text-white sm:h-9">
        <button
          type="button"
          onClick={() => {
            triggerHaptic("tap");
            onUpdateQty(product.id, qtyInCart - 1);
          }}
          aria-label={`Giảm số lượng ${product.name}`}
          className="flex h-6 w-6 items-center justify-center rounded-lg transition hover:bg-white/15 active:scale-90 sm:h-7 sm:w-7"
        >
          <Minus size={12} weight="bold" />
        </button>
        <span className="font-mono-code min-w-[16px] text-center text-xs font-extrabold">
          <NumberFlow value={qtyInCart} />
        </span>
        <button
          type="button"
          onClick={() => {
            triggerHaptic("tap");
            onUpdateQty(product.id, qtyInCart + 1);
          }}
          aria-label={`Tăng số lượng ${product.name}`}
          className="flex h-6 w-6 items-center justify-center rounded-lg transition hover:bg-white/15 active:scale-90 sm:h-7 sm:w-7"
        >
          <Plus size={12} weight="bold" />
        </button>
      </div>
    );

  // Chế độ 1 cột ngang (List View trên mobile; tự động về thẻ dọc trên md+)
  if (layout === "list") {
    return (
      <article className="clay-surface group relative flex flex-row items-stretch gap-3 overflow-hidden rounded-2xl border border-[#E6DFD3] bg-white p-2.5 transition duration-200 hover:border-[#16213E]/35 md:flex-col md:gap-0 md:rounded-3xl md:p-0">
        {/* Ảnh vuông bên trái (mobile) */}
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
          className="relative h-[92px] w-[92px] shrink-0 cursor-pointer overflow-hidden rounded-xl bg-[#F8F5EF] md:mx-2 md:mt-2 md:aspect-[4/3] md:h-auto md:w-auto md:rounded-2xl"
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

          <span className="font-mono-code absolute bottom-1 left-1 inline-flex items-center gap-0.5 rounded-md bg-white/92 px-1.5 py-0.5 text-[10px] font-bold text-[#16213E] shadow-2xs backdrop-blur-xs">
            <Star size={9} weight="fill" className="text-[#D98A1F]" />
            {rating.toFixed(1)}
          </span>
        </div>

        {/* Nội dung bên phải */}
        <div className="flex min-w-0 flex-1 flex-col justify-between md:p-3 md:pt-2.5">
          <div>
            <div className="mb-1 flex items-center gap-1.5">
              <span
                className={`font-mono-code inline-flex items-center gap-1 truncate rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold ${
                  isPartnerFood
                    ? "border-[#F6DCA8] bg-[#FEF6E7] text-[#9A5E0A]"
                    : "border-[#E6DFD3] bg-[#FAF8F4] text-[#52607A]"
                }`}
              >
                {isPartnerFood ? (
                  <BowlFood size={10} weight="fill" className="shrink-0 text-[#D98A1F]" />
                ) : (
                  <Storefront size={10} weight="duotone" className="shrink-0 text-[#1F7A72]" />
                )}
                <span>{sourceLabel}</span>
              </span>

              {isPartnerFood && soldToday > 0 && (
                <span className="font-mono-code inline-flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-[#9A5E0A]">
                  <Fire size={10} weight="fill" className="text-[#D85A2A]" />
                  {soldToday} đặt
                </span>
              )}
            </div>

            <Link href={`/san-pham/${product.slug ?? product.id}`} className="block text-left">
              <h3 className="font-display line-clamp-1 text-[14px] font-extrabold leading-snug text-[#16213E] group-hover:text-[#D85A2A] md:line-clamp-2">
                {product.name}
              </h3>
              {product.description && (
                <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed text-[#52607A]">
                  {product.description}
                </p>
              )}
            </Link>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="font-mono-code text-[15px] font-extrabold tracking-tight text-[#16213E]">
              {formatVnd(product.base_price)}
            </p>
            {quantityControl}
          </div>
        </div>
      </article>
    );
  }

  // Chế độ 2 cột siêu gọn (Compact Grid mặc định)
  return (
    <article className="clay-surface group relative flex flex-col overflow-hidden rounded-2xl border border-[#E6DFD3] bg-white transition duration-200 hover:-translate-y-0.5 hover:border-[#16213E]/35 sm:rounded-3xl">
      {/* Ảnh 4:3 đưa thẳng lên đầu thẻ, gộp badge QUÁN·0% & ★ 4.9 lên góc ảnh */}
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
        className="relative mx-1.5 mt-1.5 aspect-[4/3] cursor-pointer overflow-hidden rounded-xl bg-[#F8F5EF] sm:mx-2 sm:mt-2 sm:rounded-2xl"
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

        {/* Badge nguồn hàng góc trên-trái ảnh */}
        <span
          className={`font-mono-code absolute left-1.5 top-1.5 inline-flex max-w-[65%] items-center gap-0.5 truncate rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold shadow-2xs backdrop-blur-xs ${
            isPartnerFood
              ? "border-[#F6DCA8] bg-[#FEF6E7]/92 text-[#9A5E0A]"
              : "border-[#E6DFD3] bg-white/92 text-[#52607A]"
          }`}
        >
          {isPartnerFood ? (
            <BowlFood size={10} weight="fill" className="shrink-0 text-[#D98A1F]" />
          ) : (
            <Storefront size={10} weight="duotone" className="shrink-0 text-[#1F7A72]" />
          )}
          <span className="truncate">{sourceLabel}</span>
        </span>

        {/* Badge sao đánh giá góc trên-phải ảnh */}
        <span className="font-mono-code absolute right-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-md border border-[#E6DFD3]/80 bg-white/92 px-1.5 py-0.5 text-[9.5px] font-bold text-[#16213E] shadow-2xs backdrop-blur-xs">
          <Star size={9} weight="fill" className="text-[#D98A1F]" />
          {rating.toFixed(1)}
        </span>

        {/* Social proof góc dưới-trái ảnh */}
        {isPartnerFood && soldToday > 0 && (
          <span className="font-mono-code absolute bottom-1.5 left-1.5 inline-flex items-center gap-0.5 rounded-full border border-[#F6DCA8] bg-white/92 px-1.5 py-0.5 text-[9.5px] font-bold text-[#9A5E0A] shadow-2xs backdrop-blur-xs">
            <Fire size={9} weight="fill" className="text-[#D85A2A]" />
            {soldToday} đã đặt
          </span>
        )}
      </div>

      {/* Nội dung thẻ gọn gàng: Tên món + Giá + Nút + */}
      <div className="flex flex-1 flex-col p-2.5 pt-2 sm:p-3 sm:pt-2.5">
        <Link href={`/san-pham/${product.slug ?? product.id}`} className="text-left">
          <h3 className="font-display line-clamp-2 min-h-[2.45em] text-[13px] font-extrabold leading-snug text-[#16213E] group-hover:text-[#D85A2A] sm:text-[14px]">
            {product.name}
          </h3>
          {product.description && (
            <p className="mt-1 hidden text-[11px] leading-relaxed text-[#52607A] sm:line-clamp-2">
              {product.description}
            </p>
          )}
        </Link>

        {/* Chân thẻ: Giá tiền sạch sẽ (không lặp Đợt 11:30) + Nút + 1 chạm */}
        <div className="mt-auto flex items-center justify-between gap-1.5 pt-2.5">
          <p className="font-mono-code text-[14.5px] font-extrabold tracking-tight text-[#16213E] sm:text-[15px]">
            {formatVnd(product.base_price)}
          </p>

          {quantityControl}
        </div>
      </div>
    </article>
  );
}
