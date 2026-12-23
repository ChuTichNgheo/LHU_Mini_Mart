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
  Banknote,
  CheckCircle2,
  Handshake,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Truck,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useApiClient } from "@/components/api-provider";
import { useAuth } from "@/features/auth/auth-context";
import { useCart } from "@/features/cart/cart-context";
import { formatVnd } from "@/features/cart/cart-logic";
import { VietQrPaymentPanel } from "@/features/checkout/vietqr-payment-panel";
import { useFeatureFlags } from "@/features/config/feature-flags-context";
import { OrderTracker } from "@/features/orders/order-tracker";
import { PickupTicketCard } from "@/features/orders/pickup-ticket-card";
import { getCampusStatusLabel } from "@/features/campus-map/campus-picker-context";
import { triggerHaptic } from "@/lib/haptics";

export function CheckoutView() {
  const api = useApiClient();
  const { flags } = useFeatureFlags();
  const { isAuthenticated } = useAuth();
  const {
    items,
    totals,
    appliedPromo,
    selectedCampusId,
    setSelectedCampusId,
    clearCart,
  } = useCart();

  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [stations, setStations] = useState<PickupStation[]>([]);
  const [slots, setSlots] = useState<DeliverySlot[]>([]);
  const [optionsLoaded, setOptionsLoaded] = useState(false);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>("BATCH");
  const [stationId, setStationId] = useState<string>("");
  const [slotId, setSlotId] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("VIETQR_SEPAY");
  const [allowFallbackDrop, setAllowFallbackDrop] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [createdTicket, setCreatedTicket] = useState<PickupTicket | null>(null);
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);

  const canUseMeetup = useMemo(
    () =>
      flags.enable_student_shop &&
      items.length > 0 &&
      items.every((line) => line.product.source_type === "STUDENT_SHOP"),
    [flags.enable_student_shop, items]
  );

  useEffect(() => {
    if (!canUseMeetup && deliveryMode === "CAMPUS_MEETUP") {
      setDeliveryMode("BATCH");
    }
    if (!flags.enable_express_delivery && deliveryMode === "EXPRESS") {
      setDeliveryMode("BATCH");
    }
  }, [canUseMeetup, flags.enable_express_delivery, deliveryMode]);

  const loadOptions = useCallback(async () => {
    setOptionsLoading(true);
    setOptionsError(null);
    try {
      const [campusList, stationList, slotList] = await Promise.all([
        api.listCampuses(),
        api.listStations(),
        api.listSlots(),
      ]);
      setCampuses(campusList);
      setStations(stationList);
      setSlots(slotList);
    } catch {
      const msg = "Không thể tải dữ liệu cơ sở, trạm và đợt giao từ máy chủ. Vui lòng thử lại.";
      setOptionsError(msg);
      setErrorMsg(msg);
    } finally {
      setOptionsLoading(false);
      setOptionsLoaded(true);
    }
  }, [api]);

  useEffect(() => {
    void loadOptions();
    const onFocus = () => void loadOptions();
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
    };
  }, [loadOptions]);

  // Chỉ tự chọn khi chưa có cơ sở hoặc cơ sở đã lưu không còn tồn tại trong DB
  useEffect(() => {
    if (!optionsLoaded || campuses.length === 0) return;
    const hasValidId = Boolean(
      selectedCampusId && campuses.some((c) => c.id === selectedCampusId)
    );
    if (!hasValidId) {
      const firstActive = campuses.find((c) => c.status === "ACTIVE");
      if (firstActive) setSelectedCampusId(firstActive.id);
    }
  }, [optionsLoaded, campuses, selectedCampusId, setSelectedCampusId]);

  const activeSlots = useMemo(() => slots.filter((s) => s.is_active), [slots]);

  useEffect(() => {
    if (activeSlots.length > 0) {
      setSlotId((prev) =>
        activeSlots.some((s) => s.id === prev) ? prev : activeSlots[0].id
      );
    } else if (optionsLoaded) {
      setSlotId("");
    }
  }, [activeSlots, optionsLoaded]);

  const selectedCampusObj = useMemo(
    () => (selectedCampusId ? campuses.find((c) => c.id === selectedCampusId) ?? null : null),
    [campuses, selectedCampusId]
  );
  const isSelectedCampusLocked = Boolean(selectedCampusObj && selectedCampusObj.status !== "ACTIVE");

  const campusStations = useMemo(
    () =>
      stations.filter(
        (s) =>
          (!selectedCampusId || s.campus_id === selectedCampusId) &&
          s.status === "OPEN"
      ),
    [stations, selectedCampusId]
  );

  useEffect(() => {
    if (campusStations.length > 0) {
      setStationId((prev) =>
        campusStations.some((s) => s.id === prev) ? prev : campusStations[0].id
      );
    } else if (optionsLoaded) {
      setStationId("");
    }
  }, [campusStations, optionsLoaded]);

  const effectiveShippingFee = deliveryMode === "CAMPUS_MEETUP" ? 0 : totals.shippingFeeVnd;
  const effectiveDiscount = flags.enable_promotions ? totals.discountVnd : 0;
  const effectiveFinalTotal = Math.max(
    0,
    totals.itemsSubtotalVnd + effectiveShippingFee - effectiveDiscount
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
    if (deliveryMode !== "CAMPUS_MEETUP" && !stationId) {
      setErrorMsg("Cơ sở này chưa có Trạm Ngăn A–F đang mở. Vui lòng tải lại hoặc chọn cơ sở khác.");
      return;
    }
    if (isSelectedCampusLocked) {
      setErrorMsg("Cơ sở bạn đang chọn hiện đang tạm khóa nhận đơn mới. Vui lòng chuyển cơ sở.");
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
        promotion_code:
          flags.enable_promotions && appliedPromo?.applied ? appliedPromo.code : undefined,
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
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-6 w-6 text-emerald-600" strokeWidth={2} aria-hidden="true" />
              <h1 className="text-lg font-bold text-[#111827]">
                Đặt đơn thành công{" "}
                <span className="tabular-nums text-[#0A4396]">#{createdOrder.short_code}</span>
              </h1>
            </div>
            <span className="tabular-nums rounded-full bg-[#EBF3FF] px-3 py-1 text-xs font-bold text-[#0A4396]">
              {formatVnd(createdOrder.total_amount)}
            </span>
          </div>

          <p className="mt-1.5 text-xs text-[#64748B]">
            {createdOrder.delivery_mode === "CAMPUS_MEETUP"
              ? "Tự giao trong sân trường (0đ ship) · Xác nhận 2 chiều trên trang Đơn hàng."
              : createdOrder.payment_method === "VIETQR_SEPAY"
                ? "Quét mã VietQR bên dưới — hệ thống tự mở phiếu nhận hàng ngay khi tiền về."
                : "Thanh toán tiền mặt COD tại Trạm Ngăn A–F khi nhận hàng."}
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
            className="touch-target flex h-12 items-center justify-center rounded-xl bg-[#0A4396] px-4 text-sm font-semibold text-white transition hover:bg-[#08357A]"
          >
            Xem đơn hàng &amp; Phiếu nhận
          </Link>
          <Link
            href="/"
            className="touch-target flex h-12 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-semibold text-[#111827] transition hover:border-[#0A4396]"
          >
            Về trang đặt món
          </Link>
        </div>
      </div>
    );
  }

  const showMultipleModes = canUseMeetup || flags.enable_express_delivery;

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-xl space-y-4">
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-6">
        <h1 className="text-xl font-bold tracking-tight text-[#111827]">
          Xác nhận &amp; Thanh toán
        </h1>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Giao theo đợt tại Trạm Ngăn A–F · Ẩn hoàn toàn MSSV &amp; SĐT trên tem túi.
        </p>

        {!isAuthenticated && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#BFDBFE] bg-[#EBF3FF] px-3.5 py-2.5 text-xs font-medium text-[#0A4396]">
            <span>Đăng nhập tài khoản LHU để hoàn tất đơn hàng.</span>
            <Link
              href="/auth"
              className="inline-flex h-9 shrink-0 items-center rounded-lg bg-[#0A4396] px-3.5 text-xs font-semibold text-white hover:bg-[#08357A]"
            >
              Đăng nhập
            </Link>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700"
          >
            {errorMsg}
          </div>
        )}

        <div className="mt-4 space-y-4">
          {/* Hình thức nhận hàng */}
          <div>
            <p className="text-xs font-semibold text-[#64748B]">Hình thức nhận hàng</p>
            <div
              className={`mt-2 grid grid-cols-1 gap-2.5 ${showMultipleModes ? "sm:grid-cols-2" : ""}`}
            >
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("tap");
                  setDeliveryMode("BATCH");
                }}
                className={`touch-target rounded-xl border-2 p-3.5 text-left transition ${
                  deliveryMode === "BATCH"
                    ? "border-[#0A4396] bg-[#EBF3FF]"
                    : "border-[#E5E7EB] bg-white hover:border-[#0A4396]"
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#111827]">
                  <Truck className="h-4 w-4 text-[#0A4396]" strokeWidth={2} aria-hidden="true" />
                  Trạm Ngăn A–F theo đợt
                </div>
                <p className="tabular-nums mt-1 text-xs font-semibold text-[#0A4396]">
                  Phí {formatVnd(totals.shippingFeeVnd)} · Nhận bằng mã 4 ký tự
                </p>
              </button>

              {canUseMeetup && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("tap");
                    setDeliveryMode("CAMPUS_MEETUP");
                  }}
                  className={`touch-target rounded-xl border-2 p-3.5 text-left transition ${
                    deliveryMode === "CAMPUS_MEETUP"
                      ? "border-[#0A4396] bg-[#EBF3FF]"
                      : "border-[#E5E7EB] bg-white hover:border-[#0A4396]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#111827]">
                    <Handshake className="h-4 w-4 text-[#0A4396]" strokeWidth={2} aria-hidden="true" />
                    Tự giao sân trường
                  </div>
                  <p className="tabular-nums mt-1 text-xs font-semibold text-[#0A4396]">
                    0đ ship · Xác nhận 2 chiều
                  </p>
                </button>
              )}

              {flags.enable_express_delivery && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("tap");
                    setDeliveryMode("EXPRESS");
                  }}
                  className={`touch-target rounded-xl border-2 p-3.5 text-left transition ${
                    deliveryMode === "EXPRESS"
                      ? "border-[#0A4396] bg-[#EBF3FF]"
                      : "border-[#E5E7EB] bg-white hover:border-[#0A4396]"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#111827]">
                    <Zap className="h-4 w-4 text-[#0A4396]" strokeWidth={2} aria-hidden="true" />
                    Giao liền (Express)
                  </div>
                  <p className="mt-1 text-xs font-semibold text-[#0A4396]">Giao nhanh trong 20p</p>
                </button>
              )}
            </div>
          </div>

          {/* Cơ sở & Trạm */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="checkout-campus" className="block text-xs font-semibold text-[#64748B]">
                Cơ sở nhận hàng
              </label>
              <select
                id="checkout-campus"
                value={selectedCampusId ?? ""}
                disabled={!optionsLoaded || campuses.length === 0}
                onChange={(e) => setSelectedCampusId(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 text-sm font-medium text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:text-[#64748B]"
              >
                {!optionsLoaded ? (
                  <option value="">Đang tải danh sách cơ sở...</option>
                ) : campuses.length === 0 ? (
                  <option value="">Chưa có cơ sở mở nhận đơn</option>
                ) : (
                  campuses.map((c) => (
                    <option key={c.id} value={c.id} disabled={c.status !== "ACTIVE"}>
                      CS {c.short_code} — {c.name}{" "}
                      {c.status !== "ACTIVE" ? `(${getCampusStatusLabel(c.status)})` : ""}
                    </option>
                  ))
                )}
              </select>
              {isSelectedCampusLocked && selectedCampusObj && (
                <p role="alert" className="mt-1.5 text-xs font-semibold text-amber-700">
                  Cơ sở {selectedCampusObj.short_code} đang {getCampusStatusLabel(selectedCampusObj.status)}. Vui lòng chọn cơ sở khác.
                </p>
              )}
            </div>

            {deliveryMode !== "CAMPUS_MEETUP" && (
              <div>
                <label
                  htmlFor="checkout-station"
                  className="block text-xs font-semibold text-[#64748B]"
                >
                  Trạm Ngăn A–F
                </label>
                <select
                  id="checkout-station"
                  value={stationId}
                  disabled={!optionsLoaded || campusStations.length === 0}
                  onChange={(e) => setStationId(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 text-sm font-medium text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:text-[#64748B]"
                >
                  {!optionsLoaded ? (
                    <option value="">Đang tải trạm nhận hàng...</option>
                  ) : campusStations.length === 0 ? (
                    <option value="">Chưa có trạm đang mở tại cơ sở này</option>
                  ) : (
                    campusStations.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="checkout-slot" className="block text-xs font-semibold text-[#64748B]">
              Đợt giao hàng
            </label>
            <select
              id="checkout-slot"
              value={slotId}
              disabled={!optionsLoaded || activeSlots.length === 0}
              onChange={(e) => setSlotId(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 text-sm font-medium text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:text-[#64748B]"
            >
              {!optionsLoaded ? (
                <option value="">Đang tải đợt giao hàng...</option>
              ) : activeSlots.length === 0 ? (
                <option value="">Chưa có đợt giao đang mở</option>
              ) : (
                activeSlots.map((sl) => (
                  <option key={sl.id} value={sl.id}>
                    {sl.label} (Khóa {sl.order_cutoff_at} · Nhận {sl.pickup_start_at}–
                    {sl.pickup_end_at})
                  </option>
                ))
              )}
            </select>
          </div>

          {optionsLoaded &&
            (Boolean(optionsError) ||
              campuses.length === 0 ||
              activeSlots.length === 0 ||
              (deliveryMode !== "CAMPUS_MEETUP" && campusStations.length === 0)) && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800"
              >
                <span className="font-medium">
                  {optionsError ??
                    "Một số danh sách giao nhận chưa có dữ liệu đang mở. Bạn có thể tải lại hoặc chọn cơ sở khác."}
                </span>
                <button
                  type="button"
                  disabled={optionsLoading}
                  onClick={() => void loadOptions()}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${optionsLoading ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  Tải lại
                </button>
              </div>
            )}

          {deliveryMode !== "CAMPUS_MEETUP" && (
            <label className="touch-target flex cursor-pointer items-start gap-3 rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3 text-xs leading-relaxed text-[#64748B]">
              <input
                type="checkbox"
                checked={allowFallbackDrop}
                onChange={(e) => setAllowFallbackDrop(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#0A4396]"
              />
              <span>
                Cho phép giao tại điểm dự phòng nếu quá giờ nhận hàng (ảnh chỉ chụp túi &amp; vị
                trí, không lộ mặt hay MSSV).
              </span>
            </label>
          )}

          {/* Phương thức thanh toán */}
          <div>
            <p className="text-xs font-semibold text-[#64748B]">Phương thức thanh toán</p>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("tap");
                  setPaymentMethod("VIETQR_SEPAY");
                }}
                className={`touch-target flex items-center gap-3 rounded-xl border-2 p-3.5 text-left transition ${
                  paymentMethod === "VIETQR_SEPAY"
                    ? "border-[#0A4396] bg-[#EBF3FF] text-[#111827]"
                    : "border-[#E5E7EB] bg-white text-[#64748B]"
                }`}
              >
                <QrCode
                  className={`h-5 w-5 shrink-0 ${
                    paymentMethod === "VIETQR_SEPAY" ? "text-[#0A4396]" : "text-[#64748B]"
                  }`}
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
                <div>
                  <span className="block text-xs font-bold text-[#111827]">
                    Chuyển khoản VietQR
                  </span>
                  <span className="block text-[11px] text-[#64748B]">
                    Tự xác nhận sau 3–5 giây
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic("tap");
                  setPaymentMethod("COD");
                }}
                className={`touch-target flex items-center gap-3 rounded-xl border-2 p-3.5 text-left transition ${
                  paymentMethod === "COD"
                    ? "border-[#0A4396] bg-[#EBF3FF] text-[#111827]"
                    : "border-[#E5E7EB] bg-white text-[#64748B]"
                }`}
              >
                <Banknote
                  className={`h-5 w-5 shrink-0 ${
                    paymentMethod === "COD" ? "text-[#0A4396]" : "text-[#64748B]"
                  }`}
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
                <div>
                  <span className="block text-xs font-bold text-[#111827]">
                    Tiền mặt khi nhận
                  </span>
                  <span className="block text-[11px] text-[#64748B]">
                    {deliveryMode === "CAMPUS_MEETUP"
                      ? "Trả trực tiếp khi nhận"
                      : "Trả tại Trạm Ngăn A–F"}
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Tổng kết */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-6">
        <div className="space-y-1.5 text-sm text-[#64748B]">
          <div className="flex justify-between">
            <span>Tiền hàng ({totals.itemsCount} món)</span>
            <span className="tabular-nums font-semibold text-[#111827]">
              {formatVnd(totals.itemsSubtotalVnd)}
            </span>
          </div>
          <div className="flex justify-between">
            <span>
              {deliveryMode === "CAMPUS_MEETUP" ? "Phí tự giao sân trường" : "Phí ship theo đợt"}
            </span>
            <span className="tabular-nums font-semibold text-[#111827]">
              {effectiveShippingFee === 0 ? "0đ" : formatVnd(effectiveShippingFee)}
            </span>
          </div>
          {effectiveDiscount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Giảm giá</span>
              <span className="tabular-nums font-semibold">-{formatVnd(effectiveDiscount)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-[#E5E7EB] pt-2.5 text-base font-bold text-[#111827]">
            <span>Tổng thanh toán</span>
            <span className="tabular-nums text-[#0A4396]">{formatVnd(effectiveFinalTotal)}</span>
          </div>
        </div>

        <button
          type="submit"
          disabled={
            submitting ||
            items.length === 0 ||
            !optionsLoaded ||
            isSelectedCampusLocked ||
            !selectedCampusId ||
            !slotId ||
            (deliveryMode !== "CAMPUS_MEETUP" && !stationId)
          }
          className="touch-target mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0A4396] px-4 text-sm font-semibold text-white transition hover:bg-[#08357A] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-[#94A3B8]"
        >
          <ShieldCheck className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
          {submitting
            ? "Đang tạo đơn..."
            : items.length === 0
              ? "Giỏ hàng đang trống"
              : isSelectedCampusLocked
                ? "Vui lòng chuyển sang cơ sở đang mở"
                : paymentMethod === "VIETQR_SEPAY"
                  ? "Tạo mã VietQR & Đặt hàng"
                  : "Hoàn tất đặt hàng"}
        </button>
      </div>
    </form>
  );
}
