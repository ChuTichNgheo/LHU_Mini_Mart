"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import { Camera, CheckCircle, Star, Trash, X } from "@phosphor-icons/react";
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
      toast.success("Cảm ơn bạn đã đánh giá! Huy hiệu Đã mua thật đã hiển thị.");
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
        <Drawer.Overlay className="fixed inset-0 z-40 bg-[#16213E]/45 backdrop-blur-xs" />
        <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[90dvh] w-full max-w-lg rounded-t-3xl border border-[#D8E2EE] bg-[#FAF9F5] p-5 text-[#16213E] shadow-2xl focus:outline-none">
          <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-[#C2D1E3]" />

          <div className="flex items-start justify-between gap-2">
            <div>
              <Drawer.Title className="font-display text-lg font-extrabold text-[#16213E]">
                Chấm sao &amp; up ảnh thật O2O
              </Drawer.Title>
              <Drawer.Description className="mt-0.5 text-xs text-[#52607A]">
                {target?.productName ?? ""} · Tự gắn huy hiệu Đã mua thật tại LHU
              </Drawer.Description>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng hộp đánh giá"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D8E2EE] bg-white text-[#52607A] hover:text-[#16213E]"
            >
              <X size={16} weight="bold" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4 overflow-y-auto pb-2">
            {/* Chọn 1-5 sao */}
            <div className="flex flex-col items-center rounded-2xl border border-[#D8E2EE] bg-white py-3.5">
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
                      size={32}
                      weight={star <= rating ? "fill" : "duotone"}
                      className={star <= rating ? "text-[#D98A1F]" : "text-[#C2D1E3]"}
                    />
                  </button>
                ))}
              </div>
              <span className="mt-1.5 text-xs font-extrabold text-[#9A5E0A]">
                {rating === 5
                  ? "Tuyệt vời · Sẽ đặt lại!"
                  : rating === 4
                    ? "Rất ổn áp"
                    : rating === 3
                      ? "Tạm ổn"
                      : "Cần cải thiện"}
              </span>
            </div>

            {/* Chip nhận xét 1 chạm */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REVIEW_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleChipClick(chip)}
                  className="rounded-full border border-[#D8E2EE] bg-white px-3 py-1.5 text-xs font-semibold text-[#52607A] transition hover:border-[#D85A2A] hover:text-[#B84217]"
                >
                  + {chip}
                </button>
              ))}
            </div>

            {/* Bình luận */}
            <div>
              <label
                htmlFor="review-comment"
                className="font-mono-code block text-[11px] font-bold uppercase tracking-wider text-[#52607A]"
              >
                Chia sẻ trải nghiệm thực tế
              </label>
              <textarea
                id="review-comment"
                rows={3}
                maxLength={600}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Món ăn nóng hổi không? Nhận tại ngăn A–F có nhanh không?"
                className="mt-1.5 w-full rounded-2xl border border-[#D8E2EE] bg-white p-3 text-sm text-[#16213E] placeholder:text-[#8492A6] focus:border-[#D85A2A] focus:outline-none"
              />
            </div>

            {/* Upload tối đa 4 ảnh thật nén WebP */}
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono-code text-[11px] font-bold uppercase tracking-wider text-[#52607A]">
                  Ảnh chụp thực tế ({photoUrls.length}/4)
                </span>
                {uploading && (
                  <span className="text-[11px] font-bold text-[#D85A2A]">
                    Đang nén WebP...
                  </span>
                )}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2.5">
                {photoUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="relative h-16 w-16 overflow-hidden rounded-xl border border-[#D8E2EE] bg-white"
                  >
                    <img src={url} alt={`Ảnh đánh giá ${idx + 1}`} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotoUrls((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Xóa ảnh"
                      className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#16213E]/80 text-white"
                    >
                      <Trash size={11} weight="bold" />
                    </button>
                  </div>
                ))}

                {photoUrls.length < 4 && (
                  <label className="touch-target flex h-16 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#C2D1E3] bg-white text-[11px] font-bold text-[#52607A] transition hover:border-[#D85A2A] hover:text-[#D85A2A]">
                    <Camera size={18} weight="duotone" />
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
              className="touch-target flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#D85A2A] px-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#BF481C] disabled:opacity-50"
            >
              <CheckCircle size={18} weight="fill" aria-hidden="true" />
              {submitting ? "Đang gửi đánh giá..." : "Gửi đánh giá đã xác thực"}
            </button>
          </form>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
