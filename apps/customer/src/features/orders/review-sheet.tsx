"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import { Camera, CheckCircle2, Star, Trash2, X } from "lucide-react";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";
import { Drawer } from "vaul";
import { useApiClient } from "@/components/api-provider";
import { triggerHaptic } from "@/lib/haptics";

const QUICK_REVIEW_CHIPS = [
  "Nóng hổi, đúng vị",
  "Giao đúng giờ trạm A–F",
  "Giá gốc rất hợp lý",
  "Đóng gói sạch sẽ, cẩn thận",
] as const;

interface ReviewTarget {
  orderId: string;
  productId: string;
  productName: string;
}

interface ReviewSheetProps {
  target: ReviewTarget | null;
  onClose: () => void;
  onSubmitted: (productId: string, orderId: string) => void;
}

export function ReviewSheet({ target, onClose, onSubmitted }: ReviewSheetProps) {
  const api = useApiClient();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const slotsLeft = Math.max(0, 4 - photoUrls.length);
    const batch = files.slice(0, slotsLeft);
    if (batch.length === 0) {
      toast.info("Tối đa 4 ảnh thật cho mỗi đánh giá");
      return;
    }

    setUploading(true);
    try {
      const uploaded: string[] = [];
      for (const file of batch) {
        const res = await api.uploadMedia(file, file.name, "reviews");
        uploaded.push(res.url);
      }
      setPhotoUrls((prev) => [...prev, ...uploaded].slice(0, 4));
      triggerHaptic("tap");
      toast.success(`Đã nén WebP & tải lên ${uploaded.length} ảnh thật`);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Không tải được ảnh. Vui lòng thử ảnh nhỏ hơn."
      );
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  function handleChipClick(chip: string) {
    triggerHaptic("tap");
    setComment((prev) => {
      if (prev.includes(chip)) return prev;
      return prev.trim() ? `${prev.trim()}, ${chip.toLowerCase()}` : chip;
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!target) return;
    setSubmitting(true);
    try {
      await api.createReview({
        order_id: target.orderId,
        product_id: target.productId,
        rating,
        comment: comment.trim() || undefined,
        photo_urls: photoUrls,
      });
      triggerHaptic("success");
      toast.success("Cảm ơn bạn đã gửi đánh giá!");
      onSubmitted(target.productId, target.orderId);
      setRating(5);
      setComment("");
      setPhotoUrls([]);
      onClose();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Chưa gửi được đánh giá. Vui lòng thử lại."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Drawer.Root open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-[#111827]/45 backdrop-blur-xs" />
        <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[90dvh] w-full max-w-lg rounded-t-3xl border border-[#E5E7EB] bg-white p-5 text-[#111827] shadow-2xl focus:outline-none">
          <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-[#CBD5E1]" />

          <div className="flex items-start justify-between gap-2">
            <div>
              <Drawer.Title className="text-lg font-bold text-[#111827]">
                Đánh giá sản phẩm
              </Drawer.Title>
              <Drawer.Description className="mt-0.5 text-xs text-[#64748B]">
                {target?.productName ?? ""} · Xác thực từ đơn hàng đã nhận
              </Drawer.Description>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng hộp đánh giá"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5F7FA] text-[#64748B] hover:text-[#111827]"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4 overflow-y-auto pb-2">
            <div className="flex flex-col items-center rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] py-3.5">
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => {
                      triggerHaptic("tap");
                      setRating(star);
                    }}
                    aria-label={`${star} sao`}
                    className="p-1 transition active:scale-90"
                  >
                    <Star
                      className={`h-7 w-7 ${
                        star <= rating
                          ? "fill-[#FFD600] text-[#FFD600]"
                          : "text-[#CBD5E1]"
                      }`}
                    />
                  </button>
                ))}
              </div>
              <span className="mt-1.5 text-xs font-semibold text-[#0A4396]">
                {rating === 5
                  ? "Tuyệt vời · Sẽ đặt lại"
                  : rating === 4
                    ? "Rất hài lòng"
                    : rating === 3
                      ? "Tạm ổn"
                      : "Cần cải thiện"}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_REVIEW_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleChipClick(chip)}
                  className="rounded-full border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#64748B] transition hover:border-[#0A4396] hover:text-[#0A4396]"
                >
                  + {chip}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="review-comment" className="block text-xs font-semibold text-[#64748B]">
                Chia sẻ trải nghiệm thực tế
              </label>
              <textarea
                id="review-comment"
                rows={3}
                maxLength={600}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Món ăn nóng hổi không? Nhận tại ngăn A–F có nhanh không?"
                className="mt-1.5 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#64748B]">
                  Ảnh chụp thực tế ({photoUrls.length}/4)
                </span>
                {uploading && (
                  <span className="text-xs font-semibold text-[#0A4396]">Đang tải ảnh...</span>
                )}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2.5">
                {photoUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="relative h-16 w-16 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white"
                  >
                    <img src={url} alt={`Ảnh đánh giá ${idx + 1}`} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotoUrls((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Xóa ảnh"
                      className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#111827]/75 text-white"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}

                {photoUrls.length < 4 && (
                  <label className="touch-target flex h-16 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F5F7FA] text-[11px] font-medium text-[#64748B] transition hover:border-[#0A4396] hover:text-[#0A4396]">
                    <Camera className="h-4 w-4" strokeWidth={1.8} />
                    <span>Thêm ảnh</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploading}
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || uploading}
              className="touch-target flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0A4396] px-4 text-sm font-semibold text-white transition hover:bg-[#08357A] disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              {submitting ? "Đang gửi đánh giá..." : "Gửi đánh giá"}
            </button>
          </form>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
