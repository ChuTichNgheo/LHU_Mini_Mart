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
import { useAuth } from "./auth-context";
import { SANDBOX_CAMPUSES } from "./sandbox-data";

interface AdminOpsContextValue {
  readonly campuses: Campus[];
  readonly setCampuses: React.Dispatch<React.SetStateAction<Campus[]>>;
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

  const [campuses, setCampuses] = useState<Campus[]>(SANDBOX_CAMPUSES);
  const [togglingCampusId, setTogglingCampusId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [slaBreachCount, setSlaBreachCount] = useState(1);
  const [sseConnected, setSseConnected] = useState(false);

  useEffect(() => {
    if (!isAdminLive) {
      setCampuses(SANDBOX_CAMPUSES);
      return;
    }
    let cancelled = false;
    api
      .listCampuses()
      .then((res) => {
        if (!cancelled && res.length > 0) {
          setCampuses(res);
        }
      })
      .catch(() => {
        // Giữ dữ liệu hiện có nếu chưa kết nối được API
      });
    return () => {
      cancelled = true;
    };
  }, [api, isAdminLive]);

  const toggleCampusQuickStatus = useCallback(
    async (campus: Campus) => {
      const nextStatus: CampusStatus = campus.status === "ACTIVE" ? "LOCKED" : "ACTIVE";
      setTogglingCampusId(campus.id);
      // Optimistic update
      setCampuses((prev) =>
        prev.map((c) => (c.id === campus.id ? { ...c, status: nextStatus } : c))
      );
      try {
        if (isAdminLive) {
          const updated = await api.bulkUpdateCampusStatus({
            campus_ids: [campus.id],
            status: nextStatus,
          });
          const byId = new Map(updated.map((c) => [c.id, c]));
          setCampuses((prev) => prev.map((c) => byId.get(c.id) ?? c));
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
    [api, isAdminLive]
  );

  const value = useMemo<AdminOpsContextValue>(
    () => ({
      campuses,
      setCampuses,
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
