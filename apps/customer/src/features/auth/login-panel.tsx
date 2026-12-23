"use client";

import { ApiClientError } from "@lhu-mini-mart/api-client";
import type { AuthPublicConfig, CaptchaChallenge } from "@lhu-mini-mart/shared-types";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Circle,
  ClipboardList,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Store,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useApiClient } from "@/components/api-provider";
import { useAuth } from "@/features/auth/auth-context";
import {
  evaluatePasswordStrength,
  isLhuCampusEmail,
  passwordLoginSchema,
  registerAccountSchema,
} from "@/features/auth/validation";
import {
  formatCampusShortLabel,
  useCampusPicker,
} from "@/features/campus-map/campus-picker-context";
import { useFeatureFlags } from "@/features/config/feature-flags-context";

type AuthTab = "login" | "register";

export function LoginPanel() {
  const api = useApiClient();
  const { user, isLoading, loginWithPassword, registerAccount, logout } = useAuth();
  const { campuses, selectedCampus, selectCampus, openPicker } = useCampusPicker();
  const { flags } = useFeatureFlags();

  const [activeTab, setActiveTab] = useState<AuthTab>("login");
  const [authConfig, setAuthConfig] = useState<AuthPublicConfig | null>(null);

  // Login tab state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isAccountLocked, setIsAccountLocked] = useState(false);
  const [loginSubmitting, setLoginSubmitting] = useState(false);

  // Dynamic self-hosted Captcha state
  const [captchaChallenge, setCaptchaChallenge] = useState<CaptchaChallenge | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [loadingCaptcha, setLoadingCaptcha] = useState(false);

  // Register tab state
  const [regFullName, setRegFullName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regCampusId, setRegCampusId] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirm, setShowRegConfirm] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [regSubmitting, setRegSubmitting] = useState(false);

  // Safely read ?tab=register without un-suspensed useSearchParams (static prerender safe)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "register") {
      setActiveTab("register");
    }
  }, []);

  // Default registration campus to currently selected campus
  useEffect(() => {
    if (!regCampusId && selectedCampus?.id) {
      setRegCampusId(selectedCampus.id);
    }
  }, [regCampusId, selectedCampus?.id]);

  // Fetch public auth configuration (Google OAuth flag, lockout settings)
  useEffect(() => {
    let active = true;
    void api
      .getAuthConfig()
      .then((cfg) => {
        if (active) setAuthConfig(cfg);
      })
      .catch(() => {
        if (active) setAuthConfig(null);
      });
    return () => {
      active = false;
    };
  }, [api]);

  const sortedCampuses = useMemo(() => {
    return [...campuses].sort((a, b) => {
      if (a.status === "ACTIVE" && b.status !== "ACTIVE") return -1;
      if (a.status !== "ACTIVE" && b.status === "ACTIVE") return 1;
      return a.short_code.localeCompare(b.short_code);
    });
  }, [campuses]);

  const passwordStrength = useMemo(
    () => evaluatePasswordStrength(regPassword),
    [regPassword]
  );

  const loadCaptchaChallenge = useCallback(async () => {
    setLoadingCaptcha(true);
    try {
      const challenge = await api.getCaptchaChallenge();
      setCaptchaChallenge(challenge);
      setCaptchaAnswer("");
    } catch {
      // Keep error alert visible if captcha endpoint fails
    } finally {
      setLoadingCaptcha(false);
    }
  }, [api]);

  async function handleLoginSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoginError(null);
    setIsAccountLocked(false);

    const parsed = passwordLoginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setLoginError(parsed.error.issues[0]?.message ?? "Thông tin đăng nhập chưa hợp lệ");
      return;
    }

    let captchaToken: string | undefined;
    if (captchaChallenge) {
      const cleanedAnswer = captchaAnswer.trim();
      if (!cleanedAnswer) {
        setLoginError("Vui lòng nhập kết quả phép tính xác minh bảo mật.");
        return;
      }
      captchaToken = `${captchaChallenge.challenge_token}:${cleanedAnswer}`;
    }

    setLoginSubmitting(true);
    try {
      const loggedUser = await loginWithPassword(
        parsed.data.email,
        parsed.data.password,
        captchaToken
      );
      setPassword("");
      setCaptchaChallenge(null);
      setCaptchaAnswer("");
      if (loggedUser.default_campus_id) {
        selectCampus(loggedUser.default_campus_id);
      }
      toast.success(`Chào mừng ${loggedUser.full_name} trở lại!`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setLoginError(err.message);
        const locked = err.status === 429 || err.code === "ACCOUNT_LOCKED";
        setIsAccountLocked(locked);

        const needsCaptcha =
          !locked &&
          (err.code === "CAPTCHA_REQUIRED" ||
            err.code === "CAPTCHA_INVALID" ||
            err.details?.captcha_required === true ||
            captchaChallenge !== null);

        if (needsCaptcha) {
          void loadCaptchaChallenge();
        }
      } else {
        setLoginError("Không thể kết nối máy chủ. Vui lòng thử lại sau.");
      }
    } finally {
      setLoginSubmitting(false);
    }
  }

  async function handleRegisterSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRegError(null);

    const parsed = registerAccountSchema.safeParse({
      full_name: regFullName,
      email: regEmail,
      phone: regPhone.trim() || undefined,
      default_campus_id: regCampusId || undefined,
      password: regPassword,
      confirmPassword: regConfirmPassword,
    });

    if (!parsed.success) {
      setRegError(parsed.error.issues[0]?.message ?? "Vui lòng kiểm tra lại thông tin đăng ký.");
      return;
    }

    setRegSubmitting(true);
    try {
      const createdUser = await registerAccount({
        full_name: parsed.data.full_name,
        email: parsed.data.email,
        password: parsed.data.password,
        ...(parsed.data.phone ? { phone: parsed.data.phone } : {}),
        ...(parsed.data.default_campus_id
          ? { default_campus_id: parsed.data.default_campus_id }
          : {}),
      });

      if (parsed.data.default_campus_id) {
        selectCampus(parsed.data.default_campus_id);
      } else if (createdUser.default_campus_id) {
        selectCampus(createdUser.default_campus_id);
      }

      setRegPassword("");
      setRegConfirmPassword("");
      toast.success("Đăng ký thành công! Chào mừng đến với LHU Mini Mart");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setRegError(err.message);
      } else {
        setRegError("Không thể kết nối máy chủ. Vui lòng thử lại sau.");
      }
    } finally {
      setRegSubmitting(false);
    }
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center">
        <p className="text-sm font-medium text-[#64748B]">Đang kiểm tra phiên đăng nhập...</p>
      </div>
    );
  }

  // Signed-in Account View: Compact Royal Blue top header + rounded white grouped menu cards on #F5F7FA
  if (user) {
    const initial = user.full_name.trim().charAt(0).toUpperCase() || "U";
    return (
      <div className="mx-auto max-w-md space-y-4">
        {/* Compact Royal Blue Top Header */}
        <section className="rounded-2xl bg-[#0A4396] p-5 text-white">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15 text-lg font-bold text-white">
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-bold">{user.full_name}</h1>
              <p className="truncate text-xs text-white/80">{user.email}</p>
            </div>
          </div>

          <div className="mt-3.5 flex items-center gap-2">
            {user.lhu_verified_status === "VERIFIED" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#FFD600]" aria-hidden="true" />
                Thành viên ĐH Lạc Hồng
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {user.lhu_verified_status === "PENDING" ? "Đang chờ xác minh" : "Thành viên LHU Mini Mart"}
              </span>
            )}
          </div>
        </section>

        {/* Grouped White Menu Card 1: Orders & Campus */}
        <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white divide-y divide-[#E5E7EB]">
          <Link
            href="/orders"
            className="flex items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-[#F5F7FA]"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EBF3FF] text-[#0A4396]">
                <ClipboardList className="h-4 w-4" strokeWidth={1.9} />
              </span>
              <div>
                <p className="text-sm font-semibold text-[#111827]">Đơn hàng của tôi</p>
                <p className="text-xs text-[#64748B]">Theo dõi đơn &amp; Phiếu nhận hàng</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[#94A3B8]" />
          </Link>

          <button
            type="button"
            onClick={openPicker}
            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[#F5F7FA]"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EBF3FF] text-[#0A4396]">
                <MapPin className="h-4 w-4" strokeWidth={1.9} />
              </span>
              <div>
                <p className="text-sm font-semibold text-[#111827]">Cơ sở nhận hàng mặc định</p>
                <p className="text-xs text-[#64748B]">{formatCampusShortLabel(selectedCampus)}</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[#94A3B8]" />
          </button>

          {flags.enable_student_shop && (
            <Link
              href="/ban-hang"
              className="flex items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-[#F5F7FA]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EBF3FF] text-[#0A4396]">
                  <Store className="h-4 w-4" strokeWidth={1.9} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#111827]">Shop Sinh viên LHU</p>
                  <p className="text-xs text-[#64748B]">Quản lý gian hàng của bạn</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#94A3B8]" />
            </Link>
          )}
        </section>

        {/* Grouped White Menu Card 2: Support & Security */}
        <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white divide-y divide-[#E5E7EB]">
          <Link
            href="/lien-he"
            className="flex items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-[#F5F7FA]"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F7FA] text-[#64748B]">
                <HelpCircle className="h-4 w-4" strokeWidth={1.9} />
              </span>
              <span className="text-sm font-medium text-[#111827]">Hỗ trợ &amp; Liên hệ</span>
            </div>
            <ChevronRight className="h-4 w-4 text-[#94A3B8]" />
          </Link>

          <Link
            href="/chinh-sach-bao-mat"
            className="flex items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-[#F5F7FA]"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F7FA] text-[#64748B]">
                <ShieldCheck className="h-4 w-4" strokeWidth={1.9} />
              </span>
              <span className="text-sm font-medium text-[#111827]">
                Bảo mật dữ liệu sinh viên
              </span>
            </div>
            <ChevronRight className="h-4 w-4 text-[#94A3B8]" />
          </Link>
        </section>

        {/* Logout Card */}
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#E5E7EB] bg-white px-4 py-3.5 text-sm font-semibold text-rose-600 transition hover:bg-rose-50"
        >
          <LogOut className="h-4 w-4" strokeWidth={2} />
          Đăng xuất
        </button>
      </div>
    );
  }

  // Signed-out Royal Blue Auth Card with Login + Register Tabs
  const looksLikeLhuLogin = isLhuCampusEmail(email);
  const looksLikeLhuReg = isLhuCampusEmail(regEmail);
  const showGoogleOAuth = Boolean(
    authConfig?.google_oauth_enabled === true && authConfig.google_client_id
  );

  return (
    <div className="mx-auto max-w-md">
      <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
        {/* Royal Blue Brand Header */}
        <div className="bg-[#0A4396] px-6 py-5 text-white">
          <div className="flex items-center gap-2.5">
            <img
              src="/icon.svg"
              alt="LHU Mini Mart"
              width={36}
              height={36}
              className="h-9 w-9 shrink-0 rounded-xl ring-1 ring-white/25"
            />
            <div>
              <h1 className="text-lg font-bold leading-tight">
                {activeTab === "login" ? "Đăng nhập LHU Mini Mart" : "Tạo tài khoản LHU Mini Mart"}
              </h1>
              <p className="text-xs text-white/80">Siêu thị &amp; Đồ ăn Sinh viên ĐH Lạc Hồng</p>
            </div>
          </div>

          {/* Segmented Tabs: Đăng nhập / Đăng ký */}
          <div
            role="tablist"
            aria-label="Chuyển đổi đăng nhập và đăng ký"
            className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-white/15 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "login"}
              onClick={() => {
                setActiveTab("login");
                setRegError(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                activeTab === "login"
                  ? "bg-white text-[#0A4396] shadow-2xs"
                  : "text-white/85 hover:text-white"
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "register"}
              onClick={() => {
                setActiveTab("register");
                setLoginError(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                activeTab === "register"
                  ? "bg-white text-[#0A4396] shadow-2xs"
                  : "text-white/85 hover:text-white"
              }`}
            >
              Đăng ký
            </button>
          </div>
        </div>

        {/* TAB 1: ĐĂNG NHẬP */}
        {activeTab === "login" ? (
          <form onSubmit={handleLoginSubmit} className="space-y-4 p-6" noValidate>
            <p className="text-xs leading-relaxed text-[#64748B]">
              Sử dụng <strong className="text-[#111827]">Gmail</strong> hoặc email{" "}
              <strong className="text-[#111827]">@lhu.edu.vn</strong> đã đăng ký để đặt món và áp
              mã ưu đãi sinh viên.
            </p>

            {loginError && (
              <div
                role="alert"
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs font-medium leading-relaxed ${
                  isAccountLocked
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                {isAccountLocked ? (
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                )}
                <span>{loginError}</span>
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-[#64748B]">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="sinhvien@gmail.com hoặc @lhu.edu.vn"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3.5 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:bg-white focus:outline-none"
              />
              {looksLikeLhuLogin && (
                <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#0A4396]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Nhận diện email tên miền ĐH Lạc Hồng
                </p>
              )}
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-semibold text-[#64748B]">
                Mật khẩu
              </label>
              <div className="relative mt-1.5">
                <input
                  id="auth-password"
                  type={showLoginPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu của bạn"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3.5 pr-11 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  aria-label={showLoginPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] transition hover:bg-[#E5E7EB]/60 hover:text-[#111827]"
                >
                  {showLoginPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {/* Dynamic Self-Hosted Math Captcha (triggered after repeated failed attempts) */}
            {captchaChallenge && (
              <div className="space-y-2.5 rounded-xl border border-[#BFDBFE] bg-[#EBF3FF]/70 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A4396]">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Xác minh bảo mật
                  </span>
                  <button
                    type="button"
                    disabled={loadingCaptcha}
                    onClick={() => void loadCaptchaChallenge()}
                    aria-label="Đổi câu hỏi xác minh khác"
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0A4396] ring-1 ring-[#BFDBFE] transition hover:bg-[#F5F7FA] disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${loadingCaptcha ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                    Đổi câu khác
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 shrink-0 items-center justify-center rounded-lg border border-[#BFDBFE] bg-white px-3.5 text-sm font-bold tracking-wide text-[#0A4396]">
                    {captchaChallenge.question}
                  </div>
                  <input
                    id="auth-captcha-answer"
                    type="text"
                    inputMode="numeric"
                    required
                    value={captchaAnswer}
                    onChange={(e) => setCaptchaAnswer(e.target.value)}
                    placeholder="Nhập kết quả..."
                    aria-label="Kết quả xác minh bảo mật"
                    className="h-10 min-w-0 flex-1 rounded-lg border border-[#BFDBFE] bg-white px-3 text-sm font-semibold text-[#111827] placeholder:font-normal placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loginSubmitting}
              className="touch-target flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0A4396] px-5 text-sm font-semibold text-white transition hover:bg-[#08357A] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {loginSubmitting ? "Đang đăng nhập..." : "Đăng nhập"}
            </button>

            {showGoogleOAuth && (
              <div className="space-y-3 pt-1">
                <div className="relative flex items-center justify-center">
                  <span className="w-full border-t border-[#E5E7EB]" />
                  <span className="bg-white px-2.5 text-[11px] font-medium text-[#94A3B8]">
                    hoặc
                  </span>
                  <span className="w-full border-t border-[#E5E7EB]" />
                </div>
                <div
                  data-google-client-id={authConfig?.google_client_id ?? undefined}
                  className="rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-4 py-2.5 text-center text-xs font-semibold text-[#111827]"
                >
                  Đăng nhập nhanh bằng Google đã sẵn sàng
                </div>
              </div>
            )}

            <p className="pt-1 text-center text-xs text-[#64748B]">
              Chưa có tài khoản?{" "}
              <button
                type="button"
                onClick={() => {
                  setActiveTab("register");
                  setLoginError(null);
                }}
                className="font-semibold text-[#0A4396] hover:underline"
              >
                Đăng ký miễn phí ngay
              </button>
            </p>
          </form>
        ) : (
          /* TAB 2: ĐĂNG KÝ (GMAIL + MẬT KHẨU MẠNH) */
          <form onSubmit={handleRegisterSubmit} className="space-y-3.5 p-6" noValidate>
            <p className="text-xs leading-relaxed text-[#64748B]">
              Đăng ký bằng <strong className="text-[#111827]">Gmail cá nhân</strong> hoặc email{" "}
              <strong className="text-[#111827]">@lhu.edu.vn</strong> để đặt món, lưu cơ sở nhận
              hàng và áp mã giảm giá ngay.
            </p>

            {regError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{regError}</span>
              </div>
            )}

            <div>
              <label htmlFor="reg-fullname" className="block text-xs font-semibold text-[#64748B]">
                Họ và tên *
              </label>
              <input
                id="reg-fullname"
                type="text"
                autoComplete="name"
                required
                value={regFullName}
                onChange={(e) => setRegFullName(e.target.value)}
                placeholder="Nguyễn Minh Khoa"
                className="mt-1 h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3.5 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-semibold text-[#64748B]">
                Email (Gmail hoặc @lhu.edu.vn) *
              </label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                required
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="sinhvien@gmail.com"
                className="mt-1 h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3.5 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:bg-white focus:outline-none"
              />
              {looksLikeLhuReg && (
                <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#0A4396]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Tự động xác nhận thành viên ĐH Lạc Hồng
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="reg-phone" className="block text-xs font-semibold text-[#64748B]">
                  Số điện thoại (tùy chọn)
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  autoComplete="tel"
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="0901234567"
                  className="mt-1 h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3.5 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="reg-campus" className="block text-xs font-semibold text-[#64748B]">
                  Cơ sở nhận hàng mặc định
                </label>
                <select
                  id="reg-campus"
                  value={regCampusId}
                  onChange={(e) => setRegCampusId(e.target.value)}
                  className="mt-1 h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 text-sm text-[#111827] focus:border-[#0A4396] focus:bg-white focus:outline-none"
                >
                  <option value="">Chọn sau</option>
                  {sortedCampuses.length === 0 ? (
                    <option value="" disabled>
                      Chưa tải được danh sách cơ sở
                    </option>
                  ) : (
                    sortedCampuses.map((c) => (
                      <option key={c.id} value={c.id} disabled={c.status !== "ACTIVE"}>
                        {formatCampusShortLabel(c)}
                        {c.status !== "ACTIVE" ? " (Sắp mở)" : ""}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-xs font-semibold text-[#64748B]">
                Mật khẩu mạnh *
              </label>
              <div className="relative mt-1">
                <input
                  id="reg-password"
                  type={showRegPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="VD: LhuStudent@2026"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3.5 pr-11 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowRegPassword((prev) => !prev)}
                  aria-label={showRegPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] transition hover:bg-[#E5E7EB]/60 hover:text-[#111827]"
                >
                  {showRegPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Live Password Strength Meter + 5-Rule Checklist */}
              <div className="mt-2.5 rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-[#64748B]">Độ mạnh mật khẩu</span>
                  <span
                    className={
                      passwordStrength.score === 5
                        ? "text-emerald-700"
                        : passwordStrength.score >= 4
                          ? "text-[#0A4396]"
                          : passwordStrength.score === 3
                            ? "text-amber-600"
                            : "text-[#64748B]"
                    }
                  >
                    {regPassword.length > 0 ? passwordStrength.label : "5 tiêu chuẩn bảo mật"}
                  </span>
                </div>

                <div className="mt-1.5 grid grid-cols-5 gap-1" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((step) => (
                    <span
                      key={step}
                      className={`h-1.5 rounded-full transition-colors ${
                        passwordStrength.score >= step
                          ? passwordStrength.colorClass
                          : "bg-[#E2E8F0]"
                      }`}
                    />
                  ))}
                </div>

                <ul className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {passwordStrength.checks.map((rule) => (
                    <li
                      key={rule.key}
                      className={`flex items-center gap-1.5 text-[11px] font-medium ${
                        rule.passed ? "text-emerald-700" : "text-[#64748B]"
                      }`}
                    >
                      {rule.passed ? (
                        <CheckCircle2
                          className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                          aria-hidden="true"
                        />
                      ) : (
                        <Circle
                          className="h-3.5 w-3.5 shrink-0 text-[#CBD5E1]"
                          aria-hidden="true"
                        />
                      )}
                      <span>{rule.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-confirm-password"
                className="block text-xs font-semibold text-[#64748B]"
              >
                Nhập lại mật khẩu *
              </label>
              <div className="relative mt-1">
                <input
                  id="reg-confirm-password"
                  type={showRegConfirm ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={regConfirmPassword}
                  onChange={(e) => setRegConfirmPassword(e.target.value)}
                  placeholder="Nhập lại giống mật khẩu trên"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3.5 pr-11 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#0A4396] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowRegConfirm((prev) => !prev)}
                  aria-label={showRegConfirm ? "Ẩn mật khẩu xác nhận" : "Hiện mật khẩu xác nhận"}
                  className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] transition hover:bg-[#E5E7EB]/60 hover:text-[#111827]"
                >
                  {showRegConfirm ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {regConfirmPassword.length > 0 && regPassword !== regConfirmPassword && (
                <p className="mt-1 text-[11px] font-medium text-rose-600">
                  Mật khẩu nhập lại chưa khớp.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={regSubmitting}
              className="touch-target flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0A4396] px-5 text-sm font-semibold text-white transition hover:bg-[#08357A] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {regSubmitting ? "Đang tạo tài khoản..." : "Đăng ký tài khoản"}
            </button>

            <p className="pt-1 text-center text-xs text-[#64748B]">
              Đã có tài khoản?{" "}
              <button
                type="button"
                onClick={() => {
                  setActiveTab("login");
                  setRegError(null);
                }}
                className="font-semibold text-[#0A4396] hover:underline"
              >
                Đăng nhập ngay
              </button>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
