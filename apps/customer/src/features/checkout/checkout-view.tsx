"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import type {
  Campus,
  DeliveryMode,
  DeliverySlot,
  Order,
  PaymentMethod,
  PickupStation,
  PickupTicket,
} from "@lhu-mini-mart/shared-types";
import {
  CheckCircle,
  Handshake,
  Lock,
  Money,
  QrCode,
  ShieldCheck,
  Truck,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useApiClient } from "@/components/api-provider";
import { useAuth } from "@/features/auth/auth-context";
import { useCart } from "@/features/cart/cart-context";
import { formatVnd } from "@/features/cart/cart-logic";
import { VietQrPaymentPanel } from "@/features/checkout/vietqr-payment-panel";
import { OrderTracker } from "@/features/orders/order-tracker";
import { PickupTicketCard } from "@/features/orders/pickup-ticket-card";
import { FALLBACK_CAMPUSES, FALLBACK_SLOTS } from "@/features/products/fallback-catalog-data";
import { triggerHaptic } from "@/lib/haptics";

const FALLBACK_STATIONS: PickupStation[] = FALLBACK_CAMPUSES.filter(
  (c) => c.status === "ACTIVE"
).map((c, idx) => ({
  id: `77777777-7777-4777-8777-77777777770${idx + 1}`,
  zone_id: c.zone_id ?? "11111111-1111-4111-8111-111111111101",
  campus_id: c.id,
  name: `Trạm Cổng Chính CS ${c.short_code} (Ngăn A–F)`,
  compartments: ["A", "B", "C", "D", "E", "F"],
  status: "OPEN",
  map_x: c.map_x,
  map_y: c.map_y,
}));

export function CheckoutView() {
  const api = useApiClient();
  const { isAuthenticated } = useAuth();
  const {
    items,
    totals,
    appliedPromo,
    selectedCampusId,
    setSelectedCampusId,
    clearCart,
  } = useCart();

  const [campuses, setCampuses] = useState<Campus[]>(FALLBACK_CAMPUSES);
  const [stations, setStations] = useState<PickupStation[]>(FALLBACK_STATIONS);
  const [slots, setSlots] = useState<DeliverySlot[]>(FALLBACK_SLOTS);

  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>("BATCH");
  const [stationId, setStationId] = useState<string>(FALLBACK_STATIONS[0]?.id ?? "");
  const [slotId, setSlotId] = useState<string>(FALLBACK_SLOTS[0]?.id ?? "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("VIETQR_SEPAY");
  const [allowFallbackDrop, setAllowFallbackDrop] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [createdTicket, setCreatedTicket] = useState<PickupTicket | null>(null);
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);

  const allStudentShopItems = useMemo(
    () => items.length > 0 && items.every((line) => line.product.source_type === "STUDENT_SHOP"),
    [items]
  );

  useEffect(() => {
    if (!allStudentShopItems && deliveryMode === "CAMPUS_MEETUP") {
      setDeliveryMode("BATCH");
    }
  }, [allStudentShopItems, deliveryMode]);

  useEffect(() => {
    let active = true;
    async function loadOptions() {
      try {
        const [campusList, stationList, slotList] = await Promise.all([
          api.listCampuses(),
          api.listStations(),
          api.listSlots(),
        ]);
        if (!active) return;
        setCampuses(campusList);
        setStations(stationList);
        setSlots(slotList);

        const defaultCampus =
          campusList.find((c) => c.id === selectedCampusId && c.status === "ACTIVE") ??
          campusList.find((c) => c.status === "ACTIVE");
        if (defaultCampus) setSelectedCampusId(defaultCampus.id);

        const activeSlot = slotList.find((s) => s.is_active) ?? slotList[0];
        if (activeSlot) setSlotId(activeSlot.id);
      } catch {
        if (!active) return;
        if (!selectedCampusId && FALLBACK_CAMPUSES[0]) {
          setSelectedCampusId(FALLBACK_CAMPUSES[0].id);
        }
      }
    }
    void loadOptions();
    return () => {
      active = false;
    };
  }, [api, selectedCampusId, setSelectedCampusId]);

  const campusStations = useMemo(
    () => stations.filter((s) => !selectedCampusId || s.campus_id === selectedCampusId),
    [stations, selectedCampusId]
  );

  useEffect(() => {
    if (campusStations.length > 0 && !campusStations.some((s) => s.id === stationId)) {
      setStationId(campusStations[0].id);
    }
  }, [campusStations, stationId]);

  const effectiveShippingFee = deliveryMode === "CAMPUS_MEETUP" ? 0 : totals.shippingFeeVnd;
  const effectiveFinalTotal = Math.max(
    0,
    totals.itemsSubtotalVnd + effectiveShippingFee - totals.discountVnd
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!isAuthenticated) {
      setErrorMsg("Vui lòng đăng nhập tài khoản LHU trước khi đặt đơn.");
      return;
    }
    if (!selectedCampusId || !slotId) {
      setErrorMsg("Vui lòng chọn Cơ sở và Đợt giao hàng.");
      return;
    }
    if (items.length === 0) {
      setErrorMsg("Giỏ hàng đang trống.");
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `lhu-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

      const order = await api.createOrder({
        idempotency_key: idempotencyKey,
        delivery_mode: deliveryMode,
        campus_id: selectedCampusId,
        station_id: deliveryMode === "CAMPUS_MEETUP" ? null : stationId || null,
        fallback_location_id: null,
        allow_fallback_drop: deliveryMode === "CAMPUS_MEETUP" ? false : allowFallbackDrop,
        slot_id: slotId,
        payment_method: paymentMethod,
        promotion_code: appliedPromo?.applied ? appliedPromo.code : undefined,
        items: items.map((line) => ({
          product_id: line.product.id,
          qty: line.qty,
          customer_note: line.customer_note,
        })),
      });

      let ticket: PickupTicket | null = null;
      if (
        order.delivery_mode !== "CAMPUS_MEETUP" &&
        order.station_id &&
        (order.payment_method === "COD" || order.payment_status === "PAID")
      ) {
        try {
          ticket = await api.getOrderPickupTicket(order.id);
        } catch {
          // Chờ phát hành mã trạm
        }
      }

      setCreatedOrder(order);
      setCreatedTicket(ticket);
      setPaymentConfirmed(order.payment_method === "COD" || order.payment_status === "PAID");
      clearCart();
      triggerHaptic("success");
      toast.success(`Đã tạo đơn #${order.short_code} thành công!`);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : "Không thể tạo đơn hàng. Vui lòng thử lại."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (createdOrder) {
    const isVietQrPending =
      createdOrder.payment_method === "VIETQR_SEPAY" && !paymentConfirmed;

    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle size={24} weight="fill" className="text-[#1F7A72]" aria-hidden="true" />
              <h1 className="font-display text-lg font-extrabold text-[#16213E]">
                Đặt đơn thành công{" "}
                <span className="font-mono-code text-[#D85A2A]">#{createdOrder.short_code}</span>
              </h1>
            </div>
            <span className="font-mono-code rounded-full border border-[#D8E2EE] bg-white px-3 py-1 text-xs font-extrabold text-[#16213E]">
              {formatVnd(createdOrder.total_amount)}
            </span>
          </div>

          <p className="mt-1.5 text-xs text-[#52607A]">
            {createdOrder.delivery_mode === "CAMPUS_MEETUP"
              ? "Tự giao trong sân trường (0đ ship) · Xác nhận 2 chiều trên trang Đơn hàng."
              : createdOrder.payment_method === "VIETQR_SEPAY"
                ? "Quét VietQR bên dưới — hệ thống tự mở thẻ Boarding Pass B482 ngay khi tiền về."
                : "Thanh toán tiền mặt COD tại trạm Ngăn A–F khi nhận hàng."}
          </p>

          <div className="mt-4">
            <OrderTracker
              orderStatus={paymentConfirmed ? "CONFIRMED" : createdOrder.order_status}
              deliveryMode={createdOrder.delivery_mode}
            />
          </div>
        </div>

        {isVietQrPending && (
          <VietQrPaymentPanel
            order={createdOrder}
            onPaymentVerified={(ticket) => {
              setPaymentConfirmed(true);
              if (ticket) setCreatedTicket(ticket);
            }}
          />
        )}

        {createdTicket && <PickupTicketCard ticket={createdTicket} order={createdOrder} />}

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Link
            href="/orders"
            className="touch-target flex h-12 items-center justify-center rounded-xl bg-[#D85A2A] px-4 text-sm font-extrabold text-white shadow-xs transition hover:bg-[#BF481C]"
          >
            Theo dõi đơn &amp; Boarding Pass
          </Link>
          <Link
            href="/"
            className="touch-target flex h-12 items-center justify-center rounded-xl border border-[#D8E2EE] bg-[#FAF9F5] px-4 text-sm font-bold text-[#16213E] transition hover:border-[#16213E]"
          >
            Về trang chủ
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-xl space-y-4">
      <div className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-4 sm:p-6">
        <h1 className="font-display text-xl font-extrabold tracking-tight text-[#16213E]">
          Xác nhận &amp; Thanh toán
        </h1>
        <p className="mt-0.5 text-xs text-[#52607A]">
          Giao theo đợt tại 9 cơ sở LHU · Chống đặt trùng tự động · Ẩn MSSV trên tem giấy.
        </p>

        {!isAuthenticated && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-[#F6DCA8] bg-[#FEF6E7] px-3.5 py-2.5 text-xs font-semibold text-[#9A5E0A]">
            <span>Đăng nhập 1 chạm để hoàn tất đơn và nhận mã Boarding Pass.</span>
            <Link
              href="/auth"
              className="inline-flex h-9 shrink-0 items-center rounded-xl bg-[#16213E] px-3.5 text-xs font-bold text-[#FAF9F5]"
            >
              Đăng nhập
            </Link>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-3 rounded-2xl border border-[#F8CFC3] bg-[#FFF2EE] p-3 text-xs font-semibold text-[#B84C32]"
          >
            {errorMsg}
          </div>
        )}

        <div className="mt-4 space-y-4">
          {/* Hình thức giao hàng */}
          <div>
            <p className="font-mono-code text-[11px] font-bold uppercase tracking-wider text-[#52607A]">
              Hình thức nhận hàng
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("tap");
                  setDeliveryMode("BATCH");
                }}
                className={`touch-target rounded-2xl border-2 p-3.5 text-left transition ${
                  deliveryMode === "BATCH"
                    ? "border-[#D85A2A] bg-[#FFF1EB]"
                    : "border-[#D8E2EE] bg-white hover:border-[#16213E]"
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#16213E]">
                  <Truck size={16} weight="duotone" className="text-[#D85A2A]" aria-hidden="true" />
                  Trạm ngăn A–F theo đợt
                </div>
                <p className="font-mono-code mt-1 text-[11px] font-bold text-[#B84217]">
                  Phí {formatVnd(totals.shippingFeeVnd)} · Vé B482
                </p>
              </button>

              {allStudentShopItems ? (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("tap");
                    setDeliveryMode("CAMPUS_MEETUP");
                  }}
                  className={`touch-target rounded-2xl border-2 p-3.5 text-left transition ${
                    deliveryMode === "CAMPUS_MEETUP"
                      ? "border-[#1F7A72] bg-[#EAF6F4]"
                      : "border-[#D8E2EE] bg-white hover:border-[#16213E]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#16213E]">
                    <Handshake
                      size={16}
                      weight="duotone"
                      className="text-[#1F7A72]"
                      aria-hidden="true"
                    />
                    SV tự giao sân trường
                  </div>
                  <p className="font-mono-code mt-1 text-[11px] font-bold text-[#175F58]">
                    0đ ship · Xác nhận 2 chiều
                  </p>
                </button>
              ) : (
                <div className="rounded-2xl border border-[#D8E2EE] bg-[#F1EFE9] p-3.5 text-[#8492A6]">
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <Lock size={14} weight="duotone" aria-hidden="true" />
                    Giao liền (Express)
                  </div>
                  <p className="mt-1 text-[11px]">Sắp ra mắt tại LHU</p>
                </div>
              )}
            </div>
          </div>

          {/* Cơ sở & Trạm */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="checkout-campus"
                className="font-mono-code block text-[11px] font-bold uppercase tracking-wider text-[#52607A]"
              >
                Cơ sở nhận hàng
              </label>
              <select
                id="checkout-campus"
                value={selectedCampusId ?? ""}
                onChange={(e) => setSelectedCampusId(e.target.value)}
                className="mt-1.5 h-12 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-sm font-semibold text-[#16213E] focus:border-[#D85A2A] focus:outline-none"
              >
                {campuses.map((c) => (
                  <option key={c.id} value={c.id} disabled={c.status !== "ACTIVE"}>
                    CS {c.short_code} — {c.name} {c.status !== "ACTIVE" ? "(Khóa)" : ""}
                  </option>
                ))}
              </select>
            </div>

            {deliveryMode !== "CAMPUS_MEETUP" && (
              <div>
                <label
                  htmlFor="checkout-station"
                  className="font-mono-code block text-[11px] font-bold uppercase tracking-wider text-[#52607A]"
                >
                  Trạm ngăn A–F
                </label>
                <select
                  id="checkout-station"
                  value={stationId}
                  onChange={(e) => setStationId(e.target.value)}
                  className="mt-1.5 h-12 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-sm font-semibold text-[#16213E] focus:border-[#D85A2A] focus:outline-none"
                >
                  {campusStations.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="checkout-slot"
              className="font-mono-code block text-[11px] font-bold uppercase tracking-wider text-[#52607A]"
            >
              Đợt giao hàng
            </label>
            <select
              id="checkout-slot"
              value={slotId}
              onChange={(e) => setSlotId(e.target.value)}
              className="mt-1.5 h-12 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-sm font-semibold text-[#16213E] focus:border-[#D85A2A] focus:outline-none"
            >
              {slots.map((sl) => (
                <option key={sl.id} value={sl.id}>
                  {sl.label} (Khóa {sl.order_cutoff_at} · Nhận {sl.pickup_start_at}–
                  {sl.pickup_end_at})
                </option>
              ))}
            </select>
          </div>

          {deliveryMode !== "CAMPUS_MEETUP" && (
            <label className="touch-target flex cursor-pointer items-start gap-3 rounded-2xl border border-[#D8E2EE] bg-white p-3.5 text-xs leading-relaxed text-[#52607A]">
              <input
                type="checkbox"
                checked={allowFallbackDrop}
                onChange={(e) => setAllowFallbackDrop(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 rounded accent-[#D85A2A]"
              />
              <span>
                Cho phép giao tại điểm dự phòng nếu quá giờ nhận hàng. Ảnh chỉ chụp túi &amp; vị
                trí, tuyệt đối không lộ mặt hay MSSV.
              </span>
            </label>
          )}

          {/* Phương thức thanh toán */}
          <div>
            <p className="font-mono-code text-[11px] font-bold uppercase tracking-wider text-[#52607A]">
              Phương thức thanh toán
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("tap");
                  setPaymentMethod("VIETQR_SEPAY");
                }}
                className={`touch-target flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                  paymentMethod === "VIETQR_SEPAY"
                    ? "border-[#D85A2A] bg-[#FFF1EB] text-[#16213E]"
                    : "border-[#D8E2EE] bg-white text-[#52607A]"
                }`}
              >
                <QrCode
                  size={22}
                  weight="duotone"
                  className={
                    paymentMethod === "VIETQR_SEPAY" ? "text-[#D85A2A]" : "text-[#52607A]"
                  }
                  aria-hidden="true"
                />
                <div>
                  <span className="block text-xs font-extrabold text-[#16213E]">
                    Chuyển khoản VietQR 24/7
                  </span>
                  <span className="block text-[11px] text-[#52607A]">
                    Tự nổ Boarding Pass sau 3s
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic("tap");
                  setPaymentMethod("COD");
                }}
                className={`touch-target flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                  paymentMethod === "COD"
                    ? "border-[#D85A2A] bg-[#FFF1EB] text-[#16213E]"
                    : "border-[#D8E2EE] bg-white text-[#52607A]"
                }`}
              >
                <Money
                  size={22}
                  weight="duotone"
                  className={paymentMethod === "COD" ? "text-[#D85A2A]" : "text-[#52607A]"}
                  aria-hidden="true"
                />
                <div>
                  <span className="block text-xs font-extrabold text-[#16213E]">
                    Tiền mặt khi nhận
                  </span>
                  <span className="block text-[11px] text-[#52607A]">
                    {deliveryMode === "CAMPUS_MEETUP"
                      ? "Trả trực tiếp cho SV"
                      : "Trả tại trạm ngăn A–F"}
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Tổng kết */}
      <div className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-4 sm:p-6">
        <div className="space-y-1.5 text-sm text-[#52607A]">
          <div className="flex justify-between">
            <span>Tiền hàng ({totals.itemsCount} món)</span>
            <span className="font-mono-code font-bold text-[#16213E]">
              {formatVnd(totals.itemsSubtotalVnd)}
            </span>
          </div>
          <div className="flex justify-between">
            <span>
              {deliveryMode === "CAMPUS_MEETUP" ? "Phí tự giao sân trường" : "Phí ship theo đợt"}
            </span>
            <span className="font-mono-code font-bold text-[#16213E]">
              {effectiveShippingFee === 0 ? "0đ (Miễn phí)" : formatVnd(effectiveShippingFee)}
            </span>
          </div>
          {totals.discountVnd > 0 && (
            <div className="flex justify-between text-[#1F7A72]">
              <span>Giảm giá</span>
              <span className="font-mono-code font-extrabold">
                -{formatVnd(totals.discountVnd)}
              </span>
            </div>
          )}
          <div className="flex justify-between border-t border-dashed border-[#D8E2EE] pt-2.5 text-base font-extrabold text-[#16213E]">
            <span>Tổng thanh toán</span>
            <span className="font-mono-code text-[#D85A2A]">{formatVnd(effectiveFinalTotal)}</span>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || items.length === 0}
          className="touch-target mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#D85A2A] px-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#BF481C] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-[#8492A6]"
        >
          <ShieldCheck size={20} weight="duotone" aria-hidden="true" />
          {submitting
            ? "Đang tạo đơn & giữ suất..."
            : items.length === 0
              ? "Giỏ hàng đang trống"
              : paymentMethod === "VIETQR_SEPAY"
                ? "Tạo mã VietQR & Đặt hàng"
                : "Hoàn tất đặt hàng"}
        </button>
      </div>
    </form>
  );
}
