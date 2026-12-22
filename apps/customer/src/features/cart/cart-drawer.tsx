"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import type { Product, Promotion } from "@lhu-mini-mart/shared-types";
import NumberFlow from "@number-flow/react";
import {
  ArrowRight,
  Minus,
  Plus,
  ShoppingCart,
  Store,
  Tag,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Drawer } from "vaul";
import { useApiClient } from "@/components/api-provider";
import { VndFlow } from "@/components/vnd-flow";
import { useCart } from "@/features/cart/cart-context";
import { formatVnd } from "@/features/cart/cart-logic";
import { CouponTicket } from "@/features/cart/coupon-ticket";
import { useFeatureFlags } from "@/features/config/feature-flags-context";
import {
  SUGGESTED_COUPONS,
  type SuggestedCoupon,
} from "@/features/products/fallback-catalog-data";
import { triggerHaptic } from "@/lib/haptics";

function mapPromotionToSuggestedCoupon(promo: Promotion): SuggestedCoupon {
  const discountLabel =
    promo.discount_type === "PERCENTAGE"
      ? `-${promo.discount_value}%`
      : `-${formatVnd(promo.discount_value)}`;

  const maxCapText =
    promo.discount_type === "PERCENTAGE" && promo.max_discount_vnd
      ? ` · Tối đa ${formatVnd(promo.max_discount_vnd)}`
      : " · Toàn sàn LHU";

  return {
    code: promo.code,
    headline: promo.title,
    condition: `Đơn từ ${formatVnd(promo.min_order_vnd)}${maxCapText}`,
    minOrderVnd: promo.min_order_vnd,
    discountLabel,
  };
}

function computeOfflineDiscount(code: string, subtotalVnd: number): number | null {
  if (code === "LHU10K") {
    return subtotalVnd >= 30000 ? Math.min(10000, subtotalVnd) : null;
  }
  if (code === "SINHVIEN") {
    return subtotalVnd >= 20000 ? Math.min(15000, Math.floor(subtotalVnd * 0.15)) : null;
  }
  return null;
}

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  availableProducts?: Product[];
}

export function CartDrawer({ open, onClose }: CartDrawerProps) {
  const api = useApiClient();
  const { flags } = useFeatureFlags();
  const {
    items,
    vendorGroups,
    totals,
    appliedPromo,
    setAppliedPromo,
    updateQty,
    updateNote,
  } = useCart();

  const [coupons, setCoupons] = useState<SuggestedCoupon[]>(SUGGESTED_COUPONS);
  const [promoCode, setPromoCode] = useState("");
  const [promoStatus, setPromoStatus] = useState<string | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);

  useEffect(() => {
    if (!open || !flags.enable_promotions) return;
    let active = true;
    void api
      .listPromotions()
      .then((list) => {
        if (!active) return;
        const activePromos = list.filter((p) => p.is_active);
        if (activePromos.length > 0) {
          setCoupons(activePromos.map(mapPromotionToSuggestedCoupon));
        } else {
          setCoupons(SUGGESTED_COUPONS);
        }
      })
      .catch(() => {
        if (active) setCoupons(SUGGESTED_COUPONS);
      });
    return () => {
      active = false;
    };
  }, [api, open, flags.enable_promotions]);

  const effectiveDiscount = flags.enable_promotions ? totals.discountVnd : 0;
  const effectiveFinalTotal = Math.max(
    0,
    totals.itemsSubtotalVnd - effectiveDiscount + totals.shippingFeeVnd
  );

  async function applyCode(rawCode: string) {
    if (!flags.enable_promotions) return;
    const cleaned = rawCode.trim().toUpperCase();
    if (!cleaned) return;
    setPromoCode(cleaned);
    setCheckingPromo(true);
    setPromoStatus(null);
    try {
      const res = await api.applyPromotion({
        code: cleaned,
        subtotal_vnd: totals.itemsSubtotalVnd,
      });
      setAppliedPromo(res);
      if (res.applied) {
        triggerHaptic("success");
        toast.success(`Đã áp mã ${res.code} (-${formatVnd(res.discount_vnd)})`);
        setPromoStatus(`Đã áp mã ${res.code} (-${formatVnd(res.discount_vnd)})`);
      } else {
        setPromoStatus(res.reason ?? "Mã chưa đủ điều kiện áp dụng");
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setAppliedPromo(null);
        if (err.status === 401) {
          setPromoStatus("Vui lòng đăng nhập tài khoản để áp dụng mã giảm giá.");
        } else {
          setPromoStatus(err.message);
        }
        return;
      }

      // Network/offline error fallback only
      const fallback =
        coupons.find((c) => c.code === cleaned) ??
        SUGGESTED_COUPONS.find((c) => c.code === cleaned);
      const offlineDiscount = computeOfflineDiscount(cleaned, totals.itemsSubtotalVnd);
      if (fallback && offlineDiscount !== null) {
        setAppliedPromo({
          code: fallback.code,
          applied: true,
          discount_vnd: offlineDiscount,
          final_subtotal_vnd: Math.max(0, totals.itemsSubtotalVnd - offlineDiscount),
        });
        triggerHaptic("success");
        toast.success(`Đã áp mã ${fallback.code} (-${formatVnd(offlineDiscount)})`);
        setPromoStatus(`Đã áp mã ${fallback.code} (-${formatVnd(offlineDiscount)})`);
      } else if (fallback && totals.itemsSubtotalVnd < fallback.minOrderVnd) {
        setAppliedPromo(null);
        setPromoStatus(
          `Đơn tối thiểu ${formatVnd(fallback.minOrderVnd)} để áp mã ${fallback.code}.`
        );
      } else {
        setAppliedPromo(null);
        setPromoStatus("Không thể kiểm tra mã giảm giá lúc này.");
      }
    } finally {
      setCheckingPromo(false);
    }
  }

  async function handleApplyPromo(e: FormEvent) {
    e.preventDefault();
    await applyCode(promoCode);
  }

  return (
    <Drawer.Root open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-[#111827]/45 backdrop-blur-xs" />
        <Drawer.Content
          aria-describedby="cart-drawer-desc"
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl border-t border-[#E5E7EB] bg-[#F5F7FA] shadow-2xl focus:outline-none md:inset-y-0 md:left-auto md:right-0 md:max-h-dvh md:rounded-l-3xl md:rounded-tr-none md:border-l md:border-t-0"
        >
          <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-[#CBD5E1] md:hidden" />

          <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-white px-5 py-3.5 md:rounded-tl-3xl">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EBF3FF] text-[#0A4396]">
                <ShoppingCart className="h-5 w-5" strokeWidth={1.85} aria-hidden="true" />
              </span>
              <div>
                <Drawer.Title className="text-base font-bold text-[#111827]">
                  Giỏ hàng (<NumberFlow value={totals.itemsCount} /> món)
                </Drawer.Title>
                <p id="cart-drawer-desc" className="text-[11px] text-[#64748B]">
                  Gom chung 1 chuyến giao tới Trạm Ngăn A–F
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F7FA] text-[#64748B] hover:text-[#111827]"
              aria-label="Đóng giỏ hàng"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            {items.length === 0 ? (
              <div className="flex flex-col items-center rounded-2xl border border-dashed border-[#E2E8F0] bg-white px-6 py-10 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EBF3FF] text-[#0A4396]">
                  <ShoppingCart className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <p className="mt-3 text-sm font-bold text-[#111827]">Giỏ hàng đang trống</p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Chọn cơm trưa, nước uống hoặc đồ học tập để đặt cùng 1 đợt ship 3.000đ.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {vendorGroups.map((group) => {
                  const isRetail = group.source_type === "LHU_RETAIL";
                  return (
                    <div
                      key={group.vendor_id}
                      className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5"
                    >
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF3FF] px-2.5 py-1 text-[11px] font-semibold text-[#0A4396]">
                          {isRetail ? (
                            <Store className="h-3.5 w-3.5" strokeWidth={1.85} />
                          ) : (
                            <UtensilsCrossed className="h-3.5 w-3.5" strokeWidth={1.85} />
                          )}
                          {isRetail ? "Kho bán lẻ LHU" : "Quán đối tác · 0% đội giá"}
                        </span>
                        <span className="tabular-nums text-xs font-bold text-[#111827]">
                          {formatVnd(group.subtotal_vnd)}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {group.items.map((line) => (
                          <div
                            key={line.product.id}
                            className="rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#111827]">
                                  {line.product.name}
                                </p>
                                <p className="tabular-nums text-xs font-medium text-[#64748B]">
                                  {formatVnd(line.product.base_price)}
                                </p>
                              </div>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    triggerHaptic("tap");
                                    updateQty(line.product.id, line.qty - 1);
                                  }}
                                  aria-label={`Giảm ${line.product.name}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#111827] hover:border-[#0A4396]"
                                >
                                  {line.qty === 1 ? (
                                    <Trash2 className="h-3.5 w-3.5 text-rose-600" strokeWidth={2} />
                                  ) : (
                                    <Minus className="h-3.5 w-3.5" strokeWidth={2} />
                                  )}
                                </button>
                                <span className="tabular-nums w-6 text-center text-xs font-bold text-[#111827]">
                                  <NumberFlow value={line.qty} />
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    triggerHaptic("tap");
                                    updateQty(line.product.id, line.qty + 1);
                                  }}
                                  aria-label={`Tăng ${line.product.name}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0A4396] text-white hover:bg-[#08357A]"
                                >
                                  <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                                </button>
                              </div>
                            </div>

                            <input
                              type="text"
                              value={line.customer_note ?? ""}
                              onChange={(e) => updateNote(line.product.id, e.target.value)}
                              placeholder="Ghi chú riêng (VD: không hành, ít cơm, tách nước chấm...)"
                              aria-label={`Ghi chú cho ${line.product.name}`}
                              className="mt-2 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Promo Section — strictly hidden when enable_promotions === false */}
            {flags.enable_promotions && items.length > 0 && (
              <div className="space-y-2.5">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#111827]">
                  <Tag className="h-4 w-4 text-[#0A4396]" strokeWidth={1.85} />
                  Ưu đãi sinh viên LHU
                </p>

                <div className="space-y-2">
                  {coupons.map((coupon) => (
                    <CouponTicket
                      key={coupon.code}
                      coupon={coupon}
                      subtotalVnd={totals.itemsSubtotalVnd}
                      isApplied={appliedPromo?.applied === true && appliedPromo.code === coupon.code}
                      disabled={checkingPromo}
                      onApply={(code) => void applyCode(code)}
                    />
                  ))}
                </div>

                <form
                  onSubmit={(e) => void handleApplyPromo(e)}
                  className="rounded-2xl border border-[#E5E7EB] bg-white p-3"
                >
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      placeholder="Nhập mã giảm giá..."
                      aria-label="Nhập mã giảm giá"
                      className="flex-1 rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 py-2 text-xs uppercase text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={checkingPromo}
                      className="rounded-xl bg-[#0A4396] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#08357A] disabled:opacity-60"
                    >
                      {checkingPromo ? "Đang kiểm..." : "Áp dụng"}
                    </button>
                  </div>
                  {promoStatus && (
                    <p
                      className={`mt-2 text-xs font-medium ${
                        appliedPromo?.applied ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {promoStatus}
                    </p>
                  )}
                </form>
              </div>
            )}
          </div>

          {/* Transparent Total + Checkout CTA */}
          <div className="border-t border-[#E5E7EB] bg-white px-5 py-4 md:rounded-bl-3xl">
            <div className="space-y-1.5 text-xs text-[#64748B]">
              <div className="flex justify-between">
                <span>Tạm tính ({totals.itemsCount} món)</span>
                <span className="tabular-nums font-semibold text-[#111827]">
                  <VndFlow value={totals.itemsSubtotalVnd} />
                </span>
              </div>
              <div className="flex justify-between">
                <span>Phí giao theo đợt LHU</span>
                <span className="tabular-nums font-semibold text-[#111827]">
                  <VndFlow value={totals.shippingFeeVnd} />
                </span>
              </div>
              {effectiveDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Giảm giá ưu đãi</span>
                  <span className="tabular-nums font-semibold">
                    -<VndFlow value={effectiveDiscount} />
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#E5E7EB] pt-2 text-sm font-bold text-[#111827]">
                <span>Tổng thanh toán</span>
                <span className="tabular-nums text-[#0A4396]">
                  <VndFlow value={effectiveFinalTotal} />
                </span>
              </div>
            </div>

            <Link
              href="/checkout"
              onClick={onClose}
              aria-disabled={items.length === 0}
              className={`touch-target mt-3.5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                items.length === 0
                  ? "pointer-events-none bg-[#E5E7EB] text-[#94A3B8]"
                  : "bg-[#0A4396] text-white hover:bg-[#08357A] active:scale-[0.98]"
              }`}
            >
              Tiến hành đặt đơn
              <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
