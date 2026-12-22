import { z } from "zod";
import { IsoDateTimeSchema, UuidSchema, VietnamPhoneSchema } from "./common.js";

/** 4 vai trò phân quyền RBAC bắt buộc kiểm tra ở cả Frontend và Backend. */
export const USER_ROLES = ["CUSTOMER", "VENDOR", "SHIPPER", "ADMIN"] as const;
export const UserRoleSchema = z.enum(USER_ROLES);
export type UserRole = z.infer<typeof UserRoleSchema>;

/** Trạng thái xác minh thành viên cộng đồng Đại học Lạc Hồng (SV/GV/NV). */
export const LHU_VERIFIED_STATUSES = [
  "UNVERIFIED",
  "PENDING",
  "VERIFIED",
  "REJECTED",
] as const;
export const LhuVerifiedStatusSchema = z.enum(LHU_VERIFIED_STATUSES);
export type LhuVerifiedStatus = z.infer<typeof LhuVerifiedStatusSchema>;

/**
 * Chính sách mật khẩu mạnh (Tiêu chí 8 — Bảo mật đăng nhập):
 * Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.
 */
export const StrongPasswordSchema = z
  .string()
  .min(8, "Mật khẩu phải có ít nhất 8 ký tự")
  .max(128, "Mật khẩu không vượt quá 128 ký tự")
  .refine((v) => /[A-Z]/.test(v), "Mật khẩu phải có ít nhất 1 chữ in hoa")
  .refine((v) => /[a-z]/.test(v), "Mật khẩu phải có ít nhất 1 chữ thường")
  .refine((v) => /\d/.test(v), "Mật khẩu phải có ít nhất 1 chữ số")
  .refine(
    (v) => /[^A-Za-z0-9]/.test(v),
    "Mật khẩu phải có ít nhất 1 ký tự đặc biệt"
  );

/** Hồ sơ cá nhân đầy đủ — chỉ trả về cho chính chủ hoặc Admin có phân quyền. */
export const UserProfileSchema = z.object({
  id: UuidSchema,
  email: z.string().trim().email().max(254),
  full_name: z.string().trim().min(2).max(120),
  member_code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{5,20}$/, "Mã MSSV/MGV chỉ gồm 5-20 ký tự chữ/số")
    .nullable(),
  phone: VietnamPhoneSchema.nullable(),
  role: UserRoleSchema,
  lhu_verified_status: LhuVerifiedStatusSchema,
  default_campus_id: UuidSchema.nullable(),
  default_location_id: UuidSchema.nullable(),
  created_at: IsoDateTimeSchema,
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

/**
 * Phiên bản công khai tối giản (Privacy-by-Design — Luật 91/2025/QH15):
 * Tuyệt đối không chứa MSSV, SĐT hay họ tên đầy đủ.
 */
export const PublicUserSummarySchema = z
  .object({
    id: UuidSchema,
    display_name: z.string().trim().min(1).max(60),
    role: UserRoleSchema,
  })
  .strict();
export type PublicUserSummary = z.infer<typeof PublicUserSummarySchema>;

export const RegisterRequestSchema = z.object({
  email: z.string().trim().email("Địa chỉ email không hợp lệ").max(254),
  password: StrongPasswordSchema,
  full_name: z.string().trim().min(2, "Họ tên phải có ít nhất 2 ký tự").max(120),
  phone: VietnamPhoneSchema.optional(),
  member_code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{5,20}$/, "Mã MSSV/MGV chỉ gồm 5-20 ký tự chữ/số")
    .optional(),
  default_campus_id: UuidSchema.optional(),
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const PasswordLoginRequestSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
  captcha_token: z.string().trim().min(1).max(2048).optional(),
});
export type PasswordLoginRequest = z.infer<typeof PasswordLoginRequestSchema>;

export const AuthPublicConfigSchema = z.object({
  google_oauth_enabled: z.boolean(),
  google_client_id: z.string().nullable(),
  captcha_provider: z.string(),
  captcha_required_after_failures: z.number().int().positive(),
  max_failed_login_attempts: z.number().int().positive(),
  account_lockout_minutes: z.number().int().positive(),
});
export type AuthPublicConfig = z.infer<typeof AuthPublicConfigSchema>;

export const CaptchaChallengeSchema = z.object({
  provider: z.string(),
  question: z.string(),
  challenge_token: z.string(),
  expires_in_seconds: z.number().int().positive(),
});
export type CaptchaChallenge = z.infer<typeof CaptchaChallengeSchema>;

export const GoogleOAuthLoginRequestSchema = z.object({
  id_token: z.string().trim().min(20).max(4096),
});
export type GoogleOAuthLoginRequest = z.infer<typeof GoogleOAuthLoginRequestSchema>;

export const AuthTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.literal("Bearer"),
  expires_in_seconds: z.number().int().positive(),
  user: UserProfileSchema,
});
export type AuthTokenResponse = z.infer<typeof AuthTokenResponseSchema>;
