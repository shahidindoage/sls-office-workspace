import { Check, BellRing, Bell, CalendarClock, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { apiErrorText } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  KIND_LABELS,
  STATUS_LABELS,
  useReminderAction,
  useReminders,
  useToSchedule,
  type Reminder,
} from "../api";
import { ReminderDialog } from "../components/ReminderDialog";

type Tab = "open" | "toSchedule" | "DONE" | "DECLINED";
const TABS: { id: Tab; label: string }[] = [
  { id: "open", label: "Open" },
  { id: "toSchedule", label: "To schedule" },
  { id: "DONE", label: "Done" },
  { id: "DECLINED", label: "Declined" },
];
const tabClass = (active: boolean) =>
  cn("rounded-full px-3.5 py-1.5 text-[13px] font-medium", active ? "bg-black text-sls-lime" : "text-muted-foreground hover:bg-accent");

/** Past its time and still pending or acknowledged. */
const isDue = (reminder: Reminder, now = Date.now()) =>
  (reminder.status === "PENDING" || reminder.status === "ACKNOWLEDGED") && reminder.remindAt !== null && new Date(reminder.remindAt).getTime() <= now;

export function RemindersPage() {
  const { showToast } = useToast();
  const action = useReminderAction();
  const [tab, setTab] = useState<Tab>("open");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Reminder | null>(null);
  const [completing, setCompleting] = useState<Reminder | null>(null);
  const [declining, setDeclining] = useState<Reminder | null>(null);
  const [note, setNote] = useState("");

  const list = useReminders(tab === "open" ? { page, pageSize: 25, open: true } : tab === "toSchedule" ? { page: 1, pageSize: 1 } : { page, pageSize: 25, status: tab });
  const toSchedule = useToSchedule();
  const items = tab === "toSchedule" ? (toSchedule.data ?? []) : (list.data?.data ?? []);
  const meta = tab === "toSchedule" ? undefined : list.data?.meta;
  const pending = list.isError || toSchedule.isError;

  const run = (request: Parameters<typeof action.mutate>[0], message: string, after?: () => void) =>
    action.mutate(request, {
      onSuccess: () => {
        showToast(message, "success");
        after?.();
      },
      onError: (error) => showToast(apiErrorText(error, "Could not update the reminder.")),
    });
  const closeNote = () => {
    setCompleting(null);
    setDeclining(null);
    setNote("");
  };

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span aria-hidden="true" className="mb-3.5 block h-[3px] w-[42px] bg-sls-lime" />
          <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">Reminders</h1>
          <p className="mt-[7px] text-[14.5px] text-muted-foreground">Your diary and follow-ups. Calls, e-mails, meetings and follow-ups are linked to a task.</p>
        </div>
        <Button className="rounded-full focus-visible:ring-sls-lime" onClick={() => setAdding(true)}>
          <Bell className="size-4" /> Add reminder
        </Button>
      </div>

      <div className="flex flex-wrap gap-1 rounded-full border border-black/15 bg-white p-1" role="tablist" aria-label="Reminder lists">
        {TABS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={tabClass(tab === item.id)} onClick={() => { setTab(item.id); setPage(1); }}>
            {item.label}
            {item.id === "toSchedule" && toSchedule.data ? ` (${toSchedule.data.length})` : ""}
          </button>
        ))}
      </div>

      <section className="overflow-hidden rounded-[14px] border border-black/10 bg-card" aria-label="Reminders">
        {pending ? (
          <p className="m-4 rounded-[12px] border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive" role="alert">
            {apiErrorText(list.error ?? toSchedule.error)}
          </p>
        ) : list.isPending || toSchedule.isPending ? (
          <LoadingState label="Loading reminders…" />
        ) : items.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={tab === "toSchedule" ? CalendarClock : BellRing}
              title={tab === "toSchedule" ? "Nothing waiting for a date" : tab === "open" ? "No open reminders" : `No ${tab.toLowerCase()} reminders`}
              description={tab === "toSchedule" ? "Tick “Not dated yet” when you add a follow-up that has no date." : undefined}
            />
          </div>
        ) : (
          <ul className="divide-y divide-black/5">
            {items.map((reminder) => {
              const due = isDue(reminder);
              const open = reminder.status === "PENDING" || reminder.status === "ACKNOWLEDGED";
              return (
                <li key={reminder.id} className="flex flex-col gap-2 py-3 pl-4 pr-3 sm:flex-row sm:items-center sm:gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{reminder.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                      <span className="rounded-full bg-black/5 px-2 py-0.5">{KIND_LABELS[reminder.kind]}</span>
                      {reminder.needsScheduling ? (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">no date yet</span>
                      ) : (
                        <span className={cn(due && "font-semibold text-destructive")}>{reminder.remindAtIst} IST{due ? " · due" : ""}</span>
                      )}
                      {reminder.task ? (
                        <Link to={`/tasks/${reminder.task.id}`} className="hover:underline">{reminder.task.taskNo} {reminder.task.title}</Link>
                      ) : null}
                      {reminder.client ? <span>{reminder.client.legalName}</span> : null}
                    </p>
                    {reminder.outcomeNote ? <p className="mt-1 text-xs text-muted-foreground">Outcome: {reminder.outcomeNote}</p> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", reminder.status === "PENDING" ? "bg-amber-50 text-amber-800" : reminder.status === "ACKNOWLEDGED" ? "bg-sky-50 text-sky-800" : reminder.status === "DONE" ? "bg-emerald-100 text-emerald-800" : "bg-black/5 text-muted-foreground")}>
                      {STATUS_LABELS[reminder.status]}
                    </span>
                    {open ? (
                      <>
                        {reminder.status === "PENDING" ? (
                          <Button variant="outline" size="sm" className="rounded-full border-black/20 focus-visible:ring-sls-lime" disabled={action.isPending} onClick={() => run({ path: `/reminders/${reminder.id}/acknowledge`, method: "POST" }, "Reminder acknowledged.")}>Acknowledge</Button>
                        ) : null}
                        <Button size="sm" className="rounded-full focus-visible:ring-sls-lime" disabled={action.isPending} onClick={() => { setNote(""); setCompleting(reminder); }}>
                          <Check className="size-4" /> {reminder.kind === "CALL" ? "Complete with outcome" : "Complete"}
                        </Button>
                        <Button variant="outline" size="sm" className="rounded-full border-black/20 focus-visible:ring-sls-lime" disabled={action.isPending} onClick={() => { setNote(""); setDeclining(reminder); }}>
                          <X className="size-4" /> Decline
                        </Button>
                      </>
                    ) : null}
                    {/* A closed reminder can only be deleted: the service refuses changes to it. */}
                    {open ? (
                      <Button variant="ghost" size="sm" className="rounded-full focus-visible:ring-sls-lime" onClick={() => setEditing(reminder)}>Edit</Button>
                    ) : null}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="rounded-full text-destructive hover:bg-destructive/10 focus-visible:ring-sls-lime"
                      disabled={action.isPending}
                      onClick={() => {
                        if (window.confirm(`Delete the reminder "${reminder.title}"?`)) run({ path: `/reminders/${reminder.id}`, method: "DELETE" }, "Reminder deleted.");
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {meta && meta.totalPages > 1 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/10 px-4 py-2.5 text-[13px]">
            <span className="text-muted-foreground">Page {meta.page} of {meta.totalPages} · {meta.total}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="rounded-full border-black/20 focus-visible:ring-sls-lime" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</Button>
              <Button variant="outline" size="sm" className="rounded-full border-black/20 focus-visible:ring-sls-lime" disabled={page >= meta.totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button>
            </div>
          </div>
        ) : null}
      </section>

      <ReminderDialog open={adding} onClose={() => setAdding(false)} />
      <ReminderDialog open={editing !== null} reminder={editing} onClose={() => setEditing(null)} />

      <Dialog open={completing !== null} onClose={closeNote} title={completing?.kind === "CALL" ? "Complete the call" : "Complete the reminder"} description={completing?.kind === "CALL" ? "The outcome is added as a comment on the linked task. The task itself is not closed." : undefined}>
        <form className="flex flex-col gap-3.5" onSubmit={(event) => {
          event.preventDefault();
          if (!completing) return;
          run({ path: `/reminders/${completing.id}/complete`, method: "POST", body: { outcomeNote: note.trim() || undefined } }, "Reminder completed.", closeNote);
        }}>
          <p className="text-sm font-medium">{completing?.title}</p>
          <label htmlFor="reminder-outcome" className="text-sm font-medium">Outcome</label>
          <Textarea id="reminder-outcome" rows={3} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="rounded-full border-black/20" onClick={closeNote}>Cancel</Button>
            <Button type="submit" className="rounded-full focus-visible:ring-sls-lime" disabled={action.isPending}>Complete</Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={declining !== null} onClose={closeNote} title="Decline the reminder">
        <form className="flex flex-col gap-3.5" onSubmit={(event) => {
          event.preventDefault();
          if (!declining) return;
          run({ path: `/reminders/${declining.id}/decline`, method: "POST", body: { outcomeNote: note.trim() || undefined } }, "Reminder declined.", closeNote);
        }}>
          <p className="text-sm font-medium">{declining?.title}</p>
          <label htmlFor="reminder-decline-note" className="text-sm font-medium">Reason (optional)</label>
          <Textarea id="reminder-decline-note" rows={2} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" className="rounded-full border-black/20" onClick={closeNote}>Cancel</Button>
            <Button type="submit" variant="destructive" className="rounded-full focus-visible:ring-sls-lime" disabled={action.isPending}>Decline</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
