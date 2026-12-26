import type { ReactElement } from "react";
import { RedirectIfAuthed, RequireAuth, RequireRole } from "@/components/auth/RouteGuards";
import type { Role } from "@/lib/auth";
import { HomePage } from "@/modules/dashboard/pages/HomePage";
import { ChangePasswordPage } from "@/modules/auth/pages/ChangePasswordPage";
import { ForbiddenPage } from "@/modules/auth/pages/ForbiddenPage";
import { ForgotPasswordPage } from "@/modules/auth/pages/ForgotPasswordPage";
import { LoginPage } from "@/modules/auth/pages/LoginPage";
import { ResetPasswordPage } from "@/modules/auth/pages/ResetPasswordPage";
import { SessionExpiredPage } from "@/modules/auth/pages/SessionExpiredPage";
import { NotFoundPage } from "@/modules/not-found/pages/NotFoundPage";
import { StaffDirectoryPage } from "@/modules/staff/pages/StaffDirectoryPage";
import { StaffFormPage } from "@/modules/staff/pages/StaffFormPage";
import { TeamsPage } from "@/modules/teams/pages/TeamsPage";
import { ServicesPage } from "@/modules/services/pages/ServicesPage";
import { OfficeSettingsPage } from "@/modules/settings/pages/OfficeSettingsPage";

export interface AppRoute {
  path: string;
  element: ReactElement;
}

/** Only HR & Admin and Partner may change staff, teams, services and settings. */
const HR_AND_PARTNER: Role[] = ["PARTNER", "HR_ADMIN"];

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
  // Module 1.2 — Staff & Masters. Everyone signed in can read; the write pages are HR & Admin / Partner only.
  {
    path: "/staff",
    element: (
      <RequireAuth>
        <StaffDirectoryPage />
      </RequireAuth>
    ),
  },
  {
    path: "/staff/new",
    element: (
      <RequireRole roles={HR_AND_PARTNER}>
        <StaffFormPage />
      </RequireRole>
    ),
  },
  {
    path: "/staff/:id/edit",
    element: (
      <RequireRole roles={HR_AND_PARTNER}>
        <StaffFormPage />
      </RequireRole>
    ),
  },
  {
    path: "/teams",
    element: (
      <RequireAuth>
        <TeamsPage />
      </RequireAuth>
    ),
  },
  {
    path: "/services",
    element: (
      <RequireAuth>
        <ServicesPage />
      </RequireAuth>
    ),
  },
  {
    path: "/settings",
    element: (
      <RequireRole roles={HR_AND_PARTNER}>
        <OfficeSettingsPage />
      </RequireRole>
    ),
  },
  { path: "*", element: <NotFoundPage /> },
];
