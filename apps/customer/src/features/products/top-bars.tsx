"use client";

import type { Campus, DeliverySlot } from "@lhu-mini-mart/shared-types";
import {
  CaretDown,
  CheckCircle,
  ClockCountdown,
  LockKey,
  MagnifyingGlass,
  MapPin,
  Sparkle,
  X,
} from "@phosphor-icons/react";
import { useState } from "react";
import { Drawer } from "vaul";
import { openAiAssistant, openCommandSearch } from "@/components/app-shell";
import { triggerHaptic } from "@/lib/haptics";

interface TopBarsProps {
  campuses: Campus[];
  selectedCampusId: string | null;
  onSelectCampus: (campusId: string) => void;
  activeSlot: DeliverySlot | null;
  minsLeft: number | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
}

export function TopBars({
  campuses,
  selectedCampusId,
  onSelectCampus,
  activeSlot,
  minsLeft,
  searchQuery,
  onSearchChange,
}: TopBarsProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const cutoffTime = activeSlot?.order_cutoff_at ?? "11:30";
  const selectedCampus = campuses.find((c) => c.id === selectedCampusId);

  return (
    <section aria-label="Chọn cơ sở và tìm kiếm nhanh" className="space-y-2.5">
      <div className="grid gap-2.5 sm:grid-cols-12">
        {/* 1. Thanh chọn cơ sở nhận hàng (mở Vaul Bottom Sheet) */}
        <div className="sm:col-span-5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("tap");
              setPickerOpen(true);
            }}
            aria-label="Chọn cơ sở Đại học Lạc Hồng nhận hàng"
            className="clay-surface flex h-11 w-full items-center justify-between gap-2 rounded-2xl border border-[#D8E2EE] bg-[#FAF9F5] px-3.5 text-left transition hover:border-[#16213E] sm:h-12"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FFF1EB] text-[#D85A2A]">
                <MapPin size={17} weight="fill" aria-hidden="true" />
              </span>
              <span className="min-w-0 leading-tight">
                <span className="font-mono-code block text-[10px] font-bold uppercase tracking-wider text-[#52607A]">
                  TRẠM NHẬN HÀNG LHU
                </span>
                <span className="flex items-center gap-1 text-[13px] font-extrabold text-[#16213E]">
                  <span className="truncate">
                    {selectedCampus
                      ? `Cơ sở ${selectedCampus.short_code} · ${selectedCampus.name.replace(/^Cơ sở \w+\s*/, "") || "LHU"}`
                      : "Chọn cơ sở nhận hàng"}
                  </span>
                  <CaretDown size={13} weight="bold" className="shrink-0 text-[#575550]" />
                </span>
              </span>
            </span>

            <span className="font-mono-code inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FFF1EB] px-2.5 py-1 text-[11px] font-bold text-[#C93F0C] sm:hidden">
              <ClockCountdown size={12} weight="fill" />
              {minsLeft !== null && minsLeft > 0 ? `${minsLeft}p` : cutoffTime}
            </span>
          </button>
        </div>

        {/* 2. Thanh Tìm kiếm trực tiếp + nút Ctrl+K & Hỏi AI */}
        <div className="relative flex items-center sm:col-span-7">
          <MagnifyingGlass
            size={17}
            weight="bold"
            className="pointer-events-none absolute left-3.5 text-[#575550]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm cơm tấm, bánh mì, trà đào, bút bi..."
            aria-label="Tìm món ăn, nước uống hoặc đồ dùng học tập"
            className="clay-surface h-11 w-full rounded-2xl border border-[#D8E2EE] bg-[#FAF9F5] pl-10 pr-28 text-sm text-[#16213E] placeholder:text-[#8492A6] focus:border-[#D85A2A] focus:bg-white focus:outline-none sm:h-12"
          />
          <div className="absolute right-1.5 flex items-center gap-1">
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Xóa từ khóa tìm kiếm"
                className="flex h-8 w-8 items-center justify-center rounded-xl text-[#8C8982] hover:bg-[#F3F1EC] hover:text-[#141413]"
              >
                <X size={14} weight="bold" />
              </button>
            )}
            <button
              type="button"
              onClick={openCommandSearch}
              className="hidden h-9 items-center rounded-xl border border-[#E6E2D8] bg-[#FAF9F6] px-2 text-[11px] font-bold text-[#575550] hover:border-[#141413] hover:text-[#141413] md:inline-flex"
              title="Mở bảng tìm nhanh (Ctrl+K)"
            >
              ⌘K
            </button>
            <button
              type="button"
              onClick={openAiAssistant}
              className="inline-flex h-8 items-center gap-1 rounded-xl bg-[#FFF1EB] px-2.5 text-xs font-extrabold text-[#B84217] transition hover:bg-[#D85A2A] hover:text-white active:scale-95 sm:h-9"
            >
              <Sparkle size={14} weight="fill" aria-hidden="true" />
              <span>Hỏi AI</span>
            </button>
          </div>
        </div>
      </div>

      {/* Vaul Bottom Sheet chọn 9 cơ sở Đại học Lạc Hồng */}
      <Drawer.Root open={pickerOpen} onOpenChange={setPickerOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-50 bg-[#141413]/55 backdrop-blur-xs" />
          <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-lg rounded-t-[28px] border-t border-[#E6E2D8] bg-[#FAF9F6] px-5 pb-7 pt-3 shadow-2xl focus:outline-none">
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-[#CFC9BC]" />
            <div className="flex items-center justify-between">
              <div>
                <Drawer.Title className="font-display text-base font-extrabold text-[#141413]">
                  Chọn cơ sở nhận hàng LHU
                </Drawer.Title>
                <p className="mt-0.5 text-xs text-[#575550]">
                  Nhận gọn tại trạm cổng chính (Ngăn A–F) trong đợt {cutoffTime}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Đóng chọn cơ sở"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F3F1EC] text-[#575550]"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {campuses.map((campus) => {
                const isLocked = campus.status !== "ACTIVE";
                const isSelected = selectedCampusId === campus.id;
                return (
                  <button
                    key={campus.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() => {
                      triggerHaptic("success");
                      onSelectCampus(campus.id);
                      setPickerOpen(false);
                    }}
                    className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 text-left transition ${
                      isLocked
                        ? "cursor-not-allowed border-[#EFECE4] bg-[#F3F1EC]/70 text-[#8C8982]"
                        : isSelected
                          ? "border-[#FF5A1F] bg-[#FFF1EB] text-[#141413] shadow-2xs"
                          : "border-[#E6E2D8] bg-white text-[#141413] hover:border-[#141413]"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-display text-sm font-extrabold">
                        Cơ sở {campus.short_code}
                      </p>
                      <p className="truncate text-[11px] text-[#575550]">{campus.name}</p>
                    </div>
                    {isLocked ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E6E2D8]/80 px-2 py-0.5 text-[10px] font-bold text-[#575550]">
                        <LockKey size={11} weight="fill" />
                        Sắp mở
                      </span>
                    ) : isSelected ? (
                      <CheckCircle size={20} weight="fill" className="shrink-0 text-[#FF5A1F]" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </section>
  );
}
