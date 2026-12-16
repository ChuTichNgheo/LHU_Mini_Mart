import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, Bike, Lock, Map, ShieldCheck, Store } from "lucide-react";
import { z } from "zod";
import { useAuth, type ManagementRole } from "../lib/auth-context";

const LoginFormSchema = z.object({
  email: z.string().trim().email("Vui lòng nhập email hợp lệ"),
  password: z.string().min(8, "Mật khẩu cần tối thiểu 8 ký tự"),
});

type MobileAuthTab = "SANDBOX" | "API_LOGIN";

export function LoginScreen() {
  const { loginWithPassword, enterSandboxRole } = useAuth();
  const [mobileTab, setMobileTab] = useState<MobileAuthTab>("SANDBOX");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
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
          : "Không thể kết nối máy chủ API. Bạn có thể chuyển sang tab Dùng thử Sandbox."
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
      role: "VENDOR",
      title: "Quán Đối tác (Cô A)",
      subtitle: "2 nút lớn · Tem giấy 4 ô · AI Chụp Menu",
      icon: Store,
    },
    {
      role: "SHIPPER",
      title: "Shipper Vùng A",
      subtitle: "Thu gom · Trạm 6 ngăn A–F · Quá giờ",
      icon: Bike,
    },
    {
      role: "ADMIN",
      title: "Admin Điều phối LHU",
      subtitle: "Bản đồ 9 cơ sở · Phân bổ · Đối soát 95/5",
      icon: Map,
    },
  ];

  return (
    <main className="flex min-h-dvh flex-col justify-center bg-[#F8F9FA] px-3.5 py-5 text-[#1C1E21] sm:px-6 sm:py-8">
      <div className="mx-auto w-full max-w-4xl space-y-4">
        {/* Header nhận diện gọn trên Mobile */}
        <div className="text-center lg:hidden">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF1EB] px-3 py-1 text-[11px] font-extrabold text-[#C2410C]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#FF5A1F]" aria-hidden="true" />
            LHU Mini Mart · Cổng Vận hành
          </span>
          <h1 className="mt-2 text-xl font-extrabold tracking-tight text-[#1C1E21]">
            Quản lý &amp; Điều phối 9 Cơ sở LHU
          </h1>
        </div>

        {/* Bộ chuyển 2 Tab trên Mobile giúp gọn trọn trong 1 màn hình */}
        <div
          role="tablist"
          aria-label="Chọn chế độ đăng nhập"
          className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#E5E7EB] bg-white p-1.5 shadow-2xs lg:hidden"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "SANDBOX"}
            onClick={() => setMobileTab("SANDBOX")}
            className={`h-11 rounded-xl text-xs font-extrabold transition ${
              mobileTab === "SANDBOX"
                ? "bg-[#1C1E21] text-white shadow-xs"
                : "text-[#5F6266] hover:text-[#1C1E21]"
            }`}
          >
            Dùng thử Sandbox
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "API_LOGIN"}
            onClick={() => setMobileTab("API_LOGIN")}
            className={`h-11 rounded-xl text-xs font-extrabold transition ${
              mobileTab === "API_LOGIN"
                ? "bg-[#FF5A1F] text-white shadow-xs"
                : "text-[#5F6266] hover:text-[#1C1E21]"
            }`}
          >
            Đăng nhập API
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Cột trái: Trải nghiệm nhanh 3 phân hệ Sandbox */}
          <aside
            className={`${
              mobileTab === "SANDBOX" ? "flex" : "hidden"
            } flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#1C1E21] p-5 text-[#F8F9FA] sm:p-6 lg:col-span-6 lg:flex`}
          >
            <div>
              <span className="hidden items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-[#FF8A5B] lg:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                LHU Mini Mart · Cổng Vận hành RBAC
              </span>
              <h2 className="hidden text-2xl font-extrabold tracking-tight lg:mt-3 lg:block">
                Hệ thống Quản lý &amp; Điều phối 9 Cơ sở LHU
              </h2>
              <p className="text-xs leading-relaxed text-[#CFD1D4] lg:mt-1.5">
                Chọn nhanh 1 trong 3 vai trò dưới đây để trải nghiệm giao diện chuyên biệt (dữ liệu
                thử nghiệm Sandbox).
              </p>
            </div>

            <div className="mt-4 space-y-2.5 lg:mt-6">
              {quickRoles.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => enterSandboxRole(item.role)}
                    className="touch-vendor group flex w-full items-center gap-3 rounded-xl border border-[#36393E] bg-[#26292E] px-3.5 py-3 text-left transition hover:border-[#FF5A1F] active:scale-[0.99]"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#FF5A1F] transition group-hover:bg-[#FF5A1F] group-hover:text-white">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-white">{item.title}</div>
                      <div className="truncate text-[11px] text-[#CFD1D4]">{item.subtitle}</div>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-[#A5A9AE] transition group-hover:translate-x-0.5 group-hover:text-[#FF5A1F]"
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Cột phải: Form đăng nhập API Backend */}
          <div
            className={`${
              mobileTab === "API_LOGIN" ? "flex" : "hidden"
            } flex-col justify-center rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] sm:p-8 lg:col-span-6 lg:flex`}
          >
            <div className="mb-4 sm:mb-5">
              <h2 className="text-lg font-extrabold tracking-tight text-[#1C1E21] sm:text-xl">
                Đăng nhập API Backend
              </h2>
              <p className="mt-1 text-xs text-[#5F6266] sm:text-sm">
                Dành cho tài khoản Admin, Shipper hoặc Chủ quán đã cấp quyền.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="mgmt-email"
                  className="block text-xs font-bold uppercase tracking-wide text-[#5F6266]"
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
                  className="mt-1.5 h-12 w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 text-base text-[#1C1E21] placeholder:text-[#9CA3AF] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="mgmt-password"
                  className="block text-xs font-bold uppercase tracking-wide text-[#5F6266]"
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
                  className="mt-1.5 h-12 w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 text-base text-[#1C1E21] placeholder:text-[#9CA3AF] focus:border-[#FF5A1F] focus:bg-white focus:outline-none"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="touch-ops mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FF5A1F] px-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#E04810] disabled:opacity-60"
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
