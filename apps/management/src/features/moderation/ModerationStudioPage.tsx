import { useCallback, useEffect, useMemo, useState } from "react";
import type { Product, ProductReview, Vendor } from "@lhu-mini-mart/shared-types";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Package,
  RefreshCw,
  ShieldCheck,
  Star,
  Store,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/auth-context";
import { useFeatureFlags } from "../../lib/feature-flags-context";
import { formatVnd } from "../../lib/format";

type ModerationTab = "SHOPS" | "PRODUCTS" | "REVIEWS";

const DEFAULT_PENDING_SHOPS: Vendor[] = [
  {
    id: "99991111-1111-4111-8111-111111111101",
    owner_user_id: "11111111-1111-4111-8111-111111111109",
    name: "Tiệm Len Móc Thảo Nhi LHU",
    short_name: "Len Thảo Nhi",
    slug: "tiem-len-moc-thao-nhi-lhu",
    story: "Chuyên hoa len tốt nghiệp, móc khóa thú bông tự làm 100%, nhận giao sân trường CS3.",
    vendor_type: "STUDENT_SHOP",
    campus_ids: ["bbbb0000-0000-4000-8000-000000000003"],
    confirmation_mode: "SELF_MANAGED",
    vendor_status: "PAUSED",
    total_portions_per_slot: 50,
    current_commission_rate: 0.03,
    map_x: 106.7952,
    map_y: 10.9554,
    is_pinned: false,
    student_faculty: "Khoa Quản trị - K22",
    approval_status: "PENDING_REVIEW",
    supported_fulfillment: ["STATION_BATCH", "CAMPUS_MEETUP"],
  },
];

const DEFAULT_PENDING_PRODUCTS: Product[] = [
  {
    id: "88881111-1111-4111-8111-111111111101",
    vendor_id: "99991111-1111-4111-8111-111111111101",
    category_id: "55555555-5555-4555-8555-555555555505",
    source_type: "STUDENT_SHOP",
    sku: null,
    slug: "moc-khoa-gau-len-handmade",
    name: "Móc Khóa Gấu Len Handmade",
    description: "Len milk cotton mềm mịn, nhận phối màu theo yêu cầu.",
    base_price: 35000,
    capacity_units: 1,
    image_url: null,
    is_active: false,
    origin_type: "HANDMADE",
    stock_qty_simple: 12,
    moderation_status: "PENDING_REVIEW",
  },
];

const DEFAULT_REVIEWS: ProductReview[] = [
  {
    id: "77771111-1111-4111-8111-111111111101",
    product_id: "44444444-4444-4444-8444-444444444401",
    order_id: "66666666-6666-4666-8666-666666666601",
    user_id: "11111111-1111-4111-8111-111111111101",
    author_display_name: "Nguyễn Minh Anh (K22)",
    rating: 5,
    comment: "Cơm nóng hổi, nhận ở ngăn B CS3 đúng 12h15 siêu nhanh!",
    photo_urls: [],
    is_verified_purchase: true,
    status: "PUBLISHED",
    created_at: new Date().toISOString(),
  },
];

export function ModerationStudioPage() {
  const { api, session } = useAuth();
  const { flags } = useFeatureFlags();
  const isLive = Boolean(session && !session.isSandboxMode);

  const availableTabs = useMemo<
    Array<{ id: ModerationTab; label: string; icon: typeof Store }>
  >(() => {
    const list: Array<{ id: ModerationTab; label: string; icon: typeof Store }> = [];
    if (flags.enable_student_shop) {
      list.push({ id: "SHOPS", label: "Hồ sơ Shop SV", icon: Store });
      list.push({ id: "PRODUCTS", label: "Sản phẩm SV", icon: Package });
    }
    if (flags.enable_reviews) {
      list.push({ id: "REVIEWS", label: "Đánh giá O2O", icon: Star });
    }
    return list;
  }, [flags.enable_student_shop, flags.enable_reviews]);

  const [tab, setTab] = useState<ModerationTab>(() => availableTabs[0]?.id ?? "REVIEWS");
  const [loading, setLoading] = useState(false);

  const [pendingShops, setPendingShops] = useState<Vendor[]>(DEFAULT_PENDING_SHOPS);
  const [pendingProducts, setPendingProducts] = useState<Product[]>(DEFAULT_PENDING_PRODUCTS);
  const [reviews, setReviews] = useState<ProductReview[]>(DEFAULT_REVIEWS);

  const [shopCommission, setShopCommission] = useState<Record<string, number>>({});
  const [shopNotes, setShopNotes] = useState<Record<string, string>>({});
  const [prodNotes, setProdNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.id === tab)) {
      setTab(availableTabs[0]!.id);
    }
  }, [availableTabs, tab]);

  const loadData = useCallback(async () => {
    if (!isLive) return;
    setLoading(true);
    try {
      const [shops, prods, revs] = await Promise.all([
        flags.enable_student_shop ? api.core.listPendingStudentShops() : Promise.resolve([]),
        flags.enable_student_shop ? api.core.listPendingStudentProducts() : Promise.resolve([]),
        flags.enable_reviews ? api.listAdminReviews() : Promise.resolve([]),
      ]);
      setPendingShops(shops);
      setPendingProducts(prods);
      setReviews(revs);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không tải được hàng chờ kiểm duyệt.");
    } finally {
      setLoading(false);
    }
  }, [api, isLive, flags.enable_student_shop, flags.enable_reviews]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleReviewShop(vendor: Vendor, decision: "APPROVED" | "REJECTED") {
    const commissionRate = shopCommission[vendor.id] ?? vendor.current_commission_rate ?? 0.03;
    const note = shopNotes[vendor.id]?.trim();
    try {
      if (isLive) {
        await api.core.reviewStudentShop(vendor.id, {
          approval_status: decision,
          approval_note: note || undefined,
          commission_rate: commissionRate,
        });
      }
      setPendingShops((prev) => prev.filter((s) => s.id !== vendor.id));
      toast.success(
        decision === "APPROVED"
          ? `Đã duyệt mở Shop "${vendor.name}" (hoa hồng ${Math.round(commissionRate * 100)}%).`
          : `Đã từ chối hồ sơ Shop "${vendor.name}".`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể cập nhật hồ sơ Shop.");
    }
  }

  async function handleModerateProduct(product: Product, decision: "APPROVED" | "REJECTED") {
    const note = prodNotes[product.id]?.trim();
    try {
      if (isLive) {
        await api.core.moderateStudentProduct(product.id, {
          moderation_status: decision,
          moderation_note: note || undefined,
        });
      }
      setPendingProducts((prev) => prev.filter((p) => p.id !== product.id));
      toast.success(
        decision === "APPROVED"
          ? `Đã duyệt lên kệ công khai "${product.name}".`
          : `Đã từ chối sản phẩm "${product.name}".`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể duyệt sản phẩm.");
    }
  }

  async function handleToggleReview(rev: ProductReview) {
    const nextStatus = rev.status === "PUBLISHED" ? "HIDDEN" : "PUBLISHED";
    try {
      if (isLive) {
        await api.updateReviewStatus(rev.id, nextStatus);
      }
      setReviews((prev) =>
        prev.map((r) => (r.id === rev.id ? { ...r, status: nextStatus } : r))
      );
      toast.success(
        nextStatus === "PUBLISHED" ? "Đã hiển thị đánh giá công khai." : "Đã ẩn đánh giá."
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không đổi được trạng thái đánh giá.");
    }
  }

  function getTabCount(id: ModerationTab): number {
    if (id === "SHOPS") return pendingShops.length;
    if (id === "PRODUCTS") return pendingProducts.length;
    return reviews.length;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-bold text-[#111827]">
            <ShieldCheck className="h-5 w-5 text-[#0A4396]" />
            Kiểm duyệt Nội dung &amp; Shop Sinh viên
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Duyệt hồ sơ Shop Sinh viên, từng sản phẩm mới và đánh giá O2O trước khi công khai.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadData()}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-xs font-semibold text-[#111827] hover:border-[#0A4396] hover:text-[#0A4396]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Làm mới
        </button>
      </div>

      {/* Sub-tabs filtered by Feature Flags */}
      <div className="flex flex-wrap gap-2">
        {availableTabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition ${
                active
                  ? "bg-[#0A4396] text-white"
                  : "border border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#0A4396] hover:text-[#111827]"
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label} ({getTabCount(t.id)})
            </button>
          );
        })}
      </div>

      {/* TAB 1: HỒ SƠ SHOP SV */}
      {tab === "SHOPS" && flags.enable_student_shop && (
        <div className="space-y-3">
          {pendingShops.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-8 text-center text-sm font-semibold text-[#16A34A]">
              Không còn hồ sơ Shop Sinh viên nào đang chờ duyệt.
            </div>
          ) : (
            pendingShops.map((shop) => (
              <article
                key={shop.id}
                className="rounded-xl border border-[#E2E8F0] bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-bold text-[#B45309]">
                      CHỜ DUYỆT · SHOP SINH VIÊN
                    </span>
                    <h2 className="mt-1.5 text-base font-bold text-[#111827]">{shop.name}</h2>
                    <p className="text-xs font-medium text-[#64748B]">
                      {shop.student_faculty ?? "Sinh viên LHU"} · Hình thức giao:{" "}
                      {(shop.supported_fulfillment ?? ["STATION_BATCH"]).join(", ")}
                    </p>
                    {shop.story && (
                      <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[#64748B]">
                        {shop.story}
                      </p>
                    )}
                  </div>

                  {shop.cover_image_url && (
                    <a
                      href={shop.cover_image_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block h-20 w-32 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]"
                    >
                      <img
                        src={shop.cover_image_url}
                        alt="Ảnh hồ sơ Shop SV"
                        className="h-full w-full object-cover"
                      />
                    </a>
                  )}
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-[#64748B]">
                      Hoa hồng sàn (%)
                    </label>
                    <select
                      value={shopCommission[shop.id] ?? shop.current_commission_rate ?? 0.03}
                      onChange={(e) =>
                        setShopCommission((prev) => ({
                          ...prev,
                          [shop.id]: Number.parseFloat(e.target.value),
                        }))
                      }
                      className="mt-1 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#111827]"
                    >
                      <option value={0}>0% (Ưu đãi khởi nghiệp)</option>
                      <option value={0.02}>2% (Tiêu chuẩn SV)</option>
                      <option value={0.03}>3% (Mặc định)</option>
                    </select>
                  </div>

                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-semibold text-[#64748B]">
                      Ghi chú duyệt / Lý do từ chối
                    </label>
                    <input
                      value={shopNotes[shop.id] ?? ""}
                      onChange={(e) =>
                        setShopNotes((prev) => ({ ...prev, [shop.id]: e.target.value }))
                      }
                      placeholder="VD: Đã xác minh thẻ SV K22..."
                      className="mt-1 h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="flex items-end gap-2 sm:col-span-4">
                    <button
                      type="button"
                      onClick={() => void handleReviewShop(shop, "APPROVED")}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#16A34A] px-3 text-xs font-semibold text-white hover:bg-[#15803D]"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Duyệt Shop
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReviewShop(shop, "REJECTED")}
                      className="inline-flex h-10 items-center justify-center gap-1 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#DC2626] hover:bg-[#DC2626] hover:text-white"
                    >
                      <XCircle className="h-4 w-4" />
                      Từ chối
                    </button>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {/* TAB 2: SẢN PHẨM CHỜ DUYỆT */}
      {tab === "PRODUCTS" && flags.enable_student_shop && (
        <div className="space-y-3">
          {pendingProducts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-8 text-center text-sm font-semibold text-[#16A34A]">
              Không còn sản phẩm Shop Sinh viên nào đang chờ duyệt.
            </div>
          ) : (
            pendingProducts.map((prod) => (
              <article
                key={prod.id}
                className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5"
              >
                <div className="flex flex-wrap gap-4">
                  <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
                    {prod.image_url ? (
                      <img
                        src={prod.image_url}
                        alt={prod.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#94A3B8]">
                        <Package className="h-7 w-7" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#EBF3FF] px-2.5 py-0.5 text-[10px] font-bold text-[#0A4396]">
                        {prod.origin_type ?? "HANDMADE"}
                      </span>
                      <span className="font-mono text-sm font-bold text-[#111827] tabular-nums">
                        {formatVnd(prod.base_price)}
                      </span>
                      {prod.stock_qty_simple != null && (
                        <span className="text-xs font-medium text-[#64748B]">
                          · Tồn: {prod.stock_qty_simple}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-1 text-base font-bold text-[#111827]">{prod.name}</h2>
                    {prod.description && (
                      <p className="mt-1 text-xs text-[#64748B]">{prod.description}</p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        value={prodNotes[prod.id] ?? ""}
                        onChange={(e) =>
                          setProdNotes((prev) => ({ ...prev, [prod.id]: e.target.value }))
                        }
                        placeholder="Ghi chú kiểm duyệt..."
                        className="h-10 min-w-[200px] flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleModerateProduct(prod, "APPROVED")}
                        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#16A34A] px-4 text-xs font-semibold text-white hover:bg-[#15803D]"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Duyệt lên kệ
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModerateProduct(prod, "REJECTED")}
                        className="inline-flex h-10 items-center gap-1 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 text-xs font-semibold text-[#DC2626] hover:bg-[#DC2626] hover:text-white"
                      >
                        <XCircle className="h-4 w-4" />
                        Từ chối
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {/* TAB 3: ĐÁNH GIÁ O2O */}
      {tab === "REVIEWS" && flags.enable_reviews && (
        <div className="grid gap-3 sm:grid-cols-2">
          {reviews.map((rev) => (
            <article
              key={rev.id}
              className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#111827]">
                    {rev.author_display_name}
                  </div>
                  <span className="font-mono text-xs font-bold text-[#D97706]">
                    {"★".repeat(rev.rating)}
                  </span>
                </div>
                {rev.comment && (
                  <p className="mt-2 text-xs leading-relaxed text-[#64748B]">{rev.comment}</p>
                )}
                {rev.photo_urls.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {rev.photo_urls.map((url, idx) => (
                      <img
                        key={`${rev.id}-${idx}`}
                        src={url}
                        alt="Ảnh đánh giá khách"
                        className="h-14 w-14 rounded-lg border border-[#E2E8F0] object-cover"
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-3">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    rev.status === "PUBLISHED"
                      ? "bg-[#DCFCE7] text-[#16A34A]"
                      : "bg-[#F1F5F9] text-[#64748B]"
                  }`}
                >
                  {rev.status === "PUBLISHED" ? "ĐANG HIỂN THỊ" : "ĐÃ ẨN"}
                </span>
                <button
                  type="button"
                  onClick={() => void handleToggleReview(rev)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-3 text-[11px] font-semibold text-[#111827] hover:border-[#0A4396] hover:text-[#0A4396]"
                >
                  {rev.status === "PUBLISHED" ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" /> Ẩn đánh giá
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" /> Hiển thị lại
                    </>
                  )}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
