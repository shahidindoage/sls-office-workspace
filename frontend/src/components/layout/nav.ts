import {
  BellRing,
  Building,
  CalendarCheck,
  CalendarDays,
  IdCard,
  ListChecks,
  ListTodo,
  Network,
  Repeat,
  ScrollText,
  Settings,
  LayoutDashboard,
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
      { label: "Dashboard", to: "/", icon: LayoutDashboard, roles: STAFF },
      { label: "My Day", to: "/my-day", icon: CalendarDays, roles: STAFF },
      { label: "To-do Tasks", to: "/tasks", icon: ListTodo, roles: STAFF },
      { label: "Reminders", to: "/reminders", icon: BellRing, roles: STAFF },
      { label: "Recurring Work", to: "/recurring", icon: Repeat, roles: STAFF },
    ],
  },
  {
    title: "Clients",
    items: [
      { label: "Clients", to: "/clients", icon: Building, roles: STAFF },
      // Documents (1.4 API exists, no page yet) and Onboarding / Compliance (Phase 2)
      // appear here once their pages exist.
    ],
  },
  {
    title: "People",
    items: [
      // Module 1.2: everyone sees the directory; Team Members get names only.
      { label: "Staff", to: "/staff", icon: IdCard, roles: STAFF },
      { label: "Teams", to: "/teams", icon: Network, roles: STAFF },
      // HR & Leave (Phase 3) appears here once built.
    ],
  },
  {
    title: "Masters",
    items: [
      { label: "Services", to: "/services", icon: CalendarCheck, roles: STAFF },
      { label: "Recurring Checklists", to: "/recurring-templates", icon: ListChecks, roles: STAFF },
      { label: "Settings", to: "/settings", icon: Settings, roles: ["PARTNER", "HR_ADMIN"] },
    ],
  },
  // Insights: the Audit Log viewer (Module 1.9). Reports and Finance arrive in Phase 4.
  {
    title: "Insights",
    items: [{ label: "Audit Log", to: "/audit", icon: ScrollText, roles: ["PARTNER", "HR_ADMIN"] }],
  },
];

export function navForRole(role: Role | null): NavSection[] {
  if (!role) return [];
  return NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => !item.roles || item.roles.includes(role)),
  })).filter((section) => section.items.length > 0);
}
