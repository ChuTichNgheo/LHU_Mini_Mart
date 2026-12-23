import { useEffect, useState, type ChangeEvent } from "react";
import type { AiMenuDraftItem, Category } from "@lhu-mini-mart/shared-types";
import {
  Camera,
  CheckCircle2,
  Images,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/auth-context";
import { formatVnd } from "../../lib/format";
import { DEFAULT_API_BASE_URL } from "../../lib/management-api";
import {
  getDraftConfidenceBadge,
  validateDraftsReadyToPublish,
  type EditableMenuDraft,
} from "./vendor-logic";

interface AiMenuCaptureModalProps {
  readonly vendorId: string;
  readonly categories?: readonly Category[];
  readonly categoriesLoading?: boolean;
  readonly categoriesError?: string | null;
  readonly onReloadCategories?: () => Promise<void>;
  readonly canSeedCategories?: boolean;
  readonly isLive?: boolean;
  readonly onClose: () => void;
  readonly onPublished: (publishedCount: number, dishNames: string[]) => void;
}

const PORTION_PRESETS = [10, 20, 30] as const;
const QUICK_PRICE_PRESETS = [20_000, 25_000, 30_000, 35_000] as const;
const PLACEHOLDER_FALLBACK_IMG = "https://placehold.co/400x400/EBF3FF/0A4396?text=Mon+Moi";
const VISION_TIMEOUT_MS = 18_000;

function makeDraftUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function normalizeImageUrl(rawUrl: string): string {
  const cleaned = rawUrl.trim();
  if (
    cleaned.startsWith("https://") ||
    cleaned.startsWith("http://") ||
    cleaned.startsWith("/media/") ||
    cleaned.startsWith("blob:")
  ) {
    return cleaned;
  }
  return PLACEHOLDER_FALLBACK_IMG;
}

function toDisplayImageUrl(rawUrl: string): string {
  if (rawUrl.startsWith("/media/")) {
    return `${DEFAULT_API_BASE_URL.replace(/\/+$/, "")}${rawUrl}`;
  }
  return rawUrl;
}

function DraftThumbnail({ src, alt }: { readonly src: string; readonly alt: string }) {
  const [failed, setFailed] = useState(false);
  const resolved = toDisplayImageUrl(src);
  if (!src || failed) {
    return (
      <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] text-[#94A3B8]">
        <UtensilsCrossed className="h-7 w-7" aria-hidden="true" />
      </div>
    );
  }
  return (
    <img
      src={resolved}
      alt={alt}
      onError={() => setFailed(true)}
      className="h-24 w-24 shrink-0 rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] object-cover"
    />
  );
}

export function AiMenuCaptureModal({
  vendorId,
  categories: initialCategories = [],
  categoriesLoading: categoriesLoadingProp = false,
  categoriesError: categoriesErrorProp = null,
  onReloadCategories,
  canSeedCategories = false,
  isLive: isLiveProp,
  onClose,
  onPublished,
}: AiMenuCaptureModalProps) {
  const { api, session } = useAuth();
  const isLive = isLiveProp ?? Boolean(session && !session.isSandboxMode);

  const [categories, setCategories] = useState<Category[]>(() => [...initialCategories]);
  const [localCatLoading, setLocalCatLoading] = useState(false);
  const [localCatError, setLocalCatError] = useState<string | null>(null);
  const [seedingCategories, setSeedingCategories] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<EditableMenuDraft[]>([]);

  const categoriesLoading = categoriesLoadingProp || localCatLoading;
  const categoriesError = localCatError ?? categoriesErrorProp;

  useEffect(() => {
    if (initialCategories.length > 0) {
      setCategories([...initialCategories]);
      setLocalCatError(null);
      return;
    }
    if (!isLive || onReloadCategories) return;
    let active = true;
    setLocalCatLoading(true);
    setLocalCatError(null);
    void api
      .listCategories()
      .then((list) => {
        if (!active) return;
        setCategories(list);
        if (list.length === 0) {
          setLocalCatError("Hệ thống chưa có danh mục món ăn.");
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLocalCatError(
          err instanceof Error ? err.message : "Không thể tải danh mục món ăn."
        );
      })
      .finally(() => {
        if (active) setLocalCatLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, initialCategories, isLive, onReloadCategories]);

  const defaultCategoryId = categories[0]?.id ?? "";

  useEffect(() => {
    if (!defaultCategoryId) return;
    setDrafts((prev) =>
      prev.some((d) => !d.category_id)
        ? prev.map((d) => (d.category_id ? d : { ...d, category_id: defaultCategoryId }))
        : prev
    );
  }, [defaultCategoryId]);

  async function handleReloadCategories() {
    setError(null);
    if (onReloadCategories) {
      await onReloadCategories();
      return;
    }
    if (!isLive) return;
    setLocalCatLoading(true);
    setLocalCatError(null);
    try {
      const list = await api.listCategories();
      setCategories(list);
      if (list.length === 0) {
        setLocalCatError("Hệ thống chưa có danh mục món ăn.");
      }
    } catch (err) {
      setLocalCatError(err instanceof Error ? err.message : "Không thể tải danh mục món ăn.");
    } finally {
      setLocalCatLoading(false);
    }
  }

  async function handleSeedCategories() {
    if (!isLive || !canSeedCategories) return;
    setSeedingCategories(true);
    setError(null);
    try {
      const res = await api.seedCoreCategories();
      toast.success(
        res.created > 0
          ? `Đã khởi tạo ${res.created} danh mục mặc định (tổng ${res.total}).`
          : `Đã đồng bộ đủ ${res.total} danh mục.`
      );
      await handleReloadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể khởi tạo danh mục mặc định.");
    } finally {
      setSeedingCategories(false);
    }
  }

  async function requestVisionDrafts(file: File, imageUrl: string): Promise<{
    items: AiMenuDraftItem[];
    fallbackNote: string | null;
  }> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), VISION_TIMEOUT_MS);
    try {
      const form = new FormData();
      form.append("vendor_id", vendorId);
      form.append("image_url", imageUrl);
      form.append("file", file, file.name);

      const headers = new Headers({ Accept: "application/json" });
      const token = api.core.getAccessTokenValue();
      if (token) headers.set("Authorization", `Bearer ${token}`);

      const res = await fetch(
        `${DEFAULT_API_BASE_URL.replace(/\/+$/, "")}/api/v1/ai/vendor-menu-draft/vision`,
        {
          method: "POST",
          headers,
          body: form,
          signal: controller.signal,
        }
      );

      if (!res.ok) {
        return {
          items: [],
          fallbackNote:
            "AI tạm thời chưa đọc được tên món từ ảnh — bạn có thể nhập trực tiếp tên và giá bên dưới.",
        };
      }
      const json = (await res.json()) as { data?: AiMenuDraftItem[] };
      const items = Array.isArray(json.data) ? json.data : [];
      if (items.length === 0) {
        return {
          items: [],
          fallbackNote:
            "AI chưa nhận diện rõ món ăn — ảnh đã lưu sẵn, bạn hãy đặt tên và chọn giá bán.",
        };
      }
      const isFallbackPlaceholder =
        items.length === 1 && items[0]?.detected_name === "Món mới cần đặt tên";
      return {
        items,
        fallbackNote: isFallbackPlaceholder
          ? "Chưa đọc rõ chữ/món từ ảnh — bạn sửa trực tiếp Tên món, Giá bán, Danh mục và Số suất bên dưới nhé."
          : null,
      };
    } catch {
      return {
        items: [],
        fallbackNote:
          "AI phản hồi chậm hoặc đang bận — ảnh đã tải xong, bạn hãy nhập trực tiếp thông tin món.",
      };
    } finally {
      window.clearTimeout(timer);
    }
  }

  async function handleRealPhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []).slice(0, 6);
    e.target.value = "";
    if (files.length === 0) return;

    setError(null);
    setAnalyzing(true);
    setStatusMessage("Đang tải ảnh lên máy chủ & nén WebP...");

    const nextDrafts: EditableMenuDraft[] = [];

    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i]!;
        let imageUrl = PLACEHOLDER_FALLBACK_IMG;
        let uploadFailedNote: string | null = null;

        // 1. Upload ảnh thật qua Media adapter trước để lấy image_url & preview ngay
        if (isLive) {
          try {
            const uploaded = await api.uploadMedia(file, file.name, "products");
            imageUrl = normalizeImageUrl(uploaded.url);
          } catch (uploadErr) {
            uploadFailedNote =
              uploadErr instanceof Error
                ? `Chưa tải được ảnh lên máy chủ (${uploadErr.message}). Hãy thử chọn lại ảnh JPG/PNG/WebP.`
                : "Chưa tải được ảnh lên máy chủ.";
            imageUrl = URL.createObjectURL(file);
          }
        } else {
          imageUrl = URL.createObjectURL(file);
        }

        // 2. Gọi Gemini Vision tách tên món & tra trí nhớ giá riêng của quán
        if (isLive && !uploadFailedNote) {
          setStatusMessage(`Đang nhờ AI nhận diện ảnh ${i + 1}/${files.length}...`);
          const vision = await requestVisionDrafts(file, imageUrl);
          if (vision.items.length > 0) {
            for (const item of vision.items) {
              const isPlaceholder = item.detected_name === "Món mới cần đặt tên";
              nextDrafts.push({
                ...item,
                draft_id: item.draft_id || makeDraftUuid(),
                status: "DRAFT",
                detected_name: isPlaceholder ? "" : item.detected_name,
                cropped_image_url: normalizeImageUrl(item.cropped_image_url || imageUrl),
                confirmed_price_vnd: item.confidence === "HIGH" ? item.suggested_price_vnd : null,
                max_portions: item.suggested_max_portions || 20,
                category_id: defaultCategoryId,
                ai_note: vision.fallbackNote,
              });
            }
            continue;
          }
          nextDrafts.push({
            draft_id: makeDraftUuid(),
            vendor_id: vendorId,
            status: "DRAFT",
            detected_name: "",
            matched_memory_id: null,
            confidence: "LOW",
            suggested_price_vnd: null,
            quick_price_options_vnd: [...QUICK_PRICE_PRESETS],
            suggested_max_portions: 20,
            cropped_image_url: imageUrl,
            bounding_box: null,
            confirmed_price_vnd: null,
            max_portions: 20,
            category_id: defaultCategoryId,
            ai_note:
              vision.fallbackNote ??
              "Bạn hãy nhập tên món, chọn giá bán, danh mục và số suất rồi bấm Mở bán.",
          });
        } else {
          // 3. Fallback bản nháp DRAFT sửa được hoàn toàn (không giữ tên file rác)
          nextDrafts.push({
            draft_id: makeDraftUuid(),
            vendor_id: vendorId,
            status: "DRAFT",
            detected_name: "",
            matched_memory_id: null,
            confidence: "LOW",
            suggested_price_vnd: null,
            quick_price_options_vnd: [...QUICK_PRICE_PRESETS],
            suggested_max_portions: 20,
            cropped_image_url: imageUrl,
            bounding_box: null,
            confirmed_price_vnd: null,
            max_portions: 20,
            category_id: defaultCategoryId,
            ai_note:
              uploadFailedNote ??
              "Đã thêm ảnh vào bản nháp — nhập tên món, giá bán và danh mục để mở bán.",
          });
        }
      }

      setDrafts((prev) => [...nextDrafts, ...prev]);
      toast.success(`Đã tạo ${nextDrafts.length} bản nháp (DRAFT) kèm ảnh xem trước!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể xử lý ảnh món ăn.");
    } finally {
      setStatusMessage(null);
      setAnalyzing(false);
    }
  }

  function updateDraftField<K extends keyof EditableMenuDraft>(
    draftId: string,
    field: K,
    value: EditableMenuDraft[K]
  ) {
    setDrafts((prev) => prev.map((d) => (d.draft_id === draftId ? { ...d, [field]: value } : d)));
  }

  function updateDraftPrice(draftId: string, nextPrice: number | null) {
    if (nextPrice === null) {
      updateDraftField(draftId, "confirmed_price_vnd", null);
      return;
    }
    const safePrice = Math.max(0, Math.min(500_000, Math.round(nextPrice)));
    updateDraftField(draftId, "confirmed_price_vnd", safePrice);
  }

  function removeDraft(draftId: string) {
    setDrafts((prev) => prev.filter((d) => d.draft_id !== draftId));
  }

  async function handlePublishAll() {
    setError(null);
    const normalizedDrafts = drafts.map((d) => ({
      ...d,
      category_id: d.category_id || defaultCategoryId,
    }));

    const check = validateDraftsReadyToPublish(normalizedDrafts, {
      requireCategory: isLive,
      hasCategories: categories.length > 0,
    });
    if (!check.ok) {
      setError(check.reason);
      return;
    }

    setPublishing(true);
    const publishedLabels: string[] = [];
    const savedIds = new Set<string>();
    const failedMessages: string[] = [];

    try {
      for (const d of normalizedDrafts) {
        const cleanName = d.detected_name.trim();
        const price = d.confirmed_price_vnd!;
        const safeImage =
          d.cropped_image_url && !d.cropped_image_url.startsWith("blob:")
            ? d.cropped_image_url
            : null;

        try {
          if (isLive) {
            // Lưu thật vào bảng `products` để hiện ngay trong Thực đơn & đồng bộ apps/customer
            await api.createVendorProduct({
              vendor_id: vendorId,
              category_id: d.category_id,
              name: cleanName,
              base_price: price,
              max_portions: d.max_portions,
              image_url: safeImage,
              gallery_urls: safeImage ? [safeImage] : [],
              is_active: true,
            });
            // Lưu thêm vào trí nhớ riêng của quán (không chặn nếu lỗi phụ)
            void api
              .saveDishMemory(vendorId, {
                display_name: cleanName,
                last_confirmed_price: price,
                sample_image_url: safeImage ?? undefined,
              })
              .catch(() => {});
          }
          savedIds.add(d.draft_id);
          publishedLabels.push(`${cleanName} (${formatVnd(price)} · ${d.max_portions} suất)`);
        } catch (itemErr) {
          failedMessages.push(
            `${cleanName}: ${itemErr instanceof Error ? itemErr.message : "lưu thất bại"}`
          );
        }
      }

      if (failedMessages.length > 0) {
        setDrafts((prev) => prev.filter((item) => !savedIds.has(item.draft_id)));
        setError(`Chưa lưu được ${failedMessages.length} món: ${failedMessages.join("; ")}`);
        if (publishedLabels.length > 0) {
          onPublished(publishedLabels.length, publishedLabels);
        }
        return;
      }

      onPublished(publishedLabels.length, publishedLabels);
      onClose();
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chụp ảnh món ăn AI"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#111827]/60 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#E2E8F0] bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#0A4396]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              AI Chụp món · Luôn tạo Bản nháp (DRAFT)
            </div>
            <h2 className="text-base font-bold text-[#111827]">Cập nhật món từ ảnh chụp</h2>
          </div>
          <button
            type="button"
            disabled={publishing}
            onClick={onClose}
            aria-label="Đóng cửa sổ chụp món"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] text-[#64748B] hover:bg-[#F5F7FA] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* 2 nút gọn: Camera trực tiếp & Thư viện nhiều ảnh */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label
              className={`flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0A4396] px-4 text-sm font-semibold text-white transition hover:bg-[#08357A] ${
                analyzing ? "pointer-events-none opacity-60" : ""
              }`}
            >
              <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Chụp ảnh bằng camera</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                disabled={analyzing || publishing}
                onChange={(e) => void handleRealPhotoUpload(e)}
                className="hidden"
              />
            </label>

            <label
              className={`flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#0A4396] bg-[#EBF3FF] px-4 text-sm font-semibold text-[#0A4396] transition hover:bg-[#DBEAFE] ${
                analyzing ? "pointer-events-none opacity-60" : ""
              }`}
            >
              <Images className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Chọn ảnh từ máy (tối đa 6)</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                disabled={analyzing || publishing}
                onChange={(e) => void handleRealPhotoUpload(e)}
                className="hidden"
              />
            </label>
          </div>

          <p className="text-xs text-[#64748B]">
            Ảnh được nén WebP &amp; lưu trước để xem trước ngay. Nếu AI không đọc rõ chữ, bạn vẫn
            sửa trực tiếp tên món, giá bán, danh mục và số suất trên thẻ bản nháp.
          </p>

          {!categoriesLoading && categories.length === 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
              <span className="min-w-0 flex-1 font-medium">
                {categoriesError ?? "Hệ thống chưa có danh mục món ăn."}{" "}
                {!canSeedCategories && "Hãy bấm Tải lại hoặc báo Admin khởi tạo 6 danh mục mặc định."}
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={seedingCategories}
                  onClick={() => void handleReloadCategories()}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#F59E0B] bg-white px-2.5 text-[11px] font-semibold text-[#92400E] hover:bg-[#FEF3C7] disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Tải lại
                </button>
                {canSeedCategories && (
                  <button
                    type="button"
                    disabled={seedingCategories}
                    onClick={() => void handleSeedCategories()}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0A4396] px-2.5 text-[11px] font-semibold text-white hover:bg-[#08357A] disabled:opacity-60"
                  >
                    {seedingCategories ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Khởi tạo 6 danh mục
                  </button>
                )}
              </div>
            </div>
          )}

          {analyzing && (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-[#BFDBFE] bg-[#EBF3FF] p-3.5 text-sm font-semibold text-[#0A4396]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>{statusMessage ?? "Đang xử lý ảnh món ăn..."}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs font-semibold text-[#DC2626]"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {drafts.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] px-3 py-1 text-[11px] font-bold text-[#92400E]">
                  BẢN NHÁP (DRAFT) · Chưa mở bán cho khách
                </span>
                <span className="font-mono text-xs font-semibold text-[#64748B]">
                  {drafts.length} món
                </span>
              </div>

              {drafts.map((item, idx) => {
                const needsPrice = !item.confirmed_price_vnd || item.confirmed_price_vnd < 1_000;
                const badge = getDraftConfidenceBadge(item);
                const priceOptions =
                  item.quick_price_options_vnd.length > 0
                    ? item.quick_price_options_vnd
                    : QUICK_PRICE_PRESETS;
                return (
                  <div
                    key={item.draft_id}
                    className={`space-y-3 rounded-2xl border p-3.5 ${
                      needsPrice
                        ? "border-[#FCD34D] bg-[#FFFBEB]"
                        : "border-[#E2E8F0] bg-[#F8FAFC]"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <DraftThumbnail
                        src={item.cropped_image_url}
                        alt={item.detected_name || `Ảnh món nháp #${idx + 1}`}
                      />

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              badge.tone === "memory"
                                ? "bg-[#DCFCE7] text-[#15803D]"
                                : badge.tone === "detected"
                                  ? "bg-[#EBF3FF] text-[#0A4396]"
                                  : "bg-[#FEF3C7] text-[#92400E]"
                            }`}
                          >
                            {badge.label}
                          </span>

                          <button
                            type="button"
                            onClick={() => removeDraft(item.draft_id)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#DC2626] hover:bg-[#FEE2E2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Bỏ món
                          </button>
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-[#475569]">
                            Tên món <span className="text-[#DC2626]">*</span>
                          </label>
                          <input
                            type="text"
                            value={item.detected_name}
                            onChange={(e) =>
                              updateDraftField(item.draft_id, "detected_name", e.target.value)
                            }
                            maxLength={120}
                            placeholder="VD: Cơm tấm sườn bì chả"
                            className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm font-semibold text-[#111827] placeholder:font-normal placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:outline-none"
                          />
                        </div>

                        {item.ai_note && (
                          <p className="text-[11px] leading-snug text-[#92400E]">{item.ai_note}</p>
                        )}
                      </div>
                    </div>

                    {/* Giá bán gốc + chọn nhanh */}
                    <div className="space-y-2">
                      <label className="block text-[11px] font-semibold text-[#475569]">
                        Giá bán gốc tại quán (VNĐ) <span className="text-[#DC2626]">*</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateDraftPrice(
                              item.draft_id,
                              Math.max(5_000, (item.confirmed_price_vnd ?? 25_000) - 5_000)
                            )
                          }
                          className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-bold text-[#111827] hover:bg-[#F1F5F9]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                          5k
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1000}
                          step={1000}
                          value={item.confirmed_price_vnd ?? ""}
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            if (!raw) {
                              updateDraftPrice(item.draft_id, null);
                              return;
                            }
                            const num = Number.parseInt(raw, 10);
                            if (Number.isFinite(num)) updateDraftPrice(item.draft_id, num);
                          }}
                          placeholder="Nhập giá (VD: 28000)"
                          className="h-10 min-w-0 flex-1 rounded-xl border border-[#CBD5E1] bg-white px-3 text-center font-mono text-sm font-bold text-[#0A4396] tabular-nums focus:border-[#0A4396] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateDraftPrice(
                              item.draft_id,
                              (item.confirmed_price_vnd ?? 20_000) + 5_000
                            )
                          }
                          className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-bold text-[#111827] hover:bg-[#F1F5F9]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          5k
                        </button>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5">
                        {priceOptions.map((price) => {
                          const selected = item.confirmed_price_vnd === price;
                          return (
                            <button
                              key={price}
                              type="button"
                              onClick={() => updateDraftPrice(item.draft_id, price)}
                              className={`h-8 rounded-lg border font-mono text-xs font-bold tabular-nums transition ${
                                selected
                                  ? "border-[#0A4396] bg-[#0A4396] text-white"
                                  : "border-[#CBD5E1] bg-white text-[#111827] hover:border-[#0A4396] hover:text-[#0A4396]"
                              }`}
                            >
                              {price / 1000}k
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Danh mục & Số suất */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#475569]">
                          Danh mục <span className="text-[#DC2626]">*</span>
                        </label>
                        <select
                          value={item.category_id || defaultCategoryId}
                          disabled={categoriesLoading || categories.length === 0}
                          onChange={(e) =>
                            updateDraftField(item.draft_id, "category_id", e.target.value)
                          }
                          className="h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#111827] focus:border-[#0A4396] focus:outline-none disabled:bg-[#F8FAFC] disabled:text-[#64748B]"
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
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#92400E]">
                            <button
                              type="button"
                              disabled={seedingCategories}
                              onClick={() => void handleReloadCategories()}
                              className="inline-flex h-6 items-center gap-1 rounded-md border border-[#F59E0B] bg-white px-2 font-semibold text-[#92400E] hover:bg-[#FEF3C7] disabled:opacity-50"
                            >
                              <RefreshCw className="h-3 w-3" />
                              Tải lại
                            </button>
                            {canSeedCategories && (
                              <button
                                type="button"
                                disabled={seedingCategories}
                                onClick={() => void handleSeedCategories()}
                                className="inline-flex h-6 items-center gap-1 rounded-md bg-[#0A4396] px-2 font-semibold text-white hover:bg-[#08357A] disabled:opacity-60"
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
                        )}
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#475569]">
                          Số suất mở bán đợt này
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={5000}
                            value={item.max_portions}
                            onChange={(e) => {
                              const parsed = Number.parseInt(e.target.value, 10);
                              updateDraftField(
                                item.draft_id,
                                "max_portions",
                                Number.isFinite(parsed) && parsed > 0 ? Math.min(5000, parsed) : 1
                              );
                            }}
                            className="h-10 w-20 rounded-xl border border-[#CBD5E1] bg-white px-2.5 text-center font-mono text-xs font-bold text-[#111827] tabular-nums focus:border-[#0A4396] focus:outline-none"
                          />
                          <div className="flex flex-1 gap-1">
                            {PORTION_PRESETS.map((qty) => (
                              <button
                                key={qty}
                                type="button"
                                onClick={() => updateDraftField(item.draft_id, "max_portions", qty)}
                                className={`h-10 flex-1 rounded-xl border font-mono text-[11px] font-bold transition ${
                                  item.max_portions === qty
                                    ? "border-[#0A4396] bg-[#0A4396] text-white"
                                    : "border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F1F5F9]"
                                }`}
                              >
                                {qty}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <button
            type="button"
            disabled={drafts.length === 0 || publishing || analyzing}
            onClick={() => void handlePublishAll()}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-5 text-sm font-bold text-white shadow-xs transition hover:bg-[#15803D] disabled:cursor-not-allowed disabled:bg-[#CBD5E1] disabled:text-[#64748B]"
          >
            {publishing ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            )}
            {publishing ? "Đang lưu & mở bán..." : `Mở bán tất cả (${drafts.length} món)`}
          </button>
        </div>
      </div>
    </div>
  );
}
