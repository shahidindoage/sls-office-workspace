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
import { NotificationsPage } from "@/modules/notifications/pages/NotificationsPage";
import { StaffDirectoryPage } from "@/modules/staff/pages/StaffDirectoryPage";
import { StaffFormPage } from "@/modules/staff/pages/StaffFormPage";
import { TeamsPage } from "@/modules/teams/pages/TeamsPage";
import { ServicesPage } from "@/modules/services/pages/ServicesPage";
import { OfficeSettingsPage } from "@/modules/settings/pages/OfficeSettingsPage";
import { ClientsPage } from "@/modules/clients/pages/ClientsPage";
import { ClientFormPage } from "@/modules/clients/pages/ClientFormPage";
import { ClientDetailPage } from "@/modules/clients/pages/ClientDetailPage";
import { CLIENT_WRITER_ROLES } from "@/modules/clients/api";
import { TasksPage } from "@/modules/tasks/pages/TasksPage";
import { TaskDetailPage } from "@/modules/tasks/pages/TaskDetailPage";
import { TaskFormPage } from "@/modules/tasks/pages/TaskFormPage";
import { RecurringPage } from "@/modules/recurring/pages/RecurringPage";
import { RecurringDetailPage } from "@/modules/recurring/pages/RecurringDetailPage";
import { RecurringTemplatesPage } from "@/modules/recurring/pages/RecurringTemplatesPage";
import { MyDayPage } from "@/modules/myday/pages/MyDayPage";
import { AuditLogPage } from "@/modules/audit/pages/AuditLogPage";
import { RemindersPage } from "@/modules/reminders/pages/RemindersPage";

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
  // Module 1.6 — Notifications: everyone signed in sees their own.
  {
    path: "/notifications",
    element: (
      <RequireAuth>
        <NotificationsPage />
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
  // Module 1.5 — To-do Tasks.
  { path: "/tasks", element: <RequireAuth><TasksPage /></RequireAuth> },
  { path: "/tasks/new", element: <RequireAuth><TaskFormPage /></RequireAuth> },
  { path: "/tasks/:id", element: <RequireAuth><TaskDetailPage /></RequireAuth> },
  // Module 1.7 — Recurring Work. Checklists are masters: everyone may read, HR & Admin and Partner change them.
  { path: "/recurring", element: <RequireAuth><RecurringPage /></RequireAuth> },
  { path: "/recurring/:id", element: <RequireAuth><RecurringDetailPage /></RequireAuth> },
  { path: "/recurring-templates", element: <RequireAuth><RecurringTemplatesPage /></RequireAuth> },
  // Module 1.8 — My Day: the signed-in person's plan; who may view or plan for others is checked by the service.
  { path: "/my-day", element: <RequireAuth><MyDayPage /></RequireAuth> },
  // Module 2.1 — Reminders: each signed-in person sees their own.
  { path: "/reminders", element: <RequireAuth><RemindersPage /></RequireAuth> },
  // Module 1.9 — Audit Log: Partner and HR & Admin only (finance-scope entries are Partner-only in the service).
  { path: "/audit", element: <RequireRole roles={HR_AND_PARTNER}><AuditLogPage /></RequireRole> },
  // Partner, Manager (TL) and HR & Admin add and change clients.
  {
    path: "/clients",
    element: (
      <RequireAuth>
        <ClientsPage />
      </RequireAuth>
    ),
  },
  {
    path: "/clients/new",
    element: (
      <RequireRole roles={CLIENT_WRITER_ROLES}>
        <ClientFormPage />
      </RequireRole>
    ),
  },
  {
    path: "/clients/:id",
    element: (
      <RequireAuth>
        <ClientDetailPage />
      </RequireAuth>
    ),
  },
  { path: "*", element: <NotFoundPage /> },
];
