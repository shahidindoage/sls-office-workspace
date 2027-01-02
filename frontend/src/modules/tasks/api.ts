import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, apiFetchWithMeta, toQuery, type PageMeta } from "@/lib/api";

export type TaskStage = "INTAKE" | "AWAITING_ACCEPTANCE" | "TODO" | "IN_PROGRESS" | "WAITING_FOR_CLIENT" | "IN_REVIEW" | "PARTNER_APPROVAL" | "READY_FOR_DELIVERY" | "CLOSED";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export interface TaskRecord { id: string; taskNo: string; title: string; description: string | null; client: { id: string; clientCode: string; legalName: string; status: string } | null; creator: { id: string; name: string }; assignee: { id: string; name: string; role: string }; reviewer: { id: string; name: string; role: string } | null; partner: { id: string; name: string } | null; stage: TaskStage; priority: TaskPriority; source: string; targetDate: string | null; needsPartnerApproval: boolean; parent: { id: string; taskNo: string; title: string; stage: TaskStage } | null; subtasks: { id: string; taskNo: string; title: string; stage: TaskStage; assignee: { id: string; name: string } }[]; openSubtaskCount: number; closedAt: string | null; reopenCount: number; createdAt: string; updatedAt: string; history: { fromStage: TaskStage | null; toStage: TaskStage; reason: string | null; at: string }[]; requirements: { id: string; description: string; provider: string; status: string; followUpDate: string | null }[]; comments: { id: string; body: string; author: { id: string; name: string }; createdAt: string }[]; }
export interface TaskListParams { page?: number; pageSize?: number; stage?: TaskStage; priority?: TaskPriority; overdue?: boolean; search?: string; clientId?: string; assigneeId?: string; }
export const taskKeys = { all: ["tasks"] as const, list: (params: TaskListParams) => ["tasks", params] as const, detail: (id: string) => ["task", id] as const };
export function useTasks(params: TaskListParams = {}) { return useQuery({ queryKey: taskKeys.list(params), queryFn: () => apiFetchWithMeta<TaskRecord[], PageMeta>(`/tasks${toQuery(params as Record<string, string | number | boolean | null | undefined>)}`) }); }
export function useTask(id: string) { return useQuery({ queryKey: taskKeys.detail(id), queryFn: () => apiFetch<TaskRecord>(`/tasks/${id}`), enabled: Boolean(id) }); }
export async function createTask(input: Record<string, unknown>) { return apiFetch<TaskRecord>("/tasks", { method: "POST", body: input }); }
export async function addTaskComment(taskId: string, body: string) {
  return apiFetch<{ id: string; body: string }>(`/tasks/${taskId}/comments`, { method: "POST", body: { body } });
}
export async function createSubtask(parentTaskId: string, input: { title: string; description?: string; priority: TaskPriority; clientId?: string }) {
  return apiFetch<TaskRecord>(`/tasks/${parentTaskId}/subtasks`, {
    method: "POST",
    body: { ...input, source: "INTERNAL" },
  });
}
export async function transitionTask(id: string, to: TaskStage, reason?: string) { return apiFetch<TaskRecord>(`/tasks/${id}/transition`, { method: "POST", body: { to, reason } }); }
export function useTaskMutation() { const qc = useQueryClient(); return useMutation({ mutationFn: ({ id, to, reason }: { id: string; to: TaskStage; reason?: string }) => transitionTask(id, to, reason), onSuccess: (_, input) => { void qc.invalidateQueries({ queryKey: taskKeys.all }); void qc.invalidateQueries({ queryKey: taskKeys.detail(input.id) }); } }); }
export const STAGE_LABELS: Record<TaskStage, string> = { INTAKE: "Intake", AWAITING_ACCEPTANCE: "Awaiting acceptance", TODO: "To do", IN_PROGRESS: "In progress", WAITING_FOR_CLIENT: "Waiting for client", IN_REVIEW: "In review", PARTNER_APPROVAL: "Partner approval", READY_FOR_DELIVERY: "Ready for delivery", CLOSED: "Closed" };
export const STAGES: TaskStage[] = ["INTAKE", "AWAITING_ACCEPTANCE", "TODO", "IN_PROGRESS", "WAITING_FOR_CLIENT", "IN_REVIEW", "PARTNER_APPROVAL", "READY_FOR_DELIVERY", "CLOSED"];

/** Client-side mirror of the server state machine, used to reject impossible drops early. */
export const LEGAL_TRANSITIONS: Record<TaskStage, readonly TaskStage[]> = {
  INTAKE: ["AWAITING_ACCEPTANCE"],
  AWAITING_ACCEPTANCE: ["TODO"],
  TODO: ["IN_PROGRESS"],
  IN_PROGRESS: ["WAITING_FOR_CLIENT", "IN_REVIEW"],
  WAITING_FOR_CLIENT: ["IN_PROGRESS", "IN_REVIEW"],
  // Ready for delivery is only allowed when needsPartnerApproval is false (the server returns 409 otherwise).
  IN_REVIEW: ["TODO", "IN_PROGRESS", "WAITING_FOR_CLIENT", "PARTNER_APPROVAL", "READY_FOR_DELIVERY"],
  PARTNER_APPROVAL: ["READY_FOR_DELIVERY", "IN_REVIEW"],
  READY_FOR_DELIVERY: ["CLOSED", "IN_REVIEW"],
  CLOSED: ["TODO"],
};
