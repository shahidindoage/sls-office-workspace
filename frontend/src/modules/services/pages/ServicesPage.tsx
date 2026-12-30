import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Layers, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { apiErrorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import {
  FREQUENCY_LABELS,
  SERVICE_FREQUENCIES,
  createService,
  deleteService,
  servicesKeys,
  updateService,
  useServices,
  type Service,
  type ServiceFrequency,
} from "../api";

const inputClass = "h-10 rounded-full border-black/15 bg-secondary/60 px-[13px] text-[13.5px] shadow-none focus-visible:bg-white focus-visible:ring-sls-lime";
const selectClass = "h-10 rounded-full border-black/15 bg-white text-[13.5px] shadow-none focus-visible:ring-sls-lime";

function StatCard({ value, label, note }: { value: string | number; label: string; note: string }) {
  return (
    <div className="rounded-[14px] border border-black/10 bg-card px-[18px] pb-[15px] pt-4">
      <div className="text-[30px] font-semibold leading-[1.1]">{value}</div>
      <div className="mt-[9px] text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{label}</div>
      <div className="mt-[3px] text-[12.5px] text-muted-foreground">{note}</div>
    </div>
  );
}

function FrequencyChip({ frequency }: { frequency: ServiceFrequency }) {
  const styles: Record<ServiceFrequency, string> = {
    MONTHLY: "bg-black text-sls-lime",
    QUARTERLY: "bg-sls-lime/30 text-black",
    YEARLY: "bg-secondary text-secondary-foreground",
    ADHOC: "border border-black/15 bg-white text-muted-foreground",
  };
  return (
    <span className={cn("inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-[11px] py-1 text-xs font-semibold", styles[frequency])}>
      {FREQUENCY_LABELS[frequency]}
    </span>
  );
}

/** `id` is null while adding a service. */
interface ServiceDraft {
  id: string | null;
  code: string;
  name: string;
  frequency: ServiceFrequency;
}

const emptyDraft: ServiceDraft = { id: null, code: "", name: "", frequency: "MONTHLY" };

export function ServicesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canManage = user?.role === "PARTNER" || user?.role === "HR_ADMIN";

  const servicesQuery = useServices();
  const [draft, setDraft] = useState<ServiceDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [frequency, setFrequency] = useState<"" | ServiceFrequency>("");
  const [page, setPage] = useState(1);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: servicesKeys.all });
  };

  const saveMutation = useMutation({
    mutationFn: (values: ServiceDraft) =>
      values.id
        ? updateService(values.id, { name: values.name.trim(), frequency: values.frequency })
        : createService({
            code: values.code.trim().toUpperCase(),
            name: values.name.trim(),
            frequency: values.frequency,
          }),
    onSuccess: async () => {
      await refresh();
      setDraft(null);
      setError(null);
    },
    onError: (err) => setError(apiErrorText(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteService(id),
    onSuccess: async () => {
      await refresh();
      setError(null);
    },
    onError: (err) => setError(apiErrorText(err)),
  });

  const services = servicesQuery.data?.data ?? [];

  const stats = servicesQuery.isSuccess
    ? {
        total: services.length,
        monthly: services.filter((s) => s.frequency === "MONTHLY").length,
        quarterly: services.filter((s) => s.frequency === "QUARTERLY").length,
        yearly: services.filter((s) => s.frequency === "YEARLY").length,
        adhoc: services.filter((s) => s.frequency === "ADHOC").length,
      }
    : null;

  const filtered = services.filter((s) => {
    if (frequency && s.frequency !== frequency) return false;
    const q = search.trim().toLowerCase();
    if (q && !s.name.toLowerCase().includes(q) && !s.code.toLowerCase().includes(q)) return false;
    return true;
  });
  const PAGE_SIZE = 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedServices = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const hasFilters = Boolean(search || frequency);
  const clearFilters = () => { setSearch(""); setFrequency(""); setPage(1); };

  const startCreate = () => {
    setError(null);
    setDraft(emptyDraft);
  };

  const startEdit = (service: Service) => {
    setError(null);
    setDraft({ id: service.id, code: service.code, name: service.name, frequency: service.frequency });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (draft) saveMutation.mutate(draft);
  };

  const confirmDelete = (service: Service) => {
    if (window.confirm(`Delete service "${service.name}"?`)) deleteMutation.mutate(service.id);
  };

  const th = "whitespace-nowrap border-b border-black/10 bg-secondary/70 px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground";
  const td = "border-b border-black/10 px-4 py-[13px] align-middle";
  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span aria-hidden="true" className="mb-3 block h-[3px] w-[42px] bg-sls-lime" />
          <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">Services</h1>
          <p className="mt-[7px] text-[14.5px] text-muted-foreground">The service catalogue used for clients, recurring work and templates.</p>
        </div>
        {canManage && !draft ? (
          <div className="pt-1">
            <Button size="sm" onClick={startCreate} className="h-9 rounded-full bg-black px-4 text-sm text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime">
              <Plus className="size-4" /> Add service
            </Button>
          </div>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="mt-4 rounded-[12px] border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-[13.5px] text-destructive">{error}</p>
      ) : null}

      {stats ? (
        <div className="mb-5 mt-6 grid grid-cols-2 gap-[14px] lg:grid-cols-4">
          <StatCard value={stats.total} label="Total services" note="in the catalogue" />
          <StatCard value={stats.monthly} label="Monthly" note="every month" />
          <StatCard value={stats.quarterly} label="Quarterly" note="every three months" />
          <StatCard value={stats.yearly + stats.adhoc} label="Yearly & ad hoc" note={`${stats.yearly} yearly · ${stats.adhoc} ad hoc`} />
        </div>
      ) : null}

      <Dialog
        open={!!draft}
        onClose={() => { if (!saveMutation.isPending) setDraft(null); }}
        title={draft?.id ? `Edit ${draft.name || "service"}` : "Add service"}
        description={draft?.id ? "The service code cannot be changed." : "Add a service to the catalogue used for clients, recurring work and templates."}
      >
        {draft ? (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Field
              label="Code"
              htmlFor="serviceCode"
              hint={draft.id ? "The code cannot be changed after creation." : "Letters, digits or underscores, e.g. GST or IT_AUDIT."}
            >
              <Input
                id="serviceCode"
                value={draft.code}
                onChange={(event) => setDraft({ ...draft, code: event.target.value })}
                placeholder="e.g. GST"
                maxLength={20}
                pattern="[A-Za-z][A-Za-z0-9_]{0,19}"
                disabled={!!draft.id}
                autoFocus={!draft.id}
                required
                className={inputClass}
              />
            </Field>
            <Field label="Name" htmlFor="serviceName">
              <Input
                id="serviceName"
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                placeholder="e.g. GST Returns"
                maxLength={80}
                required
                autoFocus={!!draft.id}
                className={inputClass}
              />
            </Field>
            <Field label="Frequency" htmlFor="serviceFrequency">
              <Select
                id="serviceFrequency"
                value={draft.frequency}
                onChange={(event) => setDraft({ ...draft, frequency: event.target.value as ServiceFrequency })}
                className={selectClass}
              >
                {SERVICE_FREQUENCIES.map((f) => (
                  <option key={f} value={f}>{FREQUENCY_LABELS[f]}</option>
                ))}
              </Select>
            </Field>
            {error ? (
              <p role="alert" className="rounded-[12px] border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-[13.5px] text-destructive">{error}</p>
            ) : null}
            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-black/10 pt-4">
              <Button type="button" variant="outline" onClick={() => setDraft(null)} disabled={saveMutation.isPending} className="h-10 rounded-full border-black/20 px-4 text-[13.5px] hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">Cancel</Button>
              <Button type="submit" disabled={saveMutation.isPending} className="h-10 rounded-full bg-black px-5 text-[13.5px] text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime">
                {saveMutation.isPending ? "Saving…" : draft.id ? "Save changes" : "Add service"}
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>

      {servicesQuery.isPending ? <LoadingState label="Loading services…" skeletonOnly /> : null}

      {servicesQuery.isError ? (
        <div className="rounded-[14px] border border-black/10 bg-card p-5">
          <EmptyState title="Could not load services" description={apiErrorText(servicesQuery.error)} />
        </div>
      ) : null}

      {servicesQuery.isSuccess && services.length === 0 && !draft ? (
        <div className="rounded-[14px] border border-black/10 bg-card px-5 py-[58px] text-center">
          <Layers className="mx-auto size-[34px] text-muted-foreground" />
          <h2 className="mt-3.5 text-lg font-semibold">No services yet</h2>
          <p className="mt-1.5 text-[13.5px] text-muted-foreground">Add the first service to your catalogue.</p>
          {canManage ? (
            <Button size="sm" onClick={startCreate} className="mt-4 h-9 rounded-full bg-black px-4 text-sm text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime">
              <Plus className="size-4" /> Add service
            </Button>
          ) : null}
        </div>
      ) : null}

      {services.length > 0 ? (
        <>
          <div className="mb-3 grid grid-cols-1 gap-[10px] rounded-[14px] border border-black/10 bg-card p-3 sm:grid-cols-[minmax(220px,1fr)_200px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-[13px] top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Search services" placeholder="Search by name or code…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="h-10 rounded-full border-black/15 bg-secondary/60 pl-[38px] pr-9 text-[13.5px] shadow-none focus-visible:bg-white focus-visible:ring-sls-lime" />
              {search ? <button type="button" aria-label="Clear search" onClick={() => { setSearch(""); setPage(1); }} className="absolute right-[9px] top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"><X className="size-3.5" /></button> : null}
            </div>
            <Select aria-label="Filter by frequency" value={frequency} onChange={(e) => { setFrequency(e.target.value as "" | ServiceFrequency); setPage(1); }} className={selectClass}>
              <option value="">All frequencies</option>
              {SERVICE_FREQUENCIES.map((f) => <option key={f} value={f}>{FREQUENCY_LABELS[f]}</option>)}
            </Select>
          </div>

          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-[13px] tabular-nums text-muted-foreground">{hasFilters ? `Showing ${pagedServices.length} of ${filtered.length} (filtered from ${services.length}) services` : `Showing ${pagedServices.length} of ${services.length} services`}</span>
            <span className="text-[12.5px] text-muted-foreground">Sorted by code</span>
          </div>

          {hasFilters ? <button type="button" onClick={clearFilters} className="mb-4 self-start text-[13px] font-medium text-black hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime">Clear all filters</button> : null}

          {filtered.length === 0 ? (
            <div className="rounded-[14px] border border-black/10 bg-card px-5 py-[58px] text-center">
              <Layers className="mx-auto size-[34px] text-muted-foreground" />
              <h2 className="mt-3.5 text-lg font-semibold">No services match</h2>
              <p className="mt-1.5 text-[13.5px] text-muted-foreground">Try a different search term or clear the filters.</p>
              <Button variant="outline" size="sm" onClick={clearFilters} className="mt-4 h-9 rounded-full border-black/20 hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">Clear filters</Button>
            </div>
          ) : (
            <>
              <ul className="flex flex-col gap-3 md:hidden">
                {pagedServices.map((service) => (
                  <li key={service.id} className="rounded-[14px] border border-black/10 bg-card p-4">
                    <div className="flex items-start gap-3">
                      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-black font-mono text-[11px] font-semibold text-sls-lime">
                        {service.code}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-semibold leading-snug">{service.name}</p>
                        <p className="mt-0.5 font-mono text-[12px] text-muted-foreground">{service.code}</p>
                      </div>
                      <FrequencyChip frequency={service.frequency} />
                    </div>
                    {canManage ? (
                      <div className="mt-3 flex justify-end gap-1.5 border-t border-dashed border-black/15 pt-3">
                        <Button variant="outline" size="sm" onClick={() => startEdit(service)} disabled={!!draft} className="h-8 rounded-full border-black/20 px-2.5 text-xs hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">
                          <Pencil className="size-3.5" /> Edit
                        </Button>
                        <Button variant="outline" size="sm" disabled={deleteMutation.isPending} onClick={() => confirmDelete(service)} className="h-8 rounded-full border-black/20 px-2.5 text-xs hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">
                          <Trash2 className="size-3.5" /> Delete
                        </Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>

              <div className="hidden overflow-hidden rounded-[14px] border border-black/10 bg-card md:block">
                <div className="no-scrollbar overflow-x-auto">
                  <table aria-label="Services list" className="w-full min-w-[700px] border-collapse">
                    <thead>
                      <tr>
                        <th className={th}>Code</th>
                        <th className={th}>Name</th>
                        <th className={th}>Frequency</th>
                        {canManage ? <th className={cn(th, "text-right")}>Actions</th> : null}
                      </tr>
                    </thead>
                    <tbody>
                      {pagedServices.map((service) => (
                        <tr key={service.id} className="transition-colors hover:bg-sls-lime/[0.07]">
                          <td className={td}>
                            <span className="inline-flex items-center rounded-full bg-black px-2.5 py-1 font-mono text-[12px] font-semibold tracking-[0.02em] text-sls-lime">{service.code}</span>
                          </td>
                          <td className={cn(td, "text-[14.5px] font-medium text-secondary-foreground")}>{service.name}</td>
                          <td className={td}><FrequencyChip frequency={service.frequency} /></td>
                          {canManage ? (
                            <td className={cn(td, "text-right")}>
                              <span className="inline-flex items-center justify-end gap-1.5">
                                <Button variant="outline" size="sm" onClick={() => startEdit(service)} disabled={!!draft} className="h-8 rounded-full border-black/20 px-2.5 text-xs hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">
                                  <Pencil className="size-3.5" /> Edit
                                </Button>
                                <Button variant="outline" size="sm" disabled={deleteMutation.isPending} onClick={() => confirmDelete(service)} className="h-8 rounded-full border-black/20 px-2.5 text-xs hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">
                                  <Trash2 className="size-3.5" /> Delete
                                </Button>
                              </span>
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {filtered.length > 0 ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-black/10 bg-white px-4 py-3">
                  <span className="text-[13px] tabular-nums text-muted-foreground">Showing {pagedServices.length} of {filtered.length} services · Page {currentPage} of {totalPages}</span>
                  <div className="flex items-center gap-1.5">
                    <button type="button" aria-label="Previous page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} className="grid size-8 place-items-center rounded-full border border-black/15 bg-white text-secondary-foreground transition-colors hover:border-sls-lime hover:bg-sls-lime/15 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime disabled:opacity-40"><ChevronLeft className="size-3.5" /></button>
                    <button type="button" aria-label="Next page" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)} className="grid size-8 place-items-center rounded-full border border-black/15 bg-white text-secondary-foreground transition-colors hover:border-sls-lime hover:bg-sls-lime/15 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime disabled:opacity-40"><ChevronRight className="size-3.5" /></button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </>
      ) : null}
    </div>
  );
}