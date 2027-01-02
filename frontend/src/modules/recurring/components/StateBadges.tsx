import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { CHECKPOINT_LABELS, STATUS_LABELS, type CheckpointState, type RecurringStatus } from "../api";

const STATUS_TONE: Record<RecurringStatus, string> = {
  PENDING: "border-black/15 bg-black/5 text-foreground",
  IN_PROGRESS: "border-amber-300 bg-amber-50 text-amber-800",
  IN_REVIEW: "border-sky-300 bg-sky-50 text-sky-800",
  EVIDENCE: "border-violet-300 bg-violet-50 text-violet-800",
  COMPLETED: "border-transparent bg-emerald-100 text-emerald-800",
};

export function StatusBadge({ status }: { status: RecurringStatus }) {
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap", STATUS_TONE[status])}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}

const CHECKPOINT_TONE: Record<CheckpointState, string> = {
  PENDING: "border-black/15 bg-black/5 text-muted-foreground",
  REVIEW: "border-amber-300 bg-amber-50 text-amber-800",
  DONE: "border-transparent bg-emerald-100 text-emerald-800",
  NA: "border-dashed border-black/25 text-muted-foreground",
};

export function CheckpointBadge({ state }: { state: CheckpointState }) {
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap", CHECKPOINT_TONE[state])}>
      {CHECKPOINT_LABELS[state]}
    </Badge>
  );
}
