import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Archive, ArrowLeft, Briefcase } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/ui/button";
import { ApiError, apiErrorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatIst } from "@/lib/date";
import { cn } from "@/lib/utils";
import {
  archiveClient,
  CLIENT_WRITER_ROLES,
  clientKeys,
  ENTITY_TYPE_LABELS,
  updateClient,
  useClient,
  type Client,
} from "../api";
import {
  ClientDetailsView,
  ClientForm,
  clientFormToUpdate,
  clientToForm,
  type ClientFormValues,
} from "../components/ClientForm";
import { ContactsTab } from "../components/ContactsTab";
import { PeopleTab } from "../components/PeopleTab";
import { RegistrationsTab } from "../components/RegistrationsTab";
import { ServicesTab } from "../components/ServicesTab";
import { TeamTab } from "../components/TeamTab";
import { FilesTab } from "../components/FilesTab";
import { teamFormToUpdate, type TeamFormValues } from "../components/TeamFields";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "registrations", label: "Registrations" },
  { key: "contacts", label: "Contacts" },
  { key: "people", label: "People & shareholding" },
  { key: "services", label: "Services" },
  { key: "team", label: "Team" },
  { key: "files", label: "Files" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

/** How many rows a tab holds, shown next to its label. */
function tabCount(client: Client, tab: TabKey): number | null {
  switch (tab) {
    case "registrations":
      return client.registrations.length;
    case "contacts":
      return client.contacts.length;
    case "people":
      return client.people.length;
    case "services":
      return client.services.length;
    default:
      return null;
  }
}

export function ClientDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const { user } = useAuth();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const requested = searchParams.get("tab");
  const tab: TabKey = TABS.find((entry) => entry.key === requested)?.key ?? "overview";
  const canWrite = !!user && CLIENT_WRITER_ROLES.includes(user.role);

  const clientQuery = useClient(id);
  const client = clientQuery.data;

  const passed = (location.state as { notice?: string; warning?: string } | null) ?? null;
  const [notice, setNotice] = useState<string | null>(passed?.notice ?? null);
  // Shown when the client's PAN is also on another client.
  const [warning, setWarning] = useState<string | null>(passed?.warning ?? null);
  const [error, setError] = useState<string | null>(null);
  // Bumped to throw away unsaved edits of the details form.
  const [formKey, setFormKey] = useState(0);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: clientKeys.all });
  };
  const startSave = () => {
    setError(null);
    setNotice(null);
  };
  const saveFailed = (err: unknown) => setError(apiErrorText(err));

  const detailsMutation = useMutation({
    mutationFn: (values: ClientFormValues) => updateClient(id, clientFormToUpdate(values)),
    onMutate: startSave,
    onSuccess: async (result) => {
      await refresh();
      setNotice("Details saved.");
      setWarning(result.warnings[0]?.message ?? null);
    },
    onError: saveFailed,
  });

  const teamMutation = useMutation({
    mutationFn: (values: TeamFormValues) => updateClient(id, teamFormToUpdate(values)),
    onMutate: startSave,
    onSuccess: async () => {
      await refresh();
      setNotice("Team saved.");
    },
    onError: saveFailed,
  });

  const archiveMutation = useMutation({
    mutationFn: () => archiveClient(id),
    onMutate: startSave,
    // No notice afterwards: the page shows its own "archived" banner.
    onSuccess: refresh,
    onError: saveFailed,
  });

  const archive = () => {
    if (
      window.confirm(
        `Archive ${client?.legalName}? Its history is kept, but it can no longer be changed or get new work. This cannot be undone.`,
      )
    ) {
      archiveMutation.mutate();
    }
  };

  const notFound = clientQuery.error instanceof ApiError && clientQuery.error.status === 404;
  const active = client?.status === "ACTIVE";
  const canEdit = canWrite && active;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col">
      {clientQuery.isPending ? <LoadingState label="Loading client…" skeletonOnly /> : null}

      {clientQuery.isError ? (
        <div className="rounded-[14px] border border-black/10 bg-card p-5">
          <EmptyState
            icon={Briefcase}
            title={notFound ? "Client not found" : "Could not load this client"}
            description={
              notFound
                ? "This client may not exist, or it may not be one you work on."
                : apiErrorText(clientQuery.error)
            }
            action={
              <Link to="/clients" className="text-sm font-medium text-black hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime">
                Back to clients
              </Link>
            }
          />
        </div>
      ) : null}

      {client ? (
        <>
          <Link to="/clients" className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime">
            <ArrowLeft className="size-3.5" /> Back to clients
          </Link>

          <div className="flex flex-wrap items-start justify-between gap-4 rounded-[14px] border border-black/10 bg-card px-4 py-4 sm:px-5 sm:py-5">
            <div className="flex min-w-0 items-start gap-3.5">
              <span aria-hidden="true" className="mt-1.5 hidden h-10 w-[3px] shrink-0 bg-sls-lime sm:block" />
              <div className="min-w-0">
                <h1 className="break-words text-[26px] font-semibold leading-tight tracking-[-0.012em] sm:text-[31px]">{client.legalName}</h1>
                <p className="mt-[7px] flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] text-muted-foreground">
                  <span className="font-mono text-[12.5px] font-medium tracking-[0.02em]">{client.clientCode}</span>
                  <span aria-hidden="true">·</span>
                  <span>{ENTITY_TYPE_LABELS[client.entityType]}</span>
                  {client.tradeName && client.tradeName !== client.legalName ? (
                    <><span aria-hidden="true">·</span><span>{client.tradeName}</span></>
                  ) : null}
                  <span aria-hidden="true">·</span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-[7px] whitespace-nowrap rounded-full px-[11px] py-1 text-xs font-semibold",
                      active ? "bg-black text-sls-lime" : "bg-secondary text-muted-foreground",
                    )}
                  >
                    <span aria-hidden="true" className={cn("size-1.5 rounded-full", active ? "bg-sls-lime" : "bg-[#9ca3af]")} />
                    {active ? "Active" : "Archived"}
                  </span>
                </p>
              </div>
            </div>
            {canWrite && active ? (
              <Button
                variant="outline"
                size="sm"
                disabled={archiveMutation.isPending}
                onClick={archive}
                className="h-9 shrink-0 rounded-full border-black/20 px-4 text-[13px] hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime"
              >
                <Archive className="size-4" />
                Archive
              </Button>
            ) : null}
          </div>

          {!active ? (
            <p className="mt-4 rounded-[12px] border border-black/20 bg-secondary px-3.5 py-2.5 text-[13.5px] text-secondary-foreground" role="status">
              This client is archived
              {client.archivedAt ? ` on ${formatIst(client.archivedAt, false)}` : ""}. Its history is
              kept, but nothing can be changed and it cannot get new work.
            </p>
          ) : null}

          {notice ? (
            <p className="mt-4 rounded-[12px] border border-black bg-black/5 px-3.5 py-2.5 text-[13.5px] font-medium" role="status">{notice}</p>
          ) : null}
          {warning ? (
            <p className="mt-4 rounded-[12px] border border-black/20 bg-secondary px-3.5 py-2.5 text-[13.5px] text-secondary-foreground" role="status">{warning}</p>
          ) : null}
          {error && tab !== "overview" ? (
            <p className="mt-4 rounded-[12px] border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-[13.5px] font-medium text-destructive" role="alert">{error}</p>
          ) : null}

          <nav
            aria-label="Client sections"
            className="no-scrollbar mt-5 flex gap-1.5 overflow-x-auto overflow-y-hidden whitespace-nowrap"
          >
            {TABS.map((entry) => {
              const count = tabCount(client, entry.key);
              const selected = tab === entry.key;
              return (
                <button
                  key={entry.key}
                  type="button"
                  aria-current={selected ? "page" : undefined}
                  onClick={() => setSearchParams(entry.key === "overview" ? {} : { tab: entry.key })}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium transition-colors",
                    selected
                      ? "bg-black font-semibold text-sls-lime"
                      : "border border-black/15 bg-white text-secondary-foreground hover:border-sls-lime hover:bg-sls-lime/10 hover:text-black",
                  )}
                >
                  {entry.label}
                  {count !== null ? (
                    <span className={cn("rounded-full px-1.5 py-px text-[11px] font-semibold tabular-nums", selected ? "bg-sls-lime/25 text-sls-lime" : "bg-secondary text-muted-foreground")}>
                      {count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div className="mt-4">
            {tab === "overview" ? (
              canEdit ? (
                <ClientForm
                  key={`${client.updatedAt}-${formKey}`}
                  initial={clientToForm(client)}
                  submitting={detailsMutation.isPending}
                  error={error}
                  submitLabel="Save changes"
                  onSubmit={(values) => detailsMutation.mutate(values)}
                  onCancel={() => setFormKey((key) => key + 1)}
                />
              ) : (
                <ClientDetailsView client={client} />
              )
            ) : null}

            {tab === "registrations" ? <RegistrationsTab client={client} canEdit={canEdit} /> : null}
            {tab === "contacts" ? <ContactsTab client={client} canEdit={canEdit} /> : null}
            {tab === "people" ? <PeopleTab client={client} canEdit={canEdit} /> : null}
            {tab === "services" ? <ServicesTab client={client} canEdit={canEdit} /> : null}
            {tab === "files" ? <FilesTab clientId={client.id} canEdit={canEdit} /> : null}

            {tab === "team" ? (
              <TeamTab
                key={client.updatedAt}
                client={client}
                canEdit={canEdit}
                saving={teamMutation.isPending}
                onSave={(values) => teamMutation.mutate(values)}
              />
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
