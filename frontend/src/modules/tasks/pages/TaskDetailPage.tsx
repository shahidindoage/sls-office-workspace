import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorText } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatIst } from "@/lib/date";
import { useToast } from "@/components/ui/toast";
import { AddReminderButton } from "@/modules/reminders/components/ReminderDialog";
import {
  createSubtask,
  addTaskComment,
  STAGE_LABELS,
  taskKeys,
  useTask,
  useTaskMutation,
  type TaskPriority,
  type TaskStage,
} from "../api";

type NextStage = Exclude<TaskStage, "INTAKE" | "AWAITING_ACCEPTANCE" | "WAITING_FOR_CLIENT">;

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  LOW: "border-black/15 bg-secondary text-secondary-foreground",
  MEDIUM: "border-black/15 bg-white text-secondary-foreground",
  HIGH: "border-black bg-black text-sls-lime",
  URGENT: "border-destructive bg-destructive text-destructive-foreground",
};

function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return (
    <Badge variant="outline" className={cn("font-semibold", PRIORITY_STYLES[priority])}>
      {priority.charAt(0) + priority.slice(1).toLowerCase()}
    </Badge>
  );
}

const cardClass = "rounded-[14px] border border-black/10 bg-card p-4 sm:p-5";
const sectionTitleClass = "text-[13px] font-semibold uppercase tracking-[0.14em] text-muted-foreground";
const metaLabelClass = "text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground";

export function TaskDetailPage() {
  const { id = "" } = useParams();
  const query = useTask(id);
  const queryClient = useQueryClient();
  const mutation = useTaskMutation();
  const { showToast } = useToast();
  const [showSubtaskForm, setShowSubtaskForm] = useState(false);
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [subtaskDescription, setSubtaskDescription] = useState("");
  const [subtaskPriority, setSubtaskPriority] = useState<TaskPriority>("MEDIUM");
  const [subtaskError, setSubtaskError] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [commentError, setCommentError] = useState<string | null>(null);
  const commentMutation = useMutation({
    mutationFn: () => addTaskComment(id, comment.trim()),
    onSuccess: async () => {
      setComment("");
      setCommentError(null);
      await queryClient.invalidateQueries({ queryKey: taskKeys.detail(id) });
    },
    onError: (error) => setCommentError(apiErrorText(error)),
  });

  const subtaskMutation = useMutation({
    mutationFn: () => createSubtask(id, {
      title: subtaskTitle.trim(),
      description: subtaskDescription.trim() || undefined,
      priority: subtaskPriority,
      clientId: query.data?.client?.id,
    }),
    onSuccess: async () => {
      setSubtaskTitle("");
      setSubtaskDescription("");
      setSubtaskPriority("MEDIUM");
      setSubtaskError(null);
      setShowSubtaskForm(false);
      await queryClient.invalidateQueries({ queryKey: taskKeys.detail(id) });
      await queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
    onError: (error) => setSubtaskError(apiErrorText(error)),
  });

  if (query.isPending) return <LoadingState label="Loading task…" skeletonOnly />;
  if (query.isError || !query.data)
    return (
      <EmptyState
        title="Task not found"
        description={query.error ? apiErrorText(query.error) : undefined}
        action={<Link to="/tasks">Back to tasks</Link>}
      />
    );

  const task = query.data;
  const next: NextStage | null =
    task.stage === "TODO"
      ? "IN_PROGRESS"
      : task.stage === "IN_PROGRESS"
        ? "IN_REVIEW"
        : task.stage === "IN_REVIEW"
          ? "PARTNER_APPROVAL"
          : task.stage === "PARTNER_APPROVAL"
            ? "READY_FOR_DELIVERY"
            : task.stage === "READY_FOR_DELIVERY"
              ? "CLOSED"
              : null;

  const moveTask = (to: NextStage) => {
    mutation.mutate({ id: task.id, to }, { onError: (error) => showToast(apiErrorText(error)) });
  };

  const submitSubtask = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!subtaskTitle.trim()) {
      setSubtaskError("A subtask title is required.");
      return;
    }
    subtaskMutation.mutate();
  };

  const submitComment = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!comment.trim()) {
      setCommentError("Comment cannot be empty.");
      return;
    }
    commentMutation.mutate();
  };

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5">
      <Link to="/tasks" className="text-sm font-medium text-black hover:text-black/70 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime">
        ← Back to tasks
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <span aria-hidden="true" className="mb-3.5 block h-[3px] w-[42px] bg-sls-lime" />
          <p className="font-mono text-[11px] tracking-wide text-muted-foreground">{task.taskNo}</p>
          <h1 className="mt-1 text-[28px] font-semibold leading-tight tracking-[-0.012em] sm:text-[31px]">{task.title}</h1>
          <p className="mt-[7px] text-[14.5px] text-muted-foreground">{task.client?.legalName ?? "Internal task"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-[7px] rounded-full bg-black px-3.5 py-1.5 text-xs font-semibold text-sls-lime">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-sls-lime" />
            {STAGE_LABELS[task.stage]}
          </span>
          <AddReminderButton taskId={task.id} clientId={task.client?.id} />
        </div>
      </div>

      <div className={cn(cardClass, "grid gap-4 sm:grid-cols-2")}>
        <div>
          <p className={metaLabelClass}>Assignee</p>
          <p className="mt-1 text-[15px] font-medium">{task.assignee.name}</p>
        </div>
        <div>
          <p className={metaLabelClass}>Target date</p>
          <p className="mt-1 text-[15px] font-medium">{task.targetDate ?? "Not scheduled"}</p>
        </div>
        <div>
          <p className={metaLabelClass}>Priority</p>
          <p className="mt-1.5">
            <PriorityBadge priority={task.priority} />
          </p>
        </div>
        <div>
          <p className={metaLabelClass}>Open subtasks</p>
          <p className="mt-1 text-[15px] font-medium">{task.openSubtaskCount}</p>
        </div>
      </div>

      {task.description ? (
        <div className={cardClass}>
          <h2 className={sectionTitleClass}>Description</h2>
          <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed">{task.description}</p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2.5">
        {next ? (
          <Button
            disabled={mutation.isPending}
            onClick={() => moveTask(next)}
            className="rounded-full bg-black text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime"
          >
            Move to {STAGE_LABELS[next]}
          </Button>
        ) : null}
        {task.stage === "CLOSED" ? (
          <Button
            variant="outline"
            disabled={mutation.isPending}
            onClick={() =>
              mutation.mutate(
                { id: task.id, to: "TODO", reason: "Reopened for further work" },
                { onError: (error) => showToast(apiErrorText(error)) },
              )
            }
            className="rounded-full border-black/20 hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime"
          >
            Reopen
          </Button>
        ) : null}
        {mutation.isError ? (
          <div
            className="flex w-full items-start gap-3 rounded-[12px] border border-destructive/40 bg-destructive/10 px-4 py-3"
            role="alert"
          >
            <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-destructive text-sm font-bold text-destructive-foreground">
              !
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-destructive">This task can't be closed yet</p>
              <p className="mt-0.5 text-sm text-destructive/90">{apiErrorText(mutation.error)}</p>
            </div>
          </div>
        ) : null}
      </div>

      <div className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={sectionTitleClass}>Subtasks</h2>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setShowSubtaskForm((value) => !value);
              setSubtaskError(null);
            }}
            className="rounded-full border-black/20 hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime"
          >
            {showSubtaskForm ? "Cancel" : "Add subtask"}
          </Button>
        </div>

        {showSubtaskForm ? (
          <form className="mt-4 flex flex-col gap-3 rounded-[12px] border border-black/10 bg-sls-lime/10 p-4" onSubmit={submitSubtask}>
            <Field label="Title" htmlFor="subtask-title">
              <Input id="subtask-title" className="rounded-full focus-visible:ring-sls-lime" value={subtaskTitle} onChange={(event) => setSubtaskTitle(event.target.value)} maxLength={200} required />
            </Field>
            <Field label="Description (optional)" htmlFor="subtask-description">
              <Textarea id="subtask-description" className="rounded-[12px] focus-visible:ring-sls-lime" value={subtaskDescription} onChange={(event) => setSubtaskDescription(event.target.value)} rows={3} maxLength={5000} />
            </Field>
            <Field label="Priority" htmlFor="subtask-priority">
              <select
                id="subtask-priority"
                className="h-9 w-full rounded-full border border-black/15 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime"
                value={subtaskPriority}
                onChange={(event) => setSubtaskPriority(event.target.value as TaskPriority)}
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </Field>
            {subtaskError ? <p className="text-sm text-destructive" role="alert">{subtaskError}</p> : null}
            <div>
              <Button type="submit" disabled={subtaskMutation.isPending} className="rounded-full bg-black text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime">
                {subtaskMutation.isPending ? "Creating…" : "Create subtask"}
              </Button>
            </div>
          </form>
        ) : null}

        {task.subtasks.length === 0 ? (
          <p className="mt-2.5 text-sm text-muted-foreground">No subtasks.</p>
        ) : (
          <ul className="mt-3.5 space-y-2 text-sm">
            {task.subtasks.map((subtask) => (
              <li key={subtask.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-black/10 bg-white px-3.5 py-2.5">
                <Link className="font-medium text-black hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime" to={`/tasks/${subtask.id}`}>
                  {subtask.taskNo} · {subtask.title}
                </Link>
                <Badge variant="outline" className="border-black/15 bg-white font-medium text-secondary-foreground">
                  {STAGE_LABELS[subtask.stage]}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={cardClass}>
        <h2 className={sectionTitleClass}>Comments</h2>
        <form className="mt-3.5 flex flex-col gap-2.5" onSubmit={submitComment}>
          <Textarea className="rounded-[12px] focus-visible:ring-sls-lime" value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Write a comment…" rows={3} maxLength={5000} />
          {commentError ? <p className="text-sm text-destructive" role="alert">{commentError}</p> : null}
          <div>
            <Button type="submit" disabled={commentMutation.isPending} className="rounded-full bg-black text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime">
              {commentMutation.isPending ? "Posting…" : "Add comment"}
            </Button>
          </div>
        </form>
        {task.comments.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No comments yet.</p>
        ) : (
          <ol className="mt-4 space-y-3">
            {task.comments.map((item) => (
              <li key={item.id} className="rounded-[12px] border border-black/10 bg-secondary/60 p-3.5">
                <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{item.author.name}</span>
                  <time>{formatIst(item.createdAt)}</time>
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">{item.body}</p>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className={cardClass}>
        <h2 className={sectionTitleClass}>Stage history</h2>
        <ol className="mt-3.5 space-y-2 text-sm">
          {task.history.map((item, index) => (
            <li key={`${item.at}-${index}`} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-black/10 pb-2.5 last:border-0">
              <span>
                {item.fromStage ? `${STAGE_LABELS[item.fromStage]} → ` : "Created → "}
                <span className="font-medium">{STAGE_LABELS[item.toStage]}</span>
                {item.reason ? <span className="text-muted-foreground"> · {item.reason}</span> : null}
              </span>
              <time className="text-xs text-muted-foreground">{formatIst(item.at)}</time>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}