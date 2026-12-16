"use client";

import type { BudgetFilterTier, DeliverySlot } from "@lhu-mini-mart/shared-types";
import NumberFlow from "@number-flow/react";
import {
  ArrowCounterClockwise,
  ClockCountdown,
  Fire,
  PencilRuler,
  Wallet,
} from "@phosphor-icons/react";
import { LhuMascot } from "@/components/lhu-mascot";
import { BienHoaWeatherPill } from "@/features/products/bien-hoa-weather-pill";
import { triggerHaptic } from "@/lib/haptics";

interface StorefrontHeroBentoProps {
  activeSlot: DeliverySlot | null;
  minsLeft: number | null;
  selectedBudget: BudgetFilterTier | null;
  onSelectBudget: (tier: BudgetFilterTier | null) => void;
  examModeActive: boolean;
  onToggleExamMode: () => void;
  onQuickReorder: () => void;
  reordering: boolean;
  onSelectCategorySlug: (slug: string | null) => void;
}

const BUDGET_CHIPS: Array<{ tier: BudgetFilterTier; label: string }> = [
  { tier: "UNDER_20K", label: "Dưới 20k" },
  { tier: "FROM_20K_TO_35K", label: "20k–35k" },
  { tier: "END_OF_MONTH", label: "Cuối tháng" },
];

/**
 * Warm Editorial Compact Strip — Không có khối đen đặc đè màn hình.
 * Nền kem ấm #FAF9F5 nổi trên canvas Xanh Băng #EDF3FA,
 * tối ưu Above-the-Fold để cả Mobile & Desktop đều thấy ngay sản phẩm đầu tiên.
 */
export function StorefrontHeroBento({
  activeSlot,
  minsLeft,
  selectedBudget,
  onSelectBudget,
  examModeActive,
  onToggleExamMode,
  onQuickReorder,
  reordering,
  onSelectCategorySlug,
}: StorefrontHeroBentoProps) {
  const cutoffTime = activeSlot?.order_cutoff_at ?? "11:30";

  return (
    <section aria-label="Thông tin đợt giao và lối tắt nhanh" className="space-y-2.5">
      {/* Editorial Strip kem trắng ấm (Mobile ~76px, Desktop ~94px) */}
      <div className="clay-surface rounded-2xl border border-[#D8E2EE] bg-[#FAF9F5] px-3.5 py-3 sm:px-5 sm:py-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <LhuMascot
              mood={examModeActive ? "exam" : "happy"}
              size="sm"
              className="shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono-code inline-flex items-center gap-1 rounded-md border border-[#F6DCA8] bg-[#FEF6E7] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#9A5E0A]">
                  <ClockCountdown size={12} weight="fill" className="text-[#D98A1F]" />
                  {activeSlot?.label ?? "Đợt Trưa"} // {cutoffTime}
                  {minsLeft !== null && minsLeft > 0 && (
                    <span className="inline-flex items-center">
                      · <NumberFlow value={minsLeft} />p
                    </span>
                  )}
                </span>
                <span className="font-mono-code hidden rounded-md border border-[#D8E2EE] bg-white px-2 py-0.5 text-[10px] font-bold text-[#52607A] sm:inline-flex">
                  [0% ĐỘI GIÁ · NGĂN A–F]
                </span>
                <BienHoaWeatherPill onSelectCategorySlug={onSelectCategorySlug} />
              </div>

              <h1 className="font-display mt-1 truncate text-[15px] font-extrabold tracking-tight text-[#16213E] sm:text-lg">
                Giá gốc tại quán · Giao tận 9 cơ sở LHU
              </h1>
            </div>
          </div>

          {/* 2 nút hành động gọn trên Desktop */}
          <div className="hidden shrink-0 items-center gap-2 md:flex">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("tap");
                onToggleExamMode();
              }}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-extrabold transition active:scale-95 ${
                examModeActive
                  ? "border-[#E4785B] bg-[#E4785B] text-white shadow-xs"
                  : "border-[#F8CFC3] bg-[#FFF2EE] text-[#B84C32] hover:border-[#E4785B]"
              }`}
            >
              <PencilRuler size={15} weight="duotone" />
              Phòng thi
            </button>

            <button
              type="button"
              disabled={reordering}
              onClick={() => {
                triggerHaptic("tap");
                onQuickReorder();
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D8E2EE] bg-white px-3.5 text-xs font-extrabold text-[#16213E] shadow-2xs transition hover:border-[#16213E] active:scale-95 disabled:opacity-60"
            >
              <ArrowCounterClockwise size={15} weight="duotone" className="text-[#D85A2A]" />
              {reordering ? "Đang tải..." : "Đặt lại đơn quen"}
            </button>
          </div>
        </div>
      </div>

      {/* 1 hàng chip hành động & lọc túi tiền vuốt ngang siêu gọn (36px) */}
      <div className="no-scrollbar -mx-3.5 flex items-center gap-1.5 overflow-x-auto px-3.5 sm:mx-0 sm:flex-wrap sm:px-0">
        <button
          type="button"
          onClick={() => {
            triggerHaptic("tap");
            onToggleExamMode();
          }}
          className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition active:scale-95 md:hidden ${
            examModeActive
              ? "border-[#E4785B] bg-[#E4785B] text-white"
              : "border-[#F8CFC3] bg-[#FFF2EE] text-[#B84C32]"
          }`}
        >
          <PencilRuler size={14} weight="duotone" />
          Phòng thi
        </button>

        <button
          type="button"
          disabled={reordering}
          onClick={() => {
            triggerHaptic("tap");
            onQuickReorder();
          }}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#D8E2EE] bg-[#FAF9F5] px-3 text-xs font-bold text-[#16213E] transition active:scale-95 disabled:opacity-60 md:hidden"
        >
          <ArrowCounterClockwise size={14} weight="duotone" className="text-[#D85A2A]" />
          {reordering ? "Đang tải..." : "Đặt lại"}
        </button>

        {BUDGET_CHIPS.map((chip) => {
          const active = selectedBudget === chip.tier;
          return (
            <button
              key={chip.tier}
              type="button"
              onClick={() => {
                triggerHaptic("tap");
                onSelectBudget(active ? null : chip.tier);
              }}
              className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition active:scale-95 ${
                active
                  ? "border-[#D85A2A] bg-[#D85A2A] text-white shadow-2xs"
                  : "border-[#D8E2EE] bg-[#FAF9F5] text-[#52607A] hover:border-[#16213E] hover:text-[#16213E]"
              }`}
            >
              {chip.tier === "END_OF_MONTH" ? (
                <Fire size={13} weight="fill" className={active ? "text-white" : "text-[#D85A2A]"} />
              ) : (
                <Wallet size={13} weight="duotone" />
              )}
              {chip.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
