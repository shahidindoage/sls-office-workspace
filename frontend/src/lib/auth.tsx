import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

// Role and AuthUser are placeholders until Module 1.1 (Authentication & Roles) lands.
export const ROLES = ["PARTNER", "MANAGER_TL", "TEAM_MEMBER", "HR_ADMIN", "CLIENT", "CLIENT_REP"] as const;
export type Role = (typeof ROLES)[number];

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
  role: Role;
}

interface AuthContextValue {
  user: AuthUser | null;
  /** Dev-only helper for previewing the shell before real login exists (Module 1.1). */
  previewRole: Role | null;
  setPreviewRole: (role: Role | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user] = useState<AuthUser | null>(null);
  const [previewRole, setPreviewRole] = useState<Role | null>(null);

  const value = useMemo(() => ({ user, previewRole, setPreviewRole }), [user, previewRole]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
