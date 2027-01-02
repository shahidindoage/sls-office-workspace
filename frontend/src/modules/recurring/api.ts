import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, apiFetchWithMeta, toQuery, type PageMeta } from "@/lib/api";

export type RecurringStatus = "PENDING" | "IN_PROGRESS" | "IN_REVIEW" | "EVIDENCE" | "COMPLETED";
export type CheckpointState = "PENDING" | "REVIEW" | "DONE" | "NA";
export type EvidenceType = "FILING_ACK" | "UDIN" | "DELIVERY";
export type QueryStatus = "OPEN" | "CLOSED";

export interface Checkpoint {
  id: string;
  seq: number;
  title: string;
  state: CheckpointState;
  needsEvidence: boolean;
  isCustom: boolean;
}

export interface RecurringRecord {
  id: string;
  serviceCode: string;
  periodKey: string;
  status: RecurringStatus;
  client: { id: string; clientCode: string; legalName: string; status: string };
  registration: { type: string; number: string } | null;
  assignee: { id: string; fullName: string } | null;
  reviewer: { id: string; fullName: string } | null;
  template: { version: number; name: string };
  dueDate: string | null;
  overdue: boolean;
  progress: { done: number; total: number };
  checkpoints: Checkpoint[];
  evidenceCount: number;
}

export interface RecurringDetail extends Omit<RecurringRecord, "checkpoints"> {
  createdAt: string;
  completedAt: string | null;
  checkpoints: (Checkpoint & { naReason: string | null; doneBy: string | null; doneAt: string | null })[];
  evidence: { id: string; type: EvidenceType; referenceNo: string; file: { id: string; title: string } | null; addedBy: string; createdAt: string }[];
  queries: { id: string; description: string; raisedPeriod: string; createdAt: string }[];
  /** What the signed-in user may do next; the service checks again on every call. */
  permissions: { edit: boolean; prepare: boolean; judge: boolean };
}

export interface RecurringTemplate {
  id: string;
  serviceCode: string;
  version: number;
  name: string;
  isActive: boolean;
  inUse: number;
  checkpoints: { id: string; seq: number; title: string; needsEvidence: boolean }[];
}

export interface RecurringQuery {
  id: string;
  description: string;
  raisedPeriod: string;
  status: QueryStatus;
  resolution: string | null;
  client: { id: string; clientCode: string; legalName: string };
  record: { id: string; serviceCode: string; periodKey: string } | null;
  raisedBy: string;
  createdAt: string;
}

export interface GenerateResult {
  created: number;
  applicable: number;
  skipped: number;
  templateVersion: number;
}

export const STATUS_LABELS: Record<RecurringStatus, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In progress",
  IN_REVIEW: "In review",
  EVIDENCE: "Evidence pending",
  COMPLETED: "Completed",
};
export const CHECKPOINT_LABELS: Record<CheckpointState, string> = {
  PENDING: "Pending",
  REVIEW: "Ready for review",
  DONE: "Done",
  NA: "N/A",
};
export const EVIDENCE_LABELS: Record<EvidenceType, string> = {
  FILING_ACK: "Filing acknowledgement",
  UDIN: "UDIN",
  DELIVERY: "Delivery note",
};

export interface RecurringListParams {
  page?: number;
  pageSize?: number;
  serviceCode?: string;
  periodKey?: string;
  clientId?: string;
  status?: RecurringStatus;
  pendingOnly?: boolean;
  overdue?: boolean;
  search?: string;
}

export interface RecurringQueryParams {
  page?: number;
  pageSize?: number;
  clientId?: string;
  recordId?: string;
  periodKey?: string;
  status?: QueryStatus;
}

export const recurringKeys = {
  all: ["recurring"] as const,
  list: (params: RecurringListParams) => ["recurring", "list", params] as const,
  detail: (id: string) => ["recurring", "detail", id] as const,
  templates: ["recurring", "templates"] as const,
  queries: (params: RecurringQueryParams) => ["recurring", "queries", params] as const,
};

export function useRecurring(params: RecurringListParams = {}, enabled = true) {
  return useQuery({
    queryKey: recurringKeys.list(params),
    queryFn: () =>
      apiFetchWithMeta<RecurringRecord[], PageMeta>(
        `/recurring${toQuery(params as Record<string, string | number | boolean | null | undefined>)}`,
      ),
    enabled,
  });
}

export function useRecurringDetail(id: string) {
  return useQuery({
    queryKey: recurringKeys.detail(id),
    queryFn: () => apiFetch<RecurringDetail>(`/recurring/${id}`),
    enabled: Boolean(id),
  });
}

export function useRecurringTemplates() {
  return useQuery({ queryKey: recurringKeys.templates, queryFn: () => apiFetch<RecurringTemplate[]>("/recurring-templates") });
}

export function useRecurringQueries(params: RecurringQueryParams = {}) {
  return useQuery({
    queryKey: recurringKeys.queries(params),
    queryFn: () =>
      apiFetchWithMeta<RecurringQuery[], PageMeta>(
        `/recurring-queries${toQuery(params as Record<string, string | number | boolean | null | undefined>)}`,
      ),
  });
}

interface Action {
  path: string;
  method: "POST" | "PATCH" | "DELETE";
  body?: Record<string, unknown>;
}

/** One mutation for every change: on success the record, list and query caches are refreshed. */
export function useRecurringAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ path, method, body }: Action) =>
      apiFetch<unknown>(path, { method, ...(body ? { body } : {}) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recurringKeys.all }),
  });
}

export function generatePeriod(body: { serviceCode: string; periodKey: string; dueDate?: string }) {
  return apiFetch<GenerateResult>("/recurring/generate", { method: "POST", body });
}
