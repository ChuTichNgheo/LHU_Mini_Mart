import { z } from "zod";

export const passwordLoginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập email LHU hoặc email đã đăng ký")
    .email("Email chưa đúng định dạng"),
  password: z
    .string()
    .min(8, "Mật khẩu tối thiểu 8 ký tự")
    .max(128, "Mật khẩu tối đa 128 ký tự"),
});

export type PasswordLoginInput = z.infer<typeof passwordLoginSchema>;

export function isLhuCampusEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return normalized.endsWith("@lhu.edu.vn") || normalized.endsWith(".lhu.edu.vn");
}
