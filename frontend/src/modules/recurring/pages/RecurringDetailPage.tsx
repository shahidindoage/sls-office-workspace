import { ArrowLeft, CheckCircle2, FileCheck2, RotateCcw, Undo2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { apiErrorText } from "@/lib/api";
import { formatIst } from "@/lib/date";
import { cn } from "@/lib/utils";
import { useEntityFiles } from "@/modules/files/api";
import {
  CHECKPOINT_LABELS,
  EVIDENCE_LABELS,
  useRecurringAction,
  useRecurringDetail,
  type CheckpointState,
  type EvidenceType,
  type RecurringDetail,
} from "../api";
import { CheckpointBadge, StatusBadge } from "../components/StateBadges";

const EVIDENCE_TYPES: EvidenceType[] = ["FILING_ACK", "UDIN", "DELIVERY"];
const cardClass = "rounded-[14px] border border-black/10 bg-card p-4 sm:p-5";
const smallOutline = "rounded-full border-black/20 focus-visible:ring-sls-lime";

type Checkpoint = RecurringDetail["checkpoints"][number];

export function RecurringDetailPage() {
  const { id = "" } = useParams();
  const { showToast } = useToast();
  const action = useRecurringAction();
  const query = useRecurringDetail(id);
  const detail = query.data;
  const [customTitle, setCustomTitle] = useState("");
  const [notApplicable, setNotApplicable] = useState<Checkpoint | null>(null);
  const [reason, setReason] = useState("");
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnReason, setReturnReason] = useState("");
  const [queryText, setQueryText] = useState("");

  // What the signed-in user may do comes from the service; it checks again on every call.
  const editable = detail?.permissions.edit ?? false;
  const canPrepare = detail?.permissions.prepare ?? false;
  const canJudge = detail?.permissions.judge ?? false;
  const stillWorking = detail?.status === "PENDING" || detail?.status === "IN_PROGRESS";

  const run = (request: Parameters<typeof action.mutate>[0], successMessage: string, after?: () => void) => {
    action.mutate(request, {
      onSuccess: () => {
        showToast(successMessage, "success");
        after?.();
      },
      onError: (error) => showToast(apiErrorText(error, "Could not save the change.")),
    });
  };
  const setCheckpoint = (checkpoint: Checkpoint, state: CheckpointState, naReason?: string) =>
    run({ path: `/recurring/${id}/checkpoints/${checkpoint.id}`, method: "PATCH", body: { state, ...(naReason ? { naReason } : {}) } }, `${checkpoint.title}: ${CHECKPOINT_LABELS[state]}.`);
  const flow = (step: string, successMessage: string) =>
    run({ path: `/recurring/${id}/${step}`, method: "POST", ...(step === "return" ? { body: { reason: returnReason.trim() } } : {}) }, successMessage);

  if (query.isPending) return <LoadingState label="Loading record…" />;
  if (query.isError || !detail) {
    return (
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <p className="rounded-[14px] border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">
          {query.isError ? apiErrorText(query.error) : "Record not found."}
        </p>
        <Link to="/recurring" className="text-sm underline">Back to Recurring Work</Link>
      </div>
    );
  }

  const pendingCount = detail.checkpoints.filter((item) => item.state === "PENDING").length;

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5">
      <Link to="/recurring" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Recurring Work
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span aria-hidden="true" className="mb-3.5 block h-[3px] w-[42px] bg-sls-lime" />
          <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">{detail.serviceCode} · {detail.periodKey}</h1>
          <p className="mt-[7px] text-[14.5px] text-muted-foreground">
            <Link to={`/clients/${detail.client.id}`} className="font-medium text-foreground hover:underline">{detail.client.legalName}</Link>
            {detail.registration ? ` · ${detail.registration.type} ${detail.registration.number}` : ""}
            {` · ${detail.template.name} (v${detail.template.version})`}
          </p>
        </div>
        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <StatusBadge status={detail.status} />
          <p className={cn("text-[13px]", detail.overdue && "font-semibold text-destructive")}>
            Due {detail.dueDate ?? "date not set"}
            {detail.dueDate ? <span className="text-muted-foreground"> · unverified</span> : null}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 rounded-[14px] border border-black/10 bg-card px-4 py-3 text-sm">
        <span><span className="text-muted-foreground">Assignee:</span> {detail.assignee?.fullName ?? "—"}</span>
        <span><span className="text-muted-foreground">Reviewer:</span> {detail.reviewer?.fullName ?? "—"}</span>
        <span><span className="text-muted-foreground">Checkpoints done:</span> {detail.progress.done}/{detail.progress.total}</span>
        <span><span className="text-muted-foreground">Evidence:</span> {detail.evidence.length}</span>
        {detail.status === "COMPLETED" && detail.completedAt ? (
          <span className="text-muted-foreground">Completed {formatIst(detail.completedAt)}</span>
        ) : null}

        {canPrepare ? (
          <Button
            size="sm"
            className="ml-auto rounded-full focus-visible:ring-sls-lime"
            disabled={action.isPending || pendingCount > 0}
            title={pendingCount > 0 ? `${pendingCount} checkpoint${pendingCount === 1 ? " is" : "s are"} still pending` : "Send the record to the reviewer"}
            onClick={() => flow("submit-review", "Submitted for review.")}
          >
            Submit for review
          </Button>
        ) : null}
        {canJudge && detail.status === "IN_REVIEW" ? (
          <>
            <Button size="sm" variant="outline" className={cn(smallOutline, stillWorking ? "" : "ml-auto")} disabled={action.isPending} onClick={() => { setReturnReason(""); setReturnOpen(true); }}>
              <RotateCcw className="size-4" /> Return…
            </Button>
            <Button size="sm" className="rounded-full focus-visible:ring-sls-lime" disabled={action.isPending} onClick={() => flow("approve", "Approved. Evidence can be added now.")}>
              <CheckCircle2 className="size-4" /> Approve
            </Button>
          </>
        ) : null}
        {canJudge && detail.status === "EVIDENCE" ? (
          <Button size="sm" className="ml-auto rounded-full focus-visible:ring-sls-lime" disabled={action.isPending} onClick={() => flow("complete", "Record completed.")}>
            <FileCheck2 className="size-4" /> Complete
          </Button>
        ) : null}
      </div>

      <section className={cardClass} aria-label="Checkpoints">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Checkpoints</h2>
        {detail.checkpoints.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">This record has no checkpoints.</p> : null}
        <ul className="mt-3 divide-y divide-black/5">
          {detail.checkpoints.map((checkpoint) => (
            <li key={checkpoint.id} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:gap-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  <span className="mr-2 text-muted-foreground">{checkpoint.seq}.</span>
                  {checkpoint.title}
                  {checkpoint.isCustom ? <span className="ml-2 rounded-full bg-black/5 px-2 py-0.5 text-[11px] text-muted-foreground">custom</span> : null}
                  {checkpoint.needsEvidence ? <span className="ml-2 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] text-violet-800">evidence</span> : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {checkpoint.state === "NA" && checkpoint.naReason ? `N/A: ${checkpoint.naReason}` : null}
                  {checkpoint.doneBy ? ` ${checkpoint.doneBy}${checkpoint.doneAt ? ` · ${formatIst(checkpoint.doneAt)}` : ""}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <CheckpointBadge state={checkpoint.state} />
                {canPrepare ? (
                  checkpoint.state === "PENDING" ? (
                    <Button size="sm" variant="outline" className={smallOutline} disabled={action.isPending} onClick={() => setCheckpoint(checkpoint, "REVIEW")}>Ready for review</Button>
                  ) : checkpoint.state === "REVIEW" && !canJudge ? (
                    <Button size="sm" variant="ghost" className={smallOutline} disabled={action.isPending} onClick={() => setCheckpoint(checkpoint, "PENDING")}><Undo2 className="size-3.5" /> Undo</Button>
                  ) : null
                ) : null}
                {canJudge ? (
                  checkpoint.state === "REVIEW" ? (
                    <Button size="sm" variant="outline" className={smallOutline} disabled={action.isPending} onClick={() => setCheckpoint(checkpoint, "DONE")}>Mark done</Button>
                  ) : checkpoint.state !== "PENDING" ? (
                    <Button size="sm" variant="ghost" className={smallOutline} disabled={action.isPending} onClick={() => setCheckpoint(checkpoint, "PENDING")}><Undo2 className="size-3.5" /> Reopen</Button>
                  ) : null
                ) : null}
                {canPrepare && checkpoint.state !== "NA" ? (
                  <Button size="sm" variant="ghost" className={smallOutline} disabled={action.isPending} onClick={() => { setReason(""); setNotApplicable(checkpoint); }}>N/A…</Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
        {canPrepare ? (
          <form
            className="mt-3 flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const title = customTitle.trim();
              if (!title) return;
              run({ path: `/recurring/${id}/checkpoints`, method: "POST", body: { title } }, "Checkpoint added.", () => setCustomTitle(""));
            }}
          >
            <label htmlFor="custom-checkpoint" className="sr-only">Custom checkpoint title</label>
            <Input id="custom-checkpoint" className="w-64" maxLength={120} placeholder="Add a custom checkpoint" value={customTitle} onChange={(event) => setCustomTitle(event.target.value)} />
            <Button type="submit" variant="outline" size="sm" className={smallOutline} disabled={action.isPending || !customTitle.trim()}>Add</Button>
          </form>
        ) : null}
      </section>

      <EvidencePanel detail={detail} canEdit={editable} />

      <section className={cardClass} aria-label="Queries on this record">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Queries on this record</h2>
        {detail.queries.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No open queries.</p> : null}
        <ul className="mt-3 divide-y divide-black/5">
          {detail.queries.map((item) => (
            <li key={item.id} className="flex flex-col gap-1.5 py-2.5 sm:flex-row sm:items-center sm:gap-4">
              <p className="min-w-0 flex-1 text-sm">{item.description}<span className="ml-2 text-xs text-muted-foreground">raised {item.raisedPeriod}</span></p>
              {editable ? (
                <Button
                  size="sm"
                  variant="outline"
                  className={smallOutline}
                  disabled={action.isPending}
                  onClick={() => run({ path: `/recurring-queries/${item.id}/close`, method: "POST" }, "Query closed.")}
                >
                  Close
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        {editable ? (
          <form
            className="mt-3 flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const text = queryText.trim();
              if (!text) return;
              run({ path: "/recurring-queries", method: "POST", body: { recordId: id, description: text } }, "Query added.", () => setQueryText(""));
            }}
          >
            <label htmlFor="new-query" className="sr-only">Describe the query</label>
            <Textarea id="new-query" className="w-64" maxLength={1000} rows={2} placeholder="Raise a query on this record" value={queryText} onChange={(event) => setQueryText(event.target.value)} />
            <Button type="submit" variant="outline" size="sm" className={smallOutline} disabled={action.isPending || !queryText.trim()}>Add query</Button>
          </form>
        ) : null}
      </section>

      <Dialog open={notApplicable !== null} onClose={() => setNotApplicable(null)} title="Mark as not applicable" description="A reason is kept with the record.">
        <form
          className="flex flex-col gap-3.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (notApplicable) setCheckpoint(notApplicable, "NA", reason.trim());
            setNotApplicable(null);
          }}
        >
          <p className="text-sm font-medium">{notApplicable?.title}</p>
          <Field label="Reason" htmlFor="na-reason">
            <Textarea id="na-reason" required maxLength={300} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="rounded-full border-black/20" onClick={() => setNotApplicable(null)}>Cancel</Button>
            <Button type="submit" className="rounded-full focus-visible:ring-sls-lime" disabled={action.isPending || !reason.trim()}>Mark N/A</Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={returnOpen} onClose={() => setReturnOpen(false)} title="Return the record" description="It goes back to the assignee with your reason.">
        <form
          className="flex flex-col gap-3.5"
          onSubmit={(event) => {
            event.preventDefault();
            flow("return", "Record returned to the assignee.");
            setReturnOpen(false);
          }}
        >
          <Field label="Reason" htmlFor="return-reason">
            <Textarea id="return-reason" required maxLength={1000} rows={3} value={returnReason} onChange={(event) => setReturnReason(event.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="rounded-full border-black/20" onClick={() => setReturnOpen(false)}>Cancel</Button>
            <Button type="submit" className="rounded-full focus-visible:ring-sls-lime" disabled={action.isPending || !returnReason.trim()}>Return</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

function EvidencePanel({ detail, canEdit }: { detail: RecurringDetail; canEdit: boolean }) {
  const { showToast } = useToast();
  const action = useRecurringAction();
  const files = useEntityFiles("CLIENT", detail.client.id);
  const [type, setType] = useState<EvidenceType>("FILING_ACK");
  const [referenceNo, setReferenceNo] = useState("");
  const [fileId, setFileId] = useState("");

  const list = detail.evidence;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    action.mutate(
      { path: `/recurring/${detail.id}/evidence`, method: "POST", body: { type, referenceNo: referenceNo.trim(), ...(fileId ? { fileId } : {}) } },
      {
        onSuccess: () => {
          showToast("Evidence added.", "success");
          setReferenceNo("");
          setFileId("");
        },
        onError: (error) => showToast(apiErrorText(error, "Could not add the evidence.")),
      },
    );
  };

  return (
    <section className={cardClass} aria-label="Evidence">
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Evidence</h2>
      <p className="mt-1.5 text-[13px] text-muted-foreground">Filing acknowledgement, UDIN or delivery note for this record.</p>
      {list.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No evidence added yet.</p> : (
        <ul className="mt-3 divide-y divide-black/5">
          {list.map((item) => (
            <li key={item.id} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-center sm:gap-4">
              <p className="min-w-0 flex-1 text-sm">
                <span className="font-medium">{EVIDENCE_LABELS[item.type]}</span>
                <span className="mx-2 text-black/20">|</span>
                {item.referenceNo}
                {item.file ? <span className="ml-2 text-muted-foreground">· {item.file.title}</span> : null}
              </p>
              <p className="text-xs text-muted-foreground">{item.addedBy} · {formatIst(item.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
      {canEdit ? (
        <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-2.5">
          <Field label="Type" htmlFor="evidence-type" className="w-52">
            <Select id="evidence-type" value={type} onChange={(event) => setType(event.target.value as EvidenceType)}>
              {EVIDENCE_TYPES.map((value) => (
                <option key={value} value={value}>{EVIDENCE_LABELS[value]}</option>
              ))}
            </Select>
          </Field>
          <Field label="Reference number" htmlFor="evidence-ref" className="w-48">
            <Input id="evidence-ref" required maxLength={80} value={referenceNo} onChange={(event) => setReferenceNo(event.target.value)} />
          </Field>
          <Field label="File (optional)" htmlFor="evidence-file" className="w-64" hint="A file already uploaded for this client.">
            <Select id="evidence-file" value={fileId} onChange={(event) => setFileId(event.target.value)}>
              <option value="">No file</option>
              {(files.data ?? []).map((file) => (
                <option key={file.id} value={file.id}>{file.title}</option>
              ))}
            </Select>
          </Field>
          <Button type="submit" variant="outline" className={cn(smallOutline, "h-9")} disabled={action.isPending || !referenceNo.trim()}>Add evidence</Button>
        </form>
      ) : null}
    </section>
  );
}
