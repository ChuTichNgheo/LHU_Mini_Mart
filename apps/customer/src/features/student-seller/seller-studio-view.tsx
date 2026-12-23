"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import type {
  Campus,
  Category,
  Product,
  ProductOriginType,
  Vendor,
  VendorOrder,
} from "@lhu-mini-mart/shared-types";
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  Handshake,
  Package,
  Plus,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Store,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";
import { Drawer } from "vaul";
import { useApiClient } from "@/components/api-provider";
import { useAuth } from "@/features/auth/auth-context";
import { formatVnd } from "@/features/cart/cart-logic";
import {
  FeatureUnavailableNotice,
  useFeatureFlags,
} from "@/features/config/feature-flags-context";
import { triggerHaptic } from "@/lib/haptics";

const ORIGIN_OPTIONS: Array<{ value: ProductOriginType; label: string; desc: string }> = [
  { value: "HANDMADE", label: "Đồ Handmade", desc: "Len móc, vòng tay, phụ kiện tự làm" },
  { value: "HOMEMADE_FOOD", label: "Đồ ăn nhà làm", desc: "Bánh tráng, trà sữa, bánh ngọt SV" },
  { value: "RESELL_IMPORT", label: "Gom order / Nhập", desc: "Đồ tiện ích, phụ kiện học tập" },
  { value: "SECONDHAND", label: "Giáo trình / Đồ cũ", desc: "Sách, máy tính bỏ túi, pass lại" },
];

type StudioTab = "PRODUCTS" | "ORDERS" | "PROFILE";

export function SellerStudioView() {
  const api = useApiClient();
  const { flags, loaded: flagsLoaded } = useFeatureFlags();
  const { isAuthenticated, isLoading: authLoading, user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [shop, setShop] = useState<Vendor | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [approvedCount, setApprovedCount] = useState(0);
  const [shopOrders, setShopOrders] = useState<VendorOrder[]>([]);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [activeTab, setActiveTab] = useState<StudioTab>("PRODUCTS");
  const [addSheetOpen, setAddSheetOpen] = useState(false);

  const [shopName, setShopName] = useState("");
  const [shortName, setShortName] = useState("");
  const [faculty, setFaculty] = useState("");
  const [story, setStory] = useState("");
  const [campusId, setCampusId] = useState("");
  const [supportStation, setSupportStation] = useState(true);
  const [supportMeetup, setSupportMeetup] = useState(true);
  const [coverUrl, setCoverUrl] = useState("");
  const [studentCardUrl, setStudentCardUrl] = useState("");
  const [uploadingShopImg, setUploadingShopImg] = useState(false);
  const [submittingShop, setSubmittingShop] = useState(false);

  const [prodCategoryId, setProdCategoryId] = useState("");
  const [prodName, setProdName] = useState("");
  const [prodDesc, setProdDesc] = useState("");
  const [prodPrice, setProdPrice] = useState("25000");
  const [prodOrigin, setProdOrigin] = useState<ProductOriginType>("HANDMADE");
  const [prodStock, setProdStock] = useState("10");
  const [prodQuickNotes, setProdQuickNotes] = useState("Gói quà, Giao giờ nghỉ trưa");
  const [prodImageUrl, setProdImageUrl] = useState("");
  const [prodGallery, setProdGallery] = useState<string[]>([]);
  const [uploadingProdImg, setUploadingProdImg] = useState(false);
  const [submittingProd, setSubmittingProd] = useState(false);
  const [actionOrderId, setActionOrderId] = useState<string | null>(null);

  const loadStudio = useCallback(async () => {
    if (!flags.enable_student_shop) return;
    setLoading(true);
    try {
      const [myShop, campusList, catList] = await Promise.all([
        api.getMyStudentShop(),
        api.listCampuses(),
        api.listCategories(),
      ]);
      setShop(myShop.shop);
      setProducts(myShop.products);
      setPendingCount(myShop.pending_product_count);
      setApprovedCount(myShop.approved_product_count);
      setCampuses(campusList);
      setCategories(catList);

      if (campusList.length > 0) {
        setCampusId((prev) =>
          campusList.some((c) => c.id === prev) ? prev : campusList[0].id
        );
      } else {
        setCampusId("");
      }
      const studentCat = catList.find((c) => c.slug === "student-market") ?? catList[0];
      if (studentCat) {
        setProdCategoryId((prev) =>
          catList.some((c) => c.id === prev) ? prev : studentCat.id
        );
      } else {
        setProdCategoryId("");
      }

      if (myShop.shop?.approval_status === "APPROVED") {
        try {
          const orders = await api.listMyStudentShopOrders();
          setShopOrders(orders);
        } catch {
          setShopOrders([]);
        }
      }
    } catch {
      // Giữ trạng thái hiện tại
    } finally {
      setLoading(false);
    }
  }, [api, flags.enable_student_shop]);

  useEffect(() => {
    if (!flags.enable_student_shop) return;
    if (authLoading) return;
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    void loadStudio();
  }, [authLoading, flags.enable_student_shop, isAuthenticated, loadStudio]);

  if (!flagsLoaded) {
    return (
      <div className="mx-auto max-w-md py-10 text-center text-sm text-[#64748B]">
        Đang kiểm tra trạng thái Shop Sinh viên...
      </div>
    );
  }

  if (!flags.enable_student_shop) {
    return (
      <FeatureUnavailableNotice
        title="Góc Shop Sinh viên tạm thời đóng"
        description="Tính năng mở gian hàng khởi nghiệp sinh viên hiện đang tạm đóng. Bạn vẫn có thể đặt đồ ăn và đồ dùng học tập tại trang chủ."
      />
    );
  }

  async function handleUploadShopImage(
    e: ChangeEvent<HTMLInputElement>,
    target: "cover" | "card"
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingShopImg(true);
    try {
      const res = await api.uploadMedia(file, file.name, "vendors");
      if (target === "cover") setCoverUrl(res.url);
      else setStudentCardUrl(res.url);
      triggerHaptic("tap");
      toast.success("Đã tải ảnh lên thành công");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Tải ảnh thất bại");
    } finally {
      setUploadingShopImg(false);
      e.target.value = "";
    }
  }

  async function handleApplyShop(e: FormEvent) {
    e.preventDefault();
    const modes: Array<"STATION_BATCH" | "CAMPUS_MEETUP"> = [];
    if (supportStation) modes.push("STATION_BATCH");
    if (supportMeetup) modes.push("CAMPUS_MEETUP");
    if (modes.length === 0) {
      toast.error("Vui lòng chọn ít nhất 1 hình thức giao nhận");
      return;
    }
    if (!campusId) {
      toast.error("Vui lòng chọn cơ sở hoạt động tại LHU");
      return;
    }

    setSubmittingShop(true);
    try {
      const created = await api.applyStudentShop({
        name: shopName.trim(),
        short_name: shortName.trim() || shopName.trim().slice(0, 18),
        student_faculty: faculty.trim(),
        story: story.trim(),
        campus_ids: [campusId],
        cover_image_url: coverUrl || undefined,
        student_card_photo_url: studentCardUrl || undefined,
        supported_fulfillment: modes,
      });
      setShop(created);
      triggerHaptic("success");
      toast.success("Đã gửi hồ sơ mở Shop Sinh viên! Admin sẽ duyệt nhanh trong ngày.");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Đăng ký mở Shop thất bại");
    } finally {
      setSubmittingShop(false);
    }
  }

  async function handleUploadProductImage(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setUploadingProdImg(true);
    try {
      for (const file of files.slice(0, 4)) {
        const res = await api.uploadMedia(file, file.name, "products");
        if (!prodImageUrl) {
          setProdImageUrl(res.url);
        } else {
          setProdGallery((prev) => [...prev, res.url].slice(0, 3));
        }
      }
      triggerHaptic("tap");
      toast.success("Đã tải ảnh sản phẩm");
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Không tải được ảnh sản phẩm");
    } finally {
      setUploadingProdImg(false);
      e.target.value = "";
    }
  }

  async function handleSubmitProduct(e: FormEvent) {
    e.preventDefault();
    const priceNum = Number.parseInt(prodPrice, 10);
    const stockNum = Number.parseInt(prodStock, 10);
    if (!Number.isFinite(priceNum) || priceNum < 1000) {
      toast.error("Giá bán phải từ 1.000đ trở lên");
      return;
    }
    if (!prodCategoryId) {
      toast.error("Vui lòng chọn danh mục sản phẩm");
      return;
    }

    setSubmittingProd(true);
    try {
      const quickNotes = prodQuickNotes
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 6);

      await api.submitStudentProduct({
        category_id: prodCategoryId,
        name: prodName.trim(),
        description: prodDesc.trim() || undefined,
        base_price: priceNum,
        origin_type: prodOrigin,
        stock_qty_simple: Number.isFinite(stockNum) && stockNum > 0 ? stockNum : 10,
        image_url: prodImageUrl || undefined,
        gallery_urls: prodGallery,
        quick_notes: quickNotes,
      });
      triggerHaptic("success");
      toast.success("Đã gửi sản phẩm vào hàng chờ duyệt!");
      setProdName("");
      setProdDesc("");
      setProdImageUrl("");
      setProdGallery([]);
      setAddSheetOpen(false);
      await loadStudio();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Chưa gửi được sản phẩm");
    } finally {
      setSubmittingProd(false);
    }
  }

  async function handleOrderAction(
    vendorOrderId: string,
    action: "CONFIRM" | "READY" | "MEETUP_HANDOVER"
  ) {
    setActionOrderId(vendorOrderId);
    try {
      if (action === "CONFIRM") {
        await api.confirmVendorOrder(vendorOrderId);
        toast.success("Đã nhận đơn hàng!");
      } else if (action === "READY") {
        await api.markVendorOrderReady(vendorOrderId);
        toast.success("Đã báo sẵn sàng cho Shipper tới gom!");
      } else {
        await api.markMeetupHandover(vendorOrderId);
        toast.success("Đã báo đã giao trực tiếp — chờ người mua xác nhận.");
      }
      triggerHaptic("success");
      const refreshed = await api.listMyStudentShopOrders();
      setShopOrders(refreshed);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Thao tác thất bại");
    } finally {
      setActionOrderId(null);
    }
  }

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="h-32 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
        <div className="h-52 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center sm:p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EBF3FF] text-[#0A4396]">
          <Store className="h-6 w-6" strokeWidth={1.8} />
        </div>
        <h1 className="mt-4 text-xl font-bold text-[#111827]">Góc Shop Sinh viên LHU</h1>
        <p className="mt-1.5 text-sm text-[#64748B]">
          Đăng nhập tài khoản LHU để đăng ký mở gian hàng khởi nghiệp, quản lý sản phẩm và đơn hàng.
        </p>
        <Link
          href="/auth"
          className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[#0A4396] px-6 text-sm font-semibold text-white transition hover:bg-[#08357A]"
        >
          Đăng nhập ngay
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  if (!shop) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="rounded-2xl bg-[#0A4396] p-6 text-white">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
            <Store className="h-3.5 w-3.5" />
            Góc Shop Sinh viên LHU
          </span>
          <h1 className="mt-3 text-2xl font-bold">Mở gian hàng khởi nghiệp miễn phí</h1>
          <p className="mt-1 text-xs text-white/85">
            Xin chào {user?.full_name ?? "bạn"} — gửi hồ sơ để Admin duyệt và bắt đầu bán hàng trong
            cộng đồng ĐH Lạc Hồng.
          </p>
        </div>

        <form
          onSubmit={handleApplyShop}
          className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="shop-name" className="block text-xs font-semibold text-[#64748B]">
                Tên gian hàng *
              </label>
              <input
                id="shop-name"
                type="text"
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="VD: Góc Len Handmade Khoa CNTT"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="shop-short" className="block text-xs font-semibold text-[#64748B]">
                Tên ngắn hiển thị
              </label>
              <input
                id="shop-short"
                type="text"
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                placeholder="VD: Len Handmade"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="shop-faculty" className="block text-xs font-semibold text-[#64748B]">
                Khoa / CLB *
              </label>
              <input
                id="shop-faculty"
                type="text"
                required
                value={faculty}
                onChange={(e) => setFaculty(e.target.value)}
                placeholder="VD: Khoa Công nghệ Thông tin"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="shop-campus" className="block text-xs font-semibold text-[#64748B]">
                Cơ sở hoạt động chính *
              </label>
              <select
                id="shop-campus"
                value={campusId}
                disabled={loading || campuses.length === 0}
                onChange={(e) => setCampusId(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:text-[#64748B]"
              >
                {loading ? (
                  <option value="">Đang tải danh sách cơ sở...</option>
                ) : campuses.length === 0 ? (
                  <option value="">Chưa có cơ sở LHU</option>
                ) : (
                  campuses.map((c) => (
                    <option key={c.id} value={c.id}>
                      CS {c.short_code} — {c.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="shop-story" className="block text-xs font-semibold text-[#64748B]">
              Giới thiệu gian hàng *
            </label>
            <textarea
              id="shop-story"
              rows={3}
              required
              value={story}
              onChange={(e) => setStory(e.target.value)}
              placeholder="Mô tả sản phẩm bạn bán, khung giờ giao thuận tiện..."
              className="mt-1.5 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3 text-xs font-semibold text-[#111827]">
              <input
                type="checkbox"
                checked={supportStation}
                onChange={(e) => setSupportStation(e.target.checked)}
                className="h-4 w-4 accent-[#0A4396]"
              />
              Giao qua Trạm Ngăn A–F (3.000đ)
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3 text-xs font-semibold text-[#111827]">
              <input
                type="checkbox"
                checked={supportMeetup}
                onChange={(e) => setSupportMeetup(e.target.checked)}
                className="h-4 w-4 accent-[#0A4396]"
              />
              Tự giao sân trường (0đ ship)
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F5F7FA] p-3 text-xs font-semibold text-[#64748B] hover:border-[#0A4396] hover:text-[#0A4396]">
              <Camera className="h-4 w-4" />
              {coverUrl ? "Đã tải ảnh bìa ✓" : "Tải ảnh bìa Shop"}
              <input
                type="file"
                accept="image/*"
                disabled={uploadingShopImg}
                onChange={(e) => void handleUploadShopImage(e, "cover")}
                className="hidden"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F5F7FA] p-3 text-xs font-semibold text-[#64748B] hover:border-[#0A4396] hover:text-[#0A4396]">
              <ShieldCheck className="h-4 w-4" />
              {studentCardUrl ? "Đã tải ảnh thẻ SV ✓" : "Ảnh thẻ SV xác minh"}
              <input
                type="file"
                accept="image/*"
                disabled={uploadingShopImg}
                onChange={(e) => void handleUploadShopImage(e, "card")}
                className="hidden"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={submittingShop || uploadingShopImg}
            className="touch-target flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0A4396] text-sm font-semibold text-white transition hover:bg-[#08357A] disabled:opacity-50"
          >
            {submittingShop ? "Đang gửi hồ sơ..." : "Gửi hồ sơ mở Shop Sinh viên"}
          </button>
        </form>
      </div>
    );
  }

  if (shop.approval_status !== "APPROVED") {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center">
        {shop.approval_status === "REJECTED" ? (
          <AlertCircle className="mx-auto h-10 w-10 text-rose-600" />
        ) : (
          <Clock className="mx-auto h-10 w-10 text-[#0A4396]" />
        )}
        <h1 className="mt-3 text-lg font-bold text-[#111827]">{shop.name}</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          {shop.approval_status === "REJECTED"
            ? shop.approval_note || "Hồ sơ gian hàng cần bổ sung thông tin."
            : "Hồ sơ mở Shop Sinh viên của bạn đang chờ Admin phê duyệt."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#0A4396] p-5 text-white">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#FFD600]" />
            Shop đã duyệt
          </span>
          <h1 className="mt-2 text-xl font-bold">{shop.name}</h1>
          <p className="text-xs text-white/80">
            {approvedCount} sản phẩm đang bán · {pendingCount} chờ duyệt
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadStudio()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-semibold text-white hover:bg-white/25"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() => setAddSheetOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#FFD600] px-4 text-xs font-bold text-[#111827] hover:bg-[#F2C900]"
          >
            <Plus className="h-4 w-4" />
            Đăng sản phẩm
          </button>
        </div>
      </header>

      <div className="flex border-b border-[#E5E7EB] bg-white px-2 rounded-t-2xl">
        {(
          [
            { key: "PRODUCTS", label: `Sản phẩm (${products.length})`, icon: Package },
            { key: "ORDERS", label: `Đơn hàng (${shopOrders.length})`, icon: Receipt },
            { key: "PROFILE", label: "Hồ sơ Shop", icon: Store },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`relative inline-flex items-center gap-1.5 px-4 py-3 text-xs font-semibold transition sm:text-sm ${
                active ? "text-[#0A4396]" : "text-[#64748B] hover:text-[#111827]"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
              {active && <span className="absolute inset-x-3 bottom-0 h-0.5 bg-[#0A4396]" />}
            </button>
          );
        })}
      </div>

      {activeTab === "PRODUCTS" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((p) => (
            <div key={p.id} className="rounded-2xl border border-[#E5E7EB] bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-[#111827]">{p.name}</p>
                <span className="rounded-full bg-[#EBF3FF] px-2 py-0.5 text-[10px] font-semibold text-[#0A4396]">
                  {p.moderation_status ?? "APPROVED"}
                </span>
              </div>
              <p className="tabular-nums mt-1 text-sm font-bold text-[#0A4396]">
                {formatVnd(p.base_price)}
              </p>
            </div>
          ))}
        </div>
      )}

      {activeTab === "ORDERS" && (
        <div className="space-y-3">
          {shopOrders.length === 0 ? (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#64748B]">
              Chưa có đơn hàng mới.
            </div>
          ) : (
            shopOrders.map((vo) => (
              <div
                key={vo.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4"
              >
                <div>
                  <p className="tabular-nums text-sm font-bold text-[#111827]">
                    Kiện #{vo.short_code} · {formatVnd(vo.subtotal)}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {vo.items.map((i) => `${i.product_name} ×${i.qty}`).join(", ")}
                  </p>
                </div>
                <div className="flex gap-2">
                  {vo.fulfillment_mode === "CAMPUS_MEETUP" ? (
                    <button
                      type="button"
                      disabled={actionOrderId === vo.id || Boolean(vo.seller_handed_over_at)}
                      onClick={() => void handleOrderAction(vo.id, "MEETUP_HANDOVER")}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0A4396] px-3.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      <Handshake className="h-4 w-4" />
                      {vo.seller_handed_over_at ? "Đã báo giao" : "Báo đã giao trực tiếp"}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={actionOrderId === vo.id}
                        onClick={() => void handleOrderAction(vo.id, "CONFIRM")}
                        className="h-9 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111827]"
                      >
                        Nhận đơn
                      </button>
                      <button
                        type="button"
                        disabled={actionOrderId === vo.id}
                        onClick={() => void handleOrderAction(vo.id, "READY")}
                        className="h-9 rounded-xl bg-[#0A4396] px-3 text-xs font-semibold text-white"
                      >
                        Đã xong
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === "PROFILE" && (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-2 text-sm">
          <p className="font-bold text-[#111827]">{shop.name}</p>
          <p className="text-[#64748B]">{shop.story}</p>
          {shop.slug && (
            <Link
              href={`/quan/${shop.slug}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A4396] hover:underline"
            >
              Xem trang gian hàng công khai
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      )}

      <Drawer.Root open={addSheetOpen} onOpenChange={setAddSheetOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-50 bg-[#111827]/45" />
          <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[92dvh] max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <Drawer.Title className="text-base font-bold text-[#111827]">
                Đăng sản phẩm mới
              </Drawer.Title>
              <button
                type="button"
                onClick={() => setAddSheetOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F7FA] text-[#64748B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitProduct} className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="Tên sản phẩm *"
                className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  required
                  value={prodPrice}
                  onChange={(e) => setProdPrice(e.target.value)}
                  placeholder="Giá bán (VNĐ)"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 text-sm"
                />
                <input
                  type="number"
                  value={prodStock}
                  onChange={(e) => setProdStock(e.target.value)}
                  placeholder="Số lượng"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 text-sm"
                />
              </div>
              <select
                value={prodCategoryId}
                disabled={loading || categories.length === 0}
                onChange={(e) => setProdCategoryId(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 text-sm disabled:cursor-not-allowed disabled:text-[#64748B]"
              >
                {loading ? (
                  <option value="">Đang tải danh mục...</option>
                ) : categories.length === 0 ? (
                  <option value="">Chưa có danh mục sản phẩm</option>
                ) : (
                  categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
              <div className="grid grid-cols-2 gap-2">
                {ORIGIN_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setProdOrigin(opt.value)}
                    className={`rounded-xl border p-2.5 text-left text-xs ${
                      prodOrigin === opt.value
                        ? "border-[#0A4396] bg-[#EBF3FF] font-semibold text-[#0A4396]"
                        : "border-[#E5E7EB] bg-white text-[#64748B]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={prodDesc}
                onChange={(e) => setProdDesc(e.target.value)}
                placeholder="Mô tả ngắn sản phẩm..."
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3 text-sm"
              />
              <input
                type="text"
                value={prodQuickNotes}
                onChange={(e) => setProdQuickNotes(e.target.value)}
                placeholder="Ghi chú nhanh cách nhau bằng dấu phẩy"
                className="h-10 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 text-xs"
              />
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F5F7FA] px-3 py-2 text-xs font-semibold text-[#64748B]">
                  <Camera className="h-4 w-4" />
                  {uploadingProdImg ? "Đang tải..." : "Thêm ảnh sản phẩm"}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploadingProdImg}
                    onChange={handleUploadProductImage}
                    className="hidden"
                  />
                </label>
                {prodImageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setProdImageUrl("");
                      setProdGallery([]);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa ảnh
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={submittingProd || uploadingProdImg}
                className="h-12 w-full rounded-xl bg-[#0A4396] text-sm font-semibold text-white hover:bg-[#08357A] disabled:opacity-50"
              >
                {submittingProd ? "Đang gửi duyệt..." : "Gửi duyệt sản phẩm"}
              </button>
            </form>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </div>
  );
}
