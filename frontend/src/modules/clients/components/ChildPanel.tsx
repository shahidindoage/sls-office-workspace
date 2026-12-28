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
    <p className="rounded-[10px] border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-[13.5px] text-destructive">
      {error}
    </p>
  );
}

export function AddButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <div>
      <Button type="button" size="sm" variant="outline" onClick={onClick} disabled={disabled} className="h-9 rounded-[10px] px-4 text-[13px]">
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
      className="flex flex-col gap-3 rounded-[14px] border border-border bg-card p-4 sm:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <p className="font-serif text-[17px] font-semibold">{title}</p>
      {children}
      <div className="flex flex-wrap items-center gap-2.5 border-t border-border pt-3.5">
        <Button type="submit" size="sm" disabled={submitting} className="h-9 rounded-[10px] px-4 text-[13px]">
          {submitting ? "Saving…" : "Save changes"}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel} disabled={submitting} className="h-9 rounded-[10px] px-4 text-[13px]">
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** The rows of a child list. Pass `ChildRow` items. */
export function ChildList({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-secondary overflow-hidden rounded-[14px] border border-border bg-card">{children}</ul>;
}

/** One row of a child list: the details, then the actions below on phones and to the right from sm. */
export function ChildRow({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <li className="flex flex-col gap-2.5 px-4 py-[13px] transition-colors hover:bg-secondary/50 sm:flex-row sm:items-center sm:justify-between">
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
        <Button type="button" size="sm" variant="outline" onClick={onEdit} disabled={disabled} className="h-8 rounded-lg px-2.5 text-xs">
          <Pencil className="size-3.5" />
          Edit
        </Button>
      ) : null}
      {onDelete ? (
        <Button type="button" size="sm" variant="outline" onClick={onDelete} disabled={disabled} className="h-8 rounded-lg px-2.5 text-xs">
          <Trash2 className="size-3.5" />
          Remove
        </Button>
      ) : null}
    </>
  );
}
