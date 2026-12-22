"use client";

import {
  DEFAULT_FEATURE_FLAGS,
  type FeatureFlags,
} from "@lhu-mini-mart/shared-types";
import { Lock } from "lucide-react";
import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useApiClient } from "@/components/api-provider";

interface FeatureFlagsContextValue {
  flags: FeatureFlags;
  loaded: boolean;
  loadError: boolean;
  refresh: () => Promise<void>;
}

const FeatureFlagsContext = createContext<FeatureFlagsContextValue | null>(null);

interface FeatureFlagsProviderProps {
  children: ReactNode;
  initialFlags?: FeatureFlags | null;
}

export function FeatureFlagsProvider({ children, initialFlags }: FeatureFlagsProviderProps) {
  const api = useApiClient();
  const [flags, setFlags] = useState<FeatureFlags>(() =>
    initialFlags ? { ...DEFAULT_FEATURE_FLAGS, ...initialFlags } : { ...DEFAULT_FEATURE_FLAGS }
  );
  const [loaded, setLoaded] = useState(Boolean(initialFlags));
  const [loadError, setLoadError] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const remote = await api.getFeatureFlags();
      setFlags({ ...DEFAULT_FEATURE_FLAGS, ...remote });
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoaded(true);
    }
  }, [api]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const onFocus = () => void refresh();
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refresh]);

  const value = useMemo<FeatureFlagsContextValue>(
    () => ({
      flags,
      loaded,
      loadError,
      refresh,
    }),
    [flags, loaded, loadError, refresh]
  );

  return <FeatureFlagsContext.Provider value={value}>{children}</FeatureFlagsContext.Provider>;
}

export function useFeatureFlags(): FeatureFlagsContextValue {
  const ctx = useContext(FeatureFlagsContext);
  if (!ctx) {
    return {
      flags: { ...DEFAULT_FEATURE_FLAGS },
      loaded: false,
      loadError: false,
      refresh: async () => {},
    };
  }
  return ctx;
}

interface FeatureUnavailableNoticeProps {
  title: string;
  description: string;
}

export function FeatureUnavailableNotice({
  title,
  description,
}: FeatureUnavailableNoticeProps) {
  return (
    <div className="mx-auto max-w-md py-10">
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center shadow-2xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EBF3FF] text-[#0A4396]">
          <Lock className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-[#111827]">{title}</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">{description}</p>
        <Link
          href="/"
          className="mt-5 inline-flex h-11 items-center justify-center rounded-full bg-[#0A4396] px-6 text-sm font-semibold text-white transition hover:bg-[#08357A]"
        >
          Quay về trang đặt món
        </Link>
      </div>
    </div>
  );
}
