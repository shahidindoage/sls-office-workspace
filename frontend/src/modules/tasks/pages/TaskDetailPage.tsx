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
import { useToast } from "@/components/ui/toast";
import { createSubtask, addTaskComment, STAGE_LABELS, taskKeys, useTask, useTaskMutation, type TaskPriority } from "../api";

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

  if (query.isPending) return <LoadingState label="Loading task…" />;
  if (query.isError || !query.data) return <EmptyState title="Task not found" description={query.error ? apiErrorText(query.error) : undefined} action={<Link to="/tasks">Back to tasks</Link>} />;
  const task = query.data;
  const next = task.stage === "TODO" ? "IN_PROGRESS" : task.stage === "IN_PROGRESS" ? "IN_REVIEW" : task.stage === "IN_REVIEW" ? "PARTNER_APPROVAL" : task.stage === "PARTNER_APPROVAL" ? "READY_FOR_DELIVERY" : task.stage === "READY_FOR_DELIVERY" ? "CLOSED" : null;
  const moveTask = (to: "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "PARTNER_APPROVAL" | "READY_FOR_DELIVERY" | "CLOSED") => {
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

  return <div className="mx-auto flex max-w-4xl flex-col gap-4">
    <Link to="/tasks" className="text-sm text-primary hover:underline">Back to tasks</Link>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-mono text-sm text-muted-foreground">{task.taskNo}</p><h1 className="text-2xl font-semibold">{task.title}</h1><p className="text-sm text-muted-foreground">{task.client?.legalName ?? "Internal task"}</p></div><Badge>{STAGE_LABELS[task.stage]}</Badge></div>
    <div className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2"><div><p className="text-xs text-muted-foreground">Assignee</p><p>{task.assignee.name}</p></div><div><p className="text-xs text-muted-foreground">Target date</p><p>{task.targetDate ?? "Not scheduled"}</p></div><div><p className="text-xs text-muted-foreground">Priority</p><p>{task.priority}</p></div><div><p className="text-xs text-muted-foreground">Open subtasks</p><p>{task.openSubtaskCount}</p></div></div>
    {task.description ? <div className="rounded-lg border p-4"><h2 className="font-medium">Description</h2><p className="mt-2 whitespace-pre-wrap text-sm">{task.description}</p></div> : null}
    <div className="flex flex-wrap gap-2">{next ? <Button disabled={mutation.isPending} onClick={() => moveTask(next)}>Move to {STAGE_LABELS[next]}</Button> : null}{task.stage === "CLOSED" ? <Button variant="outline" disabled={mutation.isPending} onClick={() => mutation.mutate({ id: task.id, to: "TODO", reason: "Reopened for further work" }, { onError: (error) => showToast(apiErrorText(error)) })}>Reopen</Button> : null}</div>
    {mutation.isError ? <p className="text-sm text-destructive">{apiErrorText(mutation.error)}</p> : null}
    <div className="rounded-lg border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-medium">Subtasks</h2><Button variant="outline" size="sm" onClick={() => { setShowSubtaskForm((value) => !value); setSubtaskError(null); }}>{showSubtaskForm ? "Cancel" : "Add subtask"}</Button></div>
      {showSubtaskForm ? <form className="mt-4 flex flex-col gap-3 rounded-md bg-muted/40 p-3" onSubmit={submitSubtask}><Field label="Title" htmlFor="subtask-title"><Input id="subtask-title" value={subtaskTitle} onChange={(event) => setSubtaskTitle(event.target.value)} maxLength={200} required /></Field><Field label="Description (optional)" htmlFor="subtask-description"><Textarea id="subtask-description" value={subtaskDescription} onChange={(event) => setSubtaskDescription(event.target.value)} rows={3} maxLength={5000} /></Field><Field label="Priority" htmlFor="subtask-priority"><select id="subtask-priority" className="h-9 rounded-md border bg-background px-3 text-sm" value={subtaskPriority} onChange={(event) => setSubtaskPriority(event.target.value as TaskPriority)}><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option><option value="URGENT">Urgent</option></select></Field>{subtaskError ? <p className="text-sm text-destructive">{subtaskError}</p> : null}<div><Button type="submit" disabled={subtaskMutation.isPending}>{subtaskMutation.isPending ? "Creating…" : "Create subtask"}</Button></div></form> : null}
      {task.subtasks.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No subtasks.</p> : <ul className="mt-3 space-y-2 text-sm">{task.subtasks.map((subtask) => <li key={subtask.id} className="flex flex-wrap justify-between gap-2"><Link className="text-primary hover:underline" to={`/tasks/${subtask.id}`}>{subtask.taskNo} · {subtask.title}</Link><span>{STAGE_LABELS[subtask.stage]}</span></li>)}</ul>}
    </div>
    <div className="rounded-lg border p-4"><h2 className="font-medium">Comments</h2><form className="mt-3 flex flex-col gap-2" onSubmit={submitComment}><Textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Write a comment…" rows={3} maxLength={5000} />{commentError ? <p className="text-sm text-destructive">{commentError}</p> : null}<div><Button type="submit" disabled={commentMutation.isPending}>{commentMutation.isPending ? "Posting…" : "Add comment"}</Button></div></form>{task.comments.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">No comments yet.</p> : <ol className="mt-4 space-y-3">{task.comments.map((item) => <li key={item.id} className="rounded-md bg-muted/40 p-3"><div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span className="font-medium text-foreground">{item.author.name}</span><time>{new Date(item.createdAt).toLocaleString("en-IN")}</time></div><p className="mt-1 whitespace-pre-wrap text-sm">{item.body}</p></li>)}</ol>}</div>
    <div className="rounded-lg border p-4"><h2 className="font-medium">Stage history</h2><ol className="mt-3 space-y-2 text-sm">{task.history.map((item, index) => <li key={`${item.at}-${index}`} className="flex flex-wrap justify-between gap-2 border-b pb-2 last:border-0"><span>{item.fromStage ? `${STAGE_LABELS[item.fromStage]} → ` : "Created → "}{STAGE_LABELS[item.toStage]}{item.reason ? ` · ${item.reason}` : ""}</span><time className="text-xs text-muted-foreground">{new Date(item.at).toLocaleString("en-IN")}</time></li>)}</ol></div>
  </div>;
}
