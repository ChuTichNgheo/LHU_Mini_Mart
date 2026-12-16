import { describe, expect, it } from "vitest";
import { isLhuCampusEmail, passwordLoginSchema } from "./validation";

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
});
