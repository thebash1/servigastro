"use client";

import * as React from "react";
import type { PublicUser, Tenant } from "@/core/db/types";

export interface AuthContextValue {
  user: PublicUser | null;
  tenant: Tenant | null;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

interface AuthMeResponse {
  user?: PublicUser | null;
  tenant?: Tenant | null;
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<PublicUser | null>(null);
  const [tenant, setTenant] = React.useState<Tenant | null>(null);
  const [loading, setLoading] = React.useState<boolean>(true);

  const isMountedRef = React.useRef(true);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refresh = React.useCallback(async (): Promise<void> => {
    try {
      const response = await fetch("/api/auth/me", {
        method: "GET",
        cache: "no-store",
        credentials: "include",
      });

      if (!response.ok) {
        if (isMountedRef.current) {
          setUser(null);
          setTenant(null);
        }
        return;
      }

      const data = (await response.json()) as AuthMeResponse;
      if (isMountedRef.current) {
        setUser(data.user ?? null);
        setTenant(data.tenant ?? null);
      }
    } catch {
      if (isMountedRef.current) {
        setUser(null);
        setTenant(null);
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const logout = React.useCallback(async (): Promise<void> => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch {
      // Clear local session state even if network request fails
    } finally {
      if (isMountedRef.current) {
        setUser(null);
        setTenant(null);
        setLoading(false);
      }
    }
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      tenant,
      loading,
      refresh,
      logout,
    }),
    [user, tenant, loading, refresh, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = React.useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth debe utilizarse dentro de un AuthProvider.");
  }
  return context;
}
