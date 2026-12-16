import { z } from "zod";
import { IsoDateTimeSchema, UuidSchema } from "./common.js";

export const REVIEW_STATUSES = ["PUBLISHED", "HIDDEN"] as const;
export const ReviewStatusSchema = z.enum(REVIEW_STATUSES);
export type ReviewStatus = z.infer<typeof ReviewStatusSchema>;

export const ProductReviewSchema = z.object({
  id: UuidSchema,
  product_id: UuidSchema,
  order_id: UuidSchema,
  user_id: UuidSchema,
  author_display_name: z.string().min(1).max(80),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(600).nullable(),
  photo_urls: z.array(z.string()),
  is_verified_purchase: z.boolean(),
  status: ReviewStatusSchema,
  created_at: IsoDateTimeSchema,
});
export type ProductReview = z.infer<typeof ProductReviewSchema>;

export interface ProductReviewSummary {
  product_id: string;
  rating_avg: number;
  review_count: number;
  breakdown: Record<string, number>;
  reviews: ProductReview[];
}

export interface CreateReviewRequest {
  product_id: string;
  order_id: string;
  rating: number;
  comment?: string;
  photo_urls?: string[];
}
