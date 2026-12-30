import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Pencil, Search, UserPlus, Users, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { apiErrorText } from "@/lib/api";
import { ROLE_LABELS, useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { useTeams } from "@/modules/teams/api";
import {
  STAFF_ROLES,
  TEAM_LEAD_ROLES,
  updateStaff,
  useStaffList,
  useStaffStats,
  type StaffMember,
  type StaffRole,
  type StaffStatus,
} from "../api";

const PAGE_SIZE = 8;

const AVATAR_CLASSES = [
  "bg-black text-sls-lime",
  "bg-sls-lime text-black",
  "bg-black/10 text-black",
  "bg-secondary text-secondary-foreground",
  "bg-black/70 text-white",
];

const TEAM_DOT_COLORS = ["#111111", "#65a30d", "#6b7280", "#000000", "#9ca3af"];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return `${(parts[0]?.[0] ?? "").toUpperCase()}${(parts[1]?.[0] ?? "").toUpperCase()}`;
}

function avatarClass(member: StaffMember): string {
  let sum = 0;
  for (const ch of member.fullName) sum += ch.charCodeAt(0);
  return AVATAR_CLASSES[sum % 5] ?? AVATAR_CLASSES[0]!;
}

function teamDotColor(teamName: string): string {
  let sum = 0;
  for (const ch of teamName) sum += ch.charCodeAt(0);
  return TEAM_DOT_COLORS[sum % TEAM_DOT_COLORS.length] ?? TEAM_DOT_COLORS[0]!;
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

function StatusPill({ member }: { member: StaffMember }) {
  const active = member.status === "ACTIVE";
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-[7px] whitespace-nowrap rounded-full px-[11px] py-1 text-xs font-semibold", active ? "bg-black text-sls-lime" : "bg-secondary text-muted-foreground")}>
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", active ? "bg-sls-lime" : "bg-[#9ca3af]")} />
      {active ? "Active" : "Inactive"}
    </span>
  );
}

function TeamChip({ member }: { member: StaffMember }) {
  if (!member.teamName) {
    return <span className="inline-flex items-center whitespace-nowrap rounded-full border border-dashed border-black/20 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">No team</span>;
  }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-black/10 bg-white px-2.5 py-1 text-[11px] font-semibold tracking-[0.04em] text-secondary-foreground">
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full" style={{ background: teamDotColor(member.teamName) }} />
      {member.teamName}
    </span>
  );
}

function MemberActions({ member, onToggleStatus, toggling }: { member: StaffMember; onToggleStatus: (m: StaffMember) => void; toggling: boolean }) {
  return (
    <span className="inline-flex items-center justify-end gap-1.5">
      <Link to={`/staff/${member.id}/edit`} aria-label={`Edit ${member.fullName}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-8 gap-1.5 rounded-full border-black/20 px-2.5 text-xs hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime")}>
        <Pencil className="size-3.5" />
        Edit
      </Link>
      <Button variant="outline" size="sm" disabled={toggling} onClick={() => onToggleStatus(member)} className="h-8 rounded-full border-black/20 px-2.5 text-xs hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">
        {member.status === "ACTIVE" ? "Deactivate" : "Reactivate"}
      </Button>
    </span>
  );
}

/** Compact mobile row — no tall card, no duplicated team text. */
function StaffMobileRow({ member, canManage, canSeeDetails, onToggleStatus, toggling }: {
  member: StaffMember;
  canManage: boolean;
  canSeeDetails: boolean;
  onToggleStatus: (m: StaffMember) => void;
  toggling: boolean;
}) {
  const isLead = TEAM_LEAD_ROLES.includes(member.role);
  return (
    <li className="rounded-[14px] border border-black/10 bg-card p-4">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className={cn("grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-semibold", avatarClass(member))}>
          {initials(member.fullName) || "?"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold leading-snug">{member.fullName}</p>
          <p className={cn("mt-0.5 text-[12.5px]", isLead ? "font-semibold text-black" : "text-muted-foreground")}>
            {ROLE_LABELS[member.role]}{isLead ? " · Lead" : ""}
          </p>
        </div>
        <StatusPill member={member} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <TeamChip member={member} />
        {canSeeDetails && member.tlName ? <span className="text-[12.5px] text-muted-foreground">Reports to {member.tlName}</span> : null}
      </div>
      {canSeeDetails && (member.email || member.employeeCode || member.skills?.length) ? (
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
          {[member.employeeCode, member.email].filter(Boolean).join(" · ")}
          {member.skills?.length ? <span className="block">Skills: {member.skills.join(", ")}</span> : null}
        </p>
      ) : null}
      {canManage ? (
        <div className="mt-3 flex justify-end border-t border-dashed border-black/15 pt-3">
          <MemberActions member={member} onToggleStatus={onToggleStatus} toggling={toggling} />
        </div>
      ) : null}
    </li>
  );
}

export function StaffDirectoryPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const location = useLocation();
  const canManage = user?.role === "PARTNER" || user?.role === "HR_ADMIN";
  const canSeeDetails = !!user && user.role !== "TEAM_MEMBER";
  const notice = (location.state as { notice?: string } | null)?.notice;

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [teamId, setTeamId] = useState("");
  const [role, setRole] = useState<"" | StaffRole>("");
  const [status, setStatus] = useState<"" | StaffStatus>("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const staffQuery = useStaffList({ page, pageSize: PAGE_SIZE, search: debouncedSearch || undefined, teamId: teamId || undefined, role: role || undefined, status: status || undefined });
  const teamsQuery = useTeams();
  const stats = useStaffStats().data ?? null;

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: StaffStatus }) => updateStaff(id, { status }),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["staff"] }); },
  });

  const toggleStatus = (member: StaffMember) => {
    const next: StaffStatus = member.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    const question = next === "INACTIVE"
      ? `Deactivate ${member.fullName}? They will be signed out and cannot be assigned new work. Their history is kept.`
      : `Reactivate ${member.fullName}?`;
    if (window.confirm(question)) statusMutation.mutate({ id: member.id, status: next });
  };

  const hasFilters = Boolean(debouncedSearch || teamId || role || status);
  const clearFilters = () => { setSearch(""); setDebouncedSearch(""); setTeamId(""); setRole(""); setStatus(""); setPage(1); };

  const items = staffQuery.data?.data ?? [];
  const meta = staffQuery.data?.meta;
  const th = "whitespace-nowrap border-b border-black/10 bg-secondary/70 px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground";
  const td = "border-b border-black/10 px-4 py-[13px] align-middle";

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span aria-hidden="true" className="mb-3 block h-[3px] w-[42px] bg-sls-lime" />
          <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">Staff</h1>
          <p className="mt-[7px] text-[14.5px] text-muted-foreground">
            {canSeeDetails ? "The people behind the practice — your firm's directory." : "Your colleagues and their teams."}
          </p>
        </div>
        {canManage ? (
          <div className="pt-1">
            <Link to="/staff/new" className={cn(buttonVariants({ size: "sm" }), "h-9 rounded-full bg-black px-4 text-sm text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime")}>
              <UserPlus className="size-4" /> Add staff member
            </Link>
          </div>
        ) : null}
      </div>

      {notice ? <p className="mt-4 rounded-[12px] border border-black bg-black/5 px-3.5 py-2.5 text-sm font-medium" role="status">{notice}</p> : null}
      {statusMutation.isError ? <p className="mt-4 rounded-[12px] border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive" role="alert">{apiErrorText(statusMutation.error)}</p> : null}

      <div className="mb-5 mt-6 grid grid-cols-2 gap-[14px] lg:grid-cols-4">
        <StatCard value={stats ? stats.total : "—"} label="Total staff" note={stats ? `across ${STAFF_ROLES.length} roles` : "—"} />
        <StatCard value={stats ? stats.active : "—"} label="Active" note="on the current roster" />
        <StatCard value={stats ? stats.inactive : "—"} label="Inactive" note="signed out of daily work" />
        <StatCard value={stats ? stats.namedTeams : "—"} label="Named teams" note="plus unassigned staff" />
      </div>

      <div className="mb-3 grid grid-cols-1 gap-[10px] rounded-[14px] border border-black/10 bg-card p-3 sm:grid-cols-2 lg:grid-cols-[minmax(220px,1fr)_200px_180px_160px]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute left-[13px] top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search staff" placeholder={canSeeDetails ? "Search staff by name, role or team…" : "Search by name…"} value={search} onChange={(e) => setSearch(e.target.value)} className="h-10 rounded-full border-black/15 bg-secondary/60 pl-[38px] pr-9 text-[13.5px] shadow-none focus-visible:bg-white focus-visible:ring-sls-lime" />
          {search ? <button type="button" aria-label="Clear search" onClick={() => { setSearch(""); setDebouncedSearch(""); setPage(1); }} className="absolute right-[9px] top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"><X className="size-3.5" /></button> : null}
        </div>
        <Select aria-label="Filter by team" value={teamId} onChange={(e) => { setTeamId(e.target.value); setPage(1); }} className="h-10 rounded-full border-black/15 bg-white text-[13.5px] shadow-none focus-visible:ring-sls-lime">
          <option value="">All teams</option>
          {teamsQuery.data?.data.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
        <Select aria-label="Filter by role" value={role} onChange={(e) => { setRole(e.target.value as "" | StaffRole); setPage(1); }} className="h-10 rounded-full border-black/15 bg-white text-[13.5px] shadow-none focus-visible:ring-sls-lime">
          <option value="">All roles</option>
          {STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </Select>
        <Select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value as "" | StaffStatus); setPage(1); }} className="h-10 rounded-full border-black/15 bg-white text-[13.5px] shadow-none focus-visible:ring-sls-lime">
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </Select>
      </div>

      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="text-[13px] tabular-nums text-muted-foreground">{meta ? `Showing ${items.length} of ${meta.total} staff` : "—"}</span>
        <span className="text-[12.5px] text-muted-foreground">Sorted by name</span>
      </div>

      {hasFilters ? <button type="button" onClick={clearFilters} className="mb-4 self-start text-[13px] font-medium text-black hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime">Clear all filters</button> : null}

      {staffQuery.isPending ? <LoadingState label="Loading staff…" skeletonOnly /> : null}
      {staffQuery.isError ? <EmptyState title="Could not load the staff directory" description={apiErrorText(staffQuery.error)} /> : null}

      {staffQuery.isSuccess && items.length === 0 ? (
        <div className="rounded-[14px] border border-black/10 bg-card px-5 py-[58px] text-center">
          <Users className="mx-auto size-[34px] text-muted-foreground" />
          <h2 className="mt-3.5 text-lg font-semibold">{hasFilters ? "No staff match" : "No staff yet"}</h2>
          <p className="mt-1.5 text-[13.5px] text-muted-foreground">{hasFilters ? "Try a different search term or clear the filters." : "Add the first staff member to start building your firm."}</p>
          {hasFilters ? <Button variant="outline" size="sm" onClick={clearFilters} className="mt-4 h-9 rounded-full border-black/20 hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">Clear filters</Button>
            : canManage ? <Link to="/staff/new" className={cn(buttonVariants({ size: "sm" }), "mt-4 h-9 rounded-full bg-black px-4 text-sm text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime")}><UserPlus className="size-4" /> Add staff member</Link> : null}
        </div>
      ) : null}

      {items.length > 0 ? (
        <>
          {/* Mobile: compact rows */}
          <ul className="flex flex-col gap-3 md:hidden">
            {items.map((m) => <StaffMobileRow key={m.id} member={m} canManage={canManage} canSeeDetails={canSeeDetails} onToggleStatus={toggleStatus} toggling={statusMutation.isPending} />)}
          </ul>

          {/* Desktop+: compact table, same pattern as Clients */}
          <div className="hidden overflow-hidden rounded-[14px] border border-black/10 bg-card md:block">
            <div className="no-scrollbar overflow-x-auto">
              <table aria-label="Staff list" className="w-full min-w-[1000px] border-collapse">
                <thead>
                  <tr>
                    <th className={th}>Staff</th>
                    <th className={th}>Role</th>
                    <th className={th}>Team</th>
                    {canSeeDetails ? <th className={th}>Reports to</th> : null}
                    {canSeeDetails ? <th className={th}>Contact</th> : null}
                    {canSeeDetails ? <th className={th}>Skills</th> : null}
                    <th className={th}>Status</th>
                    {canManage ? <th className={cn(th, "text-right")}>Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {items.map((member) => {
                    const isLead = TEAM_LEAD_ROLES.includes(member.role);
                    const contact = [member.employeeCode, member.email].filter(Boolean).join(" · ");
                    return (
                      <tr key={member.id} className="transition-colors hover:bg-sls-lime/[0.07]">
                        <td className={td}>
                          <div className="flex min-w-[190px] items-center gap-3">
                            <span aria-hidden="true" className={cn("grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold", avatarClass(member))}>{initials(member.fullName) || "?"}</span>
                            <span className="min-w-0">
                              <span className="block truncate text-[14.5px] font-semibold leading-[1.3]">{member.fullName}</span>
                              {member.loginId ? <span className="block text-[12px] tabular-nums text-muted-foreground">Login: {member.loginId}</span> : null}
                            </span>
                          </div>
                        </td>
                        <td className={cn(td, "whitespace-nowrap text-[13.5px]")}>
                          <span className={isLead ? "font-semibold text-black" : "text-secondary-foreground"}>{ROLE_LABELS[member.role]}</span>
                          {isLead ? <span className="ml-2 inline-flex items-center gap-1.5 rounded-full bg-sls-lime/30 px-2 py-0.5 align-middle text-[11px] font-semibold text-black"><span aria-hidden="true" className="size-1.5 rounded-full bg-black" />Lead</span> : null}
                        </td>
                        <td className={td}><TeamChip member={member} /></td>
                        {canSeeDetails ? <td className={cn(td, "whitespace-nowrap text-[13.5px] text-secondary-foreground")}>{member.tlName ?? <span className="text-[#c4c4c4]">—</span>}</td> : null}
                        {canSeeDetails ? <td className={cn(td, "max-w-[230px] truncate text-[13px] text-muted-foreground")} title={contact || undefined}>{contact || <span className="text-[#c4c4c4]">—</span>}</td> : null}
                        {canSeeDetails ? (
                          <td className={td}>
                            {member.skills?.length ? (
                              <span className="flex max-w-[220px] flex-wrap gap-1">{member.skills.slice(0, 3).map((s) => <span key={s} className="whitespace-nowrap rounded-full border border-black/10 bg-white px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">{s}</span>)}{member.skills.length > 3 ? <span className="text-[11px] text-muted-foreground">+{member.skills.length - 3}</span> : null}</span>
                            ) : <span className="text-[#c4c4c4]">—</span>}
                          </td>
                        ) : null}
                        <td className={td}><StatusPill member={member} /></td>
                        {canManage ? <td className={cn(td, "text-right")}><MemberActions member={member} onToggleStatus={toggleStatus} toggling={statusMutation.isPending} /></td> : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}

      {meta && items.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-black/10 bg-white px-4 py-3">
          <span className="text-[13px] tabular-nums text-muted-foreground">Showing {items.length} of {meta.total} staff · Page {meta.page} of {meta.totalPages}</span>
          <div className="flex items-center gap-1.5">
            <button type="button" aria-label="Previous page" disabled={meta.page <= 1} onClick={() => setPage(meta.page - 1)} className="grid size-8 place-items-center rounded-full border border-black/15 bg-white text-secondary-foreground transition-colors hover:border-sls-lime hover:bg-sls-lime/15 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime disabled:opacity-40"><ChevronLeft className="size-3.5" /></button>
            <button type="button" aria-label="Next page" disabled={meta.page >= meta.totalPages} onClick={() => setPage(meta.page + 1)} className="grid size-8 place-items-center rounded-full border border-black/15 bg-white text-secondary-foreground transition-colors hover:border-sls-lime hover:bg-sls-lime/15 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime disabled:opacity-40"><ChevronRight className="size-3.5" /></button>
          </div>
        </div>
      ) : null}
    </div>
  );
}