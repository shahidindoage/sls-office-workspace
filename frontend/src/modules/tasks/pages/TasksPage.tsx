import { useState, type DragEvent } from "react";
import { Link } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { apiErrorText } from "@/lib/api";
import {
  LEGAL_TRANSITIONS,
  STAGE_LABELS,
  STAGES,
  useTaskMutation,
  useTasks,
  type TaskRecord,
  type TaskStage,
} from "../api";

export function TasksPage() {
  const [stage, setStage] = useState<TaskStage | "">("");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"list" | "board">("list");
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dropStage, setDropStage] = useState<TaskStage | null>(null);
  const [boardError, setBoardError] = useState<string | null>(null);
  const query = useTasks({ page: 1, pageSize: 100, stage: stage || undefined, search: search || undefined });
  const mutation = useTaskMutation();
  const tasks = query.data?.data ?? [];

  if (query.isPending) return <LoadingState label="Loading tasks…" />;
  if (query.isError) return <EmptyState title="Could not load tasks" description={apiErrorText(query.error)} />;

  function startDrag(event: DragEvent<HTMLDivElement>, task: TaskRecord) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/task-id", task.id);
    setDraggedTaskId(task.id);
    setBoardError(null);
  }

  function endDrag() {
    setDraggedTaskId(null);
    setDropStage(null);
  }

  function allowDrop(event: DragEvent<HTMLElement>, target: TaskStage) {
    const task = tasks.find((item) => item.id === draggedTaskId);
    if (!task || task.stage === target || !LEGAL_TRANSITIONS[task.stage].includes(target)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDropStage(target);
  }

  async function drop(event: DragEvent<HTMLElement>, target: TaskStage) {
    event.preventDefault();
    const taskId = event.dataTransfer.getData("text/task-id") || draggedTaskId;
    const task = tasks.find((item) => item.id === taskId);
    endDrag();
    if (!task || task.stage === target || !LEGAL_TRANSITIONS[task.stage].includes(target)) {
      setBoardError("That task cannot move directly to this stage.");
      return;
    }
    setBoardError(null);
    try {
      await mutation.mutateAsync({ id: task.id, to: target });
    } catch (error) {
      setBoardError(apiErrorText(error));
    }
  }

  const taskCard = (task: TaskRecord) => (
    <div
      key={task.id}
      draggable={!mutation.isPending}
      onDragStart={(event) => startDrag(event, task)}
      onDragEnd={endDrag}
      className={`rounded-md border bg-card p-3 shadow-sm ${draggedTaskId === task.id ? "opacity-50" : ""}`}
    >
      <Link to={`/tasks/${task.id}`} className="block cursor-grab active:cursor-grabbing">
        <p className="font-mono text-xs text-muted-foreground">{task.taskNo}</p>
        <p className="mt-1 text-sm font-medium">{task.title}</p>
        <p className="mt-1 text-xs text-muted-foreground">{task.assignee.name}</p>
      </Link>
    </div>
  );

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-semibold">To-do tasks</h1><p className="text-sm text-muted-foreground">Assignments, requests and follow-ups.</p></div><Link to="/tasks/new" className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">New task</Link></div>
      <div className="flex flex-wrap gap-2"><Input className="max-w-xs" placeholder="Search task no. or title" value={search} onChange={(e) => setSearch(e.target.value)} /><select className="h-9 rounded-md border bg-background px-3 text-sm" value={stage} onChange={(e) => setStage(e.target.value as TaskStage | "")}><option value="">All stages</option>{STAGES.map((item) => <option key={item} value={item}>{STAGE_LABELS[item]}</option>)}</select><div className="ml-auto flex rounded-md border p-0.5 text-sm"><button className={`rounded px-3 py-1 ${view === "list" ? "bg-muted font-medium" : ""}`} onClick={() => setView("list")}>List</button><button className={`rounded px-3 py-1 ${view === "board" ? "bg-muted font-medium" : ""}`} onClick={() => setView("board")}>Board</button></div></div>
      {boardError ? <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{boardError}</p> : null}
      {tasks.length === 0 ? <EmptyState title="No tasks" description="Create a task or adjust the filters." /> : view === "list" ? <div className="grid gap-3 lg:grid-cols-3">{tasks.map((task) => <Link key={task.id} to={`/tasks/${task.id}`} className="rounded-lg border bg-card p-4 shadow-sm hover:border-primary"><div className="flex items-start justify-between gap-2"><span className="font-mono text-xs text-muted-foreground">{task.taskNo}</span><Badge variant={task.priority === "URGENT" ? "destructive" : "secondary"}>{task.priority}</Badge></div><h2 className="mt-2 font-medium">{task.title}</h2><p className="mt-1 text-sm text-muted-foreground">{task.client?.legalName ?? "Internal"}</p><div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs"><Badge variant="outline">{STAGE_LABELS[task.stage]}</Badge><span className="text-muted-foreground">{task.assignee.name}</span></div></Link>)}</div> : <div className="flex gap-3 overflow-x-auto pb-2">{STAGES.map((column) => { const columnTasks = tasks.filter((task) => task.stage === column); const isValidDrop = draggedTaskId ? tasks.some((task) => task.id === draggedTaskId && task.stage !== column && LEGAL_TRANSITIONS[task.stage].includes(column)) : false; return <section key={column} onDragOver={(event) => allowDrop(event, column)} onDragLeave={() => setDropStage((current) => current === column ? null : current)} onDrop={(event) => void drop(event, column)} className={`min-w-64 flex-1 rounded-lg p-3 transition-colors ${dropStage === column && isValidDrop ? "bg-primary/10 ring-2 ring-primary" : "bg-muted/40"}`}><h2 className="mb-3 text-sm font-semibold">{STAGE_LABELS[column]} <span className="text-muted-foreground">({columnTasks.length})</span></h2><div className="flex min-h-16 flex-col gap-2">{columnTasks.map(taskCard)}</div></section>; })}</div>}
    </div>
  );
}
