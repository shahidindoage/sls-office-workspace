import type { ReactElement } from "react";
import { RedirectIfAuthed, RequireAuth } from "@/components/auth/RouteGuards";
import { HomePage } from "@/modules/dashboard/pages/HomePage";
import { ChangePasswordPage } from "@/modules/auth/pages/ChangePasswordPage";
import { ForbiddenPage } from "@/modules/auth/pages/ForbiddenPage";
import { ForgotPasswordPage } from "@/modules/auth/pages/ForgotPasswordPage";
import { LoginPage } from "@/modules/auth/pages/LoginPage";
import { ResetPasswordPage } from "@/modules/auth/pages/ResetPasswordPage";
import { SessionExpiredPage } from "@/modules/auth/pages/SessionExpiredPage";
import { NotFoundPage } from "@/modules/not-found/pages/NotFoundPage";

export interface AppRoute {
  path: string;
  element: ReactElement;
}

export const appRoutes: AppRoute[] = [
  {
    path: "/login",
    element: (
      <RedirectIfAuthed>
        <LoginPage />
      </RedirectIfAuthed>
    ),
  },
  {
    path: "/forgot-password",
    element: (
      <RedirectIfAuthed>
        <ForgotPasswordPage />
      </RedirectIfAuthed>
    ),
  },
  { path: "/reset-password", element: <ResetPasswordPage /> },
  { path: "/session-expired", element: <SessionExpiredPage /> },
  {
    path: "/change-password",
    element: (
      <RequireAuth>
        <ChangePasswordPage />
      </RequireAuth>
    ),
  },
  {
    path: "/forbidden",
    element: (
      <RequireAuth>
        <ForbiddenPage />
      </RequireAuth>
    ),
  },
  {
    path: "/",
    element: (
      <RequireAuth>
        <HomePage />
      </RequireAuth>
    ),
  },
  { path: "*", element: <NotFoundPage /> },
];
