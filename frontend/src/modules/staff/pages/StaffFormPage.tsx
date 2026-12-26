import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Card, CardContent } from "@/components/ui/card";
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
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold sm:text-2xl">
          {mode === "create" ? "Add staff member" : "Edit staff member"}
        </h1>
        <Link to="/staff" className="text-sm text-primary hover:underline">
          Back to staff directory
        </Link>
      </div>

      <Card>
        <CardContent className="p-4 sm:p-6">
          {mode === "edit" && staffQuery.isPending ? <LoadingState label="Loading staff member…" /> : null}

          {staffQuery.isError ? (
            <EmptyState
              title="Could not load this staff member"
              description={apiErrorText(staffQuery.error)}
              action={
                <Link to="/staff" className="text-sm text-primary hover:underline">
                  Back to staff directory
                </Link>
              }
            />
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
        </CardContent>
      </Card>
    </div>
  );
}
