"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import type { Order, PickupTicket } from "@lhu-mini-mart/shared-types";
import {
  ArrowCounterClockwise,
  ArrowRight,
  CheckCircle,
  Clock,
  Handshake,
  MapPin,
  Package,
  QrCode,
  Star,
  Ticket,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useApiClient } from "@/components/api-provider";
import { useAuth } from "@/features/auth/auth-context";
import { formatVnd } from "@/features/cart/cart-logic";
import { VietQrPaymentPanel } from "@/features/checkout/vietqr-payment-panel";
import { OrderTracker } from "@/features/orders/order-tracker";
import { PickupTicketCard } from "@/features/orders/pickup-ticket-card";
import { ReviewSheet } from "@/features/orders/review-sheet";
import { triggerHaptic } from "@/lib/haptics";

const ORDER_STATUS_LABELS: Record<Order["order_status"], string> = {
  PENDING_PAYMENT: "Chờ thanh toán",
  CONFIRMED: "Đã xác nhận",
  PREPARING: "Quán đang làm",
  COLLECTING: "Shipper đang gom",
  AT_STATION: "Đã tới trạm A–F",
  COMPLETED: "Đã nhận hàng",
  FALLBACK_DROPPED: "Giao điểm dự phòng",
  CANCELLED: "Đã hủy",
};

export function OrdersView() {
  const api = useApiClient();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [ticketsByOrder, setTicketsByOrder] = useState<Record<string, PickupTicket>>({});
  const [loadingTicketId, setLoadingTicketId] = useState<string | null>(null);
  const [openQrOrderId, setOpenQrOrderId] = useState<string | null>(null);
  const [confirmingMeetupId, setConfirmingMeetupId] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    orderId: string;
    productId: string;
    productName: string;
  } | null>(null);
  const [reviewedKeys, setReviewedKeys] = useState<Record<string, boolean>>({});

  const loadOrders = useCallback(async () => {
    try {
      const list = await api.listOrders();
      setOrders(list);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : "Không tải được lịch sử đơn hàng."
      );
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    void loadOrders();
  }, [authLoading, isAuthenticated, loadOrders]);

  async function handleOpenTicket(order: Order) {
    if (ticketsByOrder[order.id]) return;
    setLoadingTicketId(order.id);
    try {
      const ticket = await api.getOrderPickupTicket(order.id);
      setTicketsByOrder((prev) => ({ ...prev, [order.id]: ticket }));
      triggerHaptic("tap");
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Thẻ nhận hàng chưa sẵn sàng cho đơn này."
      );
    } finally {
      setLoadingTicketId(null);
    }
  }

  async function handleConfirmMeetup(vendorOrderId: string) {
    setConfirmingMeetupId(vendorOrderId);
    try {
      await api.confirmMeetupReceived(vendorOrderId);
      triggerHaptic("success");
      toast.success("Đã xác nhận nhận hàng trực tiếp! Đơn đã hoàn tất.");
      await loadOrders();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Chưa xác nhận được. Vui lòng thử lại."
      );
    } finally {
      setConfirmingMeetupId(null);
    }
  }

  if (!authLoading && !isAuthenticated) {
    return (
      <div className="mx-auto grid max-w-4xl grid-cols-1 gap-4 py-1 sm:py-4 lg:grid-cols-12 lg:gap-5">
        <div className="clay-surface flex flex-col justify-center rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 sm:p-8 lg:order-2 lg:col-span-6">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF1EB] text-[#D85A2A]">
            <Package size={22} weight="duotone" aria-hidden="true" />
          </span>
          <h1 className="font-display mt-3.5 text-xl font-extrabold tracking-tight text-[#16213E]">
            Theo dõi đơn hàng &amp; thẻ Boarding Pass
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#52607A]">
            Đăng nhập 1 chạm để xem tiến trình 5 nấc trực tiếp, mở mã nhận hàng 4 ký tự{" "}
            <strong className="font-mono-code text-[#16213E]">B482</strong> và chấm sao kèm ảnh thật
            O2O.
          </p>
          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap">
            <Link
              href="/auth"
              className="touch-target inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#D85A2A] px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#BF481C]"
            >
              Đăng nhập ngay
              <ArrowRight size={16} weight="bold" aria-hidden="true" />
            </Link>
            <Link
              href="/"
              className="touch-target inline-flex h-12 items-center justify-center rounded-2xl border border-[#D8E2EE] bg-white px-5 text-sm font-bold text-[#16213E] transition hover:border-[#16213E]"
            >
              Xem thực đơn
            </Link>
          </div>
        </div>

        {/* Phiếu nhận hàng mẫu kiểu Boarding Pass Deep Navy */}
        <div className="clay-surface flex flex-col justify-between rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 sm:p-6 lg:order-1 lg:col-span-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#B84217]">
                <Ticket size={15} weight="duotone" aria-hidden="true" />
                Cách nhận hàng tại LHU
              </span>
              <span className="font-mono-code rounded-full border border-[#D8E2EE] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#52607A]">
                Trạm ngăn A–F
              </span>
            </div>

            <div className="mt-3.5 rounded-2xl bg-[#16213E] p-4 text-[#FAF9F5] sm:p-5">
              <div className="flex items-center justify-between text-[11px] text-[#A6B6D4]">
                <span className="font-mono-code">MÃ NHẬN HÀNG 4 KÝ TỰ</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#FAF9F5]">
                  <MapPin size={13} weight="fill" className="text-[#D85A2A]" aria-hidden="true" />
                  CS 3 · Ngăn B
                </span>
              </div>
              <p className="font-mono-code mt-1.5 text-3xl font-black tracking-widest text-white sm:text-4xl">
                B482
              </p>
              <div className="mt-3 border-t border-dashed border-white/15 pt-2.5 text-xs text-[#D5DFEE]">
                Đọc mã 4 ký tự cho Shipper tại trạm — ẩn hoàn toàn MSSV &amp; SĐT.
              </div>
            </div>
          </div>

          <div className="mt-3.5 grid grid-cols-3 gap-2 text-center text-[11px] font-bold text-[#52607A]">
            <div className="rounded-xl border border-[#D8E2EE] bg-white py-2">1. Quán làm</div>
            <div className="rounded-xl border border-[#D8E2EE] bg-white py-2">2. Shipper gom</div>
            <div className="rounded-xl border border-[#F5C6B3] bg-[#FFF1EB] py-2 text-[#B84217]">
              3. Lấy ngăn B
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#16213E]">
            Đơn hàng &amp; Boarding Pass
          </h1>
          <p className="text-xs text-[#52607A]">
            Theo dõi trực tiếp 5 nấc, thanh toán VietQR và chấm sao kèm ảnh thật O2O.
          </p>
        </div>
        <Link
          href="/"
          className="touch-target inline-flex items-center gap-1.5 rounded-full border border-[#D8E2EE] bg-[#FAF9F5] px-4 py-2 text-xs font-bold text-[#16213E] transition hover:border-[#16213E]"
        >
          <ArrowCounterClockwise size={15} weight="duotone" className="text-[#D85A2A]" />
          Đặt thêm món
        </Link>
      </div>

      {errorMsg && (
        <div className="rounded-2xl border border-[#F8CFC3] bg-[#FFF2EE] p-4 text-sm font-semibold text-[#B84C32]">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-44 animate-pulse rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5]"
            />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="clay-surface rounded-3xl border border-dashed border-[#C2D1E3] bg-[#FAF9F5] p-10 text-center">
          <p className="font-display text-base font-extrabold text-[#16213E]">
            Bạn chưa có đơn hàng nào
          </p>
          <p className="mt-1 text-xs text-[#52607A]">
            Chọn món giá gốc từ quán đối tác, đồ dùng Kho LHU hoặc đồ handmade Shop Sinh viên ngay
            hôm nay.
          </p>
          <Link
            href="/"
            className="touch-target mt-4 inline-flex rounded-full bg-[#16213E] px-5 py-2.5 text-xs font-extrabold text-[#FAF9F5] transition hover:bg-[#D85A2A]"
          >
            Chọn món ngay
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const isMeetup = order.delivery_mode === "CAMPUS_MEETUP";
            const anySellerHanded = order.vendor_orders.some((v) => Boolean(v.seller_handed_over_at));
            const allBuyerConfirmed = order.vendor_orders.every((v) => Boolean(v.buyer_confirmed_at));
            const canReview =
              order.order_status === "COMPLETED" || order.order_status === "FALLBACK_DROPPED";
            const isVietQrPending =
              order.payment_method === "VIETQR_SEPAY" &&
              order.payment_status === "PENDING" &&
              order.order_status !== "CANCELLED";
            const canShowTicket =
              !isMeetup &&
              Boolean(order.station_id) &&
              order.order_status !== "CANCELLED" &&
              (order.payment_status === "PAID" || order.payment_method === "COD");
            const ticket = ticketsByOrder[order.id];

            return (
              <article
                key={order.id}
                className="clay-surface overflow-hidden rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5]"
              >
                {/* Header đơn */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#16213E] px-4 py-3 text-[#FAF9F5] sm:px-5">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-code text-base font-black tracking-wider">
                      #{order.short_code}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-[#A6B6D4]">
                      <Clock size={13} weight="duotone" aria-hidden="true" />
                      {new Date(order.created_at).toLocaleString("vi-VN")}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {isMeetup && (
                      <span className="rounded-full bg-[#1F7A72] px-2.5 py-0.5 text-[11px] font-bold text-white">
                        SV tự giao · 0đ
                      </span>
                    )}
                    <span className="rounded-full bg-[#D85A2A] px-3 py-0.5 text-xs font-extrabold text-white">
                      {ORDER_STATUS_LABELS[order.order_status]}
                    </span>
                  </div>
                </div>

                <div className="space-y-3.5 p-4 sm:p-5">
                  {/* Live Order Tracker 5 nấc (hoặc 3 nấc cho CAMPUS_MEETUP) */}
                  <OrderTracker
                    orderStatus={order.order_status}
                    deliveryMode={order.delivery_mode}
                    sellerHandedOver={anySellerHanded}
                    buyerConfirmed={allBuyerConfirmed}
                  />

                  {/* Kiện hàng theo quán/shop */}
                  <div className="space-y-2.5">
                    {order.vendor_orders.map((vo) => {
                      const needsBuyerMeetupConfirm =
                        vo.fulfillment_mode === "CAMPUS_MEETUP" &&
                        !vo.buyer_confirmed_at &&
                        order.order_status !== "CANCELLED";

                      return (
                        <div
                          key={vo.id}
                          className="rounded-2xl border border-[#D8E2EE] bg-white p-3.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 font-extrabold text-[#16213E]">
                            <span className="font-mono-code">Kiện #{vo.short_code}</span>
                            <span className="font-mono-code">{formatVnd(vo.subtotal)}</span>
                          </div>

                          <ul className="mt-2 space-y-1.5">
                            {vo.items.map((it) => {
                              const reviewKey = `${order.id}:${it.product_id}`;
                              const alreadyReviewed = Boolean(reviewedKeys[reviewKey]);
                              return (
                                <li
                                  key={it.id}
                                  className="flex flex-wrap items-center justify-between gap-2 text-[#52607A]"
                                >
                                  <span>
                                    <strong className="text-[#16213E]">{it.product_name}</strong>{" "}
                                    ×{it.qty}
                                    {it.customer_note ? (
                                      <span className="ml-1 text-[11px] italic text-[#8492A6]">
                                        ({it.customer_note})
                                      </span>
                                    ) : null}
                                  </span>

                                  {canReview && (
                                    <button
                                      type="button"
                                      disabled={alreadyReviewed}
                                      onClick={() =>
                                        setReviewTarget({
                                          orderId: order.id,
                                          productId: it.product_id,
                                          productName: it.product_name,
                                        })
                                      }
                                      className={`inline-flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-extrabold transition ${
                                        alreadyReviewed
                                          ? "border border-[#BDE3DD] bg-[#EAF6F4] text-[#175F58]"
                                          : "border border-[#F6DCA8] bg-[#FEF6E7] text-[#9A5E0A] hover:bg-[#D98A1F] hover:text-white"
                                      }`}
                                    >
                                      <Star size={13} weight="fill" aria-hidden="true" />
                                      {alreadyReviewed ? "Đã đánh giá" : "Chấm sao + ảnh"}
                                    </button>
                                  )}
                                </li>
                              );
                            })}
                          </ul>

                          {/* Xác nhận 2 chiều cho đơn CAMPUS_MEETUP */}
                          {needsBuyerMeetupConfirm && (
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BDE3DD] bg-[#EAF6F4] px-3 py-2.5">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#175F58]">
                                <Handshake size={15} weight="duotone" aria-hidden="true" />
                                {vo.seller_handed_over_at
                                  ? "Người bán đã báo giao hàng — bấm xác nhận nếu bạn đã nhận!"
                                  : "Hẹn nhận trực tiếp trong sân trường với Shop Sinh viên."}
                              </span>
                              <button
                                type="button"
                                disabled={confirmingMeetupId === vo.id}
                                onClick={() => void handleConfirmMeetup(vo.id)}
                                className="touch-target inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1F7A72] px-3.5 text-xs font-extrabold text-white transition hover:bg-[#175F58] disabled:opacity-50"
                              >
                                <CheckCircle size={15} weight="fill" aria-hidden="true" />
                                {confirmingMeetupId === vo.id
                                  ? "Đang xác nhận..."
                                  : "Tôi đã nhận hàng"}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Thanh hành động VietQR / Boarding Pass */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#D8E2EE] pt-3">
                    <div className="text-xs text-[#52607A]">
                      <span className="font-semibold">
                        {order.payment_method === "VIETQR_SEPAY"
                          ? "Chuyển khoản VietQR"
                          : "Tiền mặt khi nhận"}
                      </span>
                      <span className="mx-1.5">·</span>
                      <span className="font-mono-code text-base font-black text-[#16213E]">
                        {formatVnd(order.total_amount)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isVietQrPending && (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenQrOrderId((prev) => (prev === order.id ? null : order.id))
                          }
                          className="touch-target inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#D85A2A] px-3.5 text-xs font-extrabold text-white transition hover:bg-[#BF481C]"
                        >
                          <QrCode size={16} weight="duotone" aria-hidden="true" />
                          {openQrOrderId === order.id ? "Ẩn mã VietQR" : "Thanh toán VietQR ngay"}
                        </button>
                      )}

                      {canShowTicket && !ticket && (
                        <button
                          type="button"
                          disabled={loadingTicketId === order.id}
                          onClick={() => void handleOpenTicket(order)}
                          className="touch-target inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#16213E] px-3.5 text-xs font-extrabold text-[#FAF9F5] transition hover:bg-[#0E172E] disabled:opacity-50"
                        >
                          <Ticket size={16} weight="duotone" className="text-[#F8B08E]" />
                          {loadingTicketId === order.id
                            ? "Đang mở vé..."
                            : "Mở Boarding Pass B482"}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Khung VietQR inline nếu đơn đang chờ thanh toán */}
                  {isVietQrPending && openQrOrderId === order.id && (
                    <VietQrPaymentPanel
                      order={order}
                      onPaymentVerified={(issuedTicket) => {
                        setOpenQrOrderId(null);
                        if (issuedTicket) {
                          setTicketsByOrder((prev) => ({ ...prev, [order.id]: issuedTicket }));
                        }
                        void loadOrders();
                      }}
                    />
                  )}

                  {/* Boarding Pass B482 răng cưa */}
                  {ticket && <PickupTicketCard ticket={ticket} order={order} compact />}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ReviewSheet
        target={reviewTarget}
        onClose={() => setReviewTarget(null)}
        onSubmitted={(productId, orderId) => {
          setReviewedKeys((prev) => ({ ...prev, [`${orderId}:${productId}`]: true }));
        }}
      />
    </div>
  );
}
