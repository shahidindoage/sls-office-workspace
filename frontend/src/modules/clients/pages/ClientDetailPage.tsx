import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Archive, Briefcase } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      {clientQuery.isPending ? <LoadingState label="Loading client…" /> : null}

      {clientQuery.isError ? (
        <EmptyState
          icon={Briefcase}
          title={notFound ? "Client not found" : "Could not load this client"}
          description={
            notFound
              ? "This client may not exist, or it may not be one you work on."
              : apiErrorText(clientQuery.error)
          }
          action={
            <Link to="/clients" className="text-sm text-primary hover:underline">
              Back to clients
            </Link>
          }
        />
      ) : null}

      {client ? (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <Link to="/clients" className="text-sm text-primary hover:underline">
                Back to clients
              </Link>
              <h1 className="break-words text-xl font-semibold sm:text-2xl">{client.legalName}</h1>
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span className="font-mono">{client.clientCode}</span>
                <span>· {ENTITY_TYPE_LABELS[client.entityType]}</span>
                {client.tradeName && client.tradeName !== client.legalName ? (
                  <span>· {client.tradeName}</span>
                ) : null}
                <Badge variant={active ? "success" : "secondary"}>
                  {active ? "Active" : "Archived"}
                </Badge>
              </p>
            </div>
            {canWrite && active ? (
              <Button
                variant="outline"
                size="sm"
                disabled={archiveMutation.isPending}
                onClick={archive}
              >
                <Archive className="size-4" />
                Archive
              </Button>
            ) : null}
          </div>

          {!active ? (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              This client is archived
              {client.archivedAt ? ` on ${formatIst(client.archivedAt, false)}` : ""}. Its history is
              kept, but nothing can be changed and it cannot get new work.
            </p>
          ) : null}

          {notice ? (
            <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
              {notice}
            </p>
          ) : null}
          {warning ? (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {warning}
            </p>
          ) : null}
          {error && tab !== "overview" ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <nav
            aria-label="Client sections"
            className="no-scrollbar flex gap-1 overflow-x-auto overflow-y-hidden border-b whitespace-nowrap"
          >
            {TABS.map((entry) => {
              const count = tabCount(client, entry.key);
              return (
                <button
                  key={entry.key}
                  type="button"
                  aria-current={tab === entry.key ? "page" : undefined}
                  onClick={() => setSearchParams(entry.key === "overview" ? {} : { tab: entry.key })}
                  className={cn(
                    "-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                    tab === entry.key
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {entry.label}
                  {count !== null ? ` (${count})` : ""}
                </button>
              );
            })}
          </nav>

          {tab === "overview" ? (
            <Card>
              <CardContent className="p-4 sm:p-6">
                {canEdit ? (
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
                )}
              </CardContent>
            </Card>
          ) : null}

          {tab === "registrations" ? <RegistrationsTab client={client} canEdit={canEdit} /> : null}
          {tab === "contacts" ? <ContactsTab client={client} canEdit={canEdit} /> : null}
          {tab === "people" ? <PeopleTab client={client} canEdit={canEdit} /> : null}
          {tab === "services" ? <ServicesTab client={client} canEdit={canEdit} /> : null}

          {tab === "files" ? <FilesTab clientId={client.id} canEdit={canEdit} /> : null}

          {tab === "team" ? (
            <Card>
              <CardContent className="p-4 sm:p-6">
                <TeamTab
                  key={client.updatedAt}
                  client={client}
                  canEdit={canEdit}
                  saving={teamMutation.isPending}
                  onSave={(values) => teamMutation.mutate(values)}
                />
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
