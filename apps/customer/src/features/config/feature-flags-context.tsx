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
  refresh: () => Promise<void>;
}

const FeatureFlagsContext = createContext<FeatureFlagsContextValue | null>(null);

export function FeatureFlagsProvider({ children }: { children: ReactNode }) {
  const api = useApiClient();
  const [flags, setFlags] = useState<FeatureFlags>({ ...DEFAULT_FEATURE_FLAGS });
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const remote = await api.getFeatureFlags();
      setFlags({ ...DEFAULT_FEATURE_FLAGS, ...remote });
    } catch {
      // Giữ cấu hình mặc định DEFAULT_FEATURE_FLAGS khi API chưa sẵn sàng
    } finally {
      setLoaded(true);
    }
  }, [api]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const remote = await api.getFeatureFlags();
        if (!active) return;
        setFlags({ ...DEFAULT_FEATURE_FLAGS, ...remote });
      } catch {
        // Giữ cấu hình mặc định an toàn
      } finally {
        if (active) setLoaded(true);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [api]);

  const value = useMemo<FeatureFlagsContextValue>(
    () => ({
      flags,
      loaded,
      refresh,
    }),
    [flags, loaded, refresh]
  );

  return <FeatureFlagsContext.Provider value={value}>{children}</FeatureFlagsContext.Provider>;
}

export function useFeatureFlags(): FeatureFlagsContextValue {
  const ctx = useContext(FeatureFlagsContext);
  if (!ctx) {
    return {
      flags: { ...DEFAULT_FEATURE_FLAGS },
      loaded: false,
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
