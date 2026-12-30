import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { LoadingState } from "@/components/LoadingState";
import { useAuth, type Role } from "@/lib/auth";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, isLoading, sessionExpired } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <LoadingState label="Checking your session…" fullScreen />;
  }

  if (!user && sessionExpired) {
    return (
      <Navigate
        to="/session-expired"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  if (user.mustChangePassword && location.pathname !== "/change-password") {
    return <Navigate to="/change-password" replace />;
  }

  return <>{children}</>;
}

export function RequireRole({
  roles,
  children,
}: {
  roles: Role[];
  children: ReactNode;
}) {
  const { user, isLoading, sessionExpired } = useAuth();

  if (isLoading) {
    return <LoadingState label="Checking your session…" fullScreen />;
  }

  if (!user && sessionExpired) {
    return <Navigate to="/session-expired" replace />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!roles.includes(user.role)) {
    return <Navigate to="/forbidden" replace />;
  }

  return <>{children}</>;
}

export function RedirectIfAuthed({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingState label="Checking your session…" fullScreen />;
  }

  if (user) {
    if (user.mustChangePassword) {
      return <Navigate to="/change-password" replace />;
    }
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
