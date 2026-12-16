"use client";

import type { DeliveryMode, OrderStatus } from "@lhu-mini-mart/shared-types";
import {
  CheckCircle,
  CookingPot,
  Handshake,
  MapPinArea,
  Moped,
  Receipt,
  WarningCircle,
} from "@phosphor-icons/react";

export interface TrackerStepMeta {
  key: string;
  label: string;
  shortLabel: string;
}

export const STATION_TRACKER_STEPS: readonly TrackerStepMeta[] = [
  { key: "PLACED", label: "Đặt đơn", shortLabel: "Đặt đơn" },
  { key: "PREPARING", label: "Quán làm", shortLabel: "Quán làm" },
  { key: "COLLECTING", label: "Đang gom", shortLabel: "Đang gom" },
  { key: "AT_STATION", label: "Trạm A–F", shortLabel: "Trạm A–F" },
  { key: "COMPLETED", label: "Đã nhận", shortLabel: "Đã nhận" },
] as const;

export const MEETUP_TRACKER_STEPS: readonly TrackerStepMeta[] = [
  { key: "PLACED", label: "Đã đặt", shortLabel: "Đã đặt" },
  { key: "HANDOVER", label: "SV giao trực tiếp", shortLabel: "SV giao" },
  { key: "COMPLETED", label: "Xác nhận 2 chiều", shortLabel: "Hoàn tất" },
] as const;

/**
 * Trả về chỉ số nấc hiện tại (0-based) cho thanh Live Order Tracker 5 nấc.
 * Trả về -1 nếu đơn đã bị hủy (CANCELLED).
 */
export function getStationTrackerStep(status: OrderStatus): number {
  switch (status) {
    case "PENDING_PAYMENT":
    case "CONFIRMED":
      return 0;
    case "PREPARING":
      return 1;
    case "COLLECTING":
      return 2;
    case "AT_STATION":
    case "FALLBACK_DROPPED":
      return 3;
    case "COMPLETED":
      return 4;
    case "CANCELLED":
      return -1;
  }
}

/**
 * Trả về chỉ số nấc hiện tại (0-based) cho đơn tự giao sân trường CAMPUS_MEETUP (3 nấc).
 */
export function getMeetupTrackerStep(
  status: OrderStatus,
  sellerHandedOver: boolean,
  buyerConfirmed: boolean
): number {
  if (status === "CANCELLED") return -1;
  if (status === "COMPLETED" || buyerConfirmed) return 2;
  if (sellerHandedOver || status === "PREPARING" || status === "AT_STATION") return 1;
  return 0;
}

interface OrderTrackerProps {
  orderStatus: OrderStatus;
  deliveryMode: DeliveryMode;
  sellerHandedOver?: boolean;
  buyerConfirmed?: boolean;
}

const STATION_ICONS = [Receipt, CookingPot, Moped, MapPinArea, CheckCircle] as const;
const MEETUP_ICONS = [Receipt, Handshake, CheckCircle] as const;

export function OrderTracker({
  orderStatus,
  deliveryMode,
  sellerHandedOver = false,
  buyerConfirmed = false,
}: OrderTrackerProps) {
  const isMeetup = deliveryMode === "CAMPUS_MEETUP";
  const steps = isMeetup ? MEETUP_TRACKER_STEPS : STATION_TRACKER_STEPS;
  const icons = isMeetup ? MEETUP_ICONS : STATION_ICONS;
  const currentIdx = isMeetup
    ? getMeetupTrackerStep(orderStatus, sellerHandedOver, buyerConfirmed)
    : getStationTrackerStep(orderStatus);

  if (currentIdx === -1) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-[#F8CFC3] bg-[#FFF2EE] px-3 py-2 text-xs font-bold text-[#B84C32]">
        <WarningCircle size={16} weight="duotone" aria-hidden="true" />
        Đơn hàng đã hủy — suất giữ chỗ đã được hoàn lại.
      </div>
    );
  }

  const progressPercent = Math.round((currentIdx / (steps.length - 1)) * 100);

  return (
    <div aria-label="Tiến trình đơn hàng" className="rounded-2xl border border-[#D8E2EE] bg-[#EDF3FA]/60 px-3 py-3 sm:px-4">
      <div className="relative">
        {/* Đường nối nền */}
        <div
          className="absolute left-4 right-4 top-3.5 h-1 rounded-full bg-[#D8E2EE]"
          aria-hidden="true"
        />
        {/* Đường nối tiến độ */}
        <div
          className="absolute left-4 top-3.5 h-1 rounded-full bg-[#D85A2A] transition-all duration-500"
          style={{ width: `calc((100% - 2rem) * ${progressPercent / 100})` }}
          aria-hidden="true"
        />

        <ol
          className={`relative grid ${isMeetup ? "grid-cols-3" : "grid-cols-5"} gap-1`}
        >
          {steps.map((step, idx) => {
            const Icon = icons[idx];
            const isDone = idx < currentIdx;
            const isActive = idx === currentIdx;
            return (
              <li key={step.key} className="flex flex-col items-center text-center">
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition ${
                    isActive
                      ? "border-[#D85A2A] bg-[#D85A2A] text-white shadow-xs ring-4 ring-[#D85A2A]/15"
                      : isDone
                        ? "border-[#16213E] bg-[#16213E] text-[#FAF9F5]"
                        : "border-[#C2D1E3] bg-[#FAF9F5] text-[#8492A6]"
                  }`}
                >
                  <Icon size={14} weight={isActive || isDone ? "fill" : "duotone"} aria-hidden="true" />
                </span>
                <span
                  className={`mt-1.5 text-[10px] leading-tight sm:text-[11px] ${
                    isActive
                      ? "font-extrabold text-[#B84217]"
                      : isDone
                        ? "font-bold text-[#16213E]"
                        : "font-medium text-[#8492A6]"
                  }`}
                >
                  {step.shortLabel}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
