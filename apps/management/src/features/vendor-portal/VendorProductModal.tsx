import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { Category } from "@lhu-mini-mart/shared-types";
import { ImagePlus, Loader2, RefreshCw, Sparkles, Trash2, X } from "lucide-react";
import { toast as sonnerToast } from "sonner";
import type { ManagementApiClient } from "../../lib/management-api";

export interface VendorMenuEditableItem {
  readonly id: string;
  readonly name: string;
  readonly base_price: number;
  readonly is_active: boolean;
  readonly description?: string | null;
  readonly category_id?: string | null;
  readonly image_url?: string | null;
  readonly gallery_urls?: readonly string[];
  readonly max_portions?: number | null;
}

export interface VendorProductFormSubmit {
  readonly name: string;
  readonly base_price: number;
  readonly category_id: string;
  readonly description: string | null;
  readonly max_portions: number | null;
  readonly image_url: string | null;
  readonly gallery_urls: string[];
  readonly is_active: boolean;
}

interface VendorProductModalProps {
  readonly api: ManagementApiClient;
  readonly isLive: boolean;
  readonly canSeedCategories?: boolean;
  readonly categories: readonly Category[];
  readonly categoriesLoading?: boolean;
  readonly categoriesError?: string | null;
  readonly onReloadCategories?: () => Promise<void>;
  readonly editingItem: VendorMenuEditableItem | null;
  readonly onClose: () => void;
  readonly onSubmit: (payload: VendorProductFormSubmit) => Promise<void>;
}

const ACCEPTED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_CLIENT_BYTES = 10 * 1024 * 1024;

export function VendorProductModal({
  api,
  isLive,
  canSeedCategories = false,
  categories,
  categoriesLoading = false,
  categoriesError = null,
  onReloadCategories,
  editingItem,
  onClose,
  onSubmit,
}: VendorProductModalProps) {
  const isEditing = Boolean(editingItem);
  const initialImage = editingItem?.gallery_urls?.[0] ?? editingItem?.image_url ?? null;

  const [name, setName] = useState(editingItem?.name ?? "");
  const [priceInput, setPriceInput] = useState(
    editingItem ? String(editingItem.base_price) : ""
  );
  const [categoryId, setCategoryId] = useState(
    editingItem?.category_id ?? categories[0]?.id ?? ""
  );
  const [maxPortionsInput, setMaxPortionsInput] = useState(
    editingItem?.max_portions != null ? String(editingItem.max_portions) : ""
  );
  const [description, setDescription] = useState(editingItem?.description ?? "");
  const [isActive, setIsActive] = useState(editingItem?.is_active ?? true);

  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(initialImage);
  const [previewUrl, setPreviewUrl] = useState<string | null>(initialImage);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [seedingCategories, setSeedingCategories] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const localBlobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    const firstCat = categories[0];
    if (!categoryId && firstCat) {
      setCategoryId(firstCat.id);
    }
  }, [categories, categoryId]);

  useEffect(() => {
    return () => {
      if (localBlobUrlRef.current) {
        URL.revokeObjectURL(localBlobUrlRef.current);
      }
    };
  }, []);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!ACCEPTED_MIME_TYPES.has(file.type)) {
      setErrorMsg("Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.");
      return;
    }
    if (file.size > MAX_CLIENT_BYTES) {
      setErrorMsg("Dung lượng ảnh vượt quá giới hạn 10MB.");
      return;
    }

    setErrorMsg(null);
    if (localBlobUrlRef.current) {
      URL.revokeObjectURL(localBlobUrlRef.current);
    }
    const nextLocalUrl = URL.createObjectURL(file);
    localBlobUrlRef.current = nextLocalUrl;
    setPreviewUrl(nextLocalUrl);

    if (!isLive) {
      setUploadedImageUrl(nextLocalUrl);
      return;
    }

    setUploadingImage(true);
    try {
      const asset = await api.uploadMedia(file, file.name, "products");
      setUploadedImageUrl(asset.url);
      setPreviewUrl(asset.url);
      if (localBlobUrlRef.current) {
        URL.revokeObjectURL(localBlobUrlRef.current);
        localBlobUrlRef.current = null;
      }
      sonnerToast.success("Đã tải ảnh món lên và nén WebP.");
    } catch (err) {
      setPreviewUrl(uploadedImageUrl);
      const message = err instanceof Error ? err.message : "Tải ảnh thất bại";
      setErrorMsg(message);
      sonnerToast.error(message);
    } finally {
      setUploadingImage(false);
    }
  }

  function handleRemoveImage() {
    if (localBlobUrlRef.current) {
      URL.revokeObjectURL(localBlobUrlRef.current);
      localBlobUrlRef.current = null;
    }
    setPreviewUrl(null);
    setUploadedImageUrl(null);
  }

  async function handleSeedCategories() {
    if (!isLive || !canSeedCategories) return;
    setSeedingCategories(true);
    setErrorMsg(null);
    try {
      const res = await api.seedCoreCategories();
      sonnerToast.success(
        res.created > 0
          ? `Đã khởi tạo ${res.created} danh mục mặc định (tổng ${res.total}).`
          : `Đã đồng bộ đủ ${res.total} danh mục.`
      );
      if (onReloadCategories) await onReloadCategories();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể khởi tạo danh mục mặc định.");
    } finally {
      setSeedingCategories(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMsg(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setErrorMsg("Vui lòng nhập tên món (tối thiểu 2 ký tự).");
      return;
    }

    const parsedPrice = Number(priceInput.replace(/[^\d]/g, ""));
    if (!priceInput.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 1000) {
      setErrorMsg("Giá bán phải là số hợp lệ (tối thiểu 1.000đ).");
      return;
    }

    if (!categoryId) {
      setErrorMsg(
        categories.length === 0
          ? "Hệ thống chưa có danh mục món ăn. Hãy bấm Tải lại danh mục hoặc báo Admin khởi tạo danh mục mặc định."
          : "Vui lòng chọn danh mục món ăn."
      );
      return;
    }

    let parsedPortions: number | null = null;
    if (maxPortionsInput.trim()) {
      const num = Number(maxPortionsInput.trim());
      if (!Number.isInteger(num) || num < 0 || num > 5000) {
        setErrorMsg("Số suất/đợt phải là số nguyên từ 0 đến 5.000.");
        return;
      }
      parsedPortions = num;
    }

    if (uploadingImage) {
      setErrorMsg("Vui lòng chờ ảnh tải lên hoàn tất.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        base_price: Math.round(parsedPrice),
        category_id: categoryId,
        description: description.trim() || null,
        max_portions: parsedPortions,
        image_url: uploadedImageUrl,
        gallery_urls: uploadedImageUrl ? [uploadedImageUrl] : [],
        is_active: isActive,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể lưu món ăn");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? "Sửa món ăn" : "Thêm món mới"}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#111827]/55 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={() => {
        if (!submitting && !uploadingImage) onClose();
      }}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-[#E2E8F0] bg-white shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-[#111827]">
              {isEditing ? "Chỉnh sửa món" : "Thêm món mới"}
            </h2>
            <p className="text-xs text-[#64748B]">
              Giá gốc 0% đội giá · Ảnh tự nén WebP khi tải lên.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F5F7FA] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          noValidate
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {/* Image Upload & Live Preview */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#111827]">
                Ảnh món ăn (tỷ lệ vuông 1:1)
              </label>
              <div className="flex items-center gap-3.5">
                <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-dashed border-[#CBD5E1] bg-[#F5F7FA]">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt="Xem trước ảnh món"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center text-[#94A3B8]">
                      <ImagePlus className="h-6 w-6" strokeWidth={1.6} />
                      <span className="mt-1 text-[10px] font-medium">Chưa có ảnh</span>
                    </div>
                  )}
                  {uploadingImage && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/75">
                      <Loader2 className="h-5 w-5 animate-spin text-[#0A4396]" />
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleFileChange(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingImage || submitting}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#0A4396] bg-[#EBF3FF] px-3 text-xs font-semibold text-[#0A4396] transition hover:bg-[#DBEAFE] disabled:opacity-60"
                  >
                    <ImagePlus className="h-4 w-4" />
                    {previewUrl ? "Đổi ảnh khác" : "Chọn ảnh từ máy"}
                  </button>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#64748B]">JPG, PNG, WebP · tối đa 10MB</span>
                    {previewUrl && !uploadingImage && (
                      <button
                        type="button"
                        onClick={handleRemoveImage}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#DC2626] hover:underline"
                      >
                        <Trash2 className="h-3 w-3" />
                        Gỡ ảnh
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Name */}
            <div>
              <label
                htmlFor="vendor-product-name"
                className="mb-1 block text-xs font-semibold text-[#111827]"
              >
                Tên món <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="vendor-product-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={140}
                required
                placeholder="VD: Cơm tấm sườn bì chả"
                className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:outline-none"
              />
            </div>

            {/* Price & Portions */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="vendor-product-price"
                  className="mb-1 block text-xs font-semibold text-[#111827]"
                >
                  Giá bán gốc (VNĐ) <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="vendor-product-price"
                  type="number"
                  inputMode="numeric"
                  min={1000}
                  step={500}
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  required
                  placeholder="28000"
                  className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 font-mono text-sm text-[#111827] tabular-nums placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="vendor-product-portions"
                  className="mb-1 block text-xs font-semibold text-[#111827]"
                >
                  Số suất / đợt
                </label>
                <input
                  id="vendor-product-portions"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={5000}
                  step={1}
                  value={maxPortionsInput}
                  onChange={(e) => setMaxPortionsInput(e.target.value)}
                  placeholder="VD: 30 (tùy chọn)"
                  className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 font-mono text-sm text-[#111827] tabular-nums placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:outline-none"
                />
              </div>
            </div>

            {/* Category */}
            <div>
              <label
                htmlFor="vendor-product-category"
                className="mb-1 block text-xs font-semibold text-[#111827]"
              >
                Danh mục <span className="text-[#DC2626]">*</span>
              </label>
              <select
                id="vendor-product-category"
                value={categoryId}
                disabled={categoriesLoading || categories.length === 0}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#111827] focus:border-[#0A4396] focus:outline-none disabled:bg-[#F8FAFC] disabled:text-[#64748B]"
              >
                {categoriesLoading ? (
                  <option value="">Đang tải danh mục...</option>
                ) : categories.length === 0 ? (
                  <option value="">Chưa có danh mục món ăn</option>
                ) : (
                  categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))
                )}
              </select>
              {!categoriesLoading && categories.length === 0 && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-3 py-2 text-[11px] text-[#92400E]">
                  <span className="min-w-0 flex-1 font-medium">
                    {categoriesError ?? "Hệ thống chưa có danh mục món ăn."}{" "}
                    {!canSeedCategories && "Vui lòng tải lại hoặc báo Admin khởi tạo."}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {onReloadCategories && (
                      <button
                        type="button"
                        disabled={seedingCategories}
                        onClick={() => void onReloadCategories()}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#F59E0B] bg-white px-2.5 font-semibold text-[#92400E] hover:bg-[#FEF3C7] disabled:opacity-50"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Tải lại
                      </button>
                    )}
                    {canSeedCategories && (
                      <button
                        type="button"
                        disabled={seedingCategories}
                        onClick={() => void handleSeedCategories()}
                        className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#0A4396] px-2.5 font-semibold text-white hover:bg-[#08357A] disabled:opacity-60"
                      >
                        {seedingCategories ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Sparkles className="h-3 w-3" />
                        )}
                        Khởi tạo 6 danh mục
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Description */}
            <div>
              <label
                htmlFor="vendor-product-desc"
                className="mb-1 block text-xs font-semibold text-[#111827]"
              >
                Mô tả ngắn
              </label>
              <textarea
                id="vendor-product-desc"
                rows={2}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="VD: Sườn nướng mật ong, bì chả trứng kèm canh rong biển nóng hổi."
                className="w-full resize-none rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:outline-none"
              />
            </div>

            {/* Availability toggle */}
            <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
              <div>
                <div className="text-xs font-semibold text-[#111827]">Trạng thái mở bán</div>
                <div className="text-[11px] text-[#64748B]">
                  {isActive ? "Đang hiện trên trang khách hàng" : "Tạm ẩn / báo hết món"}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isActive}
                onClick={() => setIsActive((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  isActive ? "bg-[#16A34A]" : "bg-[#CBD5E1]"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                    isActive ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#DC2626]"
              >
                {errorMsg}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 border-t border-[#E2E8F0] bg-white px-5 py-3.5">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-11 flex-1 rounded-xl border border-[#E2E8F0] bg-white text-sm font-semibold text-[#111827] transition hover:bg-[#F5F7FA] disabled:opacity-50 sm:flex-initial sm:px-5"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingImage}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0A4396] px-5 text-sm font-semibold text-white transition hover:bg-[#08357A] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? "Lưu thay đổi" : "Thêm món vào thực đơn"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
