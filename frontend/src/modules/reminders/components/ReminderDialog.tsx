import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { apiErrorText } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useClientList } from "@/modules/clients/api";
import { useTasks } from "@/modules/tasks/api";
import {
  fromIstInput,
  KIND_LABELS,
  TASK_KINDS,
  toIstInput,
  useReminderAction,
  type Reminder,
  type ReminderKind,
} from "../api";

const KINDS: ReminderKind[] = ["CALL", "EMAIL", "MEETING", "FOLLOW_UP", "DIARY"];
const smallOutline = "rounded-full border-black/20 focus-visible:ring-sls-lime";

interface Props {
  open: boolean;
  onClose: () => void;
  /** Pass the reminder to edit; omit to add a new one. */
  reminder?: Reminder | null;
  /** Set when added from a task page: the reminder is about that task. */
  taskId?: string;
  clientId?: string | null;
  onSaved?: () => void;
}

/** Add or edit a reminder. Call, e-mail, meeting and follow-up need a task; a date is optional only in the to-schedule queue. */
export function ReminderDialog({ open, onClose, reminder, taskId, clientId, onSaved }: Props) {
  const { showToast } = useToast();
  const action = useReminderAction();
  const tasksQuery = useTasks({ page: 1, pageSize: 100 });
  const clientsQuery = useClientList({ page: 1, pageSize: 100 });
  const tasks = (tasksQuery.data?.data ?? []).filter((task) => task.stage !== "CLOSED");
  const clients = clientsQuery.data?.data ?? [];
  const fixedTask = tasks.find((task) => task.id === taskId);

  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<ReminderKind>("DIARY");
  const [remindAt, setRemindAt] = useState("");
  const [toSchedule, setToSchedule] = useState(false);
  const [linkedTask, setLinkedTask] = useState("");
  const [linkedClient, setLinkedClient] = useState("");

  useEffect(() => {
    if (!open) return;
    setTitle(reminder?.title ?? "");
    setKind(reminder?.kind ?? "FOLLOW_UP");
    setRemindAt(fromIstInput(reminder?.remindAtIst ?? null));
    setToSchedule(reminder?.needsScheduling ?? false);
    setLinkedTask(reminder?.taskId ?? taskId ?? "");
    setLinkedClient(reminder?.clientId ?? clientId ?? "");
  }, [open, reminder, taskId, clientId]);

  const needsTask = TASK_KINDS.includes(kind);
  const valid = title.trim().length > 0 && (!needsTask || Boolean(linkedTask)) && (toSchedule || Boolean(remindAt));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const body = {
      title: title.trim(),
      kind,
      remindAt: toSchedule ? null : toIstInput(remindAt),
      taskId: linkedTask || null,
      clientId: linkedClient || null,
      needsScheduling: toSchedule,
    };
    action.mutate(
      reminder
        ? { path: `/reminders/${reminder.id}`, method: "PATCH", body }
        : { path: "/reminders", method: "POST", body },
      {
        onSuccess: () => {
          showToast(reminder ? "Reminder updated." : toSchedule ? "Added to To schedule." : "Reminder added.", "success");
          onSaved?.();
          onClose();
        },
        onError: (error) => showToast(apiErrorText(error, "Could not save the reminder.")),
      },
    );
  };

  return (
    <Dialog open={open} onClose={onClose} title={reminder ? "Edit reminder" : "Add reminder"} description={toSchedule ? "It waits in the To schedule queue until it has a date." : "Times are IST."}>
      <form onSubmit={submit} className="flex flex-col gap-3.5">
        <Field label="Title" htmlFor="reminder-title">
          <Input id="reminder-title" required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Kind" htmlFor="reminder-kind">
            <Select id="reminder-kind" value={kind} onChange={(event) => setKind(event.target.value as ReminderKind)}>
              {KINDS.map((value) => (
                <option key={value} value={value}>{KIND_LABELS[value]}</option>
              ))}
            </Select>
          </Field>
          <Field label="Client (optional)" htmlFor="reminder-client">
            <Select id="reminder-client" value={linkedClient} onChange={(event) => setLinkedClient(event.target.value)}>
              <option value="">None</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>{client.legalName}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={needsTask ? "Task" : "Task (optional)"} htmlFor="reminder-task">
          {fixedTask ? (
            <Input id="reminder-task" value={`${fixedTask.taskNo} ${fixedTask.title}`} disabled />
          ) : (
            <Select id="reminder-task" required={needsTask} value={linkedTask} onChange={(event) => setLinkedTask(event.target.value)}>
              <option value="">{needsTask ? "Choose a task" : "None"}</option>
              {tasks.map((task) => (
                <option key={task.id} value={task.id}>{task.taskNo} {task.title}</option>
              ))}
            </Select>
          )}
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-black" checked={toSchedule} onChange={(event) => setToSchedule(event.target.checked)} />
          Not dated yet — put it in To schedule
        </label>
        {!toSchedule ? (
          <Field label="Date and time" htmlFor="reminder-at" hint="Times are IST.">
            <Input id="reminder-at" type="datetime-local" required value={remindAt} onChange={(event) => setRemindAt(event.target.value)} />
          </Field>
        ) : null}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" className="rounded-full border-black/20" disabled={action.isPending} onClick={onClose}>Cancel</Button>
          <Button type="submit" className="rounded-full focus-visible:ring-sls-lime" disabled={action.isPending || !valid}>
            {reminder ? "Save" : toSchedule ? "Add to To schedule" : "Add reminder"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** The button on a task page: adds a reminder about that task. */
export function AddReminderButton({ taskId, clientId }: { taskId: string; clientId?: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" className={cn(smallOutline, "bg-card")} onClick={() => setOpen(true)}>
        Add reminder
      </Button>
      <ReminderDialog open={open} onClose={() => setOpen(false)} taskId={taskId} clientId={clientId} />
    </>
  );
}
