import { useMutation, useQuery } from "@tanstack/react-query";
import { API_URL, apiFetch, apiFetchWithMeta, toQuery, type PageMeta } from "@/lib/api";

export type AuditScope = "OPERATIONAL" | "FINANCE";

export interface AuditChange {
  field: string;
  before: string;
  after: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  /** "yyyy-mm-dd hh:mm:ss" in IST. */
  atIst: string;
  actor: { id: string; loginId: string; name: string } | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string;
  entityLabel: string | null;
  scope: AuditScope;
  ip: string | null;
  before: unknown;
  after: unknown;
  /** Top-level keys whose value differs between before and after. */
  changes: AuditChange[];
}

export interface AuditFacets {
  entityTypes: string[];
  actions: string[];
  actors: { id: string; loginId: string; name: string }[];
}

export interface AuditFilters {
  entityType?: string;
  action?: string;
  actorUserId?: string;
  /** YYYY-MM-DD */
  from?: string;
  /** YYYY-MM-DD */
  to?: string;
  scope?: AuditScope;
  /** Part of an entity id or of an action name. */
  q?: string;
}

export const auditKeys = {
  all: ["audit"] as const,
  list: (filters: AuditFilters, page: number) => ["audit", "list", filters, page] as const,
  facets: ["audit", "facets"] as const,
};

function queryString(filters: AuditFilters, page?: number, pageSize = 25): string {
  return toQuery({
    entityType: filters.entityType,
    action: filters.action,
    actorUserId: filters.actorUserId,
    from: filters.from,
    to: filters.to,
    scope: filters.scope,
    q: filters.q,
    page,
    pageSize,
  });
}

export function useAuditLog(filters: AuditFilters, page: number) {
  return useQuery({
    queryKey: auditKeys.list(filters, page),
    queryFn: () => apiFetchWithMeta<AuditEntry[], PageMeta>(`/audit${queryString(filters, page)}`),
  });
}

export function useAuditFacets() {
  return useQuery({ queryKey: auditKeys.facets, queryFn: () => apiFetch<AuditFacets>("/audit/facets") });
}

/** Fetches the CSV with the session cookie and saves it through a temporary link. */
export function useAuditExport() {
  return useMutation({
    mutationFn: async (filters: AuditFilters) => {
      const response = await fetch(`${API_URL}/audit/export${queryString(filters)}`, { credentials: "include" });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(payload?.error?.message ?? "The export failed.");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    },
  });
}
