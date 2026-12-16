"use client";

import { CheckCircle, Ticket } from "@phosphor-icons/react";
import { formatVnd } from "@/features/cart/cart-logic";
import type { SuggestedCoupon } from "@/features/products/fallback-catalog-data";
import { triggerHaptic } from "@/lib/haptics";

interface CouponTicketProps {
  coupon: SuggestedCoupon;
  subtotalVnd: number;
  isApplied: boolean;
  disabled?: boolean;
  onApply: (code: string) => void;
}

/**
 * Thẻ Coupon cắt khuyết 2 bên (Notched Ticket) phong cách thương mại 2026.
 */
export function CouponTicket({
  coupon,
  subtotalVnd,
  isApplied,
  disabled = false,
  onApply,
}: CouponTicketProps) {
  const isEligible = subtotalVnd >= coupon.minOrderVnd;
  const missingVnd = Math.max(0, coupon.minOrderVnd - subtotalVnd);

  return (
    <div
      className={`coupon-ticket flex items-stretch overflow-hidden transition ${
        isApplied ? "border-[#FF5A1F] bg-[#FFF8F4]" : ""
      }`}
    >
      {/* Mảnh trái: Mức giảm */}
      <div className="flex w-24 shrink-0 flex-col items-center justify-center border-r border-dashed border-[#DFD9CC] bg-[#FFF1EB] px-2 py-3 text-center">
        <Ticket size={18} weight="duotone" className="text-[#FF5A1F]" aria-hidden="true" />
        <span className="font-mono-code mt-1 text-sm font-extrabold text-[#C93F0C]">
          {coupon.discountLabel}
        </span>
      </div>

      {/* Mảnh phải: Nội dung & nút áp 1 chạm */}
      <div className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="font-mono-code text-xs font-extrabold tracking-wide text-[#141413]">
            {coupon.code}
          </p>
          <p className="truncate text-[11px] font-semibold text-[#575550]">{coupon.headline}</p>
          <p className="mt-0.5 text-[10px] text-[#8C8982]">
            {isEligible
              ? coupon.condition
              : `Thêm ${formatVnd(missingVnd)} để đủ điều kiện`}
          </p>
        </div>

        <button
          type="button"
          disabled={disabled || isApplied || !isEligible}
          onClick={() => {
            triggerHaptic("success");
            onApply(coupon.code);
          }}
          className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-extrabold transition ${
            isApplied
              ? "inline-flex items-center gap-1 bg-[#FFF1EB] text-[#C93F0C]"
              : isEligible
                ? "bg-[#141413] text-[#FAF9F6] hover:bg-[#FF5A1F] active:scale-95"
                : "cursor-not-allowed bg-[#F3F1EC] text-[#8C8982]"
          }`}
        >
          {isApplied ? (
            <>
              <CheckCircle size={13} weight="fill" />
              Đã áp
            </>
          ) : (
            "Áp mã"
          )}
        </button>
      </div>
    </div>
  );
}
