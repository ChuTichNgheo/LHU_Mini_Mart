"use client";

import type { DeliverySlot } from "@lhu-mini-mart/shared-types";
import NumberFlow from "@number-flow/react";
import {
  ArrowCounterClockwise,
  ClockCountdown,
  PencilRuler,
} from "@phosphor-icons/react";
import { LhuMascot } from "@/components/lhu-mascot";
import { BienHoaWeatherPill } from "@/features/products/bien-hoa-weather-pill";
import { triggerHaptic } from "@/lib/haptics";

interface StorefrontHeroBentoProps {
  activeSlot: DeliverySlot | null;
  minsLeft: number | null;
  examModeActive: boolean;
  onToggleExamMode: () => void;
  onQuickReorder: () => void;
  reordering: boolean;
  onSelectCategorySlug: (slug: string | null) => void;
}

/**
 * Compact 1-Row Status & Shortcut Strip (~44px mobile / ~56px desktop).
 * Hiển thị DUY NHẤT 1 lần giờ chốt đợt giao (11:30), không lặp "9 cơ sở LHU",
 * và tách rạch ròi 2 nút lối tắt (Phòng thi / Đặt lại) khỏi hàng bộ lọc danh mục bên dưới.
 */
export function StorefrontHeroBento({
  activeSlot,
  minsLeft,
  examModeActive,
  onToggleExamMode,
  onQuickReorder,
  reordering,
  onSelectCategorySlug,
}: StorefrontHeroBentoProps) {
  const cutoffTime = activeSlot?.order_cutoff_at ?? "11:30";
  const slotShortLabel = (activeSlot?.label ?? "Đợt Trưa").replace(/^Đợt\s+/i, "");

  return (
    <section aria-label="Thông tin đợt giao và lối tắt nhanh">
      <div className="clay-surface flex items-center justify-between gap-2 rounded-2xl border border-[#E6DFD3] bg-white px-2.5 py-2 sm:px-4 sm:py-2.5">
        {/* Cụm trái: Linh vật mini + Giờ đợt giao (duy nhất) + Thời tiết gọn */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          <LhuMascot
            mood={examModeActive ? "exam" : "happy"}
            size="xs"
            className="!h-7 !w-7 shrink-0 sm:!h-9 sm:!w-9"
          />

          <div className="flex min-w-0 items-center gap-1.5">
            <span className="font-mono-code inline-flex shrink-0 items-center gap-1 rounded-md border border-[#F6DCA8] bg-[#FEF6E7] px-1.5 py-0.5 text-[10.5px] font-bold text-[#9A5E0A] sm:px-2 sm:text-[11px]">
              <ClockCountdown size={12} weight="fill" className="shrink-0 text-[#D98A1F]" />
              <span className="sm:hidden">
                {slotShortLabel} · {cutoffTime}
              </span>
              <span className="hidden sm:inline">
                {activeSlot?.label ?? "Đợt Trưa"} · {cutoffTime}
              </span>
              {minsLeft !== null && minsLeft > 0 && (
                <span className="hidden items-center sm:inline-flex">
                  · <NumberFlow value={minsLeft} />p
                </span>
              )}
            </span>

            <BienHoaWeatherPill onSelectCategorySlug={onSelectCategorySlug} compact />

            <span className="hidden truncate text-xs font-bold text-[#52607A] lg:inline">
              · Giá gốc tại quán · 0% đội giá
            </span>
          </div>
        </div>

        {/* Cụm phải: 2 nút lối tắt hành động (tách biệt hẳn khỏi hàng lọc danh mục/giá) */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("tap");
              onToggleExamMode();
            }}
            aria-pressed={examModeActive}
            className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-extrabold transition active:scale-95 sm:h-8 sm:rounded-xl sm:px-3 sm:text-xs ${
              examModeActive
                ? "border-[#E4785B] bg-[#E4785B] text-white shadow-2xs"
                : "border-[#F8CFC3] bg-[#FFF2EE] text-[#B84C32] hover:border-[#E4785B]"
            }`}
          >
            <PencilRuler size={13} weight="duotone" className="shrink-0" />
            <span>Phòng thi</span>
          </button>

          <button
            type="button"
            disabled={reordering}
            onClick={() => {
              triggerHaptic("tap");
              onQuickReorder();
            }}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-dashed border-[#D6CCBC] bg-[#FAF8F4] px-2 text-[11px] font-extrabold text-[#16213E] transition hover:border-[#16213E] active:scale-95 disabled:opacity-60 sm:h-8 sm:rounded-xl sm:px-3 sm:text-xs"
          >
            <ArrowCounterClockwise size={13} weight="bold" className="shrink-0 text-[#D85A2A]" />
            <span className="sm:hidden">{reordering ? "..." : "Đặt lại"}</span>
            <span className="hidden sm:inline">{reordering ? "Đang tải..." : "Đặt lại"}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
