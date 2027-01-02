import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import type { DayReminder } from "@/modules/reminders/api";

export type SourceType = "TASK" | "RECURRING" | "OTHER";
export type PlanBlockStatus = "PROPOSED" | "ACCEPTED" | "DECLINED" | "DONE";

export interface SourceInfo {
  label: string;
  link: string | null;
  state: string;
}

export interface PlanBlock {
  id: string;
  staffId: string;
  date: string;
  startTime: string | null;
  endTime: string | null;
  status: PlanBlockStatus;
  sourceType: SourceType;
  sourceId: string | null;
  note: string | null;
  source: SourceInfo;
  plannedBy: string;
  createdAt: string;
  /** Other live blocks of the same day that overlap this one. A warning, never a block. */
  overlaps: { id: string; startTime: string; endTime: string; label: string }[];
}

export interface Session {
  id: string;
  staffId: string;
  sourceType: SourceType;
  sourceId: string | null;
  blockId: string | null;
  startedAt: string;
  endedAt: string | null;
  minutes: number;
  kind: "TIMER" | "MANUAL";
  note: string | null;
  source: SourceInfo;
}

export interface DueItem {
  kind: "TASK" | "RECURRING";
  id: string;
  label: string;
  link: string;
  state: string;
  client: string | null;
  date: string | null;
  overdue: boolean;
}

export interface MyDay {
  week: string;
  dates: string[];
  today: string;
  staff: { id: string; fullName: string };
  isOwn: boolean;
  canEdit: boolean;
  workingHours: { start: string; end: string };
  holidays: { date: string; name: string }[];
  blocks: PlanBlock[];
  dueItems: DueItem[];
  sessions: Session[];
  running: Session | null;
  workload: { plannedMinutes: number; loggedMinutes: number };
  /** Reminders due in the week, shown as markers in the calendar (Module 2.1). */
  reminders: DayReminder[];
}

export interface Attention {
  overdue: DueItem[];
  reviews: DueItem[];
  acknowledgements: { id: string; link: string; label: string; from: string; reason: string }[];
  blockers: DueItem[];
  proposals: number;
  /** Open reminders whose time has passed. */
  reminders: { id: string; title: string; kind: string; taskId: string | null; remindAtIst: string | null; link: string }[];
}

export interface Proposal {
  id: string;
  type: "NEW" | "TIME_CHANGE";
  status: "PENDING" | "ACCEPTED" | "DECLINED";
  createdAt: string;
  proposedBy: string;
  proposedTo: { id: string; fullName: string };
  block: { id: string; date: string; startTime: string | null; endTime: string | null; source: SourceInfo };
  payload: { date: string; startTime: string | null; endTime: string | null; note: string | null; reason: string | null };
}

export interface WorkloadRow {
  id: string;
  fullName: string;
  role: string;
  teamName: string;
  plannedMinutes: number;
  loggedMinutes: number;
  running: boolean;
}

export const STATUS_LABELS: Record<PlanBlockStatus, string> = {
  PROPOSED: "Proposed",
  ACCEPTED: "Planned",
  DECLINED: "Declined",
  DONE: "Done",
};
export const SOURCE_LABELS: Record<SourceType, string> = { TASK: "To-do task", RECURRING: "Recurring", OTHER: "Other" };

export const myDayKeys = {
  all: ["myday"] as const,
  day: (week: string, staffId: string) => ["myday", "day", week, staffId] as const,
  attention: ["myday", "attention"] as const,
  proposals: ["myday", "proposals"] as const,
  workload: (week: string, teamId: string) => ["myday", "workload", week, teamId] as const,
};

export function useMyDay(week: string, staffId: string) {
  return useQuery({
    queryKey: myDayKeys.day(week, staffId),
    queryFn: () => apiFetch<MyDay>(`/my-day?week=${week}${staffId ? `&staffId=${staffId}` : ""}`),
    refetchInterval: 60_000,
  });
}

export function useAttention() {
  return useQuery({ queryKey: myDayKeys.attention, queryFn: () => apiFetch<Attention>("/attention") });
}

export function useProposals() {
  return useQuery({
    queryKey: myDayKeys.proposals,
    queryFn: () => apiFetch<{ incoming: Proposal[]; outgoing: Proposal[] }>("/proposals"),
  });
}

export function useWorkload(week: string, teamId: string) {
  return useQuery({
    queryKey: myDayKeys.workload(week, teamId),
    queryFn: () => apiFetch<{ week: string; dates: string[]; staff: WorkloadRow[] }>(`/workload?week=${week}${teamId ? `&teamId=${teamId}` : ""}`),
  });
}

interface Action {
  path: string;
  method: "POST" | "PATCH" | "DELETE";
  body?: Record<string, unknown>;
}

/** One mutation for every change: on success the week, attention, proposals and workload are refetched. */
export function useMyDayAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ path, method, body }: Action) => apiFetch<unknown>(path, { method, ...(body ? { body } : {}) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: myDayKeys.all }),
  });
}
