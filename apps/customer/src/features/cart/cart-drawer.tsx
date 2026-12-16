"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import { suggestSmartCombos, type ComboProductCandidate } from "@lhu-mini-mart/lhu-delivery-engine";
import type { BudgetFilterTier, ComboNeedTag, Product } from "@lhu-mini-mart/shared-types";
import NumberFlow from "@number-flow/react";
import {
  ArrowRight,
  BowlFood,
  Minus,
  Plus,
  ShoppingCartSimple,
  Sparkle,
  Storefront,
  Tag,
  Trash,
  X,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Drawer } from "vaul";
import { useApiClient } from "@/components/api-provider";
import { LhuMascot } from "@/components/lhu-mascot";
import { useCart } from "@/features/cart/cart-context";
import { formatVnd } from "@/features/cart/cart-logic";
import { CouponTicket } from "@/features/cart/coupon-ticket";
import { SUGGESTED_COUPONS } from "@/features/products/fallback-catalog-data";
import { triggerHaptic } from "@/lib/haptics";

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  availableProducts: Product[];
}

export function CartDrawer({ open, onClose, availableProducts }: CartDrawerProps) {
  const api = useApiClient();
  const {
    items,
    vendorGroups,
    totals,
    appliedPromo,
    setAppliedPromo,
    updateQty,
    updateNote,
    addItem,
  } = useCart();

  const [promoCode, setPromoCode] = useState("");
  const [promoStatus, setPromoStatus] = useState<string | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);
  const [comboNeed, setComboNeed] = useState<ComboNeedTag>("LUNCH");

  const comboSuggestions = useMemo(() => {
    if (availableProducts.length === 0) return [];
    const candidates: ComboProductCandidate[] = availableProducts.map((p) => ({
      product_id: p.id,
      vendor_id: p.vendor_id,
      source_type: p.source_type,
      category_slug: p.source_type === "PARTNER_FOOD" ? "food" : "drinks",
      name: p.name,
      base_price: p.base_price,
      capacity_units: p.capacity_units,
      available_qty: p.is_active ? 10 : 0,
      is_active: p.is_active,
      campus_status: "ACTIVE",
      vendor_status: "OPEN",
    }));

    const budgetTier: BudgetFilterTier =
      comboNeed === "END_OF_MONTH" ? "UNDER_20K" : "FROM_20K_TO_35K";

    return suggestSmartCombos({
      candidates,
      budgetTier,
      needTag: comboNeed,
      maxSuggestions: 2,
    });
  }, [availableProducts, comboNeed]);

  async function applyCode(rawCode: string) {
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
      // Hỗ trợ trải nghiệm mượt khi API khuyến mãi chưa kết nối local
      const fallback = SUGGESTED_COUPONS.find((c) => c.code === cleaned);
      if (fallback && totals.itemsSubtotalVnd >= fallback.minOrderVnd) {
        const discount = fallback.code === "SVLHU5K" ? 5000 : 3000;
        setAppliedPromo({
          code: fallback.code,
          applied: true,
          discount_vnd: discount,
          final_subtotal_vnd: Math.max(0, totals.itemsSubtotalVnd - discount),
        });
        toast.success(`Đã áp mã ${fallback.code} (-${formatVnd(discount)})`);
        setPromoStatus(`Đã áp mã ${fallback.code} (-${formatVnd(discount)})`);
      } else {
        setAppliedPromo(null);
        setPromoStatus(
          err instanceof ApiClientError ? err.message : "Không thể kiểm tra mã giảm giá lúc này."
        );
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
        <Drawer.Overlay className="fixed inset-0 z-50 bg-[#16213E]/50 backdrop-blur-xs" />
        <Drawer.Content
          aria-describedby="cart-drawer-desc"
          className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-[28px] border-t border-[#D8E2EE] bg-[#EDF3FA] shadow-2xl focus:outline-none md:inset-y-0 md:left-auto md:right-0 md:max-h-dvh md:rounded-l-[28px] md:rounded-tr-none md:border-l md:border-t-0"
        >
          {/* Thanh kéo Vaul trên mobile */}
          <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-[#CFC9BC] md:hidden" />

          <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-white px-5 py-3.5 md:rounded-tl-[28px]">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF1EB] text-[#FF5A1F]">
                <ShoppingCartSimple size={20} weight="duotone" aria-hidden="true" />
              </span>
              <div>
                <Drawer.Title className="font-display text-base font-extrabold text-[#141413]">
                  Giỏ hàng (<NumberFlow value={totals.itemsCount} /> món)
                </Drawer.Title>
                <p id="cart-drawer-desc" className="text-[11px] text-[#575550]">
                  Gom chung 1 chuyến giao tới trạm ngăn A–F
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F3F1EC] text-[#575550] hover:bg-[#E6E2D8]"
              aria-label="Đóng giỏ hàng"
            >
              <X size={17} weight="bold" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
            {items.length === 0 ? (
              <div className="flex flex-col items-center rounded-3xl border border-dashed border-[#CFC9BC] bg-white px-6 py-8 text-center">
                <LhuMascot mood="empty" size="md" />
                <p className="font-display mt-3 text-sm font-extrabold text-[#141413]">
                  Giỏ hàng đang trống
                </p>
                <p className="mt-1 text-xs text-[#575550]">
                  Chọn món giá gốc hoặc thử Combo gợi ý thông minh ngay bên dưới nhé!
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {vendorGroups.map((group) => {
                  const isRetail = group.source_type === "LHU_RETAIL";
                  return (
                    <div
                      key={group.vendor_id}
                      className="rounded-3xl border border-[#E6E2D8] bg-white p-3.5 shadow-2xs"
                    >
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                            isRetail
                              ? "bg-[#EFF4FF] text-[#1D4ED8]"
                              : "bg-[#FFF1EB] text-[#C93F0C]"
                          }`}
                        >
                          {isRetail ? (
                            <Storefront size={13} weight="duotone" />
                          ) : (
                            <BowlFood size={13} weight="fill" />
                          )}
                          {isRetail ? "Kho bán lẻ LHU" : "Quán đối tác · 0% đội giá"}
                        </span>
                        <span className="font-mono-code text-xs font-extrabold text-[#141413]">
                          {formatVnd(group.subtotal_vnd)}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {group.items.map((line) => (
                          <div
                            key={line.product.id}
                            className="rounded-2xl border border-[#EFECE4] bg-[#FAF9F6] p-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-display text-sm font-bold text-[#141413]">
                                  {line.product.name}
                                </p>
                                <p className="font-mono-code text-xs font-semibold text-[#575550]">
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
                                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E6E2D8] bg-white text-[#141413] hover:border-[#141413]"
                                >
                                  {line.qty === 1 ? (
                                    <Trash size={14} weight="bold" className="text-rose-600" />
                                  ) : (
                                    <Minus size={14} weight="bold" />
                                  )}
                                </button>
                                <span className="font-mono-code w-6 text-center text-xs font-extrabold text-[#141413]">
                                  <NumberFlow value={line.qty} />
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    triggerHaptic("tap");
                                    updateQty(line.product.id, line.qty + 1);
                                  }}
                                  aria-label={`Tăng ${line.product.name}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#141413] text-white hover:bg-[#FF5A1F]"
                                >
                                  <Plus size={14} weight="bold" />
                                </button>
                              </div>
                            </div>

                            <input
                              type="text"
                              value={line.customer_note ?? ""}
                              onChange={(e) => updateNote(line.product.id, e.target.value)}
                              placeholder="Ghi chú riêng (VD: không hành, ít cơm, tách nước chấm...)"
                              aria-label={`Ghi chú cho ${line.product.name}`}
                              className="mt-2 w-full rounded-xl border border-[#E6E2D8] bg-white px-2.5 py-1.5 text-xs text-[#141413] placeholder:text-[#8C8982] focus:border-[#FF5A1F] focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Gợi ý Combo thông minh theo nhu cầu sinh viên */}
            {comboSuggestions.length > 0 && (
              <div className="rounded-3xl border border-[#FCD5C5] bg-[#FFF8F4] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#C93F0C]">
                    <Sparkle size={15} weight="fill" aria-hidden="true" />
                    Combo gợi ý cho bạn
                  </div>
                  <div className="flex gap-1">
                    {(
                      [
                        { tag: "LUNCH", label: "Bữa trưa" },
                        { tag: "EXAM_ROOM", label: "Phòng thi" },
                        { tag: "END_OF_MONTH", label: "Cuối tháng" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.tag}
                        type="button"
                        onClick={() => setComboNeed(opt.tag)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                          comboNeed === opt.tag
                            ? "bg-[#141413] text-[#FAF9F6]"
                            : "bg-white text-[#575550] ring-1 ring-[#E6E2D8]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  {comboSuggestions.map((combo) => (
                    <div
                      key={combo.combo_id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-[#FCD5C5]/80 bg-white p-3"
                    >
                      <div className="min-w-0">
                        <p className="font-display truncate text-xs font-extrabold text-[#141413]">
                          {combo.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#575550]">{combo.reason}</p>
                        <p className="font-mono-code mt-1 text-xs font-extrabold text-[#C93F0C]">
                          {formatVnd(combo.total_price_vnd)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          let addedCount = 0;
                          for (const cItem of combo.items) {
                            const found = availableProducts.find((p) => p.id === cItem.product_id);
                            if (found) {
                              addItem(found, cItem.qty);
                              addedCount += 1;
                            }
                          }
                          if (addedCount > 0) {
                            triggerHaptic("success");
                            toast.success(`Đã thêm ${combo.title} vào giỏ!`);
                          }
                        }}
                        className="shrink-0 rounded-xl bg-[#141413] px-3 py-2 text-xs font-bold text-[#FAF9F6] hover:bg-[#FF5A1F]"
                      >
                        + Thêm
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Coupon cắt khuyết + Ô nhập mã khuyến mãi */}
            {items.length > 0 && (
              <div className="space-y-2.5">
                <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#141413]">
                  <Tag size={15} weight="duotone" className="text-[#FF5A1F]" />
                  Ưu đãi sinh viên LHU
                </p>

                <div className="space-y-2">
                  {SUGGESTED_COUPONS.map((coupon) => (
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
                  className="rounded-2xl border border-[#E6E2D8] bg-white p-3"
                >
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      placeholder="Nhập mã khác (VD: LHUFREE)"
                      aria-label="Nhập mã giảm giá"
                      className="font-mono-code flex-1 rounded-xl border border-[#E6E2D8] bg-[#FAF9F6] px-3 py-2 text-xs uppercase text-[#141413] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={checkingPromo}
                      className="rounded-xl bg-[#141413] px-3.5 py-2 text-xs font-bold text-[#FAF9F6] hover:bg-[#FF5A1F] disabled:opacity-60"
                    >
                      {checkingPromo ? "Đang kiểm..." : "Áp dụng"}
                    </button>
                  </div>
                  {promoStatus && (
                    <p
                      className={`mt-2 text-xs font-semibold ${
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

          {/* Tổng tiền minh bạch + CTA Checkout */}
          <div className="border-t border-[#E6E2D8] bg-white px-5 py-4 md:rounded-bl-[28px]">
            <div className="space-y-1.5 text-xs text-[#575550]">
              <div className="flex justify-between">
                <span>Tạm tính ({totals.itemsCount} món)</span>
                <span className="font-mono-code font-bold text-[#141413]">
                  <NumberFlow value={totals.itemsSubtotalVnd} format={{ useGrouping: true }} suffix="đ" />
                </span>
              </div>
              <div className="flex justify-between">
                <span>Phí giao theo đợt LHU</span>
                <span className="font-mono-code font-bold text-[#141413]">
                  <NumberFlow value={totals.shippingFeeVnd} format={{ useGrouping: true }} suffix="đ" />
                </span>
              </div>
              {totals.discountVnd > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Giảm giá ưu đãi</span>
                  <span className="font-mono-code font-bold">
                    -<NumberFlow value={totals.discountVnd} format={{ useGrouping: true }} suffix="đ" />
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#EFECE4] pt-2 text-sm font-extrabold text-[#141413]">
                <span>Tổng thanh toán</span>
                <span className="font-mono-code text-[#C93F0C]">
                  <NumberFlow value={totals.finalTotalVnd} format={{ useGrouping: true }} suffix="đ" />
                </span>
              </div>
            </div>

            <Link
              href="/checkout"
              onClick={onClose}
              aria-disabled={items.length === 0}
              className={`touch-target mt-3.5 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-extrabold transition ${
                items.length === 0
                  ? "pointer-events-none bg-[#D8E2EE] text-[#8492A6]"
                  : "bg-[#D85A2A] text-white shadow-md hover:bg-[#BF481C] active:scale-[0.98]"
              }`}
            >
              Tiến hành đặt đơn
              <ArrowRight size={17} weight="bold" aria-hidden="true" />
            </Link>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
