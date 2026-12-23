import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiError, apiFetch } from "@/lib/api";

export const ROLES = ["PARTNER", "MANAGER_TL", "TEAM_MEMBER", "HR_ADMIN", "CLIENT", "CLIENT_REP"] as const;
export type Role = (typeof ROLES)[number];
export type UserType = "STAFF" | "CLIENT";

export const ROLE_LABELS: Record<Role, string> = {
  PARTNER: "Partner",
  MANAGER_TL: "Manager (TL)",
  TEAM_MEMBER: "Team Member",
  HR_ADMIN: "HR & Admin",
  CLIENT: "Client",
  CLIENT_REP: "Client Representative",
};

export interface AuthUser {
  id: string;
  loginId: string;
  email: string;
  role: Role;
  userType: UserType;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
}

interface LoginInput {
  loginId: string;
  password: string;
  mode: UserType;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (input: LoginInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const result = await apiFetch<{ user: AuthUser }>("/auth/me");
      setUser(result.user);
      return result.user;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        return null;
      }
      // For transient failures, keep the current user state but surface no crash.
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const result = await apiFetch<{ user: AuthUser }>("/auth/me");
        if (active) setUser(result.user);
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (input: LoginInput): Promise<AuthUser> => {
    const result = await apiFetch<{ user: AuthUser }>("/auth/login", {
      method: "POST",
      body: input,
    });
    setUser(result.user);
    return result.user;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await apiFetch<{ ok: boolean }>("/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      isAuthenticated: !!user,
      login,
      logout,
      refreshUser,
    }),
    [user, isLoading, login, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
