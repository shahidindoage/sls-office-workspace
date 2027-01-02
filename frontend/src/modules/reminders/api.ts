import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, apiFetchWithMeta, toQuery, type PageMeta } from "@/lib/api";

export type ReminderKind = "CALL" | "EMAIL" | "MEETING" | "FOLLOW_UP" | "DIARY";
export type ReminderStatus = "PENDING" | "ACKNOWLEDGED" | "DONE" | "DECLINED";

export const KIND_LABELS: Record<ReminderKind, string> = {
  CALL: "Call",
  EMAIL: "E-mail",
  MEETING: "Meeting",
  FOLLOW_UP: "Follow-up",
  DIARY: "Diary",
};
export const STATUS_LABELS: Record<ReminderStatus, string> = {
  PENDING: "Pending",
  ACKNOWLEDGED: "Acknowledged",
  DONE: "Done",
  DECLINED: "Declined",
};
/** Reminders of these kinds are about a task and must link to one. */
export const TASK_KINDS: ReminderKind[] = ["CALL", "EMAIL", "MEETING", "FOLLOW_UP"];

export interface Reminder {
  id: string;
  ownerId: string;
  owner: string;
  title: string;
  kind: ReminderKind;
  remindAt: string | null;
  /** "2027-01-05 15:30" in IST. */
  remindAtIst: string | null;
  taskId: string | null;
  task: { id: string; taskNo: string; title: string; stage: string } | null;
  clientId: string | null;
  client: { id: string; clientCode: string; legalName: string } | null;
  status: ReminderStatus;
  outcomeNote: string | null;
  needsScheduling: boolean;
  notified: boolean;
  createdAt: string;
}

/** A reminder due in the week, as My Day shows it. */
export interface DayReminder {
  id: string;
  title: string;
  kind: ReminderKind;
  status: ReminderStatus;
  remindAtIst: string | null;
  taskId: string | null;
}

export interface ReminderListParams {
  page?: number;
  pageSize?: number;
  open?: boolean;
  status?: ReminderStatus;
  kind?: ReminderKind;
  taskId?: string;
  clientId?: string;
  from?: string;
  to?: string;
}

export interface ReminderInput {
  title: string;
  kind: ReminderKind;
  /** "YYYY-MM-DD HH:MM" in IST; null for the to-schedule queue. */
  remindAt: string | null;
  taskId: string | null;
  clientId: string | null;
  needsScheduling: boolean;
}

export const reminderKeys = {
  all: ["reminders"] as const,
  list: (params: ReminderListParams) => ["reminders", "list", params] as const,
  toSchedule: ["reminders", "to-schedule"] as const,
};

export function useReminders(params: ReminderListParams = {}) {
  return useQuery({
    queryKey: reminderKeys.list(params),
    queryFn: () => apiFetchWithMeta<Reminder[], PageMeta>(`/reminders${toQuery(params as Record<string, string | number | boolean | null | undefined>)}`),
  });
}

export function useToSchedule() {
  return useQuery({ queryKey: reminderKeys.toSchedule, queryFn: () => apiFetch<Reminder[]>("/reminders/to-schedule") });
}

interface Action {
  path: string;
  method: "POST" | "PATCH" | "DELETE";
  body?: Record<string, unknown>;
}

/** One mutation for every change: on success the reminder lists and My Day are refetched. */
export function useReminderAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ path, method, body }: Action) => apiFetch<unknown>(path, { method, ...(body ? { body } : {}) }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reminderKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["myday"] });
    },
  });
}

/** The value of a datetime-local input is "YYYY-MM-DDTHH:MM" in the browser's clock; the API takes "YYYY-MM-DD HH:MM" in IST. */
export const toIstInput = (value: string) => value.replace("T", " ");
export const fromIstInput = (value: string | null) => (value ? value.replace(" ", "T") : "");
