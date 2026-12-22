"use client";

import { CheckCircle2, Ticket } from "lucide-react";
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
        isApplied ? "border-[#0A4396] bg-[#EBF3FF]/40" : ""
      }`}
    >
      <div className="flex w-24 shrink-0 flex-col items-center justify-center border-r border-dashed border-[#E2E8F0] bg-[#EBF3FF] px-2 py-3 text-center">
        <Ticket className="h-4 w-4 text-[#0A4396]" strokeWidth={1.85} aria-hidden="true" />
        <span className="tabular-nums mt-1 text-sm font-bold text-[#0A4396]">
          {coupon.discountLabel}
        </span>
      </div>

      <div className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-wide text-[#111827]">{coupon.code}</p>
          <p className="truncate text-[11px] font-medium text-[#64748B]">{coupon.headline}</p>
          <p className="mt-0.5 text-[10px] text-[#94A3B8]">
            {isEligible ? coupon.condition : `Thêm ${formatVnd(missingVnd)} để đủ điều kiện`}
          </p>
        </div>

        <button
          type="button"
          disabled={disabled || isApplied || !isEligible}
          onClick={() => {
            triggerHaptic("success");
            onApply(coupon.code);
          }}
          className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
            isApplied
              ? "inline-flex items-center gap-1 bg-[#EBF3FF] text-[#0A4396]"
              : isEligible
                ? "bg-[#0A4396] text-white hover:bg-[#08357A] active:scale-95"
                : "cursor-not-allowed bg-[#F5F7FA] text-[#94A3B8]"
          }`}
        >
          {isApplied ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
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
