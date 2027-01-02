import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Link2, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/lib/auth";
import { apiErrorText } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useServices } from "@/modules/services/api";
import {
  generatePeriod,
  recurringKeys,
  useRecurring,
  useRecurringAction,
  useRecurringQueries,
  type RecurringQuery,
  type RecurringRecord,
  type RecurringStatus,
} from "../api";
import { CheckpointBadge, StatusBadge } from "../components/StateBadges";

const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;

function currentPeriod() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

const recordLabel = (record: RecurringRecord) =>
  `${record.serviceCode} · ${record.periodKey} · ${record.client.legalName}`;

const thClass = "whitespace-nowrap pb-2.5 pr-3 font-semibold";
const tdClass = "py-2.5 pr-3 align-top";

export function RecurringPage() {
  const { user } = useAuth();
  const canGenerate = user?.role === "PARTNER" || user?.role === "MANAGER_TL";
  const canUpdate = user?.role !== "HR_ADMIN";

  const [serviceCode, setServiceCode] = useState("");
  const [periodKey, setPeriodKey] = useState(currentPeriod());
  const [status, setStatus] = useState<"" | RecurringStatus>("");
  const [pendingOnly, setPendingOnly] = useState(false);
  const [overdue, setOverdue] = useState(false);
  const [page, setPage] = useState(1);

  const params = {
    page,
    pageSize: 25,
    serviceCode: serviceCode || undefined,
    periodKey: periodKey.trim() || undefined,
    status: status || undefined,
    pendingOnly: pendingOnly || undefined,
    overdue: overdue || undefined,
  };
  const query = useRecurring(params);
  const services = useServices();
  const items = query.data?.data ?? [];
  const meta = query.data?.meta;

  // An earlier month than the current one is worth a second look (free-text keys like FY2026-27 are not compared).
  const isEarlierPeriod = MONTH_KEY.test(periodKey.trim()) && periodKey.trim() < currentPeriod();

  // Columns = checkpoints in order; rows generated from an older checklist version leave later cells empty.
  const columnCount = items.reduce((max, item) => Math.max(max, item.checkpoints.length), 0);
  const columnTitle = (index: number) =>
    items.find((item) => item.checkpoints[index])?.checkpoints[index].title ?? `Checkpoint ${index + 1}`;

  const resetPage = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
  };

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5">
      <div>
        <span aria-hidden="true" className="mb-3.5 block h-[3px] w-[42px] bg-sls-lime" />
        <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">Recurring Work</h1>
        <p className="mt-[7px] text-[14.5px] text-muted-foreground">
          Period-based compliance checklists for each client, service and period.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-2.5">
        <Field label="Service" htmlFor="recurring-service" className="w-40">
          <Select id="recurring-service" value={serviceCode} onChange={(event) => resetPage(setServiceCode)(event.target.value)}>
            <option value="">All services</option>
            {(services.data?.data ?? []).map((service) => (
              <option key={service.id} value={service.code}>{service.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Period" htmlFor="recurring-period" className="w-36" hint="e.g. 2027-01 or FY2026-27">
          <Input id="recurring-period" value={periodKey} maxLength={20} onChange={(event) => resetPage(setPeriodKey)(event.target.value)} />
        </Field>
        <Field label="Status" htmlFor="recurring-status" className="w-40">
          <Select id="recurring-status" value={status} onChange={(event) => resetPage(setStatus)(event.target.value as "" | RecurringStatus)}>
            <option value="">Any status</option>
            <option value="PENDING">Pending</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="IN_REVIEW">In review</option>
            <option value="EVIDENCE">Evidence pending</option>
            <option value="COMPLETED">Completed</option>
          </Select>
        </Field>
        <label className="flex h-9 items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-black" checked={pendingOnly} onChange={(event) => resetPage(setPendingOnly)(event.target.checked)} />
          Pending only
        </label>
        <label className="flex h-9 items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-black" checked={overdue} onChange={(event) => resetPage(setOverdue)(event.target.checked)} />
          Overdue
        </label>
        {canGenerate ? <GenerateDialog defaultService={serviceCode} defaultPeriod={periodKey.trim()} /> : null}
      </div>

      {isEarlierPeriod ? (
        <p className="rounded-[12px] border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-800" role="status">
          {periodKey.trim()} is an earlier period than {currentPeriod()}. Records left open here still need to be closed.
        </p>
      ) : null}

      <section className="overflow-hidden rounded-[14px] border border-black/10 bg-card" aria-label="Checkpoint matrix">
        {query.isPending ? (
          <LoadingState label="Loading records…" />
        ) : query.isError ? (
          <p className="m-4 rounded-[12px] border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive" role="alert">
            {apiErrorText(query.error)}
          </p>
        ) : items.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={ClipboardList}
              title="No records for this selection"
              description={canGenerate ? "Generate the period to create a record for every client that has the service." : "A Team Lead or Partner generates the period; records assigned to you then appear here."}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[52rem] text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-black/10 text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                  <th scope="col" className={thClass}>Client</th>
                  <th scope="col" className={thClass}>Assignee</th>
                  <th scope="col" className={thClass}>Due date</th>
                  <th scope="col" className={thClass}>Done</th>
                  {Array.from({ length: columnCount }, (_, index) => (
                    <th scope="col" key={index} className="whitespace-nowrap px-2 py-2.5 text-[12px] font-semibold normal-case tracking-normal text-foreground">
                      {index + 1}. {columnTitle(index)}
                    </th>
                  ))}
                  <th scope="col" className={cn(thClass, "pl-2")}>Status</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b border-black/5 last:border-b-0">
                    <td className={tdClass}>
                      <Link to={`/recurring/${item.id}`} className="font-medium hover:underline">{item.client.legalName}</Link>
                      <div className="text-xs text-muted-foreground">
                        {item.serviceCode} · {item.periodKey}
                        {item.registration ? ` · ${item.registration.type} ${item.registration.number}` : ""}
                      </div>
                    </td>
                    <td className={tdClass}>{item.assignee?.fullName ?? "—"}</td>
                    <td className={cn(tdClass, item.overdue && "font-semibold text-destructive")}>
                      {item.dueDate ?? "—"}
                      {item.dueDate ? <span className="block text-xs font-normal text-muted-foreground">unverified</span> : null}
                    </td>
                    <td className={tdClass}>{item.progress.done}/{item.progress.total}</td>
                    {Array.from({ length: columnCount }, (_, index) => (
                      <td key={index} className="px-2 py-2.5 align-top">
                        {item.checkpoints[index] ? <CheckpointBadge state={item.checkpoints[index].state} /> : "—"}
                      </td>
                    ))}
                    <td className={cn(tdClass, "pl-2")}><StatusBadge status={item.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {meta && meta.totalPages > 1 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/10 px-4 py-2.5 text-[13px]">
            <span className="text-muted-foreground">Page {meta.page} of {meta.totalPages} · {meta.total} record{meta.total === 1 ? "" : "s"}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="rounded-full border-black/20 focus-visible:ring-sls-lime" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</Button>
              <Button variant="outline" size="sm" className="rounded-full border-black/20 focus-visible:ring-sls-lime" disabled={page >= meta.totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button>
            </div>
          </div>
        ) : null}
      </section>

      <QueryRegister records={items} canUpdate={Boolean(canUpdate)} />
    </div>
  );
}

/** Creates the period's records for every applicable client; running it again adds nothing. */
function GenerateDialog({ defaultService, defaultPeriod }: { defaultService: string; defaultPeriod: string }) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const services = useServices();
  const [open, setOpen] = useState(false);
  const [serviceCode, setServiceCode] = useState(defaultService);
  const [periodKey, setPeriodKey] = useState(defaultPeriod);
  const [dueDate, setDueDate] = useState("");

  const generate = useMutation({
    mutationFn: generatePeriod,
    onSuccess: (result) => {
      showToast(`Created ${result.created} record${result.created === 1 ? "" : "s"} (checklist v${result.templateVersion}). ${result.skipped} of ${result.applicable} applicable client${result.applicable === 1 ? "" : "s"} already had the period.`, "success");
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: recurringKeys.all });
    },
    onError: (error) => showToast(apiErrorText(error, "Could not generate the period.")),
  });

  const openFresh = () => {
    setServiceCode(defaultService);
    setPeriodKey(defaultPeriod);
    setDueDate("");
    setOpen(true);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    generate.mutate({ serviceCode, periodKey: periodKey.trim(), ...(dueDate ? { dueDate } : {}) });
  };

  return (
    <>
      <Button className="ml-auto rounded-full focus-visible:ring-sls-lime" onClick={openFresh}>Generate period…</Button>
      <Dialog
        open={open}
        onClose={() => { if (!generate.isPending) setOpen(false); }}
        title="Generate a period"
        description="Creates one record for every active client that has the service. Clients that already have the period are skipped, so running it twice adds nothing."
      >
        <form onSubmit={submit} className="flex flex-col gap-3.5">
          <Field label="Service" htmlFor="generate-service">
            <Select id="generate-service" value={serviceCode} required onChange={(event) => setServiceCode(event.target.value)}>
              <option value="" disabled>Choose a service</option>
              {(services.data?.data ?? []).map((service) => (
                <option key={service.id} value={service.code}>{service.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Period" htmlFor="generate-period" hint="e.g. 2027-01 or FY2026-27">
            <Input id="generate-period" value={periodKey} required maxLength={20} onChange={(event) => setPeriodKey(event.target.value)} />
          </Field>
          <Field label="Due date (optional)" htmlFor="generate-due" hint="Typed in by hand, so it is saved as unverified until due dates come from the Compliance Calendar.">
            <Input id="generate-due" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" className="rounded-full border-black/20" disabled={generate.isPending} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" className="rounded-full focus-visible:ring-sls-lime" disabled={generate.isPending || !serviceCode || !periodKey.trim()}>
              {generate.isPending ? "Generating…" : "Generate"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

function QueryRegister({ records, canUpdate }: { records: RecurringRecord[]; canUpdate: boolean }) {
  const { showToast } = useToast();
  const action = useRecurringAction();
  const [status, setStatus] = useState<"OPEN" | "CLOSED">("OPEN");
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const [recordId, setRecordId] = useState("");
  const [description, setDescription] = useState("");
  const [closing, setClosing] = useState<RecurringQuery | null>(null);
  const [resolution, setResolution] = useState("");
  const [carrying, setCarrying] = useState<RecurringQuery | null>(null);
  const [targetRecordId, setTargetRecordId] = useState("");

  const params = { status, page, pageSize: 25 };
  const query = useRecurringQueries(params);
  const queries = query.data?.data ?? [];
  const meta = query.data?.meta;
  // Records of the same client, to carry a query to the next period's record.
  const targets = useRecurring({ clientId: carrying?.client.id, pageSize: 50 }, carrying !== null);

  const run = (request: Parameters<typeof action.mutate>[0], successMessage: string, after?: () => void) => {
    action.mutate(request, {
      onSuccess: () => {
        showToast(successMessage, "success");
        after?.();
      },
      onError: (error) => showToast(apiErrorText(error, "Could not save the query.")),
    });
  };
  const fail = (error: unknown) => showToast(apiErrorText(error, "Could not save the query."));

  const targetOptions = (targets.data?.data ?? []).filter((item) => item.id !== carrying?.record?.id);

  return (
    <section className="rounded-[14px] border border-black/10 bg-card p-4 sm:p-5" aria-label="Query register">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Query register</h2>
          <p className="mt-1.5 text-[13px] text-muted-foreground">Open questions on a client's work. Carry one to the next period while it waits.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Query status"
            className="w-36"
            value={status}
            onChange={(event) => { setStatus(event.target.value as "OPEN" | "CLOSED"); setPage(1); }}
          >
            <option value="OPEN">Open</option>
            <option value="CLOSED">Closed</option>
          </Select>
          {canUpdate ? (
            <Button variant="outline" size="sm" className="rounded-full border-black/20 hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime" onClick={() => setAddOpen(true)}>
              <Plus className="size-4" /> Add query
            </Button>
          ) : null}
        </div>
      </div>

      {query.isPending ? (
        <LoadingState label="Loading queries…" />
      ) : query.isError ? (
        <p className="mt-3 text-sm text-destructive" role="alert">{apiErrorText(query.error)}</p>
      ) : queries.length === 0 ? (
        <p className="mt-4 rounded-[12px] border border-dashed border-black/15 px-4 py-3 text-sm text-muted-foreground">
          {status === "OPEN" ? "No open queries." : "No closed queries yet."}
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-black/10 text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                <th scope="col" className={thClass}>Client</th>
                <th scope="col" className={thClass}>Raised</th>
                <th scope="col" className={thClass}>Query</th>
                <th scope="col" className={thClass}>By</th>
                {canUpdate && status === "OPEN" ? <th scope="col" className={thClass}><span className="sr-only">Actions</span></th> : null}
              </tr>
            </thead>
            <tbody>
              {queries.map((item) => (
                <tr key={item.id} className="border-b border-black/5 last:border-b-0">
                  <td className={tdClass}>
                    <Link to={`/clients/${item.client.id}`} className="font-medium hover:underline">{item.client.legalName}</Link>
                    {item.resolution ? <div className="text-xs text-muted-foreground">{item.resolution}</div> : null}
                  </td>
                  <td className={tdClass}>
                    {item.raisedPeriod}
                    {item.record ? (
                      <Link to={`/recurring/${item.record.id}`} className="block text-xs text-muted-foreground hover:underline">
                        {item.record.serviceCode} · {item.record.periodKey}
                      </Link>
                    ) : null}
                  </td>
                  <td className={cn(tdClass, "min-w-16")}>{item.description}</td>
                  <td className={tdClass}>{item.raisedBy}</td>
                  {canUpdate && status === "OPEN" ? (
                    <td className={cn(tdClass, "whitespace-nowrap text-right")}>
                      <Button variant="outline" size="sm" className="rounded-full border-black/20 focus-visible:ring-sls-lime" disabled={action.isPending} onClick={() => { setResolution(""); setClosing(item); }}>
                        Close…
                      </Button>
                      <Button variant="outline" size="sm" className="ml-1 rounded-full border-black/20 focus-visible:ring-sls-lime" disabled={action.isPending} onClick={() => { setTargetRecordId(""); setCarrying(item); }}>
                        Carry…
                      </Button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {meta && meta.totalPages > 1 ? (
        <div className="flex items-center justify-between gap-2 border-t border-black/10 pt-2.5 text-[13px]">
          <span className="text-muted-foreground">Page {meta.page} of {meta.totalPages} · {meta.total}</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="rounded-full border-black/20 focus-visible:ring-sls-lime" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</Button>
            <Button variant="outline" size="sm" className="rounded-full border-black/20 focus-visible:ring-sls-lime" disabled={page >= meta.totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button>
          </div>
        </div>
      ) : null}

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} title="Add a query" description="Attach the question to one of the records in the current list.">
        <form
          className="flex flex-col gap-3.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!recordId) {
              showToast("Choose the record the query is about.");
              return;
            }
            run({ path: "/recurring-queries", method: "POST", body: { recordId, description: description.trim() } }, "Query added.", () => {
              setAddOpen(false); setDescription(""); setStatus("OPEN");
            });
          }}
        >
          <Field label="Record" htmlFor="query-record">
            <Select id="query-record" value={recordId} onChange={(event) => setRecordId(event.target.value)}>
              <option value="" disabled>Choose a record</option>
              {records.map((item) => (
                <option key={item.id} value={item.id}>{recordLabel(item)}</option>
              ))}
            </Select>
          </Field>
          <Field label="Query" htmlFor="query-description">
            <Textarea id="query-description" required maxLength={1000} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="rounded-full border-black/20" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" className="rounded-full focus-visible:ring-sls-lime" disabled={action.isPending || !recordId || !description.trim()}>Add query</Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={closing !== null} onClose={() => setClosing(null)} title="Close the query">
        <form
          className="flex flex-col gap-3.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!closing) return;
            run({ path: `/recurring-queries/${closing.id}/close`, method: "POST", body: { resolution: resolution.trim() || undefined } }, "Query closed.", () => setClosing(null));
          }}
        >
          <p className="text-sm">{closing?.description}</p>
          <Field label="Resolution (optional)" htmlFor="query-resolution">
            <Textarea id="query-resolution" maxLength={1000} rows={3} value={resolution} onChange={(event) => setResolution(event.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="rounded-full border-black/20" onClick={() => setClosing(null)}>Cancel</Button>
            <Button type="submit" className="rounded-full focus-visible:ring-sls-lime" disabled={action.isPending}>Close query</Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={carrying !== null} onClose={() => setCarrying(null)} title="Carry the query forward" description="Closes this query and opens the same question on the record of a later period.">
        {carrying ? (
          <form
            className="flex flex-col gap-3.5"
            onSubmit={(event) => {
              event.preventDefault();
              if (!carrying) return;
              action.mutate(
                { path: `/recurring-queries/${carrying.id}/carry`, method: "POST", body: { recordId: targetRecordId } },
                {
                  onSuccess: () => { showToast("Query carried forward.", "success"); setCarrying(null); },
                  onError: fail,
                },
              );
            }}
          >
            <p className="text-sm">{carrying.description}</p>
            {targetOptions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {targets.isPending ? "Loading records…" : "This client has no other record to carry the query to. Generate the next period first."}
              </p>
            ) : null}
            <Field label="Record of the next period" htmlFor="carry-record">
              <Select id="carry-record" value={targetRecordId} onChange={(event) => setTargetRecordId(event.target.value)}>
                <option value="" disabled>Choose a record</option>
                {targetOptions.map((item) => (
                  <option key={item.id} value={item.id}>{recordLabel(item)}</option>
                ))}
              </Select>
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" className="rounded-full border-black/20" onClick={() => setCarrying(null)}>Cancel</Button>
              <Button type="submit" className="rounded-full focus-visible:ring-sls-lime" disabled={action.isPending || !targetRecordId}>
                <Link2 className="size-4" /> Carry forward
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>
    </section>
  );
}
