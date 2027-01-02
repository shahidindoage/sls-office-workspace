import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { Role } from "../generated/prisma/enums.js";

// Roles (Build Plan 5.1). Keep in sync with the Prisma `Role` enum.
export const ROLES = [
  "PARTNER",
  "MANAGER_TL",
  "TEAM_MEMBER",
  "HR_ADMIN",
  "CLIENT",
  "CLIENT_REP",
] as const satisfies readonly Role[];

const ALL_STAFF: readonly Role[] = ["PARTNER", "MANAGER_TL", "TEAM_MEMBER", "HR_ADMIN"];
const PARTNER_AND_HR: readonly Role[] = ["PARTNER", "HR_ADMIN"];
const PARTNER_ONLY: readonly Role[] = ["PARTNER"];
const CLIENT_USERS: readonly Role[] = ["CLIENT", "CLIENT_REP"];

/**
 * Action -> allowed roles. "PUBLIC" means no session is required.
 * Add new actions here as modules are built. Record-level scope rules live in services.
 */
export const PERMISSIONS = {
  // System
  "health:read": "PUBLIC",

  // Auth & users (Module 1.1)
  "user:read": PARTNER_AND_HR,
  "user:manage": PARTNER_AND_HR,

  // Staff & Masters (Module 1.2) — all staff read, only HR & Admin and Partner write
  "staff:read": ALL_STAFF,
  "staff:manage": PARTNER_AND_HR,
  "team:read": ALL_STAFF,
  "team:manage": PARTNER_AND_HR,
  "service:read": ALL_STAFF,
  "service:manage": PARTNER_AND_HR,
  "holiday:read": ALL_STAFF,
  "holiday:manage": PARTNER_AND_HR,
  "settings:read": ALL_STAFF,
  "settings:manage": PARTNER_AND_HR,

  // Planned actions (used by later modules — declared now so callers compile against one map)
  "audit:read": PARTNER_AND_HR,
  "audit:read-finance": PARTNER_ONLY,
  // HR & Admin has visibility only on tasks (Spec 2.3), so it is left out of task:create.
  "task:create": ["PARTNER", "MANAGER_TL", "TEAM_MEMBER"],
  "task:read": ALL_STAFF,
  "task:approve": PARTNER_ONLY,
  "task:review": ["MANAGER_TL", "PARTNER", "TEAM_MEMBER"],
  "client:read": ALL_STAFF,
  "client:write": ["PARTNER", "MANAGER_TL", "HR_ADMIN"],
  "invoice:approve": PARTNER_ONLY,
  "portal:access": CLIENT_USERS,
  // Documents & Files (Module 1.4)
  // Access to a given file also needs access to a record it is linked to (files.service).
  "file:read": ALL_STAFF,
  "file:upload": ALL_STAFF,
  // Uploader or Partner only; checked in files.service.
  "file:delete": ALL_STAFF,
  // Notifications (Module 1.6) — everyone signed in reads and manages their own; the service always
  // filters by the signed-in user and never trusts a user id from the browser.
  "notification:read": [...ALL_STAFF, ...CLIENT_USERS],
  // Recurring Work (Module 1.7) — record scope and who may approve live in recurring.service.
  "recurring:read": ALL_STAFF,
  "recurring:generate": ["PARTNER", "MANAGER_TL"],
  "recurring:update": ["PARTNER", "MANAGER_TL", "TEAM_MEMBER"],
  "recurring:review": ["PARTNER", "MANAGER_TL"],
  // Checklists are masters, like services and teams.
  "template:manage": PARTNER_AND_HR,
  // My Day (Module 1.8) — who may view whose plan, and who may plan for others, live in myday.service.
  "myday:read": ALL_STAFF,
  "myday:update": ["PARTNER", "MANAGER_TL", "TEAM_MEMBER"],
  // Reminders (Module 2.1) — everyone keeps their own diary; who may set one for someone else is in reminders.service.
  "reminder:read": ALL_STAFF,
  "reminder:manage": ALL_STAFF,
} as const satisfies Record<string, readonly Role[] | "PUBLIC">;

export type Action = keyof typeof PERMISSIONS;

export interface AuthUser {
  id: string;
  loginId: string;
  email: string;
  role: Role;
  userType: "STAFF" | "CLIENT";
  mustChangePassword: boolean;
  staffId?: string;
  clientIds?: string[];
}

export function can(role: Role | undefined, action: Action): boolean {
  const allowed = PERMISSIONS[action];
  if (allowed === "PUBLIC") return true;
  if (!role) return false;
  return (allowed as readonly Role[]).includes(role);
}

/**
 * Route guard. Every route calls authorize(action) unless it is explicitly PUBLIC.
 * Returns 401 when there is no authenticated user (set by requireAuth in Module 1.1)
 * and 403 when the role is not allowed.
 *
 * `authorize` is exported both as a middleware factory and as a direct call:
 *   router.get("/x", authorize("client:read"), handler)
 */
export function authorize(action: Action): RequestHandler {
  const allowed = PERMISSIONS[action];

  return (_req: Request, res: Response, next: NextFunction) => {
    if (allowed === "PUBLIC") {
      next();
      return;
    }

    const user = res.locals.user as AuthUser | undefined;
    if (!user) {
      res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication required" } });
      return;
    }

    if (!can(user.role, action)) {
      res.status(403).json({
        error: { code: "FORBIDDEN", message: "You do not have permission to do this" },
      });
      return;
    }

    next();
  };
}

/**
 * Programmatic check for use inside services (record-level scope checks).
 * Throws a 403-shaped result the caller can map to an HTTP error.
 */
export function assertCan(role: Role | undefined, action: Action): boolean {
  return can(role, action);
}
