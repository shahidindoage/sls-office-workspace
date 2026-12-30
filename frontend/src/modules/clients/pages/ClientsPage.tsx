import { ChevronLeft, ChevronRight, Inbox, Plus, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { apiErrorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { useServices } from "@/modules/services/api";
import {
  CLIENT_WRITER_ROLES,
  CLIENT_ENTITY_TYPES,
  ENTITY_TYPE_LABELS,
  useClientList,
  useClientStats,
  type Client,
  type ClientEntityType,
  type ClientStatus,
} from "../api";

const PAGE_SIZE = 8;

/** Fixed dot colour per service code (slsco.in black/lime scale). */
const SERVICE_DOT_COLORS: Record<string, string> = {
  ACCOUNTS: "#111111",
  BS_PL: "#65a30d",
  GST: "#6b7280",
  ITR: "#111111",
  ROC: "#000000",
  STAT_AUDIT: "#65a30d",
  TDS: "#6b7280",
};

const AVATAR_CLASSES = [
  "bg-black text-sls-lime",
  "bg-sls-lime text-black",
  "bg-black/10 text-black",
  "bg-secondary text-secondary-foreground",
  "bg-black/70 text-white",
];

function initials(name: string): string {
  const cleaned = name.replace(/\b(Pvt|Private|Ltd|Limited|LLP)\b/g, "").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  return `${(parts[0]?.[0] ?? "").toUpperCase()}${(parts[1]?.[0] ?? "").toUpperCase()}`;
}

function avatarClass(client: Client): string {
  const idx = (client.clientCode.charCodeAt(client.clientCode.length - 1) + client.legalName.length) % 5;
  return AVATAR_CLASSES[idx] ?? AVATAR_CLASSES[0]!;
}

function StatCard({ value, label, note }: { value: string | number; label: string; note: string }) {
  return (
    <div className="rounded-[14px] border border-black/10 bg-card px-[18px] pb-[15px] pt-4">
      <div className="text-[30px] font-semibold leading-[1.1]">{value}</div>
      <div className="mt-[9px] text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{label}</div>
      <div className="mt-[3px] text-[12.5px] text-muted-foreground">{note}</div>
    </div>
  );
}

/** Labelled team members — Partner / Team Lead / Team Member, so accountability reads at a glance. */
function teamMembers(client: Client): { name: string; roleLabel: string }[] {
  const members: { name: string; roleLabel: string }[] = [];
  if (client.partnerName) members.push({ name: client.partnerName, roleLabel: "Partner" });
  if (client.tlName) members.push({ name: client.tlName, roleLabel: "Team Lead" });
  if (client.defaultTmName) members.push({ name: client.defaultTmName, roleLabel: "Team Member" });
  return members;
}

function TeamCell({ client }: { client: Client }) {
  const team = teamMembers(client);
  if (!team.length) return <span className="text-[13px] text-[#c4c4c4]">No team assigned</span>;
  // Compact inline list (role shown on hover via title); wraps between names so it never overflows into GSTIN/PAN.
  return (
    <p className="max-w-[250px] text-[13px] leading-[1.55] text-muted-foreground">
      {team.map((member, i) => (
        <span key={member.roleLabel + member.name} title={member.roleLabel}>
          {i > 0 ? <span className="text-[#c4c4c4]"> · </span> : null}
          <span className="whitespace-nowrap font-medium text-secondary-foreground">{member.name}</span>
        </span>
      ))}
    </p>
  );
}

function ServiceChips({ client, serviceLabel }: { client: Client; serviceLabel: (code: string) => string }) {
  if (!client.services.length) return <span className="text-[12.5px] text-[#c4c4c4]">No services</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {client.services.map((row) => (
        <span key={row.id} className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-black/10 bg-white px-2.5 py-1 text-[11px] font-semibold tracking-[0.05em] text-secondary-foreground", !row.isActive && "opacity-60")}>
          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full" style={{ background: SERVICE_DOT_COLORS[row.serviceCode] ?? "#111111" }} />
          {serviceLabel(row.serviceCode)}
        </span>
      ))}
    </div>
  );
}

function StatusPill({ client }: { client: Client }) {
  const active = client.status === "ACTIVE";
  return (
    <span className={cn("inline-flex items-center gap-[7px] whitespace-nowrap rounded-full px-[11px] py-1 text-xs font-semibold", active ? "bg-black text-sls-lime" : "bg-secondary text-muted-foreground")}>
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", active ? "bg-sls-lime" : "bg-[#9ca3af]")} />
      {active ? "Active" : "Archived"}
    </span>
  );
}

function TaxIds({ client }: { client: Client }) {
  const gstin = client.registrations.find((r) => r.type === "GST")?.number;
  return (
    <div className="tabular-nums leading-[1.55]">
      <div><span className="inline-block w-11 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#9ca3af]">GSTIN</span><span className="text-[12.5px] font-medium">{gstin ?? <span className="text-[#c4c4c4]">—</span>}</span></div>
      <div><span className="inline-block w-11 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#9ca3af]">PAN</span><span className="text-[12.5px] font-medium">{client.pan ?? <span className="text-[#c4c4c4]">—</span>}</span></div>
    </div>
  );
}

function ClientIdentity({ client }: { client: Client }) {
  return (
    <div className="flex min-w-[218px] items-center gap-3">
      <span aria-hidden="true" className={cn("grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold tracking-[0.02em]", avatarClass(client))}>
        {initials(client.legalName) || "?"}
      </span>
      <div className="min-w-0">
        <Link to={`/clients/${client.id}`} className="text-[14.5px] font-semibold leading-[1.3] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime">
          {client.legalName}
        </Link>
        <div className="text-[12.5px] tabular-nums text-muted-foreground">
          {client.clientCode}
          {client.tradeName && client.tradeName !== client.legalName ? (
            <span className="font-medium text-[#6b7280]"> · {client.tradeName}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Mobile card — everything important reachable without sideways scrolling. */
function ClientCard({ client, serviceLabel }: { client: Client; serviceLabel: (code: string) => string }) {
  const team = teamMembers(client);
  return (
    <li className="rounded-[14px] border border-black/10 bg-card p-4">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className={cn("grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-semibold", avatarClass(client))}>
          {initials(client.legalName) || "?"}
        </span>
        <div className="min-w-0 flex-1">
          <Link to={`/clients/${client.id}`} className="text-[15px] font-semibold leading-snug hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime">
            {client.legalName}
          </Link>
          <p className="mt-0.5 text-[12.5px] tabular-nums text-muted-foreground">
            {client.clientCode} · {ENTITY_TYPE_LABELS[client.entityType]}
            {client.tradeName && client.tradeName !== client.legalName ? ` · ${client.tradeName}` : ""}
          </p>
        </div>
        <StatusPill client={client} />
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-black/10 pt-3.5">
        <div>
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9ca3af]">Team</p>
          {team.length ? (
            <p className="text-[13px] leading-relaxed text-muted-foreground">{team.map((m, i) => (<span key={m.roleLabel + m.name} className="whitespace-nowrap" title={m.roleLabel}>{i > 0 ? <span className="px-0.5 text-[#c4c4c4]">·</span> : null}<span className="font-medium text-secondary-foreground">{m.name}</span></span>))}</p>
          ) : (
            <p className="text-[13px] text-muted-foreground">No team assigned</p>
          )}
        </div>
        <div>
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9ca3af]">GSTIN / PAN</p>
          <TaxIds client={client} />
        </div>
      </div>

      <div className="mt-3.5">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9ca3af]">Services</p>
        <ServiceChips client={client} serviceLabel={serviceLabel} />
      </div>
    </li>
  );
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
  const [entityType, setEntityType] = useState<"" | ClientEntityType>("");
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
    entityType: entityType || undefined,
    service: service || undefined,
  });
  const servicesQuery = useServices();
  const statsQuery = useClientStats();
  const stats = statsQuery.data ?? null;

  const hasFilters = Boolean(debouncedSearch || status || entityType || service);
  const clearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setStatus("");
    setEntityType("");
    setService("");
    setPage(1);
  };

  const items = clientsQuery.data?.data ?? [];
  const meta = clientsQuery.data?.meta;
  const serviceLabels = new Map((servicesQuery.data?.data ?? []).map((row) => [row.code, row.name]));
  const serviceLabel = (code: string) => serviceLabels.get(code) ?? code;

  return (
    <div className="flex flex-col">
      {/* Page head */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span aria-hidden="true" className="mb-3 block h-[3px] w-[42px] bg-sls-lime" />
          <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">Clients</h1>
          <p className="mt-[7px] text-[14.5px] text-muted-foreground">
            {seesAll ? "Every client of the firm." : "The clients you and your team work on."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {canAdd ? (
            <Link to="/clients/new" className={cn(buttonVariants({ size: "sm" }), "h-9 rounded-full bg-black px-4 text-sm text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime")}>
              <Plus className="size-4" />
              New client
            </Link>
          ) : null}
        </div>
      </div>

      {notice ? (
        <p className="mt-4 rounded-[12px] border border-black bg-black/5 px-3.5 py-2.5 text-sm font-medium" role="status">
          {notice}
        </p>
      ) : null}

      {/* Stats — exact counts from GET /clients/stats (caller's scope). */}
      <div className="mb-5 mt-6 grid grid-cols-2 gap-[14px] lg:grid-cols-4">
        <StatCard value={stats ? stats.total : "—"} label="Total clients" note={stats ? `across ${stats.entityTypes} entity type${stats.entityTypes === 1 ? "" : "s"}` : "—"} />
        <StatCard value={stats ? stats.active : "—"} label="Active" note="under active engagement" />
        <StatCard value={stats ? stats.archived : "—"} label="Archived" note="kept out of daily view" />
        <StatCard value={stats ? stats.teamCount : "—"} label="Team on accounts" note="staff serving these clients" />
      </div>

      {/* Toolbar */}
      <div className="mb-[18px] grid grid-cols-1 gap-[10px] rounded-[14px] border border-black/10 bg-card p-3 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1fr)_170px_190px_160px]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute left-[13px] top-1/2 size-4 -translate-y-1/2 text-[#6b7280]" />
          <Input
            aria-label="Search clients"
            placeholder="Search name, client code, PAN, GSTIN…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-10 rounded-full border-black/15 bg-secondary/60 pl-[38px] pr-9 text-[13.5px] shadow-none focus-visible:bg-white focus-visible:ring-sls-lime"
          />
          {search ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => { setSearch(""); setDebouncedSearch(""); setPage(1); }}
              className="absolute right-[9px] top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
        <Select
          aria-label="Filter by status"
          value={status}
          onChange={(event) => { setStatus(event.target.value as "" | ClientStatus); setPage(1); }}
          className="h-10 rounded-full border-black/15 bg-white text-[13.5px] shadow-none focus-visible:ring-sls-lime"
        >
          <option value="">Active + archived</option>
          <option value="ACTIVE">Active</option>
          <option value="ARCHIVED">Archived</option>
        </Select>
        <Select
          aria-label="Filter by entity type"
          value={entityType}
          onChange={(event) => { setEntityType(event.target.value as "" | ClientEntityType); setPage(1); }}
          className="h-10 rounded-full border-black/15 bg-white text-[13.5px] shadow-none focus-visible:ring-sls-lime"
        >
          <option value="">All entity types</option>
          {CLIENT_ENTITY_TYPES.map((type) => (
            <option key={type} value={type}>{ENTITY_TYPE_LABELS[type]}</option>
          ))}
        </Select>
        <Select
          aria-label="Filter by service"
          value={service}
          onChange={(event) => { setService(event.target.value); setPage(1); }}
          className="h-10 rounded-full border-black/15 bg-white text-[13.5px] shadow-none focus-visible:ring-sls-lime"
        >
          <option value="">All services</option>
          {servicesQuery.data?.data.map((row) => (
            <option key={row.code} value={row.code}>{row.name}</option>
          ))}
        </Select>
      </div>

      {hasFilters ? (
        <button type="button" onClick={clearFilters} className="-mt-2 mb-4 self-start text-[13px] font-medium text-black hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime">
          Clear all filters
        </button>
      ) : null}

      {clientsQuery.isPending ? <LoadingState label="Loading clients…" skeletonOnly /> : null}

      {clientsQuery.isError ? (
        <EmptyState title="Could not load clients" description={apiErrorText(clientsQuery.error)} />
      ) : null}

      {clientsQuery.isSuccess && items.length === 0 ? (
        <div className="rounded-[14px] border border-black/10 bg-card px-5 py-[58px] text-center">
          <Inbox className="mx-auto size-[34px] text-muted-foreground" />
          <h2 className="mt-3.5 text-lg font-semibold">{hasFilters ? "No clients match" : "No clients yet"}</h2>
          <p className="mt-1.5 text-[13.5px] text-muted-foreground">
            {hasFilters ? "Try a different search term or clear the filters." : "Add the first client to start tracking its work."}
          </p>
          {hasFilters ? (
            <Button variant="outline" size="sm" onClick={clearFilters} className="mt-4 h-9 rounded-full border-black/20 hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">
              Clear filters
            </Button>
          ) : canAdd ? (
            <Link to="/clients/new" className={cn(buttonVariants({ size: "sm" }), "mt-4 h-9 rounded-full bg-black px-4 text-sm text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime")}>
              <Plus className="size-4" />
              New client
            </Link>
          ) : null}
        </div>
      ) : null}

      {items.length > 0 ? (
        <>
          {/* Mobile / small tablet: stacked cards, no sideways table scroll. */}
          <ul className="flex flex-col gap-3 md:hidden">
            {items.map((client) => (
              <ClientCard key={client.id} client={client} serviceLabel={serviceLabel} />
            ))}
          </ul>

          {/* Desktop+: table. Rows link on hover affordance; name stays the real link. */}
          <div className="hidden overflow-hidden rounded-[14px] border border-black/10 bg-card md:block">
            <div className="no-scrollbar overflow-x-auto">
              <table aria-label="Clients list" className="w-full min-w-[1120px] border-collapse">
                <thead>
                  <tr>
                    <th className="whitespace-nowrap border-b border-black/10 bg-secondary/70 px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Client</th>
                    <th className="whitespace-nowrap border-b border-black/10 bg-secondary/70 px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Entity</th>
                    <th className="whitespace-nowrap border-b border-black/10 bg-secondary/70 px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Team</th>
                    <th className="whitespace-nowrap border-b border-black/10 bg-secondary/70 px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">GSTIN / PAN</th>
                    <th className="whitespace-nowrap border-b border-black/10 bg-secondary/70 px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Services</th>
                    <th className="whitespace-nowrap border-b border-black/10 bg-secondary/70 px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Status</th>
                                      </tr>
                </thead>
                <tbody>
                  {items.map((client) => (
                    <tr key={client.id} className="group transition-colors hover:bg-sls-lime/[0.07]">
                      <td className="border-b border-black/10 px-4 py-[13px] align-middle">
                        <ClientIdentity client={client} />
                      </td>
                      <td className="whitespace-nowrap border-b border-black/10 px-4 py-[13px] align-middle text-[13.5px] text-secondary-foreground">
                        {ENTITY_TYPE_LABELS[client.entityType]}
                      </td>
                      <td className="border-b border-black/10 px-4 py-[13px] align-middle">
                        <TeamCell client={client} />
                      </td>
                      <td className="whitespace-nowrap border-b border-black/10 px-4 py-[13px] align-middle">
                        <TaxIds client={client} />
                      </td>
                      <td className="border-b border-black/10 px-4 py-[13px] align-middle">
                        <ServiceChips client={client} serviceLabel={serviceLabel} />
                      </td>
                      <td className="border-b border-black/10 px-4 py-[13px] align-middle">
                        <StatusPill client={client} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}

      {meta && items.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-black/10 bg-white px-4 py-3">
          <span className="text-[13px] tabular-nums text-muted-foreground">
            Showing {items.length} of {meta.total} client{meta.total === 1 ? "" : "s"}
          </span>
          <div className="flex items-center gap-1.5">
            <span className="mr-2 text-[13px] tabular-nums text-muted-foreground">
              Page {meta.page} of {meta.totalPages}
            </span>
            <button type="button" aria-label="Previous page" disabled={meta.page <= 1} onClick={() => setPage(meta.page - 1)} className="grid size-8 place-items-center rounded-full border border-black/15 bg-white text-secondary-foreground transition-colors hover:border-sls-lime hover:bg-sls-lime/15 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime disabled:cursor-default disabled:opacity-40">
              <ChevronLeft className="size-3.5" />
            </button>
            <button type="button" aria-label="Next page" disabled={meta.page >= meta.totalPages} onClick={() => setPage(meta.page + 1)} className="grid size-8 place-items-center rounded-full border border-black/15 bg-white text-secondary-foreground transition-colors hover:border-sls-lime hover:bg-sls-lime/15 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime disabled:cursor-default disabled:opacity-40">
              <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}