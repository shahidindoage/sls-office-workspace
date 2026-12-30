import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Network, Pencil, Plus, Trash2, Users } from "lucide-react";
import { useState, type FormEvent } from "react";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { StaffPicker } from "@/components/StaffPicker";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { apiErrorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { createTeam, deleteTeam, teamsKeys, updateTeam, useTeams, type Team } from "../api";

const inputClass = "h-10 rounded-full border-black/15 bg-secondary/60 px-[13px] text-[13.5px] shadow-none focus-visible:bg-white focus-visible:ring-sls-lime";
const TEAM_DOT_COLORS = ["#111111", "#65a30d", "#6b7280", "#000000", "#9ca3af"];

function teamDotColor(teamName: string): string {
  let sum = 0;
  for (const ch of teamName) sum += ch.charCodeAt(0);
  return TEAM_DOT_COLORS[sum % TEAM_DOT_COLORS.length] ?? TEAM_DOT_COLORS[0]!;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return `${(parts[0]?.[0] ?? "").toUpperCase()}${(parts[1]?.[0] ?? "").toUpperCase()}`;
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

/** `id` is null while adding a team. */
interface TeamDraft {
  id: string | null;
  name: string;
  tlStaffId: string;
}

export function TeamsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canManage = user?.role === "PARTNER" || user?.role === "HR_ADMIN";

  const teamsQuery = useTeams();
  const [draft, setDraft] = useState<TeamDraft | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Team names also show in the staff directory, so refresh both.
  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: teamsKeys.all }),
      queryClient.invalidateQueries({ queryKey: ["staff"] }),
    ]);
  };

  const saveMutation = useMutation({
    mutationFn: (values: TeamDraft) =>
      values.id
        ? updateTeam(values.id, { name: values.name.trim(), tlStaffId: values.tlStaffId || null })
        : createTeam({ name: values.name.trim(), tlStaffId: values.tlStaffId || null }),
    onSuccess: async () => {
      await refresh();
      setDraft(null);
      setError(null);
    },
    onError: (err) => setError(apiErrorText(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteTeam(id),
    onSuccess: async () => {
      await refresh();
      setError(null);
    },
    onError: (err) => setError(apiErrorText(err)),
  });

  const teams = teamsQuery.data?.data ?? [];
  const draftTeam = draft?.id ? teams.find((team) => team.id === draft.id) : undefined;

  const stats = teamsQuery.isSuccess
    ? {
        total: teams.length,
        members: teams.reduce((sum, t) => sum + t.memberCount, 0),
        withoutTl: teams.filter((t) => !t.tlName).length,
        inactiveTl: teams.filter((t) => t.tlStatus === "INACTIVE").length,
      }
    : null;

  const startCreate = () => {
    setError(null);
    setDraft({ id: null, name: "", tlStaffId: "" });
  };

  const startEdit = (team: Team) => {
    setError(null);
    setDraft({ id: team.id, name: team.name, tlStaffId: team.tlStaffId ?? "" });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (draft) saveMutation.mutate(draft);
  };

  const th = "whitespace-nowrap border-b border-black/10 bg-secondary/70 px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground";
  const td = "border-b border-black/10 px-4 py-[13px] align-middle";

  const confirmDelete = (team: Team) => {
    if (window.confirm(`Delete team "${team.name}"?`)) deleteMutation.mutate(team.id);
  };
  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span aria-hidden="true" className="mb-3 block h-[3px] w-[42px] bg-sls-lime" />
          <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">Teams</h1>
          <p className="mt-[7px] text-[14.5px] text-muted-foreground">Each team is led by a Manager (TL) or a Partner.</p>
        </div>
        {canManage && !draft ? (
          <div className="pt-1">
            <Button size="sm" onClick={startCreate} className="h-9 rounded-full bg-black px-4 text-sm text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime">
              <Plus className="size-4" /> Add team
            </Button>
          </div>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="mt-4 rounded-[12px] border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-[13.5px] text-destructive">{error}</p>
      ) : null}

      {stats ? (
        <div className="mb-5 mt-6 grid grid-cols-2 gap-[14px] lg:grid-cols-4">
          <StatCard value={stats.total} label="Total teams" note="named groups in your firm" />
          <StatCard value={stats.members} label="Team members" note="staff assigned to a team" />
          <StatCard value={stats.withoutTl} label="Without a TL" note="no team lead assigned" />
          <StatCard value={stats.inactiveTl} label="Inactive TL" note="lead needs replacing" />
        </div>
      ) : null}

      <Dialog
        open={!!draft}
        onClose={() => { if (!saveMutation.isPending) setDraft(null); }}
        title={draft?.id ? `Edit ${draftTeam?.name ?? "team"}` : "Add team"}
        description="Each team is led by a Manager (TL) or a Partner."
      >
        {draft ? (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Field label="Team name" htmlFor="teamName">
              <Input
                id="teamName"
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                maxLength={80}
                autoFocus
                required
                className={inputClass}
                placeholder="e.g. Compliance A"
              />
            </Field>
            <Field label="Team lead" htmlFor="teamTl" hint="A Manager (TL) or a Partner.">
              <StaffPicker
                id="teamTl"
                value={draft.tlStaffId}
                onChange={(staffId) => setDraft({ ...draft, tlStaffId: staffId })}
                inactiveOption={
                  draftTeam?.tlStaffId && draftTeam.tlStatus === "INACTIVE"
                    ? { id: draftTeam.tlStaffId, fullName: draftTeam.tlName ?? "" }
                    : undefined
                }
              />
            </Field>
            {error ? (
              <p role="alert" className="rounded-[12px] border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-[13.5px] text-destructive">{error}</p>
            ) : null}
            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-black/10 pt-4">
              <Button type="button" variant="outline" onClick={() => setDraft(null)} disabled={saveMutation.isPending} className="h-10 rounded-full border-black/20 px-4 text-[13.5px] hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">Cancel</Button>
              <Button type="submit" disabled={saveMutation.isPending} className="h-10 rounded-full bg-black px-5 text-[13.5px] text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime">
                {saveMutation.isPending ? "Saving…" : draft.id ? "Save changes" : "Add team"}
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>

      {teamsQuery.isPending ? <LoadingState label="Loading teams…" skeletonOnly /> : null}

      {teamsQuery.isError ? (
        <div className="rounded-[14px] border border-black/10 bg-card p-5">
          <EmptyState title="Could not load teams" description={apiErrorText(teamsQuery.error)} />
        </div>
      ) : null}

      {teamsQuery.isSuccess && teams.length === 0 && !draft ? (
        <div className="rounded-[14px] border border-black/10 bg-card px-5 py-[58px] text-center">
          <Network className="mx-auto size-[34px] text-muted-foreground" />
          <h2 className="mt-3.5 text-lg font-semibold">No teams yet</h2>
          <p className="mt-1.5 text-[13.5px] text-muted-foreground">
            {canManage ? "Add the first team to start organising staff." : "Teams will appear here once they are created."}
          </p>
          {canManage ? (
            <Button size="sm" onClick={startCreate} className="mt-4 h-9 rounded-full bg-black px-4 text-sm text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime">
              <Plus className="size-4" /> Add team
            </Button>
          ) : null}
        </div>
      ) : null}

      {teams.length > 0 ? (
        <>
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-[13px] tabular-nums text-muted-foreground">Showing {teams.length} of {teams.length} teams</span>
            <span className="text-[12.5px] text-muted-foreground">Sorted by name</span>
          </div>

          <ul className="flex flex-col gap-3 md:hidden">
            {teams.map((team) => (
              <li key={team.id} className="rounded-[14px] border border-black/10 bg-card p-4">
                <div className="flex items-start gap-3">
                  <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-semibold text-white" style={{ background: teamDotColor(team.name) }}>
                    {initials(team.name) || "?"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold leading-snug">{team.name}</p>
                    <p className="mt-0.5 text-[12.5px] text-muted-foreground">{team.memberCount} member{team.memberCount === 1 ? "" : "s"}</p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-black/10 bg-white px-2.5 py-1 text-[11px] font-semibold tracking-[0.04em] text-secondary-foreground">
                    <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full" style={{ background: teamDotColor(team.name) }} />
                    {team.name}
                  </span>
                </div>
                <p className="mt-3 text-[13px] text-muted-foreground">
                  TL: <span className="font-medium text-secondary-foreground">{team.tlName ?? "Not assigned"}</span>
                  {team.tlStatus === "INACTIVE" ? (
                    <span className="mt-1 flex items-center gap-1.5 text-[13px] font-medium text-destructive">
                      <AlertTriangle className="size-3.5 shrink-0" /> The TL is inactive — assign a new team lead.
                    </span>
                  ) : null}
                </p>
                {canManage ? (
                  <div className="mt-3 flex justify-end gap-1.5 border-t border-dashed border-black/15 pt-3">
                    <Button variant="outline" size="sm" onClick={() => startEdit(team)} disabled={!!draft} className="h-8 rounded-full border-black/20 px-2.5 text-xs hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">
                      <Pencil className="size-3.5" /> Edit
                    </Button>
                    <Button variant="outline" size="sm" disabled={deleteMutation.isPending} onClick={() => confirmDelete(team)} className="h-8 rounded-full border-black/20 px-2.5 text-xs hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">
                      <Trash2 className="size-3.5" /> Delete
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>

          <div className="hidden overflow-hidden rounded-[14px] border border-black/10 bg-card md:block">
            <div className="no-scrollbar overflow-x-auto">
              <table aria-label="Teams list" className="w-full min-w-[760px] border-collapse">
                <thead>
                  <tr>
                    <th className={th}>Team</th>
                    <th className={th}>Team lead (TL)</th>
                    <th className={th}>Members</th>
                    {canManage ? <th className={cn(th, "text-right")}>Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {teams.map((team) => (
                    <tr key={team.id} className="transition-colors hover:bg-sls-lime/[0.07]">
                      <td className={td}>
                        <div className="flex min-w-[200px] items-center gap-3">
                          <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold text-white" style={{ background: teamDotColor(team.name) }}>
                            {initials(team.name) || "?"}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-[14.5px] font-semibold leading-[1.3]">{team.name}</span>
                          </span>
                        </div>
                      </td>
                      <td className={td}>
                        {team.tlName ? (
                          <span className="flex flex-col">
                            <span className="whitespace-nowrap text-[13.5px] font-medium text-secondary-foreground">{team.tlName}</span>
                            {team.tlStatus === "INACTIVE" ? (
                              <span className="mt-0.5 flex items-center gap-1.5 text-[12px] font-medium text-destructive">
                                <AlertTriangle className="size-3.5 shrink-0" /> TL inactive — assign a new lead.
                              </span>
                            ) : null}
                          </span>
                        ) : (
                          <span className="inline-flex items-center whitespace-nowrap rounded-full border border-dashed border-black/20 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">Not assigned</span>
                        )}
                      </td>
                      <td className={cn(td, "whitespace-nowrap text-[13.5px] tabular-nums text-secondary-foreground")}>
                        <span className="inline-flex items-center gap-1.5"><Users className="size-3.5 text-muted-foreground" />{team.memberCount}</span>
                      </td>
                      {canManage ? (
                        <td className={cn(td, "text-right")}>
                          <span className="inline-flex items-center justify-end gap-1.5">
                            <Button variant="outline" size="sm" onClick={() => startEdit(team)} disabled={!!draft} className="h-8 rounded-full border-black/20 px-2.5 text-xs hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">
                              <Pencil className="size-3.5" /> Edit
                            </Button>
                            <Button variant="outline" size="sm" disabled={deleteMutation.isPending} onClick={() => confirmDelete(team)} className="h-8 rounded-full border-black/20 px-2.5 text-xs hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">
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
        </>
      ) : null}
    </div>
  );
}