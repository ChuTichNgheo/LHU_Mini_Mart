import { z } from "zod";

export const passwordLoginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập email Gmail hoặc @lhu.edu.vn đã đăng ký")
    .email("Email chưa đúng định dạng"),
  password: z
    .string()
    .min(1, "Vui lòng nhập mật khẩu")
    .max(128, "Mật khẩu tối đa 128 ký tự"),
});

export type PasswordLoginInput = z.infer<typeof passwordLoginSchema>;

export const registerAccountSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(2, "Họ và tên phải có ít nhất 2 ký tự")
      .max(120, "Họ và tên tối đa 120 ký tự"),
    email: z
      .string()
      .trim()
      .min(1, "Vui lòng nhập email Gmail hoặc @lhu.edu.vn")
      .email("Email chưa đúng định dạng")
      .max(254, "Email quá dài"),
    phone: z
      .string()
      .trim()
      .optional()
      .refine(
        (val) => !val || /^0[35789]\d{8}$/.test(val),
        "Số điện thoại Việt Nam gồm 10 chữ số (VD: 0901234567)"
      ),
    default_campus_id: z
      .string()
      .trim()
      .optional()
      .refine(
        (val) =>
          !val ||
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val),
        "Cơ sở nhận hàng chưa hợp lệ"
      ),
    password: z
      .string()
      .min(8, "Mật khẩu tối thiểu 8 ký tự")
      .max(128, "Mật khẩu tối đa 128 ký tự")
      .refine((v) => /[A-Z]/.test(v), "Mật khẩu cần ít nhất 1 chữ in hoa (A–Z)")
      .refine((v) => /[a-z]/.test(v), "Mật khẩu cần ít nhất 1 chữ thường (a–z)")
      .refine((v) => /\d/.test(v), "Mật khẩu cần ít nhất 1 chữ số (0–9)")
      .refine((v) => /[^A-Za-z0-9]/.test(v), "Mật khẩu cần ít nhất 1 ký tự đặc biệt (!@#$...)"),
    confirmPassword: z.string().min(1, "Vui lòng nhập lại mật khẩu"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Mật khẩu nhập lại chưa khớp",
    path: ["confirmPassword"],
  });

export type RegisterAccountInput = z.infer<typeof registerAccountSchema>;

export interface PasswordStrengthCheck {
  key: "minLength" | "uppercase" | "lowercase" | "digit" | "special";
  label: string;
  passed: boolean;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4 | 5;
  label: string;
  colorClass: string;
  checks: PasswordStrengthCheck[];
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks: PasswordStrengthCheck[] = [
    { key: "minLength", label: "Ít nhất 8 ký tự", passed: password.length >= 8 },
    { key: "uppercase", label: "Chữ in hoa (A–Z)", passed: /[A-Z]/.test(password) },
    { key: "lowercase", label: "Chữ thường (a–z)", passed: /[a-z]/.test(password) },
    { key: "digit", label: "Chữ số (0–9)", passed: /\d/.test(password) },
    { key: "special", label: "Ký tự đặc biệt (!@#$...)", passed: /[^A-Za-z0-9]/.test(password) },
  ];

  const score = checks.filter((c) => c.passed).length as 0 | 1 | 2 | 3 | 4 | 5;

  if (score === 0) {
    return { score, label: "Chưa đạt", colorClass: "bg-[#E5E7EB]", checks };
  }
  if (score <= 2) {
    return { score, label: "Yếu", colorClass: "bg-rose-500", checks };
  }
  if (score === 3) {
    return { score, label: "Trung bình", colorClass: "bg-amber-500", checks };
  }
  if (score === 4) {
    return { score, label: "Khá mạnh", colorClass: "bg-[#0A4396]", checks };
  }
  return { score, label: "Mạnh", colorClass: "bg-emerald-600", checks };
}

export function isLhuCampusEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return normalized.endsWith("@lhu.edu.vn") || normalized.endsWith(".lhu.edu.vn");
}
