import { useCallback, useEffect, useState } from "react";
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
import { formatVnd } from "../../lib/format";

type ModerationTab = "SHOPS" | "PRODUCTS" | "REVIEWS";

const SANDBOX_PENDING_SHOPS: Vendor[] = [
  {
    id: "99991111-1111-4111-8111-111111111101",
    owner_user_id: "11111111-1111-4111-8111-111111111109",
    name: "Tiệm Len Móc Thảo Nhi LHU",
    short_name: "Len Thảo Nhi",
    slug: "tiem-len-moc-thao-nhi-lhu",
    story: "Chuyên hoa len tốt nghiệp, móc khóa thú bông tự làm 100%, nhận giao sân trường CS3.",
    vendor_type: "STUDENT_SHOP",
    zone_id: "11111111-1111-4111-8111-111111111101",
    confirmation_mode: "SELF_MANAGED",
    vendor_status: "PAUSED",
    total_portions_per_slot: 50,
    current_commission_rate: 0.03,
    map_x: 106.7952,
    map_y: 10.9554,
    student_faculty: "Khoa Quản trị - K22",
    approval_status: "PENDING_REVIEW",
    supported_fulfillment: ["STATION_BATCH", "CAMPUS_MEETUP"],
  },
];

const SANDBOX_PENDING_PRODUCTS: Product[] = [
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

const SANDBOX_REVIEWS: ProductReview[] = [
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
  const [tab, setTab] = useState<ModerationTab>("SHOPS");
  const [loading, setLoading] = useState(false);

  const [pendingShops, setPendingShops] = useState<Vendor[]>(SANDBOX_PENDING_SHOPS);
  const [pendingProducts, setPendingProducts] = useState<Product[]>(SANDBOX_PENDING_PRODUCTS);
  const [reviews, setReviews] = useState<ProductReview[]>(SANDBOX_REVIEWS);

  const [shopCommission, setShopCommission] = useState<Record<string, number>>({});
  const [shopNotes, setShopNotes] = useState<Record<string, string>>({});
  const [prodNotes, setProdNotes] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    if (!session || session.isSandboxMode) return;
    setLoading(true);
    try {
      const [shops, prods, revs] = await Promise.all([
        api.core.listPendingStudentShops(),
        api.core.listPendingStudentProducts(),
        api.listAdminReviews(),
      ]);
      setPendingShops(shops);
      setPendingProducts(prods);
      setReviews(revs);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không tải được hàng chờ kiểm duyệt.");
    } finally {
      setLoading(false);
    }
  }, [api, session]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleReviewShop(vendor: Vendor, decision: "APPROVED" | "REJECTED") {
    const commissionRate = shopCommission[vendor.id] ?? vendor.current_commission_rate ?? 0.03;
    const note = shopNotes[vendor.id]?.trim();
    try {
      if (session && !session.isSandboxMode) {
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
      if (session && !session.isSandboxMode) {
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
      if (session && !session.isSandboxMode) {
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-4 sm:p-5">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-black text-[#16213E] sm:text-xl">
            <ShieldCheck className="h-5 w-5 text-[#D85A2A]" />
            Kiểm duyệt Shop Sinh viên, Sản phẩm &amp; Đánh giá O2O
          </h1>
          <p className="text-xs text-[#52607A]">
            Mọi Shop Sinh viên và từng sản phẩm mới đều qua Admin duyệt 1 chạm trước khi hiển thị
            trên sàn LHU.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadData()}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D8E2EE] bg-white px-3.5 text-xs font-extrabold text-[#16213E] hover:border-[#16213E]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Làm mới
        </button>
      </div>

      {/* 3 Tab */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "SHOPS" as const, label: `Hồ sơ Shop SV (${pendingShops.length})`, icon: Store },
          { id: "PRODUCTS" as const, label: `Sản phẩm SV (${pendingProducts.length})`, icon: Package },
          { id: "REVIEWS" as const, label: `Đánh giá O2O (${reviews.length})`, icon: Star },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition ${
                active
                  ? "bg-[#16213E] text-[#FAF9F5]"
                  : "border border-[#D8E2EE] bg-[#FAF9F5] text-[#52607A] hover:text-[#16213E]"
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: HỒ SƠ SHOP SV */}
      {tab === "SHOPS" && (
        <div className="space-y-3">
          {pendingShops.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#C2D1E3] bg-[#FAF9F5] p-8 text-center text-sm font-bold text-[#175F58]">
              Không còn hồ sơ Shop Sinh viên nào đang chờ duyệt.
            </div>
          ) : (
            pendingShops.map((shop) => (
              <article
                key={shop.id}
                className="rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="rounded-full bg-[#FEF6E7] px-2.5 py-0.5 text-[10px] font-extrabold text-[#9A5E0A]">
                      PENDING_REVIEW · STUDENT_SHOP
                    </span>
                    <h2 className="mt-1.5 text-lg font-black text-[#16213E]">{shop.name}</h2>
                    <p className="text-xs font-bold text-[#52607A]">
                      {shop.student_faculty ?? "Sinh viên LHU"} · Hình thức giao:{" "}
                      {(shop.supported_fulfillment ?? ["STATION_BATCH"]).join(", ")}
                    </p>
                    {shop.story && (
                      <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[#52607A]">
                        {shop.story}
                      </p>
                    )}
                  </div>

                  {shop.cover_image_url && (
                    <a
                      href={shop.cover_image_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block h-20 w-32 overflow-hidden rounded-xl border border-[#D8E2EE] bg-white"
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
                    <label className="block text-[11px] font-bold text-[#52607A]">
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
                      className="mt-1 h-10 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-xs font-extrabold text-[#16213E]"
                    >
                      <option value={0}>0% (Ưu đãi khởi nghiệp)</option>
                      <option value={0.02}>2% (Tiêu chuẩn SV)</option>
                      <option value={0.03}>3% (Mặc định)</option>
                    </select>
                  </div>

                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-bold text-[#52607A]">
                      Ghi chú duyệt / Lý do từ chối
                    </label>
                    <input
                      value={shopNotes[shop.id] ?? ""}
                      onChange={(e) =>
                        setShopNotes((prev) => ({ ...prev, [shop.id]: e.target.value }))
                      }
                      placeholder="VD: Đã xác minh thẻ SV K22..."
                      className="mt-1 h-10 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-xs font-semibold text-[#16213E]"
                    />
                  </div>

                  <div className="flex items-end gap-2 sm:col-span-4">
                    <button
                      type="button"
                      onClick={() => void handleReviewShop(shop, "APPROVED")}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1F7A72] px-3 text-xs font-extrabold text-white hover:bg-[#175F58]"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Duyệt Shop
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReviewShop(shop, "REJECTED")}
                      className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-[#F8CFC3] bg-[#FFF2EE] px-3 text-xs font-extrabold text-[#B84C32] hover:bg-red-600 hover:text-white"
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
      {tab === "PRODUCTS" && (
        <div className="space-y-3">
          {pendingProducts.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#C2D1E3] bg-[#FAF9F5] p-8 text-center text-sm font-bold text-[#175F58]">
              Không còn sản phẩm Shop Sinh viên nào đang chờ duyệt.
            </div>
          ) : (
            pendingProducts.map((prod) => (
              <article
                key={prod.id}
                className="rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-4 sm:p-5"
              >
                <div className="flex flex-wrap gap-4">
                  <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-[#D8E2EE] bg-white">
                    {prod.image_url ? (
                      <img
                        src={prod.image_url}
                        alt={prod.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#8492A6]">
                        <Package className="h-7 w-7" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#EAF6F4] px-2.5 py-0.5 text-[10px] font-extrabold text-[#175F58]">
                        {prod.origin_type ?? "HANDMADE"}
                      </span>
                      <span className="font-mono text-sm font-black text-[#D85A2A]">
                        {formatVnd(prod.base_price)}
                      </span>
                      {prod.stock_qty_simple != null && (
                        <span className="text-xs font-semibold text-[#52607A]">
                          · Tồn: {prod.stock_qty_simple}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-1 text-base font-black text-[#16213E]">{prod.name}</h2>
                    {prod.description && (
                      <p className="mt-1 text-xs text-[#52607A]">{prod.description}</p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        value={prodNotes[prod.id] ?? ""}
                        onChange={(e) =>
                          setProdNotes((prev) => ({ ...prev, [prod.id]: e.target.value }))
                        }
                        placeholder="Ghi chú kiểm duyệt..."
                        className="h-10 min-w-[200px] flex-1 rounded-xl border border-[#D8E2EE] bg-white px-3 text-xs font-semibold text-[#16213E]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleModerateProduct(prod, "APPROVED")}
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1F7A72] px-4 text-xs font-extrabold text-white hover:bg-[#175F58]"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Duyệt lên kệ
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModerateProduct(prod, "REJECTED")}
                        className="inline-flex h-10 items-center gap-1 rounded-xl border border-[#F8CFC3] bg-[#FFF2EE] px-3.5 text-xs font-extrabold text-[#B84C32] hover:bg-red-600 hover:text-white"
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
      {tab === "REVIEWS" && (
        <div className="grid gap-3 sm:grid-cols-2">
          {reviews.map((rev) => (
            <article
              key={rev.id}
              className="flex flex-col justify-between rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-[#16213E]">
                    {rev.author_display_name}
                  </div>
                  <span className="font-mono text-xs font-bold text-[#D98A1F]">
                    {"★".repeat(rev.rating)}
                  </span>
                </div>
                {rev.comment && (
                  <p className="mt-2 text-xs leading-relaxed text-[#52607A]">{rev.comment}</p>
                )}
                {rev.photo_urls.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {rev.photo_urls.map((url, idx) => (
                      <img
                        key={`${rev.id}-${idx}`}
                        src={url}
                        alt="Ảnh đánh giá khách"
                        className="h-14 w-14 rounded-xl border border-[#D8E2EE] object-cover"
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-dashed border-[#D8E2EE] pt-3">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                    rev.status === "PUBLISHED"
                      ? "bg-[#EAF6F4] text-[#175F58]"
                      : "bg-[#EDF3FA] text-[#52607A]"
                  }`}
                >
                  {rev.status}
                </span>
                <button
                  type="button"
                  onClick={() => void handleToggleReview(rev)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D8E2EE] bg-white px-3 text-[11px] font-extrabold text-[#16213E] hover:border-[#16213E]"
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
