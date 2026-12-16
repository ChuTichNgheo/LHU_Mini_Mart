"use client";

import type { UserProfile } from "@lhu-mini-mart/shared-types";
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
  readStoredAccessToken,
  useApiClient,
  writeStoredAccessToken,
} from "@/components/api-provider";

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  loginWithPassword: (email: string, password: string) => Promise<UserProfile>;
  loginWithGoogleToken: (idToken: string) => Promise<UserProfile>;
  refreshProfile: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const api = useApiClient();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const token = readStoredAccessToken();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const profile = await api.getMe();
      setUser(profile);
    } catch {
      writeStoredAccessToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const loginWithPassword = useCallback(
    async (email: string, password: string) => {
      const res = await api.loginWithPassword({ email, password });
      writeStoredAccessToken(res.access_token);
      setUser(res.user);
      return res.user;
    },
    [api]
  );

  const loginWithGoogleToken = useCallback(
    async (idToken: string) => {
      const res = await api.loginWithGoogle({ id_token: idToken });
      writeStoredAccessToken(res.access_token);
      setUser(res.user);
      return res.user;
    },
    [api]
  );

  const logout = useCallback(() => {
    writeStoredAccessToken(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: user !== null,
      loginWithPassword,
      loginWithGoogleToken,
      refreshProfile,
      logout,
    }),
    [user, isLoading, loginWithPassword, loginWithGoogleToken, refreshProfile, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
