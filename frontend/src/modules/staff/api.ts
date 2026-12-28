import { useQuery } from "@tanstack/react-query";
import { apiFetch, apiFetchWithMeta, toQuery, type PageMeta } from "@/lib/api";

export type StaffRole = "PARTNER" | "MANAGER_TL" | "TEAM_MEMBER" | "HR_ADMIN";
export type StaffStatus = "ACTIVE" | "INACTIVE";

export const STAFF_ROLES: StaffRole[] = ["PARTNER", "MANAGER_TL", "TEAM_MEMBER", "HR_ADMIN"];

/** Only these roles can lead a team or be a reporting TL (same rule as the backend). */
export const TEAM_LEAD_ROLES: StaffRole[] = ["PARTNER", "MANAGER_TL"];

export interface StaffMember {
  id: string;
  fullName: string;
  role: StaffRole;
  status: StaffStatus;
  teamId: string | null;
  teamName: string | null;
  // Everything below is sent to Partner / Manager (TL) / HR & Admin only.
  // Team Members get name, role, team and status.
  email?: string;
  phone?: string | null;
  employeeCode?: string | null;
  tlStaffId?: string | null;
  tlName?: string | null;
  skills?: string[];
  joinedOn?: string | null;
  loginId?: string | null;
  loginActive?: boolean | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface StaffListParams {
  page?: number;
  pageSize?: number;
  search?: string;
  teamId?: string;
  role?: StaffRole;
  status?: StaffStatus;
}

/** Fields the staff form edits. Clearable ones are sent as null to clear and undefined to leave alone. */
export interface StaffInput {
  fullName: string;
  email: string;
  employeeCode?: string | null;
  phone?: string | null;
  role: StaffRole;
  teamId?: string | null;
  tlStaffId?: string | null;
  skills: string[];
  joinedOn?: string | null;
}

export interface CreateStaffInput extends StaffInput {
  createLogin: boolean;
  loginId?: string;
  password?: string;
}

export interface UpdateStaffInput extends Partial<StaffInput> {
  status?: StaffStatus;
}

export const staffKeys = {
  all: ["staff"] as const,
  list: (params: StaffListParams) => ["staff", "list", params] as const,
  detail: (id: string) => ["staff", "detail", id] as const,
  options: ["staff", "options"] as const,
};

export function listStaff(params: StaffListParams = {}) {
  return apiFetchWithMeta<StaffMember[], PageMeta>(`/staff${toQuery({ ...params })}`);
}

export function getStaff(id: string) {
  return apiFetch<{ staff: StaffMember }>(`/staff/${id}`).then((result) => result.staff);
}

export function createStaff(input: CreateStaffInput) {
  return apiFetch<{ staff: StaffMember }>("/staff", { method: "POST", body: input }).then(
    (result) => result.staff,
  );
}

export function updateStaff(id: string, input: UpdateStaffInput) {
  return apiFetch<{ staff: StaffMember }>(`/staff/${id}`, { method: "PATCH", body: input }).then(
    (result) => result.staff,
  );
}

export interface StaffStats {
  total: number;
  active: number;
  inactive: number;
  namedTeams: number;
}

export function getStaffStats() {
  return apiFetch<StaffStats>("/staff/stats");
}

export function useStaffStats() {
  return useQuery({ queryKey: ["staff", "stats"] as const, queryFn: getStaffStats });
}

export function useStaffList(params: StaffListParams) {
  return useQuery({ queryKey: staffKeys.list(params), queryFn: () => listStaff(params) });
}

export function useStaff(id: string, enabled = true) {
  return useQuery({ queryKey: staffKeys.detail(id), queryFn: () => getStaff(id), enabled });
}

/** Active staff only — the source for assignee and TL pickers. */
export function useActiveStaff() {
  return useQuery({
    queryKey: staffKeys.options,
    queryFn: () => listStaff({ status: "ACTIVE", pageSize: 100 }),
  });
}
