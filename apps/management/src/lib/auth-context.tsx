import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiClientError } from "@lhu-mini-mart/api-client";
import type { UserProfile, UserRole } from "@lhu-mini-mart/shared-types";
import {
  DEFAULT_API_BASE_URL,
  ManagementApiClient,
  type UnauthorizedHandler,
} from "./management-api";

export type ManagementRole = Exclude<UserRole, "CUSTOMER">;

/**
 * Chỉ bật chế độ dữ liệu mẫu khi KHÔNG phải bản build production
 * VÀ biến môi trường VITE_APP_MODE === "SANDBOX".
 */
export const IS_SANDBOX_ALLOWED =
  !import.meta.env.PROD && import.meta.env.VITE_APP_MODE === "SANDBOX";

export interface AuthSession {
  readonly user: UserProfile & { readonly role: ManagementRole };
  readonly accessToken: string | null;
  readonly isSandboxMode: boolean;
  /** ID quán gắn với tài khoản khi role = VENDOR */
  readonly vendorId?: string;
  /** Tên quán gắn với tài khoản khi role = VENDOR */
  readonly vendorName?: string;
  /** ID shipper gắn với tài khoản khi role = SHIPPER */
  readonly shipperId?: string;
}

const STORAGE_KEY = "lhu_management_session_v1";

const SANDBOX_PROFILES: Record<ManagementRole, AuthSession> = {
  VENDOR: {
    user: {
      id: "11111111-1111-4111-8111-111111111101",
      email: "comcoa@lhu-partner.vn",
      full_name: "Cô Lan — Cơm Tấm Cô A",
      role: "VENDOR",
      member_code: null,
      phone: null,
      lhu_verified_status: "VERIFIED",
      default_campus_id: null,
      default_location_id: null,
      created_at: "2026-09-01T07:00:00Z",
    },
    accessToken: null,
    isSandboxMode: true,
    vendorId: "22222222-2222-4222-8222-222222222201",
    vendorName: "Cơm Tấm Cô A",
  },
  SHIPPER: {
    user: {
      id: "11111111-1111-4111-8111-111111111102",
      email: "shipper01@lhu.edu.vn",
      full_name: "Nguyễn Minh Tuấn (Shipper Cụm CS3 · KTX)",
      role: "SHIPPER",
      member_code: null,
      phone: null,
      lhu_verified_status: "VERIFIED",
      default_campus_id: null,
      default_location_id: null,
      created_at: "2026-09-01T07:00:00Z",
    },
    accessToken: null,
    isSandboxMode: true,
    shipperId: "33333333-3333-4333-8333-333333333301",
  },
  ADMIN: {
    user: {
      id: "11111111-1111-4111-8111-111111111103",
      email: "admin@lhu-minimart.id.vn",
      full_name: "Điều phối viên LHU Mini Mart",
      role: "ADMIN",
      member_code: null,
      phone: null,
      lhu_verified_status: "VERIFIED",
      default_campus_id: null,
      default_location_id: null,
      created_at: "2026-09-01T07:00:00Z",
    },
    accessToken: null,
    isSandboxMode: true,
  },
};

function isManagementRole(role: string | undefined): role is ManagementRole {
  return role === "ADMIN" || role === "VENDOR" || role === "SHIPPER";
}

function isJwtExpired(token: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return true;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(window.atob(padded)) as { exp?: number };
    if (typeof payload.exp !== "number") return true;
    return payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

function clearStoredSession(): void {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Bỏ qua khi trình duyệt chặn sessionStorage
  }
}

function loadInitialSession(): AuthSession | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!isManagementRole(parsed?.user?.role)) {
      clearStoredSession();
      return null;
    }

    // Chặn tuyệt đối phiên mẫu trên production hoặc khi tắt SANDBOX
    if (parsed.isSandboxMode) {
      if (!IS_SANDBOX_ALLOWED) {
        clearStoredSession();
        return null;
      }
      return parsed;
    }

    // Phiên thật bắt buộc có JWT hợp lệ & còn hạn
    if (!parsed.accessToken || isJwtExpired(parsed.accessToken)) {
      clearStoredSession();
      return null;
    }

    return parsed;
  } catch {
    clearStoredSession();
    return null;
  }
}

interface AuthContextValue {
  readonly session: AuthSession | null;
  readonly api: ManagementApiClient;
  readonly authNotice: string | null;
  readonly isVerifyingSession: boolean;
  readonly clearAuthNotice: () => void;
  readonly loginWithPassword: (email: string, password: string) => Promise<void>;
  readonly enterSandboxRole: (role: ManagementRole) => void;
  readonly logout: (notice?: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { readonly children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(loadInitialSession);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [isVerifyingSession, setIsVerifyingSession] = useState<boolean>(() => {
    const initial = loadInitialSession();
    return Boolean(initial && !initial.isSandboxMode && initial.accessToken);
  });

  const sessionRef = useRef<AuthSession | null>(session);
  sessionRef.current = session;

  const persistSession = useCallback((next: AuthSession | null) => {
    sessionRef.current = next;
    setSession(next);
    try {
      if (next) {
        window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } else {
        window.sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Bỏ qua khi trình duyệt chặn sessionStorage
    }
  }, []);

  const logout = useCallback(
    (notice?: string) => {
      persistSession(null);
      setIsVerifyingSession(false);
      setAuthNotice(notice ?? null);
    },
    [persistSession]
  );

  const handleUnauthorized = useCallback<UnauthorizedHandler>(
    ({ status, message }) => {
      const current = sessionRef.current;
      if (!current || current.isSandboxMode) return;
      const fallbackMsg =
        status === 401
          ? "Phiên đăng nhập đã hết hạn hoặc tài khoản đã bị khóa. Vui lòng đăng nhập lại."
          : "Tài khoản không còn quyền truy cập Cổng Quản lý. Vui lòng đăng nhập lại.";
      logout(message || fallbackMsg);
    },
    [logout]
  );

  const api = useMemo(
    () =>
      new ManagementApiClient(
        DEFAULT_API_BASE_URL,
        () => session?.accessToken ?? null,
        handleUnauthorized
      ),
    [session?.accessToken, handleUnauthorized]
  );

  // Xác thực lại JWT thật với Backend (/api/v1/auth/me) khi tải trang
  useEffect(() => {
    const current = sessionRef.current;
    if (!current || current.isSandboxMode || !current.accessToken) {
      setIsVerifyingSession(false);
      return;
    }

    if (isJwtExpired(current.accessToken)) {
      logout("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
      return;
    }

    let cancelled = false;
    setIsVerifyingSession(true);
    const verifyClient = new ManagementApiClient(
      DEFAULT_API_BASE_URL,
      () => current.accessToken,
      handleUnauthorized
    );

    verifyClient
      .getMe()
      .then((profile) => {
        if (cancelled) return;
        if (!isManagementRole(profile.role)) {
          logout("Tài khoản không có quyền truy cập Cổng Quản lý.");
          return;
        }
        persistSession({
          ...current,
          user: { ...profile, role: profile.role },
          isSandboxMode: false,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiClientError && (err.status === 401 || err.status === 403)) {
          // handleUnauthorized đã chuyển về màn hình đăng nhập
          return;
        }
        // Không tự fallback sang dữ liệu mẫu khi API lỗi
      })
      .finally(() => {
        if (!cancelled) {
          setIsVerifyingSession(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [handleUnauthorized, logout, persistSession]);

  const loginWithPassword = useCallback(
    async (email: string, password: string) => {
      const loginClient = new ManagementApiClient(DEFAULT_API_BASE_URL, () => null);
      const tokenRes = await loginClient.core.loginWithPassword({ email, password });
      if (!isManagementRole(tokenRes.user.role)) {
        throw new Error(
          "Tài khoản khách hàng không có quyền truy cập Cổng Quản lý. Vui lòng dùng ứng dụng Khách hàng."
        );
      }
      let resolvedVendorId: string | undefined;
      let resolvedVendorName: string | undefined;
      if (tokenRes.user.role === "VENDOR") {
        const authedClient = new ManagementApiClient(
          DEFAULT_API_BASE_URL,
          () => tokenRes.access_token,
          handleUnauthorized
        );
        try {
          const myVendor = await authedClient.getMyVendor();
          resolvedVendorId = myVendor.id;
          resolvedVendorName = myVendor.name;
        } catch (err) {
          if (err instanceof ApiClientError && err.status === 401) {
            throw err;
          }
          // Giữ phiên đăng nhập để trang Vendor hiển thị hướng dẫn liên hệ Admin gắn quán
        }
      }

      setAuthNotice(null);
      setIsVerifyingSession(false);
      persistSession({
        user: {
          ...tokenRes.user,
          role: tokenRes.user.role,
        },
        accessToken: tokenRes.access_token,
        isSandboxMode: false,
        vendorId: resolvedVendorId,
        vendorName: resolvedVendorName,
      });
    },
    [handleUnauthorized, persistSession]
  );

  const enterSandboxRole = useCallback(
    (role: ManagementRole) => {
      if (!IS_SANDBOX_ALLOWED) {
        return;
      }
      setAuthNotice(null);
      setIsVerifyingSession(false);
      persistSession(SANDBOX_PROFILES[role]);
    },
    [persistSession]
  );

  const clearAuthNotice = useCallback(() => {
    setAuthNotice(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      api,
      authNotice,
      isVerifyingSession,
      clearAuthNotice,
      loginWithPassword,
      enterSandboxRole,
      logout,
    }),
    [
      session,
      api,
      authNotice,
      isVerifyingSession,
      clearAuthNotice,
      loginWithPassword,
      enterSandboxRole,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth phải được gọi bên trong AuthProvider");
  }
  return ctx;
}
