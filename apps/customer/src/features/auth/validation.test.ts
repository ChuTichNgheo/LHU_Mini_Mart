import { describe, expect, it } from "vitest";
import {
  evaluatePasswordStrength,
  isLhuCampusEmail,
  passwordLoginSchema,
  registerAccountSchema,
} from "./validation";

describe("auth validation", () => {
  it("accepts valid LHU student email and strong password", () => {
    const parsed = passwordLoginSchema.safeParse({
      email: "12345678@lhu.edu.vn",
      password: "Password123!",
    });
    expect(parsed.success).toBe(true);
    expect(isLhuCampusEmail("12345678@lhu.edu.vn")).toBe(true);
  });

  it("rejects short password or malformed email", () => {
    const parsed = passwordLoginSchema.safeParse({
      email: "not-an-email",
      password: "123",
    });
    expect(parsed.success).toBe(false);
    expect(isLhuCampusEmail("user@gmail.com")).toBe(false);
  });

  it("validates Gmail registration with strong password and optional VN phone", () => {
    const valid = registerAccountSchema.safeParse({
      full_name: "Nguyễn Minh Khoa",
      email: "khoa.sv@gmail.com",
      phone: "0901234567",
      default_campus_id: "44444444-4444-4444-8444-444444444403",
      password: "LhuUser@2026",
      confirmPassword: "LhuUser@2026",
    });
    expect(valid.success).toBe(true);

    const validNoPhone = registerAccountSchema.safeParse({
      full_name: "Trần Thu Thảo",
      email: "thao@lhu.edu.vn",
      phone: "",
      default_campus_id: "",
      password: "LhuUser@2026",
      confirmPassword: "LhuUser@2026",
    });
    expect(validNoPhone.success).toBe(true);
  });

  it("rejects weak password, bad phone, or mismatched confirmPassword during registration", () => {
    const weak = registerAccountSchema.safeParse({
      full_name: "Nguyễn Minh Khoa",
      email: "khoa.sv@gmail.com",
      password: "password123",
      confirmPassword: "password123",
    });
    expect(weak.success).toBe(false);

    const mismatch = registerAccountSchema.safeParse({
      full_name: "Nguyễn Minh Khoa",
      email: "khoa.sv@gmail.com",
      password: "LhuUser@2026",
      confirmPassword: "LhuUser@2025",
    });
    expect(mismatch.success).toBe(false);

    const badPhone = registerAccountSchema.safeParse({
      full_name: "Nguyễn Minh Khoa",
      email: "khoa.sv@gmail.com",
      phone: "12345",
      password: "LhuUser@2026",
      confirmPassword: "LhuUser@2026",
    });
    expect(badPhone.success).toBe(false);
  });

  it("evaluates password strength across all 5 security criteria", () => {
    const empty = evaluatePasswordStrength("");
    expect(empty.score).toBe(0);
    expect(empty.checks.every((c) => !c.passed)).toBe(true);

    const weak = evaluatePasswordStrength("abc");
    expect(weak.score).toBe(1);
    expect(weak.label).toBe("Yếu");

    const medium = evaluatePasswordStrength("Abcdefgh");
    expect(medium.score).toBe(3);
    expect(medium.label).toBe("Trung bình");

    const strong = evaluatePasswordStrength("LhuStrong@2026");
    expect(strong.score).toBe(5);
    expect(strong.label).toBe("Mạnh");
    expect(strong.checks.every((c) => c.passed)).toBe(true);
  });
});
