"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import { CheckCircle2, Lock, LogIn, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/features/auth/auth-context";
import { isLhuCampusEmail, passwordLoginSchema } from "@/features/auth/validation";

export function LoginPanel() {
  const { user, isLoading, loginWithPassword, logout } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = passwordLoginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Thông tin đăng nhập chưa hợp lệ");
      return;
    }

    setSubmitting(true);
    try {
      await loginWithPassword(parsed.data.email, parsed.data.password);
      setPassword("");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Không thể kết nối máy chủ. Vui lòng thử lại sau.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center rounded-2xl border border-[#CFD1D4] bg-white p-6">
        <p className="text-sm font-medium text-[#5F6266]">Đang kiểm tra phiên đăng nhập...</p>
      </div>
    );
  }

  if (user) {
    return (
      <div className="flex h-full flex-col justify-between rounded-2xl border border-[#CFD1D4] bg-white p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#D9410B]">
              Tài khoản đang hoạt động
            </p>
            <h2 className="mt-1 text-xl font-extrabold text-[#1C1E21]">{user.full_name}</h2>
            <p className="text-sm text-[#5F6266]">{user.email}</p>
          </div>
          {user.lhu_verified_status === "VERIFIED" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1C1E21] px-3 py-1 text-xs font-bold text-[#F8F9FA]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#FF5A1F]" aria-hidden="true" />
              Thành viên LHU
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1 text-xs font-bold text-[#B45309]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
              {user.lhu_verified_status === "PENDING" ? "Đang chờ duyệt LHU" : "Chưa xác minh LHU"}
            </span>
          )}
        </div>

        <div className="mt-6 flex flex-wrap gap-3 border-t border-[#EEF0F2] pt-5">
          <button
            type="button"
            onClick={logout}
            className="touch-target inline-flex items-center justify-center rounded-full border border-[#CFD1D4] bg-white px-5 py-2.5 text-sm font-bold text-[#1C1E21] transition hover:border-[#1C1E21]"
          >
            Đăng xuất
          </button>
        </div>
      </div>
    );
  }

  const looksLikeLhuEmail = isLhuCampusEmail(email);

  return (
    <form
      onSubmit={handleSubmit}
      className="flex h-full flex-col justify-center rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] sm:p-8"
      noValidate
    >
      <div className="mb-4 sm:mb-5">
        <h2 className="text-xl font-extrabold tracking-tight text-[#1C1E21]">
          Đăng nhập LHU Mini Mart
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#5F6266] sm:text-sm">
          Dùng email sinh viên/giảng viên{" "}
          <span className="font-bold text-[#1C1E21]">@lhu.edu.vn</span> để nhận ưu đãi nội bộ.
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
        >
          {errorMsg}
        </div>
      )}

      <div className="space-y-4">
        <div>
          <label htmlFor="auth-email" className="block text-xs font-bold uppercase tracking-wide text-[#5F6266]">
            Email LHU hoặc Email đã đăng ký
          </label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="sinhvien@lhu.edu.vn"
            className="mt-1.5 h-12 w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 text-base text-[#1C1E21] placeholder:text-[#9CA3AF] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
          />
          {looksLikeLhuEmail && (
            <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-[#D9410B]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Nhận diện email tên miền LHU hợp lệ
            </p>
          )}
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-xs font-bold uppercase tracking-wide text-[#5F6266]">
            Mật khẩu
          </label>
          <div className="relative mt-1.5">
            <input
              id="auth-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tối thiểu 8 ký tự"
              className="h-12 w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 pr-10 text-base text-[#1C1E21] placeholder:text-[#9CA3AF] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
            />
            <Lock
              className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A5A9AE]"
              aria-hidden="true"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="touch-target mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FF5A1F] px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#E04810] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <LogIn className="h-4 w-4" aria-hidden="true" />
          {submitting ? "Đang đăng nhập..." : "Đăng nhập ngay"}
        </button>
      </div>
    </form>
  );
}
