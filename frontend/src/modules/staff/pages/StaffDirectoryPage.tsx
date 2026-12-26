import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Pencil, Search, UserPlus, Users } from "lucide-react";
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
import { ROLE_LABELS, useAuth } from "@/lib/auth";
import { useTeams } from "@/modules/teams/api";
import {
  STAFF_ROLES,
  updateStaff,
  useStaffList,
  type StaffMember,
  type StaffRole,
  type StaffStatus,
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

export function StaffDirectoryPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const location = useLocation();
  const canManage = user?.role === "PARTNER" || user?.role === "HR_ADMIN";
  // Team Members get names only (the server already strips the other fields).
  const canSeeDetails = !!user && user.role !== "TEAM_MEMBER";
  const notice = (location.state as { notice?: string } | null)?.notice;

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [teamId, setTeamId] = useState("");
  const [role, setRole] = useState<"" | StaffRole>("");
  const [status, setStatus] = useState<"" | StaffStatus>("");
  const [page, setPage] = useState(1);

  // Wait for the user to stop typing before searching.
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const staffQuery = useStaffList({
    page,
    pageSize: PAGE_SIZE,
    search: debouncedSearch || undefined,
    teamId: teamId || undefined,
    role: role || undefined,
    status: status || undefined,
  });
  const teamsQuery = useTeams();

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: StaffStatus }) => updateStaff(id, { status }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["staff"] });
    },
  });

  const toggleStatus = (member: StaffMember) => {
    const next: StaffStatus = member.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    const question =
      next === "INACTIVE"
        ? `Deactivate ${member.fullName}? They will be signed out and cannot be assigned new work. Their history is kept.`
        : `Reactivate ${member.fullName}?`;
    if (window.confirm(question)) statusMutation.mutate({ id: member.id, status: next });
  };

  const hasFilters = Boolean(debouncedSearch || teamId || role || status);
  const clearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setTeamId("");
    setRole("");
    setStatus("");
    setPage(1);
  };

  const items = staffQuery.data?.data ?? [];
  const meta = staffQuery.data?.meta;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">Staff directory</h1>
          <p className="text-sm text-muted-foreground">
            {canSeeDetails
              ? "Everyone at the firm, with their team and reporting TL."
              : "Your colleagues and their teams."}
          </p>
        </div>
        {canManage ? (
          <Link to="/staff/new" className={buttonVariants({ size: "sm" })}>
            <UserPlus className="size-4" />
            Add staff
          </Link>
        ) : null}
      </div>

      {notice ? (
        <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          {notice}
        </p>
      ) : null}
      {statusMutation.isError ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {apiErrorText(statusMutation.error)}
        </p>
      ) : null}

      <Card>
        <CardContent className="flex flex-col gap-3 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search staff"
                placeholder={canSeeDetails ? "Search name, email, code" : "Search name"}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="pl-8"
              />
            </div>
            <Select
              aria-label="Filter by team"
              value={teamId}
              onChange={(event) => {
                setTeamId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All teams</option>
              {teamsQuery.data?.data.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by role"
              value={role}
              onChange={(event) => {
                setRole(event.target.value as "" | StaffRole);
                setPage(1);
              }}
            >
              <option value="">All roles</option>
              {STAFF_ROLES.map((staffRole) => (
                <option key={staffRole} value={staffRole}>
                  {ROLE_LABELS[staffRole]}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as "" | StaffStatus);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </Select>
          </div>
          {hasFilters ? (
            <button type="button" onClick={clearFilters} className="self-start text-sm text-primary hover:underline">
              Clear filters
            </button>
          ) : null}
        </CardContent>
      </Card>

      {staffQuery.isPending ? <LoadingState label="Loading staff…" /> : null}

      {staffQuery.isError ? (
        <EmptyState
          title="Could not load the staff directory"
          description={apiErrorText(staffQuery.error)}
        />
      ) : null}

      {staffQuery.isSuccess && items.length === 0 ? (
        <EmptyState
          icon={Users}
          title={hasFilters ? "No staff match these filters" : "No staff yet"}
          description={hasFilters ? "Try a different name or clear the filters." : undefined}
          action={
            hasFilters ? (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : canManage ? (
              <Link to="/staff/new" className={buttonVariants({ size: "sm" })}>
                <UserPlus className="size-4" />
                Add staff
              </Link>
            ) : undefined
          }
        />
      ) : null}

      {items.length > 0 ? (
        <ul className="divide-y rounded-lg border bg-card">
          {items.map((member) => (
            <li
              key={member.id}
              className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {member.fullName}
                  <Badge variant={member.status === "ACTIVE" ? "success" : "secondary"}>
                    {member.status === "ACTIVE" ? "Active" : "Inactive"}
                  </Badge>
                </p>
                <p className="text-sm text-muted-foreground">
                  {ROLE_LABELS[member.role]} · {member.teamName ?? "No team"}
                  {member.tlName ? ` · reports to ${member.tlName}` : ""}
                </p>
                {canSeeDetails ? (
                  <p className="truncate text-sm text-muted-foreground">
                    {[member.employeeCode, member.email, member.phone].filter(Boolean).join(" · ")}
                  </p>
                ) : null}
                {canSeeDetails && member.skills?.length ? (
                  <p className="text-xs text-muted-foreground">Skills: {member.skills.join(", ")}</p>
                ) : null}
              </div>

              {canManage ? (
                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  {member.loginId ? <Badge variant="outline">Login: {member.loginId}</Badge> : null}
                  <Link
                    to={`/staff/${member.id}/edit`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    <Pencil className="size-4" />
                    Edit
                  </Link>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={statusMutation.isPending}
                    onClick={() => toggleStatus(member)}
                  >
                    {member.status === "ACTIVE" ? "Deactivate" : "Reactivate"}
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {meta ? (
        <div className="flex flex-col gap-2">
          <Pagination page={meta.page} totalPages={meta.totalPages} onChange={setPage} />
          <p className="text-xs text-muted-foreground">
            {meta.total} staff member{meta.total === 1 ? "" : "s"}
          </p>
        </div>
      ) : null}
    </div>
  );
}
