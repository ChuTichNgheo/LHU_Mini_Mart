import { useState, type ChangeEvent } from "react";
import {
  Camera,
  CheckCircle2,
  Images,
  LayoutGrid,
  Minus,
  Plus,
  ShieldAlert,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatVnd } from "../../lib/format";
import { useAuth } from "../../lib/auth-context";
import { validateDraftsReadyToPublish, type EditableMenuDraft } from "./vendor-logic";

type CaptureMode = "SINGLE" | "TRAY" | "GALLERY";

interface AiMenuCaptureModalProps {
  readonly vendorId: string;
  readonly onClose: () => void;
  readonly onPublished: (publishedCount: number, dishNames: string[]) => void;
}

const PORTION_PRESETS = [10, 20, 30] as const;

export function AiMenuCaptureModal({ vendorId, onClose, onPublished }: AiMenuCaptureModalProps) {
  const { api, session } = useAuth();
  const [captureMode, setCaptureMode] = useState<CaptureMode>("TRAY");
  const [analyzing, setAnalyzing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<EditableMenuDraft[]>([]);
  const [uploadingWebp, setUploadingWebp] = useState(false);

  async function handleRealPhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    setError(null);
    setUploadingWebp(true);
    setAnalyzing(true);
    try {
      const detectedDishes: Array<{
        detected_name: string;
        confidence: "HIGH" | "MEDIUM" | "LOW";
        cropped_image_url: string;
      }> = [];

      for (let i = 0; i < Math.min(files.length, 6); i += 1) {
        const file = files[i]!;
        let imageUrl = URL.createObjectURL(file);
        if (session && !session.isSandboxMode) {
          const uploaded = await api.core.uploadMedia(file, file.name, "products");
          imageUrl = uploaded.url;
        }
        const cleanName = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
        detectedDishes.push({
          detected_name: cleanName.length >= 3 ? cleanName : `Món mới hôm nay #${i + 1}`,
          confidence: "MEDIUM",
          cropped_image_url: imageUrl,
        });
      }

      if (session && !session.isSandboxMode) {
        const apiDrafts = await api.generateVendorMenuDraft({
          vendor_id: vendorId,
          detected_dishes: detectedDishes,
        });
        setDrafts(
          apiDrafts.map((item) => ({
            ...item,
            confirmed_price_vnd: item.confidence === "LOW" ? null : item.suggested_price_vnd,
            max_portions: item.suggested_max_portions,
          }))
        );
      } else {
        setDrafts(
          detectedDishes.map((d, idx) => ({
            draft_id: `webp-draft-${Date.now()}-${idx}`,
            vendor_id: vendorId,
            status: "DRAFT",
            detected_name: d.detected_name,
            matched_memory_id: null,
            confidence: d.confidence,
            suggested_price_vnd: 25_000,
            quick_price_options_vnd: [20_000, 25_000, 30_000, 35_000],
            suggested_max_portions: 20,
            cropped_image_url: d.cropped_image_url,
            bounding_box: [0, 0, 1000, 1000] as [number, number, number, number],
            confirmed_price_vnd: 25_000,
            max_portions: 20,
          }))
        );
      }
      toast.success(`Đã nén WebP & tạo ${detectedDishes.length} bản nháp món (DRAFT)!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải ảnh món lên hệ thống.");
    } finally {
      setUploadingWebp(false);
      setAnalyzing(false);
      e.target.value = "";
    }
  }

  async function handleSimulateAiScan(mode: CaptureMode) {
    setCaptureMode(mode);
    setError(null);
    setAnalyzing(true);

    const detectedDishes =
      mode === "SINGLE"
        ? [
            {
              detected_name: "Cơm tấm sườn bì chả",
              confidence: "HIGH" as const,
              cropped_image_url: "https://placehold.co/320x240/0f766e/ffffff?text=Com+Tam",
              bounding_box: [80, 100, 900, 880] as [number, number, number, number],
            },
          ]
        : [
            {
              detected_name: "Cơm tấm sườn bì chả",
              confidence: "HIGH" as const,
              cropped_image_url: "https://placehold.co/320x240/0f766e/ffffff?text=Com+Tam",
              bounding_box: [50, 40, 480, 480] as [number, number, number, number],
            },
            {
              detected_name: "Thịt kho trứng cút (Món mới)",
              confidence: "LOW" as const,
              cropped_image_url: "https://placehold.co/320x240/d97706/ffffff?text=Thit+Kho",
              bounding_box: [50, 510, 480, 960] as [number, number, number, number],
            },
            {
              detected_name: "Canh khổ qua dồn thịt",
              confidence: "MEDIUM" as const,
              cropped_image_url: "https://placehold.co/320x240/15803d/ffffff?text=Canh+Kho+Qua",
              bounding_box: [520, 40, 950, 480] as [number, number, number, number],
            },
          ];

    try {
      if (session && !session.isSandboxMode) {
        const apiDrafts = await api.generateVendorMenuDraft({
          vendor_id: vendorId,
          detected_dishes: detectedDishes,
        });
        setDrafts(
          apiDrafts.map((item) => ({
            ...item,
            confirmed_price_vnd: item.confidence === "LOW" ? null : item.suggested_price_vnd,
            max_portions: item.suggested_max_portions,
          }))
        );
      } else {
        // Bản nháp DRAFT chuẩn Guardrail 4 lớp ở chế độ Sandbox
        const sandboxDrafts: EditableMenuDraft[] = detectedDishes.map((dish, idx) => {
          const isKnown = dish.confidence === "HIGH";
          return {
            draft_id: `77771111-0000-4000-8000-00000000000${idx + 1}`,
            vendor_id: vendorId,
            status: "DRAFT",
            detected_name: dish.detected_name,
            matched_memory_id: isKnown ? "77772222-0000-4000-8000-000000000001" : null,
            confidence: dish.confidence,
            suggested_price_vnd: isKnown ? 30_000 : dish.confidence === "MEDIUM" ? 25_000 : null,
            quick_price_options_vnd: [20_000, 25_000, 30_000, 35_000],
            suggested_max_portions: 20,
            cropped_image_url: dish.cropped_image_url,
            bounding_box: dish.bounding_box,
            confirmed_price_vnd: isKnown ? 30_000 : dish.confidence === "MEDIUM" ? 25_000 : null,
            max_portions: 20,
          };
        });
        setDrafts(sandboxDrafts);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể phân tích ảnh khay món.");
    } finally {
      setAnalyzing(false);
    }
  }

  function updateDraftPrice(draftId: string, nextPrice: number) {
    const safePrice = Math.max(5_000, Math.min(200_000, nextPrice));
    setDrafts((prev) =>
      prev.map((d) => (d.draft_id === draftId ? { ...d, confirmed_price_vnd: safePrice } : d))
    );
  }

  function updateDraftPortions(draftId: string, portions: number) {
    setDrafts((prev) =>
      prev.map((d) => (d.draft_id === draftId ? { ...d, max_portions: portions } : d))
    );
  }

  function removeDraft(draftId: string) {
    setDrafts((prev) => prev.filter((d) => d.draft_id !== draftId));
  }

  async function handlePublishAll() {
    setError(null);
    const check = validateDraftsReadyToPublish(drafts);
    if (!check.ok) {
      setError(check.reason);
      return;
    }

    setPublishing(true);
    try {
      if (session && !session.isSandboxMode) {
        await Promise.all(
          drafts.map((d) =>
            api.saveDishMemory(vendorId, {
              display_name: d.detected_name,
              last_confirmed_price: d.confirmed_price_vnd!,
              sample_image_url: d.cropped_image_url,
            })
          )
        );
      }
      onPublished(
        drafts.length,
        drafts.map((d) => `${d.detected_name} (${formatVnd(d.confirmed_price_vnd!)} · ${d.max_portions} suất)`)
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi lưu và mở bán món hôm nay.");
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Chụp ảnh cập nhật món hôm nay"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-teal-800">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              AI Chụp Menu · Guardrail 4 lớp (Luôn ra Bản Nháp)
            </div>
            <h2 className="text-lg font-extrabold text-slate-950">Cập nhật món hôm nay</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ chụp món"
            className="touch-ops inline-flex items-center justify-center rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {/* Nút chụp / chọn ảnh thật nén WebP (Pillow) */}
          <label className="touch-vendor flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#D85A2A] bg-[#FFF1EB] px-4 py-3.5 text-sm font-extrabold text-[#B84217] transition hover:bg-[#D85A2A] hover:text-white">
            <Upload className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>
              {uploadingWebp
                ? "Đang nén ảnh WebP & tạo bản nháp..."
                : "Chụp ảnh thật / Chọn nhiều ảnh từ máy (Tự nén WebP)"}
            </span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              multiple
              disabled={uploadingWebp || analyzing}
              onChange={(e) => void handleRealPhotoUpload(e)}
              className="hidden"
            />
          </label>

          {/* 3 chế độ chụp ảnh cho cô chú chủ quán */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {[
              { id: "SINGLE" as const, label: "Chụp 1 món", icon: Camera },
              { id: "TRAY" as const, label: "Chụp cả khay 4–6 món", icon: LayoutGrid },
              { id: "GALLERY" as const, label: "Chọn ảnh thư viện", icon: Images },
            ].map((mode) => {
              const Icon = mode.icon;
              const active = captureMode === mode.id && drafts.length > 0;
              return (
                <button
                  key={mode.id}
                  type="button"
                  disabled={analyzing}
                  onClick={() => void handleSimulateAiScan(mode.id)}
                  className={`touch-vendor flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-3 text-sm font-extrabold transition ${
                    active
                      ? "border-teal-700 bg-teal-50 text-teal-950"
                      : "border-slate-300 bg-white text-slate-900 hover:border-teal-600 hover:bg-teal-50/50"
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>

          {analyzing && (
            <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-center text-sm font-bold text-teal-950">
              AI đang cắt ảnh từng món (Pillow) & tra trí nhớ giá cũ của quán...
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border-2 border-red-300 bg-red-50 p-3 text-sm font-bold text-red-900"
            >
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {drafts.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-950">
                  BẢN NHÁP HÔM NAY (DRAFT) · Chưa mở bán cho khách
                </span>
                <span className="text-xs font-semibold text-slate-600">{drafts.length} món</span>
              </div>

              {drafts.map((item) => {
                const needsPricePick = item.confirmed_price_vnd === null;
                return (
                  <div
                    key={item.draft_id}
                    className={`rounded-2xl border-2 p-3.5 ${
                      needsPricePick
                        ? "border-amber-500 bg-amber-50/70"
                        : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-extrabold text-slate-950">
                            {item.detected_name}
                          </h3>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              item.confidence === "HIGH"
                                ? "bg-emerald-100 text-emerald-900"
                                : "bg-amber-200 text-amber-950"
                            }`}
                          >
                            {item.confidence === "HIGH"
                              ? "Món quen (nhớ giá cũ)"
                              : "Món mới — Cô/Chú chọn giá"}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeDraft(item.draft_id)}
                        className="rounded-lg px-2 py-1 text-xs font-bold text-red-700 hover:bg-red-100"
                      >
                        Bỏ món
                      </button>
                    </div>

                    {/* Chỉnh giá nhanh: -5k / +5k cho món quen, hoặc 4 nút cam cho món mới */}
                    <div className="mt-3">
                      <div className="text-xs font-bold uppercase text-slate-600">
                        Giá bán gốc tại quán (0% đội giá)
                      </div>

                      {item.confirmed_price_vnd !== null ? (
                        <div className="mt-1.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateDraftPrice(item.draft_id, item.confirmed_price_vnd! - 5_000)
                            }
                            className="touch-vendor inline-flex items-center gap-1 rounded-xl border-2 border-slate-300 bg-white px-4 font-extrabold text-slate-900 hover:bg-slate-100"
                          >
                            <Minus className="h-4 w-4" />
                            5k
                          </button>
                          <div className="tabular-nums flex-1 rounded-xl border border-slate-300 bg-white py-3 text-center text-xl font-black text-teal-900">
                            {formatVnd(item.confirmed_price_vnd)}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateDraftPrice(item.draft_id, item.confirmed_price_vnd! + 5_000)
                            }
                            className="touch-vendor inline-flex items-center gap-1 rounded-xl border-2 border-slate-300 bg-white px-4 font-extrabold text-slate-900 hover:bg-slate-100"
                          >
                            <Plus className="h-4 w-4" />
                            5k
                          </button>
                        </div>
                      ) : (
                        <div className="mt-1.5 grid grid-cols-4 gap-2">
                          {item.quick_price_options_vnd.map((price) => (
                            <button
                              key={price}
                              type="button"
                              onClick={() => updateDraftPrice(item.draft_id, price)}
                              className="touch-vendor tabular-nums rounded-xl border-2 border-amber-600 bg-amber-100 text-base font-black text-amber-950 hover:bg-amber-200"
                            >
                              {price / 1000}k
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Chọn giới hạn suất đợt này */}
                    <div className="mt-3">
                      <div className="text-xs font-bold uppercase text-slate-600">
                        Giới hạn suất đợt này
                      </div>
                      <div className="mt-1.5 grid grid-cols-3 gap-2">
                        {PORTION_PRESETS.map((qty) => (
                          <button
                            key={qty}
                            type="button"
                            onClick={() => updateDraftPortions(item.draft_id, qty)}
                            className={`touch-ops tabular-nums rounded-xl border-2 text-sm font-extrabold ${
                              item.max_portions === qty
                                ? "border-teal-800 bg-teal-800 text-white"
                                : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                            }`}
                          >
                            {qty} suất
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 bg-slate-50 p-4">
          <button
            type="button"
            disabled={drafts.length === 0 || publishing}
            onClick={() => void handlePublishAll()}
            className="touch-vendor flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3.5 text-lg font-black text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
          >
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            {publishing ? "Đang mở bán..." : `MỞ BÁN TẤT CẢ (${drafts.length} MÓN)`}
          </button>
        </div>
      </div>
    </div>
  );
}
