import { ChevronLeft, ChevronRight, ClipboardList, Inbox, Play, Plus, Square, Users } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { StaffPicker } from "@/components/StaffPicker";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { ROLE_LABELS, useAuth } from "@/lib/auth";
import { apiErrorText } from "@/lib/api";
import { cn } from "@/lib/utils";
import { addWeeks, currentWeek, dayLabel, durationLabel, todayIst, weekDates, weekLabel } from "@/lib/week";
import { useTeams } from "@/modules/teams/api";
import {
  STATUS_LABELS,
  useAttention,
  useMyDay,
  useMyDayAction,
  useProposals,
  useWorkload,
  type DueItem,
  type MyDay,
  type PlanBlock,
  type Proposal,
} from "../api";
import { WeekGrid } from "../components/WeekGrid";

type DialogState = { mode: "add"; date: string; startTime: string | null; endTime: string | null } | { mode: "edit"; block: PlanBlock } | null;

const cardClass = "rounded-[14px] border border-black/10 bg-card p-4";
const smallOutline = "rounded-full border-black/20 focus-visible:ring-sls-lime";
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function useIsWide() {
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 640px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 640px)");
    const onChange = () => setWide(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return wide;
}

export function MyDayPage() {
  const { user } = useAuth();
  const isLead = user?.role === "PARTNER" || user?.role === "MANAGER_TL";
  const wide = useIsWide();
  const [week, setWeek] = useState(currentWeek);
  const [staffId, setStaffId] = useState("");
  const [fullDay, setFullDay] = useState(false);
  const [day, setDay] = useState(() => Math.max(0, weekDates(currentWeek()).indexOf(todayIst())));
  const [dialog, setDialog] = useState<DialogState>(null);

  const query = useMyDay(week, staffId);
  const data = query.data;
  const dates = weekDates(week);

  const moveWeek = (next: string) => {
    setWeek(next);
    setDay(Math.max(0, weekDates(next).indexOf(todayIst())));
  };
  const openAdd = (date: string, startTime: string | null, endTime: string | null) => {
    if (data?.canEdit) setDialog({ mode: "add", date, startTime, endTime });
  };

  return (
    <div className="mx-auto flex max-w-[100rem] flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span aria-hidden="true" className="mb-3.5 block h-[3px] w-[42px] bg-sls-lime" />
          <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">My Day</h1>
          <p className="mt-[7px] text-[14.5px] text-muted-foreground">
            The week's plan{data && !data.isOwn ? ` for ${data.staff.fullName}` : ""}, the timer, and what needs attention.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-full border border-black/15 bg-white p-1" role="group" aria-label="Week">
            <Button variant="ghost" size="icon" className="rounded-full hover:bg-accent focus-visible:ring-sls-lime" aria-label="Previous week" onClick={() => moveWeek(addWeeks(week, -1))}>
              <ChevronLeft className="size-4" />
            </Button>
            <span className="min-w-[10.5rem] text-center text-[13px] font-medium">{weekLabel(week)}</span>
            <Button variant="ghost" size="icon" className="rounded-full hover:bg-accent focus-visible:ring-sls-lime" aria-label="Next week" onClick={() => moveWeek(addWeeks(week, 1))}>
              <ChevronRight className="size-4" />
            </Button>
          </div>
          {week !== currentWeek() ? (
            <Button variant="outline" size="sm" className={smallOutline} onClick={() => moveWeek(currentWeek())}>This week</Button>
          ) : null}
          {isLead ? (
            <StaffPicker
              id="my-day-staff"
              value={staffId}
              onChange={(value) => setStaffId(value)}
              roles={["PARTNER", "MANAGER_TL", "TEAM_MEMBER"]}
              noneLabel="Me"
            />
          ) : null}
          <label className="flex h-9 items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-black" checked={fullDay} onChange={(event) => setFullDay(event.target.checked)} />
            Full day
          </label>
        </div>
      </div>

      {query.isPending ? (
        <LoadingState label="Loading the week…" />
      ) : query.isError ? (
        <p className="rounded-[14px] border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">{apiErrorText(query.error)}</p>
      ) : data ? (
        <>
          {data.isOwn ? <TimerBar data={data} /> : null}

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
            <div className="flex min-w-0 flex-col gap-4">
              {wide ? null : (
                <div className="flex gap-1 overflow-x-auto rounded-full border border-black/15 bg-white p-1" role="tablist" aria-label="Day">
                  {dates.map((date, index) => (
                    <button
                      key={date}
                      type="button"
                      role="tab"
                      aria-selected={day === index}
                      className={cn("rounded-full px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap", day === index ? "bg-black text-sls-lime" : "text-muted-foreground")}
                      onClick={() => setDay(index)}
                    >
                      {DAY_NAMES[index]} {Number(date.slice(8))}
                    </button>
                  ))}
                </div>
              )}
              <WeekGrid
                dates={dates}
                blocks={data.blocks}
                workingHours={data.workingHours}
                holidays={data.holidays}
                today={data.today}
                fullDay={fullDay}
                visibleDay={wide ? null : day}
                reminders={data.reminders}
                onAddSlot={openAdd}
                onOpenBlock={(block) => setDialog({ mode: "edit", block })}
              />
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted-foreground">
                <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border border-lime-600 bg-sls-lime/45" /> To-do task</span>
                <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border border-sky-600 bg-sky-200/70" /> Recurring</span>
                <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border border-black/30 bg-black/10" /> Other</span>
                <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border border-dashed border-black/40 bg-white" /> Proposal, not accepted yet</span>
                <span className="flex items-center gap-1.5"><span className="text-red-700">⚠</span> overlaps another block</span>
                <span className="flex items-center gap-1.5"><span className="size-3 rounded-full border border-amber-400 bg-amber-50" /> Reminder due</span>
                <span className="ml-auto">Planned {durationLabel(data.workload.plannedMinutes)} · worked {durationLabel(data.workload.loggedMinutes)}</span>
              </div>
              <UntimedBlocks data={data} canEdit={data.canEdit} onAdd={() => openAdd(dayLabelToDate(dates, wide, day), null, null)} onOpen={(block) => setDialog({ mode: "edit", block })} />
            </div>

            <aside className="flex min-w-0 flex-col gap-4">
              <AttentionPanel />
              <ProposalsPanel canEdit={data.isOwn && data.canEdit} />
              <WorkloadPanel week={week} />
            </aside>
          </div>

          <BlockDialog
            state={dialog}
            onClose={() => setDialog(null)}
            data={data}
            isLead={Boolean(isLead)}
            viewedStaffId={staffId || data.staff.id}
          />
        </>
      ) : null}
    </div>
  );
}

function dayLabelToDate(dates: string[], wide: boolean, day: number) {
  return wide ? dates[0] : (dates[day] ?? dates[0]);
}

/** Starts and stops the one running timer. Planned time and worked time are kept apart. */
function TimerBar({ data }: { data: MyDay }) {
  const { showToast } = useToast();
  const action = useMyDayAction();
  const [choice, setChoice] = useState("");
  const [, tick] = useState(0);

  useEffect(() => {
    if (!data.running) return;
    const timer = window.setInterval(() => tick((value) => value + 1), 30_000);
    return () => window.clearInterval(timer);
  }, [data.running]);

  const fail = (error: unknown) => showToast(apiErrorText(error, "Could not update the timer."));
  const running = data.running;
  const elapsed = running ? Math.round((Date.now() - new Date(running.startedAt).getTime()) / 60_000) : 0;
  const start = () => {
    const separator = choice.indexOf(":");
    const body = separator > 0
      ? { sourceType: choice.slice(0, separator), sourceId: choice.slice(separator + 1) }
      : { sourceType: "OTHER" };
    action.mutate({ path: "/timer/start", method: "POST", body }, { onError: fail });
  };

  return (
    <section className={cn(cardClass, "flex flex-wrap items-center gap-3")} aria-label="Timer">
      <div className="flex items-center gap-2 text-sm font-medium">
        {running ? <Square className="size-4 text-red-600" /> : <Play className="size-4 text-muted-foreground" />}
        {running ? `Running · ${durationLabel(elapsed)}` : "No timer running"}
      </div>
      {running ? (
        <p className="min-w-0 flex-1 truncate text-sm">
          {running.source.label}
          <span className="ml-2 text-xs text-muted-foreground">started {new Date(running.startedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })} IST</span>
        </p>
      ) : (
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <label htmlFor="timer-item" className="sr-only">What are you working on?</label>
          <Select id="timer-item" className="w-72" value={choice} onChange={(event) => setChoice(event.target.value)}>
            <option value="">Other work</option>
            {data.dueItems.map((item) => (
              <option key={`${item.kind}:${item.id}`} value={`${item.kind}:${item.id}`}>{item.label}</option>
            ))}
          </Select>
        </div>
      )}
      {running ? (
        <Button variant="outline" className={smallOutline} disabled={action.isPending} onClick={() => action.mutate({ path: "/timer/stop", method: "POST" }, { onError: fail })}>
          <Square className="size-4" /> Stop
        </Button>
      ) : (
        <Button className={smallOutline} disabled={action.isPending} onClick={start}>
          <Play className="size-4" /> Start timer
        </Button>
      )}
    </section>
  );
}

function UntimedBlocks({ data, canEdit, onAdd, onOpen }: { data: MyDay; canEdit: boolean; onAdd: () => void; onOpen: (block: PlanBlock) => void }) {
  const untimed = data.blocks.filter((block) => !block.startTime);
  return (
    <section className={cardClass} aria-label="Untimed blocks">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Without a time</h2>
        {canEdit ? (
          <Button variant="outline" size="sm" className={smallOutline} onClick={onAdd}>
            <Plus className="size-4" /> Add
          </Button>
        ) : null}
      </div>
      {untimed.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Nothing planned without a time this week.</p>
      ) : (
        <ul className="mt-3 divide-y divide-black/5">
          {untimed.map((block) => (
            <li key={block.id} className="flex flex-wrap items-center gap-2 py-2">
              <button type="button" className={cn("min-w-0 flex-1 text-left text-sm hover:underline", block.status === "DONE" && "text-muted-foreground line-through")} onClick={() => onOpen(block)}>
                <span className="mr-2 text-xs text-muted-foreground">{dayLabel(block.date, Math.max(0, data.dates.indexOf(block.date)))}</span>
                {block.source.label}
                {block.note ? <span className="ml-2 text-xs text-muted-foreground">{block.note}</span> : null}
              </button>
              <StatusPill block={block} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function StatusPill({ block }: { block: PlanBlock }) {
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", block.status === "PROPOSED" ? "bg-amber-50 text-amber-800" : block.status === "DONE" ? "bg-black/5 text-muted-foreground" : "bg-black text-sls-lime")}>
      {STATUS_LABELS[block.status]}
    </span>
  );
}

function ItemLink({ item }: { item: DueItem }) {
  return (
    <Link to={item.link} className="min-w-0 flex-1 truncate text-left text-sm hover:underline">
      {item.label}
      {item.client ? <span className="ml-2 text-xs text-muted-foreground">{item.client}</span> : null}
      {item.overdue ? <span className="ml-2 text-xs font-semibold text-destructive">overdue</span> : null}
    </Link>
  );
}

function Panel({ title, icon: Icon, count, children }: { title: string; icon: typeof Inbox; count?: number; children: ReactNode }) {
  return (
    <section className={cardClass} aria-label={title}>
      <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        <Icon className="size-4" /> {title}
        {count !== undefined ? <span className="rounded-full bg-black px-2 py-0.5 text-[11px] font-medium text-sls-lime">{count}</span> : null}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function AttentionPanel() {
  const query = useAttention();
  if (query.isPending) return <Panel title="Attention" icon={Inbox}><LoadingState label="Loading…" /></Panel>;
  if (query.isError) return <Panel title="Attention" icon={Inbox}><p className="text-sm text-destructive" role="alert">{apiErrorText(query.error)}</p></Panel>;
  const data = query.data;
  const groups: { title: string; items: { link: string; element: React.ReactNode }[] }[] = [
    { title: "Overdue", items: data.overdue.map((item) => ({ link: item.link, element: <ItemLink item={item} /> })) },
    { title: "Waiting for your review", items: data.reviews.map((item) => ({ link: item.link, element: <ItemLink item={item} /> })) },
    { title: "Transfers to acknowledge", items: data.acknowledgements.map((item) => ({ link: item.link, element: <ItemLink item={{ kind: "TASK", id: item.id, label: `${item.label} · from ${item.from}`, link: item.link, state: "", client: null, date: null, overdue: false }} /> })) },
    { title: "Blocked on the client", items: data.blockers.map((item) => ({ link: item.link, element: <ItemLink item={item} /> })) },
    {
      title: "Reminders due",
      items: data.reminders.map((item) => ({
        link: item.link,
        element: (
          <Link to={item.link} className="min-w-0 flex-1 truncate text-left text-sm hover:underline">
            {item.remindAtIst} · {item.title}
          </Link>
        ),
      })),
    },
  ];
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  return (
    <Panel title="Attention" icon={Inbox} count={total + data.proposals}>
      {total + data.proposals === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing is waiting for you.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.proposals > 0 ? (
            <li className="text-sm"><span className="font-medium">{data.proposals} plan proposal{data.proposals === 1 ? "" : "s"}</span> <span className="text-muted-foreground">to decide — see Proposals below.</span></li>
          ) : null}
          {groups.filter((group) => group.items.length > 0).map((group) => (
            <li key={group.title}>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{group.title} · {group.items.length}</p>
              <ul className="mt-1 flex flex-col gap-1">
                {group.items.map((item, index) => (<li key={`${item.link}-${index}`} className="flex items-center">{item.element}</li>))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ProposalsPanel({ canEdit }: { canEdit: boolean }) {
  const { showToast } = useToast();
  const action = useMyDayAction();
  const query = useProposals();
  const decide = (proposal: Proposal, accept: boolean) =>
    action.mutate(
      { path: `/proposals/${proposal.id}/${accept ? "accept" : "decline"}`, method: "POST" },
      { onSuccess: () => showToast(accept ? "Proposal accepted." : "Proposal declined.", "success"), onError: (error) => showToast(apiErrorText(error, "Could not decide the proposal.")) },
    );
  return (
    <Panel title="Proposals" icon={Users} count={query.data?.incoming.length ?? undefined}>
      {query.isPending ? <LoadingState label="Loading…" /> : query.isError ? <p className="text-sm text-destructive" role="alert">{apiErrorText(query.error)}</p> : (
        <>
          {query.data.incoming.length === 0 ? <p className="text-sm text-muted-foreground">No open proposals for you.</p> : (
            <ul className="flex flex-col gap-2.5">
              {query.data.incoming.map((proposal) => (
                <li key={proposal.id} className="rounded-[12px] border border-amber-300 bg-amber-50 p-2.5">
                  <p className="text-sm font-medium">{proposal.type === "NEW" ? "New block" : "New time"}: {proposal.block.source.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {proposal.payload.date}{proposal.payload.startTime ? ` ${proposal.payload.startTime}–${proposal.payload.endTime}` : " (untimed)"} · by {proposal.proposedBy}
                    {proposal.payload.reason ? ` · ${proposal.payload.reason}` : proposal.payload.note ? ` · ${proposal.payload.note}` : ""}
                  </p>
                  {canEdit ? (
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" className="rounded-full focus-visible:ring-sls-lime" disabled={action.isPending} onClick={() => decide(proposal, true)}>Accept</Button>
                      <Button size="sm" variant="outline" className={smallOutline} disabled={action.isPending} onClick={() => decide(proposal, false)}>Decline</Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {query.data.outgoing.length > 0 ? (
            <>
              <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Sent by you</p>
              <ul className="mt-1 flex flex-col gap-1">
                {query.data.outgoing.slice(0, 6).map((proposal) => (
                  <li key={proposal.id} className="flex items-center gap-2 text-[13px]">
                    <span className="min-w-0 flex-1 truncate">{proposal.proposedTo.fullName} · {proposal.payload.date}{proposal.payload.startTime ? ` ${proposal.payload.startTime}–${proposal.payload.endTime}` : ""}</span>
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px]", proposal.status === "PENDING" ? "bg-amber-50 text-amber-800" : proposal.status === "ACCEPTED" ? "bg-emerald-100 text-emerald-800" : "bg-black/5 text-muted-foreground")}>
                      {proposal.status.toLowerCase()}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      )}
    </Panel>
  );
}

function WorkloadPanel({ week }: { week: string }) {
  const { user } = useAuth();
  const isPartner = user?.role === "PARTNER" || user?.role === "HR_ADMIN";
  const teams = useTeams();
  const [teamId, setTeamId] = useState("");
  const query = useWorkload(week, teamId);
  const max = Math.max(60, ...(query.data?.staff ?? []).map((row) => Math.max(row.plannedMinutes, row.loggedMinutes)));
  return (
    <Panel title="Workload" icon={ClipboardList}>
      {isPartner ? (
        <Select aria-label="Team" className="mb-3 w-full" value={teamId} onChange={(event) => setTeamId(event.target.value)}>
          <option value="">All teams</option>
          {(teams.data?.data ?? []).map((team) => (<option key={team.id} value={team.id}>{team.name}</option>))}
        </Select>
      ) : null}
      {query.isPending ? <LoadingState label="Loading…" /> : query.isError ? <p className="text-sm text-destructive" role="alert">{apiErrorText(query.error)}</p> : (
        <ul className="flex flex-col gap-2.5">
          {(query.data?.staff ?? []).slice(0, 20).map((row) => (
            <li key={row.id}>
              <div className="flex items-baseline justify-between gap-2 text-[13px]">
                <span className="truncate font-medium">{row.fullName}{row.running ? <span className="ml-1.5 text-[11px] text-red-600">● timer</span> : null}</span>
                <span className="whitespace-nowrap text-[11px] text-muted-foreground">{row.teamName} · {ROLE_LABELS[row.role as keyof typeof ROLE_LABELS]}</span>
              </div>
              <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-black/5">
                <div className="h-full bg-sls-lime" style={{ width: `${Math.min(100, (row.plannedMinutes / max) * 100)}%` }} title={`Planned ${durationLabel(row.plannedMinutes)}`} />
              </div>
              <div className="mt-0.5 flex h-1.5 overflow-hidden rounded-full bg-black/5">
                <div className="h-full bg-black/70" style={{ width: `${Math.min(100, (row.loggedMinutes / max) * 100)}%` }} title={`Worked ${durationLabel(row.loggedMinutes)}`} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[11px] text-muted-foreground">Top bar: planned this week. Thin bar: time logged. {durationLabel(max)} scale.</p>
    </Panel>
  );
}

interface BlockForm {
  date: string;
  startTime: string;
  endTime: string;
  source: string;
  note: string;
  staffId: string;
}

/** Add or change a block. A block for someone else becomes a proposal they accept or decline. */
function BlockDialog({ state, onClose, data, isLead, viewedStaffId }: { state: DialogState; onClose: () => void; data: MyDay; isLead: boolean; viewedStaffId: string }) {
  const { showToast } = useToast();
  const action = useMyDayAction();
  const editing = state?.mode === "edit" ? state.block : null;

  const [form, setForm] = useState<BlockForm | null>(null);
  useEffect(() => {
    if (!state) return;
    setForm(
      state.mode === "edit"
        ? {
            date: state.block.date, startTime: state.block.startTime ?? "", endTime: state.block.endTime ?? "",
            source: state.block.sourceId ? `${state.block.sourceType}:${state.block.sourceId}` : "",
            note: state.block.note ?? "", staffId: state.block.staffId,
          }
        : { date: state.date, startTime: state.startTime ?? "", endTime: state.endTime ?? "", source: "", note: "", staffId: viewedStaffId },
    );
  }, [state, viewedStaffId]);

  const fail = (error: unknown) => showToast(apiErrorText(error, "Could not save the block."));
  const afterSave = (message: string) => {
    showToast(message, "success");
    onClose();
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!form || !state) return;
    const separator = form.source.indexOf(":");
    const source = separator > 0 ? { sourceType: form.source.slice(0, separator), sourceId: form.source.slice(separator + 1) } : { sourceType: "OTHER" };
    const times = form.startTime && form.endTime ? { startTime: form.startTime, endTime: form.endTime } : state.mode === "edit" ? { startTime: null, endTime: null } : {};
    if (state.mode === "edit") {
      const block = state.block;
      action.mutate(
        { path: `/plan-blocks/${block.id}`, method: "PATCH", body: { date: form.date, ...times, note: form.note, ...(source.sourceType !== "OTHER" ? source : {}) } },
        {
          onSuccess: (result) => {
            const saved = result as { block: PlanBlock; proposed: boolean };
            if (saved.proposed) afterSave(`Proposal sent to ${block.status === "PROPOSED" ? block.plannedBy : data.staff.fullName}.`);
            else if (saved.block.overlaps.length > 0) afterSave(`Saved. It overlaps with ${saved.block.overlaps[0].label}.`);
            else afterSave("Block saved.");
          },
          onError: fail,
        },
      );
    } else {
      action.mutate(
        {
          path: "/plan-blocks", method: "POST",
          body: { ...source, ...times, date: form.date, note: form.note || undefined, ...(form.staffId ? { staffId: form.staffId } : {}) },
        },
        {
          onSuccess: (result) => {
            const saved = result as { block: PlanBlock; proposed: boolean };
            if (saved.proposed) afterSave("Proposal sent. It shows in their week once they accept.");
            else if (saved.block.overlaps.length > 0) afterSave(`Saved. It overlaps with ${saved.block.overlaps[0].label}.`);
            else afterSave("Block added.");
          },
          onError: fail,
        },
      );
    }
  };

  const remove = () => {
    if (!editing) return;
    if (!window.confirm("Remove this block from the plan?")) return;
    action.mutate({ path: `/plan-blocks/${editing.id}`, method: "DELETE" }, { onSuccess: () => afterSave("Block removed."), onError: fail });
  };
  const toggleDone = () => {
    if (!editing) return;
    action.mutate(
      { path: `/plan-blocks/${editing.id}`, method: "PATCH", body: { done: editing.status !== "DONE" } },
      { onSuccess: () => afterSave(editing.status === "DONE" ? "Block reopened." : "Block marked done."), onError: fail },
    );
  };

  return (
    <Dialog open={state !== null} onClose={onClose} title={editing ? "Plan block" : "Add to the plan"} description={editing?.status === "PROPOSED" ? "This was planned for you. Accept or decline it under Proposals." : undefined}>
      {form ? (
        <form onSubmit={save} className="flex flex-col gap-3.5">
          <div className="grid gap-3.5 sm:grid-cols-3">
            <Field label="Date" htmlFor="block-date">
              <Input id="block-date" type="date" required value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
            </Field>
            <Field label="Start" htmlFor="block-start" hint="IST">
              <Input id="block-start" type="time" step={1800} value={form.startTime} onChange={(event) => setForm({ ...form, startTime: event.target.value })} />
            </Field>
            <Field label="End" htmlFor="block-end" hint="Leave both empty for untimed">
              <Input id="block-end" type="time" step={1800} value={form.endTime} onChange={(event) => setForm({ ...form, endTime: event.target.value })} />
            </Field>
          </div>
          <Field label="What" htmlFor="block-source">
            <Select id="block-source" value={form.source} onChange={(event) => setForm({ ...form, source: event.target.value })}>
              <option value="">Other work</option>
              {data.dueItems.map((item) => (
                <option key={`${item.kind}:${item.id}`} value={`${item.kind}:${item.id}`}>{item.label}</option>
              ))}
              {editing?.sourceId && !data.dueItems.some((item) => item.id === editing.sourceId) ? (
                <option value={`${editing.sourceType}:${editing.sourceId}`}>{editing.source.label}</option>
              ) : null}
            </Select>
          </Field>
          <Field label="Note" htmlFor="block-note">
            <Textarea id="block-note" rows={2} maxLength={500} value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} />
          </Field>
          {!editing && isLead ? (
            <Field label="For" htmlFor="block-staff" hint="Someone else's block is a proposal until they accept it.">
              <StaffPicker id="block-staff" value={form.staffId} onChange={(value) => setForm({ ...form, staffId: value })} roles={["PARTNER", "MANAGER_TL", "TEAM_MEMBER"]} noneLabel="Nobody" />
            </Field>
          ) : editing && editing.staffId !== data.staff.id ? (
            <p className="text-sm text-muted-foreground">Planned for {editing.status === "PROPOSED" ? "them" : "someone else"}; a new time goes to them as a proposal.</p>
          ) : null}
          {editing ? (
            <div className="flex flex-wrap gap-2">
              <Button type="submit" className="rounded-full focus-visible:ring-sls-lime" disabled={action.isPending || editing.status === "PROPOSED"}>Save</Button>
              {editing.status !== "PROPOSED" ? (
                <Button type="button" variant="outline" className={smallOutline} disabled={action.isPending} onClick={toggleDone}>{editing.status === "DONE" ? "Reopen" : "Mark done"}</Button>
              ) : null}
              <Button type="button" variant="ghost" className={cn(smallOutline, "ml-auto text-destructive hover:bg-destructive/10")} disabled={action.isPending} onClick={remove}>Remove</Button>
            </div>
          ) : (
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" className="rounded-full border-black/20" onClick={onClose}>Cancel</Button>
              <Button type="submit" className="rounded-full focus-visible:ring-sls-lime" disabled={action.isPending}>Add block</Button>
            </div>
          )}
        </form>
      ) : null}
    </Dialog>
  );
}
