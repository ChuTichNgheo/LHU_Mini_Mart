import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowRight,
  Bike,
  Lock,
  ShieldCheck,
  Store,
} from "lucide-react";
import { z } from "zod";
import { IS_SANDBOX_ALLOWED, useAuth, type ManagementRole } from "../lib/auth-context";

const LoginFormSchema = z.object({
  email: z.string().trim().email("Vui lòng nhập email hợp lệ"),
  password: z.string().min(8, "Mật khẩu cần tối thiểu 8 ký tự"),
});

type MobileAuthTab = "API_LOGIN" | "QUICK_VIEW";

export function LoginScreen() {
  const { loginWithPassword, enterSandboxRole, authNotice, clearAuthNotice } = useAuth();
  const [mobileTab, setMobileTab] = useState<MobileAuthTab>("API_LOGIN");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    clearAuthNotice();
    const parsed = LoginFormSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Thông tin đăng nhập chưa hợp lệ");
      return;
    }

    setSubmitting(true);
    try {
      await loginWithPassword(parsed.data.email, parsed.data.password);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : IS_SANDBOX_ALLOWED
            ? "Không thể kết nối máy chủ API. Bạn có thể chuyển sang tab Xem nhanh giao diện."
            : "Không thể kết nối máy chủ API. Vui lòng kiểm tra thông tin hoặc thử lại sau."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const quickRoles: ReadonlyArray<{
    role: ManagementRole;
    title: string;
    subtitle: string;
    icon: typeof Store;
  }> = [
    {
      role: "ADMIN",
      title: "Admin Điều phối LHU",
      subtitle: "Bảng đơn trực tiếp · Quán đối tác · Đối soát 95/5",
      icon: ShieldCheck,
    },
    {
      role: "VENDOR",
      title: "Quán Đối tác (Cơm Cô A)",
      subtitle: "Nhận đơn 1 chạm · Tem nhiệt 4 ô · Thực đơn",
      icon: Store,
    },
    {
      role: "SHIPPER",
      title: "Shipper Cụm CS 3 · KTX",
      subtitle: "Thu gom tại quán · Phát hàng Trạm A–F",
      icon: Bike,
    },
  ];

  const displayedError = error ?? authNotice;

  return (
    <main className="flex min-h-dvh flex-col justify-center bg-[#F5F7FA] px-4 py-6 text-[#111827] sm:px-6 sm:py-10">
      <div
        className={`mx-auto w-full space-y-4 ${IS_SANDBOX_ALLOWED ? "max-w-4xl" : "max-w-md"}`}
      >
        {/* Mobile Brand Header (or Always-Visible Brand Header in Production/Live) */}
        <div className={`text-center ${IS_SANDBOX_ALLOWED ? "lg:hidden" : ""}`}>
          <img
            src="/icon.svg"
            alt="LHU Mini Mart"
            width={48}
            height={48}
            className="mx-auto h-12 w-12 rounded-xl shadow-xs"
          />
          <h1 className="mt-2.5 text-xl font-bold tracking-tight text-[#111827]">
            LHU Quản lý
          </h1>
          <p className="mt-0.5 text-xs font-medium text-[#64748B]">
            Hệ thống vận hành &amp; điều phối 9 cơ sở LHU
          </p>
        </div>

        {/* Mobile Tab Switcher — CHỈ hiển thị ở chế độ phát triển cục bộ có VITE_APP_MODE=SANDBOX */}
        {IS_SANDBOX_ALLOWED && (
          <div
            role="tablist"
            aria-label="Chọn chế độ đăng nhập"
            className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E2E8F0] bg-white p-1 lg:hidden"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === "API_LOGIN"}
              onClick={() => setMobileTab("API_LOGIN")}
              className={`h-10 rounded-lg text-xs font-semibold transition ${
                mobileTab === "API_LOGIN"
                  ? "bg-[#0A4396] text-white"
                  : "text-[#64748B] hover:text-[#111827]"
              }`}
            >
              Đăng nhập tài khoản
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === "QUICK_VIEW"}
              onClick={() => setMobileTab("QUICK_VIEW")}
              className={`h-10 rounded-lg text-xs font-semibold transition ${
                mobileTab === "QUICK_VIEW"
                  ? "bg-[#0A4396] text-white"
                  : "text-[#64748B] hover:text-[#111827]"
              }`}
            >
              Xem nhanh giao diện
            </button>
          </div>
        )}

        <div
          className={`grid grid-cols-1 gap-5 ${IS_SANDBOX_ALLOWED ? "lg:grid-cols-12" : ""}`}
        >
          {/* Left Panel: Quick Role Access — CHỈ hiển thị khi IS_SANDBOX_ALLOWED */}
          {IS_SANDBOX_ALLOWED && (
            <aside
              className={`${
                mobileTab === "QUICK_VIEW" ? "flex" : "hidden"
              } flex-col justify-between rounded-2xl bg-[#0A4396] p-6 text-white shadow-sm sm:p-7 lg:col-span-6 lg:flex`}
            >
              <div>
                <div className="hidden items-center gap-3 lg:flex">
                  <img
                    src="/icon.svg"
                    alt="LHU Mini Mart"
                    width={44}
                    height={44}
                    className="h-11 w-11 shrink-0 rounded-xl shadow-xs ring-1 ring-white/25"
                  />
                  <div>
                    <div className="text-lg font-bold tracking-tight text-white">LHU Quản lý</div>
                    <div className="text-xs text-white/75">Hệ thống vận hành nội bộ</div>
                  </div>
                </div>

                <h2 className="hidden text-xl font-bold tracking-tight lg:mt-6 lg:block">
                  Điều phối Đơn hàng · Quán Đối tác · Shipper
                </h2>
                <p className="text-xs leading-relaxed text-white/80 lg:mt-1.5">
                  Chọn nhanh một vai trò bên dưới để kiểm tra luồng thao tác khi chưa kết nối máy
                  chủ.
                </p>
              </div>

              <div className="mt-5 space-y-2.5 lg:mt-6">
                {quickRoles.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.role}
                      type="button"
                      onClick={() => enterSandboxRole(item.role)}
                      className="touch-vendor group flex w-full items-center gap-3 rounded-xl border border-white/15 bg-white/10 px-3.5 py-3 text-left transition hover:border-white/40 hover:bg-white/15 active:scale-[0.99]"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-[#0A4396]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-white">{item.title}</div>
                        <div className="truncate text-[11px] text-white/75">{item.subtitle}</div>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-white/70 transition group-hover:translate-x-0.5 group-hover:text-white"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Right Panel: Real Email + Password Login Form */}
          <div
            className={`${
              !IS_SANDBOX_ALLOWED || mobileTab === "API_LOGIN" ? "flex" : "hidden"
            } flex-col justify-center rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8 ${
              IS_SANDBOX_ALLOWED ? "lg:col-span-6 lg:flex" : ""
            }`}
          >
            <div className="mb-5">
              <h2 className="text-lg font-bold tracking-tight text-[#111827] sm:text-xl">
                Đăng nhập Hệ thống
              </h2>
              <p className="mt-1 text-xs text-[#64748B] sm:text-sm">
                Dành cho tài khoản Admin, Shipper hoặc Chủ quán đối tác LHU.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="mgmt-email"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Email tài khoản vận hành
                </label>
                <input
                  id="mgmt-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@lhu-minimart.id.vn"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#111827] placeholder:text-[#94A3B8] transition focus:border-[#0A4396] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="mgmt-password"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Mật khẩu
                </label>
                <input
                  id="mgmt-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu (tối thiểu 8 ký tự)"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 text-sm text-[#111827] placeholder:text-[#94A3B8] transition focus:border-[#0A4396] focus:bg-white focus:outline-none"
                />
              </div>

              {displayedError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#DC2626]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{displayedError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="touch-ops mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0A4396] px-4 text-sm font-semibold text-white transition hover:bg-[#08357A] disabled:opacity-60"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                {submitting ? "Đang xác thực..." : "Đăng nhập Hệ thống"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}
