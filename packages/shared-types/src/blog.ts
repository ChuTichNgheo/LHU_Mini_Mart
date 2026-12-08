import { z } from "zod";
import {
  IsoDateTimeSchema,
  SafeHttpUrlSchema,
  UuidSchema,
  VietnamPhoneSchema,
} from "./common.js";

/** 4 chuyên mục chuẩn SEO (4 x 5 bài = 20 bài viết thực tế gắn ĐH Lạc Hồng). */
export const BLOG_CATEGORY_SLUGS = [
  "an-gi-quanh-lhu",
  "goc-hoc-tap-mua-thi",
  "do-an-vat-nuoc-uong",
  "cam-nang-lhu-mini-mart",
] as const;
export const BlogCategorySlugSchema = z.enum(BLOG_CATEGORY_SLUGS);
export type BlogCategorySlug = z.infer<typeof BlogCategorySlugSchema>;

export const BLOG_POST_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export const BlogPostStatusSchema = z.enum(BLOG_POST_STATUSES);
export type BlogPostStatus = z.infer<typeof BlogPostStatusSchema>;

export const BlogSlugSchema = z
  .string()
  .trim()
  .min(3)
  .max(140)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug bài viết chỉ gồm chữ thường không dấu, số và dấu gạch ngang");

export const BlogPostSummarySchema = z.object({
  id: UuidSchema,
  slug: BlogSlugSchema,
  title: z.string().trim().min(10).max(160),
  excerpt: z.string().trim().min(20).max(320),
  category_slug: BlogCategorySlugSchema,
  cover_image_url: SafeHttpUrlSchema,
  cover_image_credit: z.string().trim().min(2).max(160),
  status: BlogPostStatusSchema,
  reading_time_minutes: z.number().int().min(1).max(60),
  published_at: IsoDateTimeSchema.nullable(),
});
export type BlogPostSummary = z.infer<typeof BlogPostSummarySchema>;

export const BlogPostDetailSchema = BlogPostSummarySchema.extend({
  content_markdown: z.string().trim().min(100),
  meta_title: z.string().trim().min(10).max(70),
  meta_description: z.string().trim().min(40).max(165),
  tags: z.array(z.string().trim().min(2).max(40)).max(10),
  related_posts: z.array(BlogPostSummarySchema).max(6).default([]),
  updated_at: IsoDateTimeSchema,
});
export type BlogPostDetail = z.infer<typeof BlogPostDetailSchema>;

/** Form liên hệ trực tiếp có bắt buộc captcha_token chống spam. */
export const ContactMessageRequestSchema = z.object({
  sender_name: z.string().trim().min(2).max(100),
  sender_email: z.string().trim().email().max(254),
  sender_phone: VietnamPhoneSchema.optional(),
  subject: z.string().trim().min(5).max(140),
  message: z.string().trim().min(10).max(2000),
  captcha_token: z.string().trim().min(10).max(2048),
});
export type ContactMessageRequest = z.infer<typeof ContactMessageRequestSchema>;
