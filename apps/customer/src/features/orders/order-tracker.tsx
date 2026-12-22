"use client";

import type { DeliveryMode, OrderStatus } from "@lhu-mini-mart/shared-types";
import {
  AlertCircle,
  Bike,
  CheckCircle2,
  ChefHat,
  Handshake,
  MapPin,
  Receipt,
} from "lucide-react";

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

const STATION_ICONS = [Receipt, ChefHat, Bike, MapPin, CheckCircle2] as const;
const MEETUP_ICONS = [Receipt, Handshake, CheckCircle2] as const;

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
      <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
        <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
        Đơn hàng đã hủy — suất giữ chỗ đã được hoàn lại.
      </div>
    );
  }

  const progressPercent = Math.round((currentIdx / (steps.length - 1)) * 100);

  return (
    <div
      aria-label="Tiến trình đơn hàng"
      className="rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 py-3 sm:px-4"
    >
      <div className="relative">
        <div
          className="absolute left-4 right-4 top-3.5 h-1 rounded-full bg-[#E2E8F0]"
          aria-hidden="true"
        />
        <div
          className="absolute left-4 top-3.5 h-1 rounded-full bg-[#0A4396] transition-all duration-500"
          style={{ width: `calc((100% - 2rem) * ${progressPercent / 100})` }}
          aria-hidden="true"
        />

        <ol className={`relative grid ${isMeetup ? "grid-cols-3" : "grid-cols-5"} gap-1`}>
          {steps.map((step, idx) => {
            const Icon = icons[idx];
            const isDone = idx < currentIdx;
            const isActive = idx === currentIdx;
            return (
              <li key={step.key} className="flex flex-col items-center text-center">
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition ${
                    isActive
                      ? "border-[#0A4396] bg-[#0A4396] text-white ring-4 ring-[#EBF3FF]"
                      : isDone
                        ? "border-[#0A4396] bg-[#EBF3FF] text-[#0A4396]"
                        : "border-[#CBD5E1] bg-white text-[#94A3B8]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </span>
                <span
                  className={`mt-1.5 text-[10px] leading-tight sm:text-[11px] ${
                    isActive
                      ? "font-bold text-[#0A4396]"
                      : isDone
                        ? "font-semibold text-[#111827]"
                        : "font-medium text-[#64748B]"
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
