import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { apiErrorText } from "@/lib/api";
import {
  createStaff,
  staffKeys,
  updateStaff,
  useStaff,
  type StaffMember,
} from "@/modules/staff/api";
import {
  StaffForm,
  emptyStaffForm,
  staffFormToCreate,
  staffFormToUpdate,
  staffToForm,
  type StaffFormValues,
} from "@/modules/staff/components/StaffForm";

export function StaffFormPage() {
  const { id } = useParams<{ id: string }>();
  const staffId = id ?? "";
  const mode: "create" | "edit" = staffId ? "edit" : "create";

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const staffQuery = useStaff(staffId, mode === "edit");

  const mutation = useMutation({
    mutationFn: (values: StaffFormValues): Promise<StaffMember> =>
      mode === "create"
        ? createStaff(staffFormToCreate(values))
        : updateStaff(staffId, staffFormToUpdate(values)),
    onSuccess: async (_staff, values) => {
      await queryClient.invalidateQueries({ queryKey: staffKeys.all });
      const loginId = values.createLogin ? values.loginId.trim() : "";
      navigate("/staff", {
        replace: true,
        state: {
          notice:
            mode === "edit"
              ? "Staff member updated."
              : loginId
                ? `Staff member added. Login "${loginId}" was created — they must change the password at first sign-in.`
                : "Staff member added.",
        },
      });
    },
    onError: (err) => setError(apiErrorText(err)),
  });

  const member = staffQuery.data;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col">
      <Link to="/staff" className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime">
        <ArrowLeft className="size-3.5" /> Back to staff directory
      </Link>
      <div>
        <span aria-hidden="true" className="mb-3 block h-[3px] w-[42px] bg-sls-lime" />
        <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">
          {mode === "create" ? "Add staff member" : "Edit staff member"}
        </h1>
        <p className="mt-[7px] text-[14.5px] text-muted-foreground">
          {mode === "create"
            ? "Add a new person to your firm's directory."
            : member
              ? `Update ${member.fullName}'s details.`
              : "Update this staff member's details."}
        </p>
      </div>

      <div className="mt-6">
        {mode === "edit" && staffQuery.isPending ? (
          <div className="rounded-[14px] border border-black/10 bg-card p-5">
            <LoadingState label="Loading staff member…" skeletonOnly />
          </div>
        ) : null}

        {staffQuery.isError ? (
          <div className="rounded-[14px] border border-black/10 bg-card p-5">
            <EmptyState
              title="Could not load this staff member"
              description={apiErrorText(staffQuery.error)}
              action={
                <Link to="/staff" className="text-sm font-medium text-black hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime">
                  Back to staff directory
                </Link>
              }
            />
          </div>
        ) : null}

        {mode === "create" || member ? (
          <StaffForm
            key={member?.updatedAt ?? "new"}
            mode={mode}
            initial={member ? staffToForm(member) : emptyStaffForm}
            staffId={staffId || undefined}
            login={{ loginId: member?.loginId ?? null, loginActive: member?.loginActive ?? null }}
            submitting={mutation.isPending}
            error={error}
            onSubmit={(values) => mutation.mutate(values)}
            onCancel={() => navigate("/staff")}
          />
        ) : null}
      </div>
    </div>
  );
}
