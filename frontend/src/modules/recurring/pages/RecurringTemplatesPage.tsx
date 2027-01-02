import { ListChecks, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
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
import { useRecurringAction, useRecurringTemplates, type RecurringTemplate } from "../api";

/** One checkpoint per line; a line starting with `*` needs filing evidence. */
function parseChecklist(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => (line.startsWith("*") ? { title: line.slice(1).trim(), needsEvidence: true } : { title: line, needsEvidence: false }));
}

const toText = (template: Pick<RecurringTemplate, "checkpoints">) =>
  template.checkpoints.map((item) => (item.needsEvidence ? `*${item.title}` : item.title)).join("\n");

export function RecurringTemplatesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const query = useRecurringTemplates();
  const services = useServices();
  const canManage = user?.role === "PARTNER" || user?.role === "HR_ADMIN";
  const action = useRecurringAction();
  const [draft, setDraft] = useState<{ serviceCode: string; name: string; checkpoints: string; versionOf: number | null } | null>(null);

  const templates = query.data ?? [];
  const serviceName = (code: string) => (services.data?.data ?? []).find((service) => service.code === code)?.name ?? code;

  const run = (request: Parameters<typeof action.mutate>[0], successMessage: string, after?: () => void) => {
    action.mutate(request, {
      onSuccess: () => {
        showToast(successMessage, "success");
        after?.();
      },
      onError: (error) => showToast(apiErrorText(error, "Could not save the checklist.")),
    });
  };

  const newDraft = (template?: RecurringTemplate) =>
    setDraft({
      serviceCode: template?.serviceCode ?? "",
      name: template ? `${template.name} v${template.version + 1}` : "",
      checkpoints: template ? toText(template) : "",
      versionOf: template?.version ?? null,
    });

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span aria-hidden="true" className="mb-3.5 block h-[3px] w-[42px] bg-sls-lime" />
          <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">Recurring Checklists</h1>
          <p className="mt-[7px] text-[14.5px] text-muted-foreground">
            What each service's period is checked against. A change is saved as a new version; records already generated keep their checkpoints.
          </p>
        </div>
        {canManage ? (
          <Button className="rounded-full focus-visible:ring-sls-lime" onClick={() => newDraft()}>
            <Plus className="size-4" /> New checklist
          </Button>
        ) : null}
      </div>

      {query.isPending ? (
        <LoadingState label="Loading checklists…" />
      ) : query.isError ? (
        <p className="rounded-[12px] border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive" role="alert">{apiErrorText(query.error)}</p>
      ) : templates.length === 0 ? (
        <div className="rounded-[14px] border border-black/10 bg-card p-4">
          <EmptyState icon={ListChecks} title="No checklists yet" description={canManage ? "Create one per service. Generation uses the active version." : "A Partner or HR & Admin creates the checklists."} />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {templates.map((template) => (
            <article key={template.id} className={cn("flex flex-col rounded-[14px] border bg-card p-4 sm:p-5", template.isActive ? "border-black/10" : "border-black/5 opacity-80")}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-[17px] font-semibold">{template.name}</h2>
                  <p className="text-xs text-muted-foreground">{serviceName(template.serviceCode)} · version {template.version} · used by {template.inUse} record{template.inUse === 1 ? "" : "s"}</p>
                </div>
                <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", template.isActive ? "bg-emerald-100 text-emerald-800" : "bg-black/5 text-muted-foreground")}>
                  {template.isActive ? "Active" : "Inactive"}
                </span>
              </div>
              <ol className="mt-3 flex flex-col gap-1.5 text-sm">
                {template.checkpoints.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center gap-2">
                    <span className="w-5 text-xs text-muted-foreground">{item.seq}.</span>
                    {item.title}
                    {item.needsEvidence ? <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] text-violet-800">evidence</span> : null}
                  </li>
                ))}
              </ol>
              {canManage ? (
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  {!template.isActive ? (
                    <Button size="sm" variant="outline" className="rounded-full border-black/20 focus-visible:ring-sls-lime" disabled={action.isPending} onClick={() => run({ path: `/recurring-templates/${template.id}/activate`, method: "POST" }, `${template.name} is now the active version.`)}>
                      Make active
                    </Button>
                  ) : null}
                  <Button size="sm" variant="outline" className="rounded-full border-black/20 focus-visible:ring-sls-lime" onClick={() => newDraft(template)}>New version…</Button>
                  {template.inUse === 0 ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="ml-auto rounded-full text-destructive hover:bg-destructive/10 focus-visible:ring-sls-lime"
                      disabled={action.isPending}
                      onClick={() => {
                        if (window.confirm(`Delete "${template.name}"? It has not been used to generate records.`)) {
                          run({ path: `/recurring-templates/${template.id}`, method: "DELETE" }, "Checklist deleted.");
                        }
                      }}
                    >
                      Delete
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}

      <Dialog
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={draft?.versionOf ? `New version of ${serviceName(draft.serviceCode)} checklist` : "New checklist"}
        description="Saving makes this the active version. Records generated from now on use it; existing records keep their checkpoints."
      >
        {draft ? (
          <form
            className="flex flex-col gap-3.5"
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              const checkpoints = parseChecklist(draft.checkpoints);
              if (checkpoints.some((item) => !item.title)) {
                showToast("Every line needs a checkpoint title.");
                return;
              }
              if (checkpoints.length === 0) {
                showToast("Add at least one checkpoint.");
                return;
              }
              run(
                { path: "/recurring-templates", method: "POST", body: { serviceCode: draft.serviceCode, name: draft.name.trim(), checkpoints } },
                "Checklist saved as the active version.",
                () => setDraft(null),
              );
            }}
          >
            <Field label="Service" htmlFor="template-service">
              <Select id="template-service" required value={draft.serviceCode} onChange={(event) => setDraft({ ...draft, serviceCode: event.target.value })}>
                <option value="" disabled>Choose a service</option>
                {(services.data?.data ?? []).map((service) => (
                  <option key={service.id} value={service.code}>{service.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Name" htmlFor="template-name">
              <Input id="template-name" required maxLength={120} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            </Field>
            <Field label="Checkpoints" htmlFor="template-checkpoints" hint="One per line, in order. Start a line with * when that step ends in a filing that needs evidence.">
              <Textarea id="template-checkpoints" required rows={8} value={draft.checkpoints} onChange={(event) => setDraft({ ...draft, checkpoints: event.target.value })} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" className="rounded-full border-black/20" onClick={() => setDraft(null)}>Cancel</Button>
              <Button type="submit" className="rounded-full focus-visible:ring-sls-lime" disabled={action.isPending || !draft.serviceCode || !draft.name.trim() || !draft.checkpoints.trim()}>Save checklist</Button>
            </div>
          </form>
        ) : null}
      </Dialog>
    </div>
  );
}
