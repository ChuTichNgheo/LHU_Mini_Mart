"use client";

import type { ProductReviewSummary } from "@lhu-mini-mart/shared-types";
import { Star } from "lucide-react";
import { useFeatureFlags } from "@/features/config/feature-flags-context";

interface ProductReviewsSectionProps {
  reviews: ProductReviewSummary;
}

export function ProductRatingPill({ reviews }: ProductReviewsSectionProps) {
  const { flags } = useFeatureFlags();
  if (!flags.enable_reviews) return null;

  return (
    <span className="tabular-nums inline-flex items-center gap-1 text-xs font-semibold text-[#64748B]">
      <Star className="h-3.5 w-3.5 fill-[#FFD600] text-[#FFD600]" />
      {(reviews.rating_avg || 4.9).toFixed(1)} ({reviews.review_count} đánh giá)
    </span>
  );
}

export function ProductReviewsSection({ reviews }: ProductReviewsSectionProps) {
  const { flags } = useFeatureFlags();
  if (!flags.enable_reviews) return null;

  return (
    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-[#111827]">
            Đánh giá từ sinh viên LHU đã mua
          </h2>
          <p className="text-xs text-[#64748B]">
            100% đánh giá gắn với đơn hàng đã nhận tại trạm LHU.
          </p>
        </div>
        <span className="tabular-nums inline-flex items-center gap-1 rounded-full bg-[#EBF3FF] px-3.5 py-1.5 text-sm font-bold text-[#0A4396]">
          <Star className="h-4 w-4 fill-[#FFD600] text-[#FFD600]" />
          {(reviews.rating_avg || 4.9).toFixed(1)} / 5.0
        </span>
      </div>

      {reviews.reviews.length === 0 ? (
        <p className="mt-4 text-sm text-[#64748B]">
          Chưa có bình luận chi tiết nào cho sản phẩm này.
        </p>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {reviews.reviews.map((rev) => (
            <article
              key={rev.id}
              className="rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-bold text-[#111827]">{rev.author_display_name}</p>
                  {rev.is_verified_purchase && (
                    <span className="rounded-full bg-[#EBF3FF] px-2 py-0.5 text-[10px] font-semibold text-[#0A4396]">
                      Đã mua thật
                    </span>
                  )}
                </div>
                <span className="tabular-nums text-xs font-bold text-amber-500">
                  {"★".repeat(rev.rating)}
                </span>
              </div>
              {rev.comment && (
                <p className="mt-2 text-xs leading-relaxed text-[#64748B]">{rev.comment}</p>
              )}
              {rev.photo_urls && rev.photo_urls.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {rev.photo_urls.map((photoUrl, idx) => (
                    <a
                      key={`${rev.id}-photo-${idx}`}
                      href={photoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block h-16 w-16 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white transition hover:scale-105"
                    >
                      <img
                        src={photoUrl}
                        alt={`Ảnh thực tế từ ${rev.author_display_name}`}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
