import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_FEATURE_FLAGS,
  mergeFeatureFlags,
  type FeatureFlags,
  type FeatureFlagsUpdate,
} from "@lhu-mini-mart/shared-types";
import { IS_SANDBOX_ALLOWED, useAuth } from "./auth-context";
import { useOpsEventStream } from "./ops-sse";

interface FeatureFlagsContextValue {
  readonly flags: FeatureFlags;
  readonly loading: boolean;
  readonly refreshFlags: () => Promise<void>;
  readonly updateFlags: (patch: FeatureFlagsUpdate) => Promise<FeatureFlags>;
}

const FeatureFlagsContext = createContext<FeatureFlagsContextValue | null>(null);

export function FeatureFlagsProvider({ children }: { readonly children: ReactNode }) {
  const { api, session } = useAuth();
  const isLive = Boolean(session && !session.isSandboxMode);
  const useSandboxData = Boolean(IS_SANDBOX_ALLOWED && session?.isSandboxMode);

  const [flags, setFlags] = useState<FeatureFlags>({ ...DEFAULT_FEATURE_FLAGS });
  const [loading, setLoading] = useState<boolean>(false);

  const refreshFlags = useCallback(async () => {
    setLoading(true);
    try {
      const next = await api.core.getFeatureFlags();
      setFlags(next);
    } catch {
      // Giữ trạng thái gần nhất khi mất kết nối tạm thời
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void refreshFlags();
  }, [refreshFlags]);

  useEffect(() => {
    const onFocus = () => void refreshFlags();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refreshFlags]);

  useOpsEventStream({
    enabled: isLive,
    streamUrl: api.core.getOpsStreamUrl(),
    accessToken: session?.accessToken ?? null,
    onEvent: (evt) => {
      if (evt.event === "FEATURE_FLAGS_UPDATED") {
        const payloadFlags =
          evt.data && typeof evt.data === "object" && evt.data !== null
            ? (evt.data as Partial<Record<string, unknown>>)
            : null;
        if (payloadFlags && "enable_student_shop" in payloadFlags) {
          setFlags(mergeFeatureFlags(payloadFlags));
        } else if (
          payloadFlags &&
          typeof payloadFlags.flags === "object" &&
          payloadFlags.flags !== null
        ) {
          setFlags(mergeFeatureFlags(payloadFlags.flags as Partial<Record<string, unknown>>));
        } else {
          void refreshFlags();
        }
      } else if (
        evt.event === "SETTING_UPDATED" &&
        evt.data &&
        evt.data.key === "feature_flags"
      ) {
        void refreshFlags();
      }
    },
  });

  const updateFlags = useCallback(
    async (patch: FeatureFlagsUpdate): Promise<FeatureFlags> => {
      if (!useSandboxData) {
        const updated = await api.core.updateFeatureFlags(patch);
        setFlags(updated);
        return updated;
      }

      let merged: FeatureFlags = { ...DEFAULT_FEATURE_FLAGS };
      setFlags((prev) => {
        merged = { ...prev, ...patch };
        return merged;
      });
      return merged;
    },
    [api, useSandboxData]
  );

  const value = useMemo<FeatureFlagsContextValue>(
    () => ({ flags, loading, refreshFlags, updateFlags }),
    [flags, loading, refreshFlags, updateFlags]
  );

  return <FeatureFlagsContext.Provider value={value}>{children}</FeatureFlagsContext.Provider>;
}

export function useFeatureFlags(): FeatureFlagsContextValue {
  const ctx = useContext(FeatureFlagsContext);
  if (!ctx) {
    throw new Error("useFeatureFlags phải được gọi bên trong FeatureFlagsProvider");
  }
  return ctx;
}
