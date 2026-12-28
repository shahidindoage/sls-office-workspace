import {
  Briefcase,
  CheckSquare,
  LayoutDashboard,
  ListChecks,
  Settings,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/auth";

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Roles that can see this item. Undefined = all staff. */
  roles?: Role[];
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

const STAFF: Role[] = ["PARTNER", "MANAGER_TL", "TEAM_MEMBER", "HR_ADMIN"];

export const NAV_SECTIONS: NavSection[] = [
  {
    title: "Work",
    items: [
      { label: "My Day", to: "/", icon: LayoutDashboard, roles: STAFF },
      { label: "To-do Tasks", to: "/tasks", icon: CheckSquare, roles: STAFF },
      // Recurring Work (1.7) and Reminders (2.1) appear here once those pages exist.
      // Hidden for now so the sidebar never links to a missing page.
    ],
  },
  {
    title: "Clients",
    items: [
      { label: "Clients", to: "/clients", icon: Briefcase, roles: STAFF },
      // Documents (1.4 API exists, no page yet) and Onboarding / Compliance (Phase 2)
      // appear here once their pages exist.
    ],
  },
  {
    title: "People",
    items: [
      // Module 1.2: everyone sees the directory; Team Members get names only.
      { label: "Staff", to: "/staff", icon: Users, roles: STAFF },
      { label: "Teams", to: "/teams", icon: UsersRound, roles: STAFF },
      // HR & Leave (Phase 3) appears here once built.
    ],
  },
  {
    title: "Masters",
    items: [
      { label: "Services", to: "/services", icon: ListChecks, roles: STAFF },
      { label: "Settings", to: "/settings", icon: Settings, roles: ["PARTNER", "HR_ADMIN"] },
    ],
  },
  // Insights (Reports / Finance / Audit Log viewer, Modules 1.9 and Phase 4)
  // appears here once those pages exist — audit rows are already being written.
];

export function navForRole(role: Role | null): NavSection[] {
  if (!role) return [];
  return NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => !item.roles || item.roles.includes(role)),
  })).filter((section) => section.items.length > 0);
}
