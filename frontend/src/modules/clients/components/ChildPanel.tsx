import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { apiErrorText } from "@/lib/api";
import { clientKeys, type Client } from "../api";

/**
 * Runs one add / change / remove on a client's child lists, then reloads the client.
 * `onSuccess` runs only when the server accepted the change, so a form stays open on a 400.
 */
export function useChildSave() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (work: () => Promise<unknown>) => work(),
    onMutate: () => setError(null),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: clientKeys.all });
    },
    onError: (err) => setError(apiErrorText(err)),
  });

  return {
    save: (work: () => Promise<unknown>, options?: { onSuccess?: () => void }) =>
      mutation.mutate(work, options),
    pending: mutation.isPending,
    error,
  };
}

/** What every tab of the client page gets: the client, and whether this user may change it. */
export interface ClientTabProps {
  client: Client;
  canEdit: boolean;
}

/** The error of the last failed save, if any. */
export function TabError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
      {error}
    </p>
  );
}

export function AddButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <div>
      <Button type="button" size="sm" variant="outline" onClick={onClick} disabled={disabled}>
        <Plus className="size-4" />
        {label}
      </Button>
    </div>
  );
}

interface ChildFormProps {
  title: string;
  onSubmit: () => void;
  onCancel: () => void;
  submitting: boolean;
  children: ReactNode;
}

/** Card around the add / edit form of one row in a child list. */
export function ChildForm({ title, onSubmit, onCancel, submitting, children }: ChildFormProps) {
  return (
    <form
      className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3 sm:p-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <p className="text-sm font-semibold">{title}</p>
      {children}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={submitting}>
          {submitting ? "Saving…" : "Save"}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** The rows of a child list. Pass `ChildRow` items. */
export function ChildList({ children }: { children: ReactNode }) {
  return <ul className="divide-y rounded-lg border bg-card">{children}</ul>;
}

/** One row of a child list: the details, then the actions below on phones and to the right from sm. */
export function ChildRow({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <li className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">{children}</div>
      {actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
    </li>
  );
}

export function RowActions({
  onEdit,
  onDelete,
  disabled,
}: {
  onEdit?: () => void;
  onDelete?: () => void;
  disabled?: boolean;
}) {
  return (
    <>
      {onEdit ? (
        <Button type="button" size="sm" variant="outline" onClick={onEdit} disabled={disabled}>
          <Pencil className="size-3.5" />
          Edit
        </Button>
      ) : null}
      {onDelete ? (
        <Button type="button" size="sm" variant="outline" onClick={onDelete} disabled={disabled}>
          <Trash2 className="size-3.5" />
          Remove
        </Button>
      ) : null}
    </>
  );
}
