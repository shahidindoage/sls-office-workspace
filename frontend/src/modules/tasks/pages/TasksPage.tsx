import { useEffect, useRef, useState, type DragEvent } from "react";
import { Link } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { apiErrorText } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  LEGAL_TRANSITIONS,
  STAGE_LABELS,
  STAGES,
  useTaskMutation,
  useTasks,
  type TaskPriority,
  type TaskRecord,
  type TaskStage,
} from "../api";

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

function StageBadge({ stage }: { stage: TaskStage }) {
  return (
    <Badge variant="outline" className="border-black/15 bg-white font-medium text-secondary-foreground">
      {STAGE_LABELS[stage]}
    </Badge>
  );
}

export function TasksPage() {
  const [stage, setStage] = useState<TaskStage | "">("");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"list" | "board">("list");
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dropStage, setDropStage] = useState<TaskStage | null>(null);
  const [boardError, setBoardError] = useState<string | null>(null);
  // Optimistic board move: the dragged card jumps to its new column right away
  // (with a "moving" animation) while the transition saves on the server.
  // If the server rejects it, the card rolls back to its original stage.
  const [optimisticMove, setOptimisticMove] = useState<{ taskId: string; to: TaskStage } | null>(null);
  // True once the refetched list already shows the optimistic target stage,
  // so the optimistic overlay can be dropped without the card flashing back.
  const confirmedRef = useRef(false);
  const query = useTasks({ page: 1, pageSize: 100, stage: stage || undefined, search: search || undefined });
  const mutation = useTaskMutation();
  const tasks = query.data?.data ?? [];
  const boardTasks =
    optimisticMove != null
      ? tasks.map((task) =>
          task.id === optimisticMove.taskId ? { ...task, stage: optimisticMove.to } : task,
        )
      : tasks;

  // Once the refetched list shows the task already in its target stage, the
  // optimistic overlay is no longer needed — clearing it now keeps the card
  // in the new column (no flash back to the old one). On failure the overlay
  // is cleared by drop() and the card rolls back by design.
  useEffect(() => {
    if (optimisticMove == null || !confirmedRef.current) return;
    const confirmed = tasks.some(
      (task) => task.id === optimisticMove.taskId && task.stage === optimisticMove.to,
    );
    if (confirmed) setOptimisticMove(null);
  }, [tasks, optimisticMove]);

  if (query.isPending) return <LoadingState label="Loading tasks…" skeletonOnly />;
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
    confirmedRef.current = false;
    setOptimisticMove({ taskId: task.id, to: target });
    try {
      await mutation.mutateAsync({ id: task.id, to: target });
      // Saved on the server — keep the card in its new column (still pulsing)
      // until the refetched list confirms the new stage; the effect above
      // then clears the overlay with no flash back to the old column.
      confirmedRef.current = true;
    } catch (error) {
      setBoardError(apiErrorText(error));
      setOptimisticMove(null);
    }
  }

  const taskCard = (task: TaskRecord) => (
    <div
      key={task.id}
      draggable={!mutation.isPending}
      onDragStart={(event) => startDrag(event, task)}
      onDragEnd={endDrag}
      className={cn(
        "rounded-[12px] border border-black/10 bg-card p-3.5 shadow-sm transition-all duration-300 hover:border-sls-lime",
        draggedTaskId === task.id ? "opacity-50" : "",
        optimisticMove?.taskId === task.id
          ? "animate-pulse border-sls-lime bg-sls-lime/15 ring-2 ring-sls-lime/60"
          : "",
      )}
    >
      <Link to={`/tasks/${task.id}`} className="block cursor-grab active:cursor-grabbing">
        <p className="font-mono text-[11px] tracking-wide text-muted-foreground">{task.taskNo}</p>
        <p className="mt-1 text-sm font-medium leading-snug">{task.title}</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">{task.assignee.name}</span>
          {optimisticMove?.taskId === task.id ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black px-2.5 py-0.5 text-[11px] font-semibold text-sls-lime">
              <span className="size-1.5 animate-ping rounded-full bg-sls-lime" aria-hidden="true" />
              Moving…
            </span>
          ) : (
            <PriorityBadge priority={task.priority} />
          )}
        </div>
      </Link>
    </div>
  );

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span aria-hidden="true" className="mb-3.5 block h-[3px] w-[42px] bg-sls-lime" />
          <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">To-do tasks</h1>
          <p className="mt-[7px] text-[14.5px] text-muted-foreground">Assignments, requests and follow-ups.</p>
        </div>
        <Link
          to="/tasks/new"
          className="inline-flex h-9 items-center justify-center rounded-full bg-black px-4 py-2 text-sm font-medium text-sls-lime transition-colors hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime"
        >
          New task
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Input
          className="max-w-xs rounded-full focus-visible:ring-sls-lime"
          placeholder="Search task no. or title"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="h-9 rounded-full border border-black/15 bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime"
          value={stage}
          onChange={(e) => setStage(e.target.value as TaskStage | "")}
        >
          <option value="">All stages</option>
          {STAGES.map((item) => (
            <option key={item} value={item}>
              {STAGE_LABELS[item]}
            </option>
          ))}
        </select>
        <div className="ml-auto flex rounded-full border border-black/15 bg-white p-0.5 text-sm" role="group" aria-label="View">
          <button
            type="button"
            aria-pressed={view === "list"}
            className={cn("rounded-full px-3.5 py-1 transition-colors", view === "list" ? "bg-black font-semibold text-sls-lime" : "text-muted-foreground hover:text-black")}
            onClick={() => setView("list")}
          >
            List
          </button>
          <button
            type="button"
            aria-pressed={view === "board"}
            className={cn("rounded-full px-3.5 py-1 transition-colors", view === "board" ? "bg-black font-semibold text-sls-lime" : "text-muted-foreground hover:text-black")}
            onClick={() => setView("board")}
          >
            Board
          </button>
        </div>
      </div>

      {boardError ? (
        <div
          className="flex items-start gap-3 rounded-[12px] border border-destructive/40 bg-destructive/10 px-4 py-3"
          role="alert"
        >
          <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-destructive text-sm font-bold text-destructive-foreground">
            !
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-destructive">This task can't be moved</p>
            <p className="mt-0.5 text-sm text-destructive/90">{boardError}</p>
          </div>
        </div>
      ) : null}

      {tasks.length === 0 ? (
        <EmptyState title="No tasks" description="Create a task or adjust the filters." />
      ) : view === "list" ? (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {tasks.map((task) => (
            <Link
              key={task.id}
              to={`/tasks/${task.id}`}
              className="rounded-[14px] border border-black/10 bg-card p-4 transition-colors hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-mono text-[11px] tracking-wide text-muted-foreground">{task.taskNo}</span>
                <PriorityBadge priority={task.priority} />
              </div>
              <h2 className="mt-2 text-[15px] font-semibold leading-snug">{task.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{task.client?.legalName ?? "Internal"}</p>
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <StageBadge stage={task.stage} />
                <span className="text-muted-foreground">{task.assignee.name}</span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="no-scrollbar flex gap-3.5 overflow-x-auto pb-2">
          {STAGES.map((column) => {
            const columnTasks = boardTasks.filter((task) => task.stage === column);
            const isValidDrop = draggedTaskId
              ? tasks.some((task) => task.id === draggedTaskId && task.stage !== column && LEGAL_TRANSITIONS[task.stage].includes(column))
              : false;
            return (
              <section
                key={column}
                onDragOver={(event) => allowDrop(event, column)}
                onDragLeave={() => setDropStage((current) => (current === column ? null : current))}
                onDrop={(event) => void drop(event, column)}
                className={cn(
                  "min-w-64 flex-1 rounded-[14px] border border-black/10 p-3 transition-colors",
                  dropStage === column && isValidDrop ? "bg-sls-lime/20 ring-2 ring-sls-lime" : "bg-secondary/60",
                )}
              >
                <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  {STAGE_LABELS[column]} <span>({columnTasks.length})</span>
                </h2>
                <div className="flex min-h-16 flex-col gap-2">{columnTasks.map(taskCard)}</div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}