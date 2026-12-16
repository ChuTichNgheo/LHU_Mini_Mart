"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import type {
  Category,
  DeliveryZone,
  Product,
  ProductOriginType,
  Vendor,
  VendorOrder,
} from "@lhu-mini-mart/shared-types";
import {
  ArrowClockwise,
  ArrowRight,
  ArrowSquareOut,
  Camera,
  CheckCircle,
  ClockCountdown,
  Handshake,
  Package,
  Plus,
  Receipt,
  ShieldCheck,
  Sparkle,
  Storefront,
  Trash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";
import { Drawer } from "vaul";
import { useApiClient } from "@/components/api-provider";
import { LhuMascot } from "@/components/lhu-mascot";
import { useAuth } from "@/features/auth/auth-context";
import { formatVnd } from "@/features/cart/cart-logic";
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
  const { isAuthenticated, isLoading: authLoading, user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [shop, setShop] = useState<Vendor | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [approvedCount, setApprovedCount] = useState(0);
  const [shopOrders, setShopOrders] = useState<VendorOrder[]>([]);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [activeTab, setActiveTab] = useState<StudioTab>("PRODUCTS");
  const [addSheetOpen, setAddSheetOpen] = useState(false);

  // Form đăng ký Shop mới
  const [shopName, setShopName] = useState("");
  const [shortName, setShortName] = useState("");
  const [faculty, setFaculty] = useState("");
  const [story, setStory] = useState("");
  const [zoneId, setZoneId] = useState("");
  const [supportStation, setSupportStation] = useState(true);
  const [supportMeetup, setSupportMeetup] = useState(true);
  const [coverUrl, setCoverUrl] = useState("");
  const [studentCardUrl, setStudentCardUrl] = useState("");
  const [uploadingShopImg, setUploadingShopImg] = useState(false);
  const [submittingShop, setSubmittingShop] = useState(false);

  // Form đăng sản phẩm mới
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
    setLoading(true);
    try {
      const [myShop, zoneList, catList] = await Promise.all([
        api.getMyStudentShop(),
        api.listZones(),
        api.listCategories(),
      ]);
      setShop(myShop.shop);
      setProducts(myShop.products);
      setPendingCount(myShop.pending_product_count);
      setApprovedCount(myShop.approved_product_count);
      setZones(zoneList);
      setCategories(catList);

      if (zoneList[0] && !zoneId) setZoneId(zoneList[0].id);
      const studentCat =
        catList.find((c) => c.slug === "student-market") ?? catList[0];
      if (studentCat && !prodCategoryId) setProdCategoryId(studentCat.id);

      if (myShop.shop?.approval_status === "APPROVED") {
        try {
          const orders = await api.listMyStudentShopOrders();
          setShopOrders(orders);
        } catch {
          setShopOrders([]);
        }
      }
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Không tải được dữ liệu Student Seller Studio."
      );
    } finally {
      setLoading(false);
    }
  }, [api, prodCategoryId, zoneId]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    void loadStudio();
  }, [authLoading, isAuthenticated, loadStudio]);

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
      toast.success("Đã nén WebP & tải ảnh lên thành công");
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
      toast.error("Vui lòng chọn ít nhất 1 hình thức giao hàng");
      return;
    }
    if (!zoneId) {
      toast.error("Vui lòng chọn vùng hoạt động tại LHU");
      return;
    }

    setSubmittingShop(true);
    try {
      const created = await api.applyStudentShop({
        name: shopName.trim(),
        short_name: shortName.trim() || shopName.trim().slice(0, 18),
        student_faculty: faculty.trim(),
        story: story.trim(),
        zone_id: zoneId,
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
      toast.success("Đã nén WebP ảnh sản phẩm");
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
      toast.success("Đã gửi sản phẩm vào hàng chờ Admin duyệt!");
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
    action: "confirm" | "ready" | "meetup-handover"
  ) {
    setActionOrderId(vendorOrderId);
    try {
      if (action === "confirm") {
        await api.confirmVendorOrder(vendorOrderId);
        toast.success("Đã xác nhận nhận đơn!");
      } else if (action === "ready") {
        await api.markVendorOrderReady(vendorOrderId);
        toast.success("Đã báo sẵn sàng bàn giao cho Shipper!");
      } else {
        await api.markMeetupHandover(vendorOrderId);
        toast.success("Đã xác nhận trao hàng trực tiếp — chờ người mua bấm xác nhận!");
      }
      triggerHaptic("success");
      const refreshed = await api.listMyStudentShopOrders();
      setShopOrders(refreshed);
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Thao tác đơn hàng thất bại");
    } finally {
      setActionOrderId(null);
    }
  }

  // 1. Chưa đăng nhập
  if (!authLoading && !isAuthenticated) {
    return (
      <div className="mx-auto max-w-3xl space-y-5 py-2">
        <div className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-4">
            <LhuMascot mood="happy" size="md" />
            <div className="min-w-0 flex-1">
              <span className="font-mono-code inline-flex items-center gap-1 rounded-full border border-[#BDE3DD] bg-[#EAF6F4] px-3 py-0.5 text-[11px] font-extrabold text-[#175F58]">
                <Sparkle size={12} weight="fill" />
                GÓC KHỞI NGHIỆP SINH VIÊN LHU
              </span>
              <h1 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-[#16213E]">
                Mở Shop Sinh viên ngay trên LHU Mini Mart
              </h1>
              <p className="mt-1 text-sm leading-relaxed text-[#52607A]">
                Bán đồ handmade, đồ ăn nhà làm, gom order hoặc pass giáo trình cũ tới hàng nghìn
                sinh viên tại 9 cơ sở ĐH Lạc Hồng.
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#D8E2EE] bg-white p-4">
              <Storefront size={22} weight="duotone" className="text-[#D85A2A]" />
              <p className="mt-2 text-xs font-extrabold text-[#16213E]">0đ phí mở gian hàng</p>
              <p className="mt-0.5 text-[11px] text-[#52607A]">
                Bất kỳ tài khoản nào cũng đăng ký được, Admin duyệt nhanh trong ngày.
              </p>
            </div>
            <div className="rounded-2xl border border-[#D8E2EE] bg-white p-4">
              <Handshake size={22} weight="duotone" className="text-[#1F7A72]" />
              <p className="mt-2 text-xs font-extrabold text-[#16213E]">Tự giao 0đ hoặc Trạm 3k</p>
              <p className="mt-0.5 text-[11px] text-[#52607A]">
                Linh hoạt hẹn giao trực tiếp sân trường xác nhận 2 chiều hoặc gửi qua ngăn A–F.
              </p>
            </div>
            <div className="rounded-2xl border border-[#D8E2EE] bg-white p-4">
              <ShieldCheck size={22} weight="duotone" className="text-[#D98A1F]" />
              <p className="mt-2 text-xs font-extrabold text-[#16213E]">VietQR an toàn 0–3%</p>
              <p className="mt-0.5 text-[11px] text-[#52607A]">
                Sàn giữ tiền VietQR minh bạch tới khi bàn giao xong, đối soát rõ ràng.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/auth"
              className="touch-target inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#D85A2A] px-6 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#BF481C]"
            >
              Đăng nhập để mở Shop
              <ArrowRight size={16} weight="bold" />
            </Link>
            <Link
              href="/"
              className="touch-target inline-flex h-12 items-center justify-center rounded-2xl border border-[#D8E2EE] bg-white px-5 text-sm font-bold text-[#16213E] hover:border-[#16213E]"
            >
              Khám phá sàn LHU
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="h-32 animate-pulse rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5]" />
        <div className="h-64 animate-pulse rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5]" />
      </div>
    );
  }

  // 2. Chưa có Shop -> Form đăng ký mở Shop Sinh viên
  if (!shop) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 sm:p-7">
          <span className="font-mono-code inline-flex items-center gap-1 rounded-full border border-[#BDE3DD] bg-[#EAF6F4] px-3 py-0.5 text-[11px] font-extrabold text-[#175F58]">
            STUDENT SELLER STUDIO // ĐĂNG KÝ MỞ SHOP
          </span>
          <h1 className="font-display mt-2 text-xl font-extrabold text-[#16213E] sm:text-2xl">
            Đăng ký Gian hàng Sinh viên LHU
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-[#52607A]">
            Xin chào <strong className="text-[#16213E]">{user?.full_name}</strong> — điền nhanh
            thông tin bên dưới để Admin xác minh và mở khóa quyền đăng sản phẩm.
          </p>

          <form onSubmit={handleApplyShop} className="mt-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-mono-code block text-[11px] font-bold uppercase text-[#52607A]">
                  Tên Shop *
                </label>
                <input
                  required
                  minLength={3}
                  maxLength={80}
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="VD: Tiệm Len Móc Thảo Nhi LHU"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-sm font-semibold text-[#16213E] focus:border-[#D85A2A] focus:outline-none"
                />
              </div>
              <div>
                <label className="font-mono-code block text-[11px] font-bold uppercase text-[#52607A]">
                  Tên ngắn (trên thẻ) *
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={24}
                  value={shortName}
                  onChange={(e) => setShortName(e.target.value)}
                  placeholder="VD: Len Thảo Nhi"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-sm font-semibold text-[#16213E] focus:border-[#D85A2A] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="font-mono-code block text-[11px] font-bold uppercase text-[#52607A]">
                  Khoa / Khóa LHU *
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={faculty}
                  onChange={(e) => setFaculty(e.target.value)}
                  placeholder="VD: Khoa CNTT - K22"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-sm font-semibold text-[#16213E] focus:border-[#D85A2A] focus:outline-none"
                />
              </div>

              <div>
                <label className="font-mono-code block text-[11px] font-bold uppercase text-[#52607A]">
                  Khu vực hoạt động *
                </label>
                <select
                  value={zoneId}
                  onChange={(e) => setZoneId(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-sm font-semibold text-[#16213E] focus:border-[#D85A2A] focus:outline-none"
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} ({z.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="font-mono-code block text-[11px] font-bold uppercase text-[#52607A]">
                Giới thiệu ngắn về Shop &amp; sản phẩm *
              </label>
              <textarea
                required
                rows={3}
                minLength={10}
                maxLength={500}
                value={story}
                onChange={(e) => setStory(e.target.value)}
                placeholder="VD: Chuyên móc hoa len tốt nghiệp, móc khóa thú bông tự làm 100%, nhận phối màu theo yêu cầu..."
                className="mt-1.5 w-full rounded-xl border border-[#D8E2EE] bg-white p-3 text-sm text-[#16213E] focus:border-[#D85A2A] focus:outline-none"
              />
            </div>

            {/* Hình thức giao hàng */}
            <div>
              <p className="font-mono-code text-[11px] font-bold uppercase text-[#52607A]">
                Hình thức giao hàng hỗ trợ
              </p>
              <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                <label className="touch-target flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#D8E2EE] bg-white p-3 text-xs">
                  <input
                    type="checkbox"
                    checked={supportStation}
                    onChange={(e) => setSupportStation(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#D85A2A]"
                  />
                  <span>
                    <strong className="block text-[#16213E]">Gửi Trạm Ngăn A–F (3k ship)</strong>
                    <span className="text-[11px] text-[#52607A]">Shipper LHU gom &amp; phát vé B482</span>
                  </span>
                </label>

                <label className="touch-target flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#D8E2EE] bg-white p-3 text-xs">
                  <input
                    type="checkbox"
                    checked={supportMeetup}
                    onChange={(e) => setSupportMeetup(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#1F7A72]"
                  />
                  <span>
                    <strong className="block text-[#16213E]">Tự giao sân trường (0đ ship)</strong>
                    <span className="text-[11px] text-[#52607A]">
                      Hẹn giao trực tiếp, xác nhận 2 chiều
                    </span>
                  </span>
                </label>
              </div>
            </div>

            {/* Upload ảnh bìa & ảnh thẻ SV nén WebP */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#D8E2EE] bg-white p-3.5">
                <p className="text-xs font-extrabold text-[#16213E]">Ảnh bìa Shop (WebP)</p>
                {coverUrl ? (
                  <div className="relative mt-2 h-24 overflow-hidden rounded-xl border border-[#D8E2EE]">
                    <img src={coverUrl} alt="Ảnh bìa Shop" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setCoverUrl("")}
                      className="absolute right-1.5 top-1.5 rounded-full bg-[#16213E]/80 p-1 text-white"
                    >
                      <Trash size={12} />
                    </button>
                  </div>
                ) : (
                  <label className="mt-2 flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#C2D1E3] text-xs font-bold text-[#52607A] hover:border-[#D85A2A]">
                    <Camera size={20} weight="duotone" />
                    <span>{uploadingShopImg ? "Đang nén..." : "Chọn ảnh bìa"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingShopImg}
                      onChange={(e) => void handleUploadShopImage(e, "cover")}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div className="rounded-2xl border border-[#D8E2EE] bg-white p-3.5">
                <p className="text-xs font-extrabold text-[#16213E]">
                  Ảnh thẻ SV / Xác minh (chỉ Admin xem)
                </p>
                {studentCardUrl ? (
                  <div className="relative mt-2 h-24 overflow-hidden rounded-xl border border-[#D8E2EE]">
                    <img
                      src={studentCardUrl}
                      alt="Ảnh xác minh SV"
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setStudentCardUrl("")}
                      className="absolute right-1.5 top-1.5 rounded-full bg-[#16213E]/80 p-1 text-white"
                    >
                      <Trash size={12} />
                    </button>
                  </div>
                ) : (
                  <label className="mt-2 flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#C2D1E3] text-xs font-bold text-[#52607A] hover:border-[#1F7A72]">
                    <ShieldCheck size={20} weight="duotone" />
                    <span>{uploadingShopImg ? "Đang nén..." : "Tải ảnh thẻ SV"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingShopImg}
                      onChange={(e) => void handleUploadShopImage(e, "card")}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingShop || uploadingShopImg}
              className="touch-target flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#D85A2A] px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#BF481C] disabled:opacity-50"
            >
              <Storefront size={18} weight="fill" />
              {submittingShop ? "Đang gửi hồ sơ..." : "Gửi hồ sơ mở Shop Sinh viên"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 3. Shop đang chờ duyệt hoặc bị từ chối
  if (shop.approval_status !== "APPROVED") {
    const isRejected = shop.approval_status === "REJECTED";
    return (
      <div className="mx-auto max-w-xl">
        <div className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-6 text-center sm:p-8">
          <div className="mx-auto flex justify-center">
            <LhuMascot mood={isRejected ? "exam" : "happy"} size="md" />
          </div>
          <span
            className={`font-mono-code mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
              isRejected
                ? "border border-[#F8CFC3] bg-[#FFF2EE] text-[#B84C32]"
                : "border border-[#F6DCA8] bg-[#FEF6E7] text-[#9A5E0A]"
            }`}
          >
            {isRejected ? (
              <>
                <WarningCircle size={15} weight="fill" />
                HỒ SƠ CẦN BỔ SUNG
              </>
            ) : (
              <>
                <ClockCountdown size={15} weight="fill" />
                ĐANG CHỜ ADMIN DUYỆT
              </>
            )}
          </span>
          <h1 className="font-display mt-3 text-xl font-extrabold text-[#16213E]">{shop.name}</h1>
          <p className="mt-1 text-xs text-[#52607A]">
            {shop.student_faculty} · Hoa hồng dự kiến{" "}
            <strong className="font-mono-code">
              {Math.round(shop.current_commission_rate * 100)}%
            </strong>
          </p>
          {shop.approval_note && (
            <div className="mt-4 rounded-2xl border border-[#D8E2EE] bg-white p-3.5 text-left text-xs text-[#52607A]">
              <strong className="text-[#16213E]">Ghi chú từ Admin LHU:</strong> {shop.approval_note}
            </div>
          )}
          <button
            type="button"
            onClick={() => void loadStudio()}
            className="touch-target mt-5 inline-flex h-11 items-center gap-2 rounded-2xl bg-[#16213E] px-5 text-xs font-extrabold text-[#FAF9F5] hover:bg-[#D85A2A]"
          >
            <ArrowClockwise size={15} weight="bold" />
            Kiểm tra lại trạng thái
          </button>
        </div>
      </div>
    );
  }

  // 4. Shop ĐÃ DUYỆT -> Student Seller Studio Dashboard (3 Tab)
  return (
    <div className="space-y-4">
      {/* Header Studio */}
      <section className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-code rounded-full border border-[#BDE3DD] bg-[#EAF6F4] px-2.5 py-0.5 text-[10px] font-extrabold text-[#175F58]">
                SHOP ĐÃ DUYỆT · {Math.round(shop.current_commission_rate * 100)}% HOA HỒNG
              </span>
              {shop.slug && (
                <Link
                  href={`/quan/${shop.slug}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#D85A2A] hover:underline"
                >
                  Xem trang Shop công khai
                  <ArrowSquareOut size={13} weight="bold" />
                </Link>
              )}
            </div>
            <h1 className="font-display mt-1.5 text-xl font-extrabold text-[#16213E] sm:text-2xl">
              {shop.name}
            </h1>
            <p className="text-xs text-[#52607A]">
              {shop.student_faculty} · {approvedCount} SP đang bán · {pendingCount} SP chờ duyệt
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic("tap");
              setAddSheetOpen(true);
            }}
            className="touch-target inline-flex h-11 items-center gap-2 rounded-2xl bg-[#D85A2A] px-4 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#BF481C]"
          >
            <Plus size={16} weight="bold" />
            Đăng sản phẩm mới
          </button>
        </div>

        {/* 3 Tab */}
        <div className="mt-4 flex gap-2 overflow-x-auto pb-0.5">
          {[
            { id: "PRODUCTS" as const, label: `Sản phẩm (${products.length})`, icon: Package },
            { id: "ORDERS" as const, label: `Đơn tới Shop (${shopOrders.length})`, icon: Receipt },
            { id: "PROFILE" as const, label: "Hồ sơ Shop", icon: Storefront },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`touch-target inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition ${
                  active
                    ? "bg-[#16213E] text-[#FAF9F5]"
                    : "border border-[#D8E2EE] bg-white text-[#52607A] hover:text-[#16213E]"
                }`}
              >
                <Icon size={15} weight={active ? "fill" : "duotone"} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB 1: SẢN PHẨM */}
      {activeTab === "PRODUCTS" && (
        <section className="space-y-3">
          {products.length === 0 ? (
            <div className="clay-surface rounded-3xl border border-dashed border-[#C2D1E3] bg-[#FAF9F5] p-8 text-center">
              <p className="font-display text-sm font-extrabold text-[#16213E]">
                Shop chưa có sản phẩm nào
              </p>
              <p className="mt-1 text-xs text-[#52607A]">
                Đăng sản phẩm đầu tiên kèm ảnh chụp thực tế nén WebP để Admin duyệt lên kệ LHU!
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((p) => {
                const status = p.moderation_status ?? "PENDING_REVIEW";
                return (
                  <article
                    key={p.id}
                    className="clay-surface flex flex-col justify-between rounded-2xl border border-[#D8E2EE] bg-[#FAF9F5] p-3.5"
                  >
                    <div className="flex gap-3">
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#D8E2EE] bg-white">
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[#8492A6]">
                            <Package size={24} weight="duotone" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <span
                          className={`font-mono-code inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            status === "APPROVED"
                              ? "bg-[#EAF6F4] text-[#175F58]"
                              : status === "REJECTED"
                                ? "bg-[#FFF2EE] text-[#B84C32]"
                                : "bg-[#FEF6E7] text-[#9A5E0A]"
                          }`}
                        >
                          {status === "APPROVED"
                            ? "ĐANG BÁN"
                            : status === "REJECTED"
                              ? "CẦN SỬA"
                              : "CHỜ DUYỆT"}
                        </span>
                        <h2 className="mt-1 truncate text-sm font-extrabold text-[#16213E]">
                          {p.name}
                        </h2>
                        <p className="font-mono-code text-sm font-black text-[#D85A2A]">
                          {formatVnd(p.base_price)}
                        </p>
                        {p.stock_qty_simple != null && (
                          <p className="text-[11px] text-[#52607A]">
                            Tồn kho: <strong>{p.stock_qty_simple}</strong>
                          </p>
                        )}
                      </div>
                    </div>

                    {p.moderation_note && (
                      <p className="mt-2.5 rounded-xl border border-[#D8E2EE] bg-white px-2.5 py-1.5 text-[11px] text-[#52607A]">
                        <strong>Admin:</strong> {p.moderation_note}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: ĐƠN TỚI SHOP & GIAO CAMPUS_MEETUP */}
      {activeTab === "ORDERS" && (
        <section className="space-y-3">
          {shopOrders.length === 0 ? (
            <div className="clay-surface rounded-3xl border border-dashed border-[#C2D1E3] bg-[#FAF9F5] p-8 text-center">
              <p className="font-display text-sm font-extrabold text-[#16213E]">
                Chưa có đơn hàng nào gửi tới Shop
              </p>
              <p className="mt-1 text-xs text-[#52607A]">
                Khi sinh viên đặt món của bạn, đơn sẽ xuất hiện tại đây để bạn xác nhận và giao
                hàng.
              </p>
            </div>
          ) : (
            shopOrders.map((vo) => {
              const isMeetup = vo.fulfillment_mode === "CAMPUS_MEETUP";
              const busy = actionOrderId === vo.id;
              return (
                <article
                  key={vo.id}
                  className="clay-surface rounded-2xl border border-[#D8E2EE] bg-[#FAF9F5] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-code text-sm font-black text-[#16213E]">
                        Kiện #{vo.short_code}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          isMeetup
                            ? "bg-[#EAF6F4] text-[#175F58]"
                            : "bg-[#FEF6E7] text-[#9A5E0A]"
                        }`}
                      >
                        {isMeetup ? "Tự giao sân trường (0đ)" : "Gửi Trạm Ngăn A–F"}
                      </span>
                    </div>
                    <span className="font-mono-code text-sm font-extrabold text-[#D85A2A]">
                      Thực nhận {formatVnd(vo.net_vendor_amount)}
                    </span>
                  </div>

                  <ul className="mt-2.5 space-y-1 text-xs text-[#52607A]">
                    {vo.items.map((it) => (
                      <li key={it.id}>
                        <strong className="text-[#16213E]">{it.product_name}</strong> ×{it.qty}
                        {it.customer_note ? (
                          <span className="ml-1.5 rounded bg-[#FEF6E7] px-1.5 py-0.5 text-[11px] font-semibold text-[#9A5E0A]">
                            {it.customer_note}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>

                  {/* Thanh thao tác theo chế độ giao */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#D8E2EE] pt-3">
                    {isMeetup ? (
                      <>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                          <span
                            className={
                              vo.seller_handed_over_at ? "text-[#1F7A72]" : "text-[#8492A6]"
                            }
                          >
                            {vo.seller_handed_over_at ? "✓ Bạn đã giao" : "○ Chưa giao"}
                          </span>
                          <span>→</span>
                          <span
                            className={vo.buyer_confirmed_at ? "text-[#1F7A72]" : "text-[#8492A6]"}
                          >
                            {vo.buyer_confirmed_at ? "✓ Người mua đã nhận" : "○ Chờ người mua"}
                          </span>
                        </div>

                        {!vo.seller_handed_over_at && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleOrderAction(vo.id, "meetup-handover")}
                            className="touch-target inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1F7A72] px-4 text-xs font-extrabold text-white transition hover:bg-[#175F58] disabled:opacity-50"
                          >
                            <Handshake size={16} weight="fill" />
                            {busy ? "Đang cập nhật..." : "Xác nhận đã trao hàng trực tiếp"}
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="font-mono-code text-xs font-bold text-[#52607A]">
                          Trạng thái: {vo.prep_status}
                        </span>
                        <div className="flex gap-2">
                          {vo.prep_status === "PENDING" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleOrderAction(vo.id, "confirm")}
                              className="touch-target inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#16213E] px-4 text-xs font-extrabold text-white"
                            >
                              Nhận đơn
                            </button>
                          )}
                          {vo.prep_status === "ACCEPTED" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleOrderAction(vo.id, "ready")}
                              className="touch-target inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#D85A2A] px-4 text-xs font-extrabold text-white"
                            >
                              <CheckCircle size={15} weight="fill" />
                              Đã đóng túi xong
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}

      {/* TAB 3: HỒ SƠ SHOP */}
      {activeTab === "PROFILE" && (
        <section className="clay-surface rounded-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 text-xs text-[#52607A]">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#D8E2EE] bg-white p-3.5">
              <dt className="font-mono-code text-[10px] uppercase">Tên gian hàng</dt>
              <dd className="mt-1 text-sm font-extrabold text-[#16213E]">{shop.name}</dd>
            </div>
            <div className="rounded-2xl border border-[#D8E2EE] bg-white p-3.5">
              <dt className="font-mono-code text-[10px] uppercase">Khoa / Khóa</dt>
              <dd className="mt-1 text-sm font-extrabold text-[#16213E]">
                {shop.student_faculty ?? "Sinh viên LHU"}
              </dd>
            </div>
            <div className="rounded-2xl border border-[#D8E2EE] bg-white p-3.5">
              <dt className="font-mono-code text-[10px] uppercase">Chế độ giao hàng</dt>
              <dd className="mt-1 text-sm font-extrabold text-[#16213E]">
                {(shop.supported_fulfillment ?? ["STATION_BATCH"]).join(" · ")}
              </dd>
            </div>
            <div className="rounded-2xl border border-[#D8E2EE] bg-white p-3.5">
              <dt className="font-mono-code text-[10px] uppercase">Hoa hồng sàn</dt>
              <dd className="font-mono-code mt-1 text-sm font-extrabold text-[#1F7A72]">
                {Math.round(shop.current_commission_rate * 100)}%
              </dd>
            </div>
          </dl>
        </section>
      )}

      {/* VAUL DRAWER: ĐĂNG SẢN PHẨM MỚI */}
      <Drawer.Root open={addSheetOpen} onOpenChange={setAddSheetOpen}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-40 bg-[#16213E]/45 backdrop-blur-xs" />
          <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[92dvh] w-full max-w-xl rounded-t-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 text-[#16213E] shadow-2xl focus:outline-none">
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-[#C2D1E3]" />
            <div className="flex items-center justify-between gap-2">
              <Drawer.Title className="font-display text-lg font-extrabold text-[#16213E]">
                Đăng sản phẩm lên Shop Sinh viên
              </Drawer.Title>
              <button
                type="button"
                onClick={() => setAddSheetOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D8E2EE] bg-white text-[#52607A]"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitProduct}
              className="mt-4 max-h-[75dvh] space-y-3.5 overflow-y-auto pr-1"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-mono-code block text-[11px] font-bold uppercase text-[#52607A]">
                    Tên sản phẩm *
                  </label>
                  <input
                    required
                    minLength={3}
                    maxLength={120}
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="VD: Móc khóa gấu len handmade"
                    className="mt-1 h-11 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-sm font-semibold focus:border-[#D85A2A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-mono-code block text-[11px] font-bold uppercase text-[#52607A]">
                    Danh mục *
                  </label>
                  <select
                    value={prodCategoryId}
                    onChange={(e) => setProdCategoryId(e.target.value)}
                    className="mt-1 h-11 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-sm font-semibold focus:border-[#D85A2A] focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="font-mono-code block text-[11px] font-bold uppercase text-[#52607A]">
                    Giá bán (VNĐ) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1000}
                    step={500}
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    className="font-mono-code mt-1 h-11 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-sm font-bold focus:border-[#D85A2A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-mono-code block text-[11px] font-bold uppercase text-[#52607A]">
                    Số lượng tồn
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={prodStock}
                    onChange={(e) => setProdStock(e.target.value)}
                    className="font-mono-code mt-1 h-11 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-sm font-bold focus:border-[#D85A2A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-mono-code block text-[11px] font-bold uppercase text-[#52607A]">
                    Nguồn hàng *
                  </label>
                  <select
                    value={prodOrigin}
                    onChange={(e) => setProdOrigin(e.target.value as ProductOriginType)}
                    className="mt-1 h-11 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-sm font-semibold focus:border-[#D85A2A] focus:outline-none"
                  >
                    {ORIGIN_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="font-mono-code block text-[11px] font-bold uppercase text-[#52607A]">
                  Mô tả sản phẩm
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  placeholder="Chất liệu, kích thước, hạn dùng hoặc lưu ý giao hàng..."
                  className="mt-1 w-full rounded-xl border border-[#D8E2EE] bg-white p-3 text-sm focus:border-[#D85A2A] focus:outline-none"
                />
              </div>

              <div>
                <label className="font-mono-code block text-[11px] font-bold uppercase text-[#52607A]">
                  Chip ghi chú nhanh (ngăn cách bằng dấu phẩy)
                </label>
                <input
                  value={prodQuickNotes}
                  onChange={(e) => setProdQuickNotes(e.target.value)}
                  placeholder="Màu nâu, Màu kem, Gói quà"
                  className="mt-1 h-10 w-full rounded-xl border border-[#D8E2EE] bg-white px-3 text-xs font-semibold focus:border-[#D85A2A] focus:outline-none"
                />
              </div>

              {/* Upload ảnh WebP */}
              <div>
                <span className="font-mono-code block text-[11px] font-bold uppercase text-[#52607A]">
                  Ảnh thật sản phẩm (tự nén WebP)
                </span>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {[prodImageUrl, ...prodGallery].filter(Boolean).map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="relative h-16 w-16 overflow-hidden rounded-xl border border-[#D8E2EE] bg-white"
                    >
                      <img src={url} alt={`Ảnh SP ${idx + 1}`} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => {
                          if (idx === 0) {
                            setProdImageUrl(prodGallery[0] ?? "");
                            setProdGallery((prev) => prev.slice(1));
                          } else {
                            setProdGallery((prev) => prev.filter((_, i) => i !== idx - 1));
                          }
                        }}
                        className="absolute right-0.5 top-0.5 rounded-full bg-[#16213E]/80 p-0.5 text-white"
                      >
                        <Trash size={10} />
                      </button>
                    </div>
                  ))}
                  <label className="touch-target flex h-16 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#C2D1E3] bg-white text-[11px] font-bold text-[#52607A] hover:border-[#D85A2A]">
                    <Camera size={18} weight="duotone" />
                    <span>{uploadingProdImg ? "Đang nén..." : "Tải ảnh"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploadingProdImg}
                      onChange={(e) => void handleUploadProductImage(e)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingProd || uploadingProdImg}
                className="touch-target flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#D85A2A] px-4 text-sm font-extrabold text-white transition hover:bg-[#BF481C] disabled:opacity-50"
              >
                <CheckCircle size={18} weight="fill" />
                {submittingProd ? "Đang gửi duyệt..." : "Gửi Admin duyệt sản phẩm"}
              </button>
            </form>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </div>
  );
}
