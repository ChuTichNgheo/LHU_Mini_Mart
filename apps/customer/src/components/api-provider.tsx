"use client";

import { createLhuApiClient, type LhuMiniMartApiClient } from "@lhu-mini-mart/api-client";
import { createContext, useContext, useMemo, type ReactNode } from "react";

const TOKEN_STORAGE_KEY = "lhu_customer_access_token";

export function readStoredAccessToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function writeStoredAccessToken(token: string | null): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Bỏ qua lỗi storage ở chế độ riêng tư hạn chế
  }
}

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
  if (typeof window === "undefined") {
    return configured;
  }
  const host = window.location.hostname;
  const isLocalHost = host === "localhost" || host === "127.0.0.1";
  if (!isLocalHost && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(configured)) {
    return configured.replace(/^(https?:\/\/)(localhost|127\.0\.0\.1)/i, `$1${host}`);
  }
  return configured;
}

const ApiClientContext = createContext<LhuMiniMartApiClient | null>(null);

export function ApiClientProvider({ children }: { children: ReactNode }) {
  const client = useMemo(
    () =>
      createLhuApiClient({
        baseUrl: getApiBaseUrl(),
        getAccessToken: readStoredAccessToken,
        fetchImpl: (input, init) => {
          const method = (init?.method ?? "GET").toUpperCase();
          return fetch(input, {
            ...init,
            ...(method === "GET" ? { cache: "no-store" as const } : {}),
          });
        },
      }),
    []
  );

  return <ApiClientContext.Provider value={client}>{children}</ApiClientContext.Provider>;
}

export function useApiClient(): LhuMiniMartApiClient {
  const ctx = useContext(ApiClientContext);
  if (!ctx) {
    throw new Error("useApiClient must be used inside ApiClientProvider");
  }
  return ctx;
}
