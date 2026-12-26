import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Network, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { StaffPicker } from "@/components/StaffPicker";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { apiErrorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { createTeam, deleteTeam, teamsKeys, updateTeam, useTeams, type Team } from "../api";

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
  // While editing, keep the team handy for its TL status.
  const draftTeam = draft?.id ? teams.find((team) => team.id === draft.id) : undefined;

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

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">Teams</h1>
          <p className="text-sm text-muted-foreground">Each team is led by a Manager (TL) or a Partner.</p>
        </div>
        {canManage && !draft ? (
          <Button size="sm" onClick={startCreate}>
            <Plus className="size-4" />
            Add team
          </Button>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {draft ? (
        <Card>
          <CardContent className="p-4">
            <form className="grid grid-cols-1 gap-4 sm:grid-cols-3" onSubmit={handleSubmit}>
              <Field label="Team name" htmlFor="teamName">
                <Input
                  id="teamName"
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  maxLength={80}
                  autoFocus
                  required
                />
              </Field>
              <Field label="Team lead" htmlFor="teamTl" className="sm:col-span-2">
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
              <div className="flex gap-2 sm:col-span-3">
                <Button type="submit" disabled={saveMutation.isPending}>
                  {saveMutation.isPending ? "Saving…" : draft.id ? "Save changes" : "Add team"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setDraft(null)} disabled={saveMutation.isPending}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {teamsQuery.isPending ? <LoadingState label="Loading teams…" /> : null}

      {teamsQuery.isError ? (
        <EmptyState title="Could not load teams" description={apiErrorText(teamsQuery.error)} />
      ) : null}

      {teamsQuery.isSuccess && teams.length === 0 ? (
        <EmptyState
          icon={Network}
          title="No teams yet"
          description={canManage ? "Add the first team to start organising staff." : undefined}
          action={
            canManage && !draft ? (
              <Button size="sm" onClick={startCreate}>
                <Plus className="size-4" />
                Add team
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {teams.length > 0 ? (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {teams.map((team) => (
            <li key={team.id} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
              <div>
                <p className="font-semibold">{team.name}</p>
                <p className="text-sm text-muted-foreground">TL: {team.tlName ?? "Not assigned"}</p>
                {team.tlStatus === "INACTIVE" ? (
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-destructive">
                    <AlertTriangle className="size-4 shrink-0" />
                    The TL is inactive — assign a new team lead.
                  </p>
                ) : null}
                <p className="text-sm text-muted-foreground">
                  {team.memberCount} member{team.memberCount === 1 ? "" : "s"}
                </p>
              </div>
              {canManage ? (
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => startEdit(team)} disabled={!!draft}>
                    <Pencil className="size-4" />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={deleteMutation.isPending}
                    onClick={() => {
                      if (window.confirm(`Delete team "${team.name}"?`)) deleteMutation.mutate(team.id);
                    }}
                  >
                    <Trash2 className="size-4" />
                    Delete
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
