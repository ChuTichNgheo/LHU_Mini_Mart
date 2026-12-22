"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import type { Order, PickupTicket } from "@lhu-mini-mart/shared-types";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Handshake,
  MapPin,
  Package,
  QrCode,
  ShoppingBag,
  Star,
  Ticket,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useApiClient } from "@/components/api-provider";
import { useAuth } from "@/features/auth/auth-context";
import { formatVnd } from "@/features/cart/cart-logic";
import { VietQrPaymentPanel } from "@/features/checkout/vietqr-payment-panel";
import { useFeatureFlags } from "@/features/config/feature-flags-context";
import { OrderTracker } from "@/features/orders/order-tracker";
import { PickupTicketCard } from "@/features/orders/pickup-ticket-card";
import { ReviewSheet } from "@/features/orders/review-sheet";
import { triggerHaptic } from "@/lib/haptics";

type OrderTabKey = "CONFIRM" | "PROCESSING" | "COMPLETED" | "HISTORY";

const ORDER_TABS: readonly { key: OrderTabKey; label: string }[] = [
  { key: "CONFIRM", label: "Xác nhận" },
  { key: "PROCESSING", label: "Đang xử lý" },
  { key: "COMPLETED", label: "Hoàn thành" },
  { key: "HISTORY", label: "Lịch sử" },
];

const ORDER_STATUS_LABELS: Record<Order["order_status"], string> = {
  PENDING_PAYMENT: "Chờ thanh toán",
  CONFIRMED: "Đã xác nhận",
  PREPARING: "Quán đang làm",
  COLLECTING: "Shipper đang gom",
  AT_STATION: "Đã tới trạm A–F",
  COMPLETED: "Hoàn thành",
  FALLBACK_DROPPED: "Giao điểm dự phòng",
  CANCELLED: "Đã hủy",
};

function matchesOrderTab(order: Order, tab: OrderTabKey): boolean {
  switch (tab) {
    case "CONFIRM":
      return order.order_status === "PENDING_PAYMENT" || order.order_status === "CONFIRMED";
    case "PROCESSING":
      return (
        order.order_status === "PREPARING" ||
        order.order_status === "COLLECTING" ||
        order.order_status === "AT_STATION"
      );
    case "COMPLETED":
      return (
        order.order_status === "COMPLETED" || order.order_status === "FALLBACK_DROPPED"
      );
    case "HISTORY":
      return true;
  }
}

export function OrdersView() {
  const api = useApiClient();
  const { flags } = useFeatureFlags();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeTab, setActiveTab] = useState<OrderTabKey>("HISTORY");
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

  const filteredOrders = useMemo(
    () => orders.filter((o) => matchesOrderTab(o, activeTab)),
    [orders, activeTab]
  );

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
          : "Phiếu nhận hàng chưa sẵn sàng cho đơn này."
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
      toast.success("Đã xác nhận nhận hàng trực tiếp!");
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
      <div className="mx-auto grid max-w-4xl grid-cols-1 gap-4 py-2 lg:grid-cols-12 lg:gap-5">
        <div className="flex flex-col justify-center rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8 lg:order-2 lg:col-span-6">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EBF3FF] text-[#0A4396]">
            <Package className="h-5 w-5" strokeWidth={1.85} aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-xl font-bold tracking-tight text-[#111827]">
            Theo dõi đơn hàng &amp; Phiếu nhận hàng
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
            Đăng nhập tài khoản LHU để xem tiến trình giao đợt và mở mã nhận hàng 4 ký tự{" "}
            <strong className="tabular-nums text-[#0A4396]">B482</strong> tại Trạm Ngăn A–F.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Link
              href="/auth"
              className="touch-target inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0A4396] px-5 text-sm font-semibold text-white transition hover:bg-[#08357A]"
            >
              Đăng nhập ngay
              <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </Link>
            <Link
              href="/"
              className="touch-target inline-flex h-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white px-5 text-sm font-semibold text-[#111827] transition hover:border-[#0A4396]"
            >
              Xem thực đơn
            </Link>
          </div>
        </div>

        {/* Sample White Pickup Ticket with Royal Blue accents */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-6 lg:order-1 lg:col-span-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A4396]">
                <Ticket className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
                Cách nhận hàng tại LHU
              </span>
              <span className="rounded-full bg-[#EBF3FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A4396]">
                Trạm ngăn A–F
              </span>
            </div>

            <div className="mt-4 overflow-hidden rounded-2xl border-2 border-[#0A4396] bg-white">
              <div className="flex items-center justify-between bg-[#0A4396] px-4 py-2 text-xs font-semibold text-white">
                <span>Mã nhận hàng 4 ký tự</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  CS 3 · Ngăn B
                </span>
              </div>
              <div className="p-4">
                <p className="tabular-nums text-4xl font-bold tracking-[0.14em] text-[#0A4396]">
                  B482
                </p>
                <p className="mt-2 border-t border-dashed border-[#E2E8F0] pt-2 text-xs text-[#64748B]">
                  Đọc mã 4 ký tự cho Shipper tại trạm — tuyệt đối ẩn MSSV &amp; SĐT.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs font-semibold text-[#64748B]">
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] py-2">1. Quán làm</div>
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] py-2">2. Shipper gom</div>
            <div className="rounded-xl border border-[#0A4396]/30 bg-[#EBF3FF] py-2 text-[#0A4396]">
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
          <h1 className="text-xl font-bold tracking-tight text-[#111827] sm:text-2xl">
            Đơn hàng của bạn
          </h1>
          <p className="text-xs text-[#64748B]">
            Theo dõi tiến trình giao đợt và mở phiếu nhận hàng tại Trạm Ngăn A–F.
          </p>
        </div>
        <Link
          href="/"
          className="touch-target inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-[#111827] transition hover:border-[#0A4396] hover:text-[#0A4396]"
        >
          <ShoppingBag className="h-3.5 w-3.5 text-[#0A4396]" strokeWidth={2} />
          Đặt thêm món
        </Link>
      </div>

      {/* Underlined #0A4396 Tabs: Xác nhận · Đang xử lý · Hoàn thành · Lịch sử */}
      <div
        role="tablist"
        aria-label="Lọc trạng thái đơn hàng"
        className="no-scrollbar flex overflow-x-auto border-b border-[#E5E7EB] bg-white px-2 rounded-t-2xl"
      >
        {ORDER_TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          const count = orders.filter((o) => matchesOrderTab(o, tab.key)).length;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                triggerHaptic("tap");
                setActiveTab(tab.key);
              }}
              className={`relative shrink-0 px-4 py-3 text-xs font-semibold transition sm:text-sm ${
                isActive
                  ? "text-[#0A4396]"
                  : "text-[#64748B] hover:text-[#111827]"
              }`}
            >
              <span>{tab.label}</span>
              {count > 0 && (
                <span
                  className={`tabular-nums ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    isActive
                      ? "bg-[#EBF3FF] text-[#0A4396]"
                      : "bg-[#F5F7FA] text-[#64748B]"
                  }`}
                >
                  {count}
                </span>
              )}
              {isActive && (
                <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[#0A4396]" />
              )}
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-44 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white"
            />
          ))}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center">
          <Package className="mx-auto h-10 w-10 text-[#94A3B8]" strokeWidth={1.5} />
          <p className="mt-3 text-base font-bold text-[#111827]">Chưa có đơn hàng ở mục này</p>
          <p className="mt-1 text-xs text-[#64748B]">
            Đặt cơm trưa, nước uống hoặc đồ học tập để nhận gọn tại Trạm Ngăn A–F.
          </p>
          <Link
            href="/"
            className="touch-target mt-4 inline-flex items-center rounded-full bg-[#0A4396] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#08357A]"
          >
            Chọn món ngay
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const isMeetup = order.delivery_mode === "CAMPUS_MEETUP";
            const anySellerHanded = order.vendor_orders.some((v) =>
              Boolean(v.seller_handed_over_at)
            );
            const allBuyerConfirmed = order.vendor_orders.every((v) =>
              Boolean(v.buyer_confirmed_at)
            );
            const canReview =
              flags.enable_reviews &&
              (order.order_status === "COMPLETED" || order.order_status === "FALLBACK_DROPPED");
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
                className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] px-4 py-3 sm:px-5">
                  <div className="flex items-center gap-2.5">
                    <span className="tabular-nums text-sm font-bold text-[#0A4396]">
                      #{order.short_code}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-[#64748B]">
                      <Clock className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      {new Date(order.created_at).toLocaleString("vi-VN")}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {isMeetup && (
                      <span className="rounded-full bg-[#EBF3FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#0A4396]">
                        Tự giao · 0đ
                      </span>
                    )}
                    <span
                      className={`rounded-full px-3 py-0.5 text-xs font-semibold ${
                        order.order_status === "CANCELLED"
                          ? "bg-rose-50 text-rose-700"
                          : order.order_status === "COMPLETED"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-[#EBF3FF] text-[#0A4396]"
                      }`}
                    >
                      {ORDER_STATUS_LABELS[order.order_status]}
                    </span>
                  </div>
                </div>

                <div className="space-y-3.5 p-4 sm:p-5">
                  <OrderTracker
                    orderStatus={order.order_status}
                    deliveryMode={order.delivery_mode}
                    sellerHandedOver={anySellerHanded}
                    buyerConfirmed={allBuyerConfirmed}
                  />

                  <div className="space-y-2.5">
                    {order.vendor_orders.map((vo) => {
                      const needsBuyerMeetupConfirm =
                        vo.fulfillment_mode === "CAMPUS_MEETUP" &&
                        !vo.buyer_confirmed_at &&
                        order.order_status !== "CANCELLED";

                      return (
                        <div
                          key={vo.id}
                          className="rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold text-[#111827]">
                            <span className="tabular-nums">Kiện #{vo.short_code}</span>
                            <span className="tabular-nums">{formatVnd(vo.subtotal)}</span>
                          </div>

                          <ul className="mt-2 space-y-1.5">
                            {vo.items.map((it) => {
                              const reviewKey = `${order.id}:${it.product_id}`;
                              const alreadyReviewed = Boolean(reviewedKeys[reviewKey]);
                              return (
                                <li
                                  key={it.id}
                                  className="flex flex-wrap items-center justify-between gap-2 text-[#64748B]"
                                >
                                  <span>
                                    <strong className="font-semibold text-[#111827]">
                                      {it.product_name}
                                    </strong>{" "}
                                    ×{it.qty}
                                    {it.customer_note ? (
                                      <span className="ml-1 text-[11px] italic text-[#94A3B8]">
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
                                      className={`inline-flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-semibold transition ${
                                        alreadyReviewed
                                          ? "bg-emerald-50 text-emerald-700"
                                          : "border border-[#0A4396]/30 bg-white text-[#0A4396] hover:bg-[#0A4396] hover:text-white"
                                      }`}
                                    >
                                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                                      {alreadyReviewed ? "Đã đánh giá" : "Đánh giá"}
                                    </button>
                                  )}
                                </li>
                              );
                            })}
                          </ul>

                          {needsBuyerMeetupConfirm && (
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BFDBFE] bg-[#EBF3FF] px-3 py-2.5">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#0A4396]">
                                <Handshake className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
                                {vo.seller_handed_over_at
                                  ? "Người bán đã báo giao hàng — bấm xác nhận khi đã nhận!"
                                  : "Hẹn nhận trực tiếp trong sân trường."}
                              </span>
                              <button
                                type="button"
                                disabled={confirmingMeetupId === vo.id}
                                onClick={() => void handleConfirmMeetup(vo.id)}
                                className="touch-target inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0A4396] px-3.5 text-xs font-semibold text-white transition hover:bg-[#08357A] disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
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

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
                    <div className="text-xs text-[#64748B]">
                      <span className="font-medium">
                        {order.payment_method === "VIETQR_SEPAY"
                          ? "Chuyển khoản VietQR"
                          : "Tiền mặt khi nhận"}
                      </span>
                      <span className="mx-1.5">·</span>
                      <span className="tabular-nums text-base font-bold text-[#111827]">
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
                          className="touch-target inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0A4396] px-3.5 text-xs font-semibold text-white transition hover:bg-[#08357A]"
                        >
                          <QrCode className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                          {openQrOrderId === order.id ? "Ẩn mã VietQR" : "Thanh toán VietQR"}
                        </button>
                      )}

                      {canShowTicket && !ticket && (
                        <button
                          type="button"
                          disabled={loadingTicketId === order.id}
                          onClick={() => void handleOpenTicket(order)}
                          className="touch-target inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#0A4396] bg-[#EBF3FF] px-3.5 text-xs font-semibold text-[#0A4396] transition hover:bg-[#0A4396] hover:text-white disabled:opacity-50"
                        >
                          <Ticket className="h-4 w-4" strokeWidth={1.9} />
                          {loadingTicketId === order.id ? "Đang mở vé..." : "Mở phiếu nhận hàng"}
                        </button>
                      )}
                    </div>
                  </div>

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

                  {ticket && <PickupTicketCard ticket={ticket} order={order} compact />}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {flags.enable_reviews && (
        <ReviewSheet
          target={reviewTarget}
          onClose={() => setReviewTarget(null)}
          onSubmitted={(productId, orderId) => {
            setReviewedKeys((prev) => ({ ...prev, [`${orderId}:${productId}`]: true }));
          }}
        />
      )}
    </div>
  );
}
