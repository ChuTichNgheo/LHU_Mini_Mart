import type { Metadata } from "next";
import { LoginPanel } from "@/features/auth/login-panel";

export const metadata: Metadata = {
  title: "Tài khoản LHU Mini Mart",
  robots: { index: false, follow: false },
};

export default function AuthPage() {
  return (
    <div className="py-2 sm:py-6">
      <LoginPanel />
    </div>
  );
}
