import { useQuery } from "@tanstack/react-query";
import { apiFetch, apiFetchWithMeta, type PageMeta } from "@/lib/api";
import type { StaffStatus } from "@/modules/staff/api";

export interface Team {
  id: string;
  name: string;
  tlStaffId: string | null;
  tlName: string | null;
  tlStatus: StaffStatus | null;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TeamInput {
  name: string;
  /** Staff id of the TL, "" for none. */
  tlStaffId: string;
}

export const teamsKeys = {
  all: ["teams"] as const,
  list: ["teams", "list"] as const,
};

export function listTeams() {
  return apiFetchWithMeta<Team[], PageMeta>("/teams?pageSize=100");
}

export function createTeam(input: { name: string; tlStaffId: string | null }) {
  return apiFetch<{ team: Team }>("/teams", { method: "POST", body: input }).then((result) => result.team);
}

export function updateTeam(id: string, input: { name: string; tlStaffId: string | null }) {
  return apiFetch<{ team: Team }>(`/teams/${id}`, { method: "PATCH", body: input }).then(
    (result) => result.team,
  );
}

export function deleteTeam(id: string) {
  return apiFetch<{ ok: true }>(`/teams/${id}`, { method: "DELETE" });
}

/** All teams — small enough to fetch in one go for lists and filters. */
export function useTeams() {
  return useQuery({ queryKey: teamsKeys.list, queryFn: listTeams });
}
