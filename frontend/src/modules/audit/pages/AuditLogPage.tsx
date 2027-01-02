import { Download, ScrollText } from "lucide-react";
import { useState, type FormEvent } from "react";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { ROLE_LABELS, useAuth } from "@/lib/auth";
import { apiErrorText } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  useAuditExport,
  useAuditFacets,
  useAuditLog,
  type AuditEntry,
  type AuditFilters,
} from "../api";

const pretty = (value: string) => value.replace(/[_:.]+/g, " ");
const thClass = "whitespace-nowrap pb-2.5 pr-3 font-semibold";
const tdClass = "py-2.5 pr-3 align-top";

function ChangeSummary({ entry }: { entry: AuditEntry }) {
  if (entry.changes.length === 0) return <span className="text-muted-foreground">{entry.after ? "Created" : entry.before ? "Removed" : "Event"}</span>;
  return (
    <span className="block max-w-md">
      {entry.changes.slice(0, 3).map((change) => (
        <span key={change.field} className="block truncate">
          <span className="text-muted-foreground">{pretty(change.field)}:</span> {change.before} <span className="text-muted-foreground">→</span> {change.after}
        </span>
      ))}
      {entry.changes.length > 3 ? <span className="text-xs text-muted-foreground">+{entry.changes.length - 3} more</span> : null}
    </span>
  );
}

export function AuditLogPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isPartner = user?.role === "PARTNER";
  const facets = useAuditFacets();
  const exportCsv = useAuditExport();
  const [filters, setFilters] = useState<AuditFilters>({});
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AuditEntry | null>(null);
  const query = useAuditLog(filters, page);
  const items = query.data?.data ?? [];
  const meta = query.data?.meta;

  const set = (key: keyof AuditFilters) => (value: string) => {
    setFilters((current) => ({ ...current, [key]: value || undefined }));
    setPage(1);
  };
  const applySearch = (event: FormEvent) => {
    event.preventDefault();
    set("q")(search.trim());
  };
  const clear = () => {
    setFilters({});
    setSearch("");
    setPage(1);
  };

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5">
      <div>
        <span aria-hidden="true" className="mb-3.5 block h-[3px] w-[42px] bg-sls-lime" />
        <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">Audit Log</h1>
        <p className="mt-[7px] text-[14.5px] text-muted-foreground">
          Who changed what and when.{isPartner ? " Finance-scope entries are included." : " Finance-scope entries are visible to Partners only."}
        </p>
      </div>

      <form onSubmit={applySearch} className="flex flex-wrap items-end gap-2.5 rounded-[14px] border border-black/10 bg-card p-4">
        <Field label="Entity type" htmlFor="audit-entity" className="w-44">
          <Select id="audit-entity" value={filters.entityType ?? ""} onChange={(event) => set("entityType")(event.target.value)}>
            <option value="">All</option>
            {(facets.data?.entityTypes ?? []).map((type) => (
              <option key={type} value={type}>{pretty(type)}</option>
            ))}
          </Select>
        </Field>
        <Field label="Action" htmlFor="audit-action" className="w-56">
          <Select id="audit-action" value={filters.action ?? ""} onChange={(event) => set("action")(event.target.value)}>
            <option value="">All</option>
            {(facets.data?.actions ?? []).map((action) => (
              <option key={action} value={action}>{action}</option>
            ))}
          </Select>
        </Field>
        <Field label="By" htmlFor="audit-actor" className="w-48">
          <Select id="audit-actor" value={filters.actorUserId ?? ""} onChange={(event) => set("actorUserId")(event.target.value)}>
            <option value="">Anyone</option>
            {(facets.data?.actors ?? []).map((actor) => (
              <option key={actor.id} value={actor.id}>{actor.name} ({actor.loginId})</option>
            ))}
          </Select>
        </Field>
        <Field label="From" htmlFor="audit-from" className="w-36">
          <Input id="audit-from" type="date" value={filters.from ?? ""} onChange={(event) => set("from")(event.target.value)} />
        </Field>
        <Field label="To" htmlFor="audit-to" className="w-36">
          <Input id="audit-to" type="date" value={filters.to ?? ""} onChange={(event) => set("to")(event.target.value)} />
        </Field>
        {isPartner ? (
          <Field label="Scope" htmlFor="audit-scope" className="w-40">
            <Select id="audit-scope" value={filters.scope ?? ""} onChange={(event) => set("scope")(event.target.value)}>
              <option value="">Both</option>
              <option value="OPERATIONAL">Operational</option>
              <option value="FINANCE">Finance</option>
            </Select>
          </Field>
        ) : null}
        <Field label="Search" htmlFor="audit-search" className="w-52" hint="Entity id or action">
          <Input id="audit-search" value={search} maxLength={120} onChange={(event) => setSearch(event.target.value)} />
        </Field>
        <div className="flex gap-2">
          <Button type="submit" variant="outline" className="rounded-full border-black/20 focus-visible:ring-sls-lime">Search</Button>
          <Button type="button" variant="ghost" className="rounded-full focus-visible:ring-sls-lime" onClick={clear}>Clear</Button>
          <Button
            type="button"
            className="rounded-full focus-visible:ring-sls-lime"
            disabled={exportCsv.isPending}
            onClick={() => exportCsv.mutate(filters, { onError: (error) => showToast(apiErrorText(error, "The export failed.")) })}
          >
            <Download className="size-4" /> {exportCsv.isPending ? "Exporting…" : "Export CSV"}
          </Button>
        </div>
      </form>

      <section className="overflow-hidden rounded-[14px] border border-black/10 bg-card" aria-label="Audit entries">
        {query.isPending ? (
          <LoadingState label="Loading the log…" />
        ) : query.isError ? (
          <p className="m-4 rounded-[12px] border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive" role="alert">{apiErrorText(query.error)}</p>
        ) : items.length === 0 ? (
          <div className="p-4">
            <EmptyState icon={ScrollText} title="No entries for these filters" description="Widen the dates or clear the filters." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[56rem] text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-black/10 text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                  <th scope="col" className={thClass}>Time (IST)</th>
                  <th scope="col" className={thClass}>By</th>
                  <th scope="col" className={thClass}>Action</th>
                  <th scope="col" className={thClass}>Record</th>
                  <th scope="col" className={thClass}>Change</th>
                  <th scope="col" className={thClass}>Scope</th>
                </tr>
              </thead>
              <tbody>
                {items.map((entry) => (
                  <tr
                    key={entry.id}
                    className="cursor-pointer border-b border-black/5 last:border-b-0 hover:bg-black/[0.03]"
                    onClick={() => setSelected(entry)}
                  >
                    <td className={cn(tdClass, "whitespace-nowrap tabular-nums")}>{entry.atIst}</td>
                    <td className={cn(tdClass, "whitespace-nowrap")}>
                      {entry.actor?.name ?? "—"}
                      <span className="block text-xs text-muted-foreground">{entry.actor?.loginId ?? ""}{entry.actorRole ? ` · ${ROLE_LABELS[entry.actorRole as keyof typeof ROLE_LABELS] ?? entry.actorRole}` : ""}</span>
                    </td>
                    <td className={cn(tdClass, "whitespace-nowrap font-medium")}>{entry.action}</td>
                    <td className={tdClass}>
                      <span className="block max-w-[16rem] truncate">{entry.entityLabel ?? entry.entityId}</span>
                      <span className="block text-xs text-muted-foreground">{pretty(entry.entityType)}</span>
                    </td>
                    <td className={tdClass}><ChangeSummary entry={entry} /></td>
                    <td className={cn(tdClass, "whitespace-nowrap")}>
                      {entry.scope === "FINANCE" ? <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-800">Finance</span> : <span className="text-muted-foreground">Operational</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {meta && meta.totalPages > 1 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/10 px-4 py-2.5 text-[13px]">
            <span className="text-muted-foreground">Page {meta.page} of {meta.totalPages} · {meta.total} entries</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="rounded-full border-black/20 focus-visible:ring-sls-lime" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</Button>
              <Button variant="outline" size="sm" className="rounded-full border-black/20 focus-visible:ring-sls-lime" disabled={page >= meta.totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button>
            </div>
          </div>
        ) : null}
      </section>

      <Dialog open={selected !== null} onClose={() => setSelected(null)} title={selected?.action ?? "Entry"} description={selected ? `${selected.atIst} IST · ${selected.actor?.name ?? "unknown"} (${selected.actorRole ?? "—"})${selected.ip ? ` · ${selected.ip}` : ""}` : undefined}>
        {selected ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm">
              <span className="font-medium">{selected.entityLabel ?? selected.entityId}</span>
              <span className="ml-2 text-muted-foreground">{pretty(selected.entityType)} · {selected.entityId}</span>
            </p>
            {selected.changes.length > 0 ? (
              <table className="w-full text-left text-[13.5px]">
                <thead>
                  <tr className="border-b border-black/10 text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                    <th scope="col" className={thClass}>Field</th>
                    <th scope="col" className={thClass}>Before</th>
                    <th scope="col" className={thClass}>After</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.changes.map((change) => (
                    <tr key={change.field} className="border-b border-black/5 last:border-b-0">
                      <td className={cn(tdClass, "font-medium")}>{pretty(change.field)}</td>
                      <td className={cn(tdClass, "text-muted-foreground")}>{change.before}</td>
                      <td className={cn(tdClass, "bg-sls-lime/30 font-medium")}>{change.after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-sm text-muted-foreground">{selected.after ? "This entry recorded a new record or an event." : "This entry recorded a removal."}</p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Before</p>
                <pre className="max-h-64 overflow-auto rounded-[10px] bg-black/5 p-3 text-xs">{JSON.stringify(selected.before, null, 2) ?? "—"}</pre>
              </div>
              <div>
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">After</p>
                <pre className="max-h-64 overflow-auto rounded-[10px] bg-black/5 p-3 text-xs">{JSON.stringify(selected.after, null, 2) ?? "—"}</pre>
              </div>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
