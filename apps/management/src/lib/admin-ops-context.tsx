import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Campus, CampusStatus } from "@lhu-mini-mart/shared-types";
import { toast } from "sonner";
import { IS_SANDBOX_ALLOWED, useAuth } from "./auth-context";
import { SANDBOX_CAMPUSES } from "./sandbox-data";

interface AdminOpsContextValue {
  readonly campuses: Campus[];
  readonly setCampuses: React.Dispatch<React.SetStateAction<Campus[]>>;
  readonly refreshCampuses: () => Promise<void>;
  readonly toggleCampusQuickStatus: (campus: Campus) => Promise<void>;
  readonly togglingCampusId: string | null;
  readonly searchQuery: string;
  readonly setSearchQuery: (q: string) => void;
  readonly slaBreachCount: number;
  readonly setSlaBreachCount: (count: number) => void;
  readonly sseConnected: boolean;
  readonly setSseConnected: (connected: boolean) => void;
}

const AdminOpsContext = createContext<AdminOpsContextValue | null>(null);

export function AdminOpsProvider({ children }: { readonly children: ReactNode }) {
  const { api, session } = useAuth();
  const isAdminLive = Boolean(session && session.user.role === "ADMIN" && !session.isSandboxMode);
  const useSandboxData = Boolean(IS_SANDBOX_ALLOWED && session?.isSandboxMode);

  const [campuses, setCampuses] = useState<Campus[]>(() =>
    useSandboxData ? SANDBOX_CAMPUSES : []
  );
  const [togglingCampusId, setTogglingCampusId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [slaBreachCount, setSlaBreachCount] = useState(() => (useSandboxData ? 1 : 0));
  const [sseConnected, setSseConnected] = useState(false);

  const refreshCampuses = useCallback(async () => {
    if (!isAdminLive) {
      setCampuses(useSandboxData ? SANDBOX_CAMPUSES : []);
      setSlaBreachCount(useSandboxData ? 1 : 0);
      return;
    }
    try {
      const res = await api.listCampuses();
      setCampuses(res);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Không thể tải danh sách cơ sở từ máy chủ."
      );
    }
  }, [api, isAdminLive, useSandboxData]);

  useEffect(() => {
    void refreshCampuses();
  }, [refreshCampuses]);

  useEffect(() => {
    if (!isAdminLive) return;
    const onFocus = () => void refreshCampuses();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [isAdminLive, refreshCampuses]);

  const toggleCampusQuickStatus = useCallback(
    async (campus: Campus) => {
      if (!isAdminLive && !useSandboxData) {
        toast.error("Cần đăng nhập tài khoản Quản trị (LIVE) để cập nhật trạng thái cơ sở.");
        return;
      }
      const nextStatus: CampusStatus = campus.status === "ACTIVE" ? "LOCKED" : "ACTIVE";
      setTogglingCampusId(campus.id);
      // Optimistic update
      setCampuses((prev) =>
        prev.map((c) => (c.id === campus.id ? { ...c, status: nextStatus } : c))
      );
      try {
        if (isAdminLive) {
          const updated = await api.updateCampusStatus(campus.id, nextStatus);
          setCampuses((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        }
        const label = campus.short_code === "K" ? "KTX" : `CS ${campus.short_code}`;
        toast.success(
          nextStatus === "ACTIVE"
            ? `Đã mở nhận đơn tại ${label}.`
            : `Đã tạm khóa nhận đơn tại ${label}.`
        );
      } catch (err) {
        // Revert optimistic update on failure
        setCampuses((prev) =>
          prev.map((c) => (c.id === campus.id ? { ...c, status: campus.status } : c))
        );
        toast.error(err instanceof Error ? err.message : "Không thể đổi trạng thái cơ sở.");
      } finally {
        setTogglingCampusId(null);
      }
    },
    [api, isAdminLive, useSandboxData]
  );

  const value = useMemo<AdminOpsContextValue>(
    () => ({
      campuses,
      setCampuses,
      refreshCampuses,
      toggleCampusQuickStatus,
      togglingCampusId,
      searchQuery,
      setSearchQuery,
      slaBreachCount,
      setSlaBreachCount,
      sseConnected,
      setSseConnected,
    }),
    [
      campuses,
      refreshCampuses,
      toggleCampusQuickStatus,
      togglingCampusId,
      searchQuery,
      slaBreachCount,
      sseConnected,
    ]
  );

  return <AdminOpsContext.Provider value={value}>{children}</AdminOpsContext.Provider>;
}

export function useAdminOps(): AdminOpsContextValue {
  const ctx = useContext(AdminOpsContext);
  if (!ctx) {
    throw new Error("useAdminOps phải được gọi bên trong AdminOpsProvider");
  }
  return ctx;
}
