import { z } from "zod";

/**
 * Các kiểu dữ liệu nguyên thủy (Primitives) có ràng buộc an toàn ở runtime.
 * Dùng chung cho cả Frontend (Customer/Management) và đồng bộ với Pydantic ở Backend.
 */

export const UuidSchema = z.string().uuid();
export type Uuid = z.infer<typeof UuidSchema>;

/** Thời điểm chuẩn ISO-8601 có offset/UTC (VD: 2026-12-08T12:00:00Z). */
export const IsoDateTimeSchema = z.string().datetime({ offset: true });
export type IsoDateTime = z.infer<typeof IsoDateTimeSchema>;

/** Ngày dịch vụ chuẩn YYYY-MM-DD (VD: 2026-12-08). */
export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải theo định dạng YYYY-MM-DD");
export type IsoDate = z.infer<typeof IsoDateSchema>;

/** Khung giờ trong ngày chuẩn HH:mm (24h). */
export const TimeHHmmSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Giờ phải theo định dạng HH:mm (00:00-23:59)");
export type TimeHHmm = z.infer<typeof TimeHHmmSchema>;

/**
 * Số tiền VNĐ nguyên không âm — chặn số âm, số thập phân lẻ và tràn số.
 * Giới hạn trần 100.000.000đ mỗi giao dịch để chống input bất thường.
 */
export const VndAmountSchema = z
  .number()
  .int("Số tiền VNĐ phải là số nguyên")
  .min(0, "Số tiền không được âm")
  .max(100_000_000, "Số tiền vượt ngưỡng giao dịch cho phép");
export type VndAmount = z.infer<typeof VndAmountSchema>;

/** Tỷ lệ phần trăm dạng thập phân (VD: 0.05 = 5% hoa hồng). */
export const CommissionRateSchema = z
  .number()
  .min(0, "Tỷ lệ hoa hồng không được âm")
  .max(0.5, "Tỷ lệ hoa hồng không được vượt quá 50%");
export type CommissionRate = z.infer<typeof CommissionRateSchema>;

/** Khóa chống xử lý trùng lặp (Idempotency) cho thanh toán & chi trả đối soát. */
export const IdempotencyKeySchema = z
  .string()
  .trim()
  .min(16, "Idempotency key phải có tối thiểu 16 ký tự")
  .max(128, "Idempotency key tối đa 128 ký tự")
  .regex(/^[A-Za-z0-9:_-]+$/, "Idempotency key chỉ chứa chữ, số và ký tự : _ -");
export type IdempotencyKey = z.infer<typeof IdempotencyKeySchema>;

/** Chuẩn hóa số điện thoại Việt Nam (10 chữ số, bắt đầu bằng 0). */
export const VietnamPhoneSchema = z
  .string()
  .trim()
  .regex(/^0[35789]\d{8}$/, "Số điện thoại Việt Nam không hợp lệ");
export type VietnamPhone = z.infer<typeof VietnamPhoneSchema>;

/** Đường dẫn URL an toàn (chỉ cho phép http/https, chặn javascript: XSS). */
export const SafeHttpUrlSchema = z
  .string()
  .trim()
  .url("URL không hợp lệ")
  .refine(
    (url) => url.startsWith("https://") || url.startsWith("http://"),
    "Chỉ chấp nhận giao thức http hoặc https"
  );
export type SafeHttpUrl = z.infer<typeof SafeHttpUrlSchema>;

/** Tham số phân trang chuẩn có giới hạn page_size chống DoS query lớn. */
export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

export const PaginationMetaSchema = z.object({
  page: z.number().int().min(1),
  page_size: z.number().int().min(1).max(100),
  total_items: z.number().int().min(0),
  total_pages: z.number().int().min(0),
});
export type PaginationMeta = z.infer<typeof PaginationMetaSchema>;

export const ApiErrorSchema = z.object({
  code: z.string().min(1).max(64),
  message: z.string().min(1).max(500),
  details: z.record(z.string(), z.unknown()).optional(),
  request_id: z.string().min(1).max(64).optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export function createApiResponseSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    success: z.literal(true),
    data: dataSchema,
    request_id: z.string().min(1).max(64).optional(),
  });
}

export function createPaginatedResponseSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    success: z.literal(true),
    data: z.array(itemSchema),
    meta: PaginationMetaSchema,
    request_id: z.string().min(1).max(64).optional(),
  });
}
