import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { apiErrorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useServices } from "@/modules/services/api";
import { TEAM_LEAD_ROLES, useActiveStaff } from "@/modules/staff/api";
import {
  CLIENT_WRITER_ROLES,
  ENTITY_TYPE_LABELS,
  useClientList,
  type Client,
  type ClientStatus,
} from "../api";

const PAGE_SIZE = 25;

function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-2">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft className="size-4" />
        Previous
      </Button>
      <span className="text-sm text-muted-foreground">
        Page {page} of {totalPages}
      </span>
      <Button
        variant="outline"
        size="sm"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        Next
        <ChevronRight className="size-4" />
      </Button>
    </div>
  );
}

/** The numbers that identify the client in searches: every GSTIN, then the PAN. */
function taxIds(client: Client): string[] {
  const gstins = client.registrations.filter((row) => row.type === "GST").map((row) => row.number);
  return client.pan ? [...gstins, client.pan] : gstins;
}

export function ClientsPage() {
  const { user } = useAuth();
  const location = useLocation();
  const canAdd = !!user && CLIENT_WRITER_ROLES.includes(user.role);
  const seesAll = user?.role === "PARTNER" || user?.role === "HR_ADMIN";
  const notice = (location.state as { notice?: string } | null)?.notice;

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState<"" | ClientStatus>("");
  const [tlStaffId, setTlStaffId] = useState("");
  const [service, setService] = useState("");
  const [page, setPage] = useState(1);

  // Wait for the user to stop typing before searching.
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const clientsQuery = useClientList({
    page,
    pageSize: PAGE_SIZE,
    search: debouncedSearch || undefined,
    status: status || undefined,
    tlStaffId: tlStaffId || undefined,
    service: service || undefined,
  });
  const leadsQuery = useActiveStaff();
  const servicesQuery = useServices();

  const hasFilters = Boolean(debouncedSearch || status || tlStaffId || service);
  const clearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setStatus("");
    setTlStaffId("");
    setService("");
    setPage(1);
  };

  const items = clientsQuery.data?.data ?? [];
  const meta = clientsQuery.data?.meta;
  const leads = (leadsQuery.data?.data ?? []).filter((member) => TEAM_LEAD_ROLES.includes(member.role));

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">Clients</h1>
          <p className="text-sm text-muted-foreground">
            {seesAll
              ? "Every client of the firm, with their team, registrations and services."
              : "The clients you and your team work on."}
          </p>
        </div>
        {canAdd ? (
          <Link to="/clients/new" className={buttonVariants({ size: "sm" })}>
            <Plus className="size-4" />
            Add client
          </Link>
        ) : null}
      </div>

      {notice ? (
        <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          {notice}
        </p>
      ) : null}

      <Card>
        <CardContent className="flex flex-col gap-3 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search clients"
                placeholder="Search name, client code, PAN or GSTIN"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="pl-8"
              />
            </div>
            <Select
              aria-label="Filter by status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as "" | ClientStatus);
                setPage(1);
              }}
            >
              <option value="">Active and archived</option>
              <option value="ACTIVE">Active</option>
              <option value="ARCHIVED">Archived</option>
            </Select>
            <Select
              aria-label="Filter by lead"
              value={tlStaffId}
              onChange={(event) => {
                setTlStaffId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All leads</option>
              {leads.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.fullName}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by service"
              value={service}
              onChange={(event) => {
                setService(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All services</option>
              {servicesQuery.data?.data.map((row) => (
                <option key={row.code} value={row.code}>
                  {row.name}
                </option>
              ))}
            </Select>
          </div>
          {hasFilters ? (
            <button type="button" onClick={clearFilters} className="self-start text-sm text-primary hover:underline">
              Clear filters
            </button>
          ) : null}
        </CardContent>
      </Card>

      {clientsQuery.isPending ? <LoadingState label="Loading clients…" /> : null}

      {clientsQuery.isError ? (
        <EmptyState title="Could not load clients" description={apiErrorText(clientsQuery.error)} />
      ) : null}

      {clientsQuery.isSuccess && items.length === 0 ? (
        <EmptyState
          title={hasFilters ? "No clients match these filters" : "No clients yet"}
          description={
            hasFilters
              ? "Try a name, client code, PAN or GSTIN, or clear the filters."
              : "Add the first client to start tracking its work."
          }
          action={
            hasFilters ? (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : canAdd ? (
              <Link to="/clients/new" className={buttonVariants({ size: "sm" })}>
                <Plus className="size-4" />
                Add client
              </Link>
            ) : undefined
          }
        />
      ) : null}

      {items.length > 0 ? (
        <ul className="divide-y rounded-lg border bg-card">
          {items.map((client) => (
            <li key={client.id} className="p-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  <Link to={`/clients/${client.id}`} className="hover:underline">
                    {client.legalName}
                  </Link>
                  <Badge variant={client.status === "ACTIVE" ? "success" : "secondary"}>
                    {client.status === "ACTIVE" ? "Active" : "Archived"}
                  </Badge>
                </p>
                <p className="text-sm text-muted-foreground">
                  {client.clientCode} · {ENTITY_TYPE_LABELS[client.entityType]}
                  {client.tradeName && client.tradeName !== client.legalName ? ` · ${client.tradeName}` : ""}
                </p>
                <p className="text-sm text-muted-foreground">
                  {[client.partnerName, client.tlName, client.defaultTmName].filter(Boolean).join(" · ") ||
                    "No team assigned"}
                </p>
                <p className="break-all font-mono text-xs text-muted-foreground">
                  {taxIds(client).join("  ") || "No PAN or GSTIN recorded"}
                </p>
                {client.services.length ? (
                  <p className="flex flex-wrap gap-1 pt-1">
                    {client.services.map((row) => (
                      <Badge key={row.id} variant="outline" className={row.isActive ? "" : "opacity-60"}>
                        {row.serviceCode}
                      </Badge>
                    ))}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {meta ? (
        <div className="flex flex-col gap-2">
          <Pagination page={meta.page} totalPages={meta.totalPages} onChange={setPage} />
          <p className="text-xs text-muted-foreground">
            {meta.total} client{meta.total === 1 ? "" : "s"}
          </p>
        </div>
      ) : null}
    </div>
  );
}
