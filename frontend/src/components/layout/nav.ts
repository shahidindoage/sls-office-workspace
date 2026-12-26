import {
  BarChart3,
  Briefcase,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  FileText,
  LayoutDashboard,
  ListChecks,
  Repeat,
  Settings,
  ShieldCheck,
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
      { label: "Recurring Work", to: "/recurring", icon: Repeat, roles: STAFF },
      { label: "Reminders", to: "/reminders", icon: CalendarDays, roles: STAFF },
    ],
  },
  {
    title: "Clients",
    items: [
      { label: "Clients", to: "/clients", icon: Briefcase, roles: STAFF },
      { label: "Documents", to: "/documents", icon: FileText, roles: STAFF },
      { label: "Onboarding", to: "/onboarding", icon: ClipboardList, roles: ["PARTNER", "MANAGER_TL", "HR_ADMIN"] },
      { label: "Compliance Calendar", to: "/compliance", icon: CalendarDays, roles: STAFF },
    ],
  },
  {
    title: "People",
    items: [
      // Module 1.2: everyone sees the directory; Team Members get names only.
      { label: "Staff", to: "/staff", icon: Users, roles: STAFF },
      { label: "Teams", to: "/teams", icon: UsersRound, roles: STAFF },
      { label: "HR & Leave", to: "/hr", icon: Users, roles: ["PARTNER", "HR_ADMIN", "MANAGER_TL"] },
    ],
  },
  {
    title: "Masters",
    items: [
      { label: "Services", to: "/services", icon: ListChecks, roles: STAFF },
      { label: "Settings", to: "/settings", icon: Settings, roles: ["PARTNER", "HR_ADMIN"] },
    ],
  },
  {
    title: "Insights",
    items: [
      { label: "Reports", to: "/reports", icon: BarChart3, roles: ["PARTNER", "MANAGER_TL", "HR_ADMIN"] },
      { label: "Finance", to: "/finance", icon: BarChart3, roles: ["PARTNER"] },
      { label: "Audit Log", to: "/audit", icon: ShieldCheck, roles: ["PARTNER", "HR_ADMIN"] },
    ],
  },
];

export function navForRole(role: Role | null): NavSection[] {
  if (!role) return [];
  return NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => !item.roles || item.roles.includes(role)),
  })).filter((section) => section.items.length > 0);
}
