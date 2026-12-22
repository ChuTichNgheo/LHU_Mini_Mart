import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { UserProfile, UserRole } from "@lhu-mini-mart/shared-types";
import { DEFAULT_API_BASE_URL, ManagementApiClient } from "./management-api";

export type ManagementRole = Exclude<UserRole, "CUSTOMER">;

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

function loadInitialSession(): AuthSession | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (
      parsed?.user?.role === "ADMIN" ||
      parsed?.user?.role === "VENDOR" ||
      parsed?.user?.role === "SHIPPER"
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

interface AuthContextValue {
  readonly session: AuthSession | null;
  readonly api: ManagementApiClient;
  readonly loginWithPassword: (email: string, password: string) => Promise<void>;
  readonly enterSandboxRole: (role: ManagementRole) => void;
  readonly logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { readonly children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(loadInitialSession);

  const persistSession = useCallback((next: AuthSession | null) => {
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

  const api = useMemo(
    () => new ManagementApiClient(DEFAULT_API_BASE_URL, () => session?.accessToken ?? null),
    [session?.accessToken]
  );

  const loginWithPassword = useCallback(
    async (email: string, password: string) => {
      const tokenRes = await api.core.loginWithPassword({ email, password });
      if (tokenRes.user.role === "CUSTOMER") {
        throw new Error(
          "Tài khoản khách hàng không có quyền truy cập Cổng Quản lý. Vui lòng dùng ứng dụng Khách hàng."
        );
      }
      let resolvedVendorId: string | undefined;
      let resolvedVendorName: string | undefined;
      if (tokenRes.user.role === "VENDOR") {
        try {
          const authedClient = new ManagementApiClient(
            DEFAULT_API_BASE_URL,
            () => tokenRes.access_token
          );
          const myVendor = await authedClient.getMyVendor();
          resolvedVendorId = myVendor.id;
          resolvedVendorName = myVendor.name;
        } catch {
          // Giữ phiên đăng nhập để trang Vendor hiển thị hướng dẫn liên hệ Admin gắn quán
        }
      }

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
    [api, persistSession]
  );

  const enterSandboxRole = useCallback(
    (role: ManagementRole) => {
      persistSession(SANDBOX_PROFILES[role]);
    },
    [persistSession]
  );

  const logout = useCallback(() => {
    persistSession(null);
  }, [persistSession]);

  const value = useMemo<AuthContextValue>(
    () => ({ session, api, loginWithPassword, enterSandboxRole, logout }),
    [session, api, loginWithPassword, enterSandboxRole, logout]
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
