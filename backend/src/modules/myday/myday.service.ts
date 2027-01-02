import { Prisma } from "../../generated/prisma/client.js";
import { type PlanBlockStatus, type PlanSourceType, type Role, type TimeSessionKind } from "../../generated/prisma/enums.js";
import { writeAudit } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import { enqueueEmails } from "../../lib/jobs.js";
import { dateKey, formatIst, istDateKey, istDayStartUtc, parseDateKey } from "../../lib/time.js";
import { badRequest, conflict, forbidden, notFound } from "../../middleware/error.js";
import { notify, type NotifyInput } from "../notifications/notifications.service.js";
import type { CreateBlockInput, UpdateBlockInput } from "./myday.schemas.js";

type Actor = { id: string; role: Role; staffId?: string; ip?: string | null };
type Tx = Prisma.TransactionClient;

const DAY = 24 * 60 * 60 * 1000;
// Matches no row: keeps a missing staff id from widening a filter.
const NO_STAFF = "00000000-0000-0000-0000-000000000000";
const DEFAULT_HOURS = { start: "09:30", end: "18:30" };
const LIVE_BLOCKS: PlanBlockStatus[] = ["ACCEPTED", "PROPOSED", "DONE"];

const staffSelect = { id: true, fullName: true, teamId: true, tlStaffId: true, userId: true } satisfies Prisma.StaffSelect;
type PlanStaff = Prisma.StaffGetPayload<{ select: typeof staffSelect }>;

// --- Weeks (ISO, Monday to Sunday) and clock times ------------------------------------------------

/** The Monday of an ISO week. Week 1 is the week that contains 4 January. */
function mondayOf(week: string): Date {
  const year = Number(week.slice(0, 4));
  const weekNumber = Number(week.slice(6));
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Weekday = (jan4.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(jan4.getTime() - jan4Weekday * DAY + (weekNumber - 1) * 7 * DAY);
}

/** Monday to Sunday of the week, as YYYY-MM-DD. */
export function weekDates(week: string): string[] {
  const monday = mondayOf(week);
  return Array.from({ length: 7 }, (_, index) => dateKey(new Date(monday.getTime() + index * DAY)));
}

/** The ISO week of today in IST, e.g. "2027-W02". The week's Thursday decides the year. */
export function currentWeek(now = new Date()): string {
  const today = new Date(`${istDateKey(now)}T00:00:00Z`);
  const thursday = new Date(today.getTime() + (3 - ((today.getUTCDay() + 6) % 7)) * DAY);
  const year = thursday.getUTCFullYear();
  // Same formula as the web app (lib/week.ts): the Thursday of ISO week n falls in days 7(n-1)+1 … 7n of its year.
  const week = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / (7 * DAY)) + 1;
  return `${year}-W${String(week).padStart(2, "0")}`;
}

function weekRangeUtc(dates: string[]): [Date, Date] {
  return [istDayStartUtc(dates[0]), new Date(istDayStartUtc(dates[6]).getTime() + DAY)];
}

/** An IST wall-clock time on a calendar date, as a UTC instant (IST is UTC+5:30 all year). */
function istInstant(date: string, clock: string): Date {
  return new Date(istDayStartUtc(date).getTime() + (Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3))) * 60_000);
}
function minutesBetween(start: Date, end: Date): number {
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 60_000));
}

// --- Scope -----------------------------------------------------------------------------------------

/** A Team Member sees only their own plan, a Team Lead their team's, a Partner (and HR, read-only) everyone's. */
async function requirePlanStaff(actor: Actor, staffId?: string): Promise<PlanStaff> {
  const id = staffId ?? actor.staffId;
  if (!id) throw badRequest("Choose a staff member");
  const staff = await prisma.staff.findUnique({ where: { id }, select: staffSelect });
  if (!staff) throw notFound("Staff member not found");
  if (actor.role === "PARTNER" || actor.role === "HR_ADMIN") return staff;
  if (staff.id === actor.staffId) return staff;
  if (actor.role === "MANAGER_TL" && staff.tlStaffId === actor.staffId) return staff;
  throw forbidden(actor.role === "MANAGER_TL" ? "A Team Lead can view only their own team's plans" : "You can view only your own plan");
}

function requirePlanWriter(actor: Actor) {
  if (actor.role === "HR_ADMIN") throw forbidden("HR & Admin has view-only access to plans");
}

/** Planning for someone else: a Team Lead within their team, a Partner for anyone. */
function requireCanPlanFor(actor: Actor, staff: PlanStaff) {
  if (staff.id === actor.staffId) return;
  if (actor.role === "PARTNER") return;
  if (actor.role === "MANAGER_TL" && staff.tlStaffId === actor.staffId) return;
  throw forbidden(actor.role === "MANAGER_TL" ? "A Team Lead can plan only for their own team" : "You can plan only your own week");
}

const audit = (actor: Actor, action: string, entityType: string, id: string, before?: unknown, after?: unknown) => ({
  actorUserId: actor.id, actorRole: actor.role, action, entityType, entityId: id, before, after, ip: actor.ip,
});

async function requireSource(sourceType: PlanSourceType, sourceId: string | undefined) {
  if (sourceType === "TASK") {
    const task = sourceId ? await prisma.task.findFirst({ where: { id: sourceId, deletedAt: null }, select: { id: true } }) : null;
    if (!task) throw badRequest("Task not found");
  }
  if (sourceType === "RECURRING") {
    const record = sourceId ? await prisma.recurringRecord.findUnique({ where: { id: sourceId }, select: { id: true } }) : null;
    if (!record) throw badRequest("Recurring record not found");
  }
}

// --- Names of what a block or session is about ------------------------------------------------------

interface SourceRef {
  sourceType: string;
  sourceId: string | null;
}
interface SourceInfo {
  label: string;
  link: string | null;
  state: string;
}

/** One lookup each for the tasks and recurring records a plan refers to. */
async function sourceLookup(refs: SourceRef[]): Promise<(ref: SourceRef) => SourceInfo> {
  const taskIds = [...new Set(refs.filter((ref) => ref.sourceType === "TASK" && ref.sourceId).map((ref) => ref.sourceId as string))];
  const recordIds = [...new Set(refs.filter((ref) => ref.sourceType === "RECURRING" && ref.sourceId).map((ref) => ref.sourceId as string))];
  const [tasks, records] = await Promise.all([
    taskIds.length > 0
      ? prisma.task.findMany({ where: { id: { in: taskIds }, deletedAt: null }, select: { id: true, taskNo: true, title: true, stage: true } })
      : Promise.resolve([]),
    recordIds.length > 0
      ? prisma.recurringRecord.findMany({
          where: { id: { in: recordIds } },
          select: { id: true, serviceCode: true, periodKey: true, status: true, client: { select: { legalName: true } } },
        })
      : Promise.resolve([]),
  ]);
  const byId = new Map<string, SourceInfo>();
  for (const task of tasks) byId.set(task.id, { label: `${task.taskNo} ${task.title}`, link: `/tasks/${task.id}`, state: task.stage });
  for (const record of records) {
    byId.set(record.id, { label: `${record.serviceCode} ${record.periodKey} · ${record.client.legalName}`, link: `/recurring/${record.id}`, state: record.status });
  }
  return (ref) => (ref.sourceType === "OTHER" || !ref.sourceId ? { label: "Other work", link: null, state: "OTHER" } : byId.get(ref.sourceId) ?? { label: "Removed item", link: null, state: "OTHER" });
}

// --- Plan blocks ------------------------------------------------------------------------------------

export interface PlanBlockDto {
  id: string; staffId: string; date: string; startTime: string | null; endTime: string | null;
  status: PlanBlockStatus; sourceType: PlanSourceType; sourceId: string | null; note: string | null;
  source: SourceInfo; plannedBy: string; createdAt: string;
  /** Other live blocks of the same day that overlap this one. A warning, never a block. */
  overlaps: { id: string; startTime: string; endTime: string; label: string }[];
}

const blockInclude = { plannedBy: { select: { loginId: true, staff: { select: { fullName: true } } } } } satisfies Prisma.PlanBlockInclude;
type BlockRow = Prisma.PlanBlockGetPayload<{ include: typeof blockInclude }>;

const nameOf = (user: { loginId: string; staff: { fullName: string } | null } | null) => user?.staff?.fullName ?? user?.loginId ?? "Someone";
const minutesOf = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));

/** Ids of the other timed, live blocks on the same day that overlap each timed block. */
function overlapMap(blocks: BlockRow[]): Map<string, BlockRow[]> {
  const timed = blocks.filter((block) => block.startTime && block.endTime && (block.status === "ACCEPTED" || block.status === "PROPOSED"));
  const map = new Map<string, BlockRow[]>();
  for (const block of timed) {
    const start = minutesOf(block.startTime ?? "");
    const end = minutesOf(block.endTime ?? "");
    map.set(block.id, timed.filter((other) => other.id !== block.id && minutesOf(other.startTime ?? "") < end && minutesOf(other.endTime ?? "") > start));
  }
  return map;
}

async function blocksOf(staffId: string, dates: string[]): Promise<PlanBlockDto[]> {
  const rows = await prisma.planBlock.findMany({
    where: { staffId, planDate: { in: dates.map(parseDateKey) }, status: { not: "DECLINED" } },
    include: blockInclude,
    orderBy: [{ planDate: "asc" }, { startTime: { sort: "asc", nulls: "last" } }],
  });
  const sourceOf = await sourceLookup(rows);
  const overlaps = overlapMap(rows);
  return rows.map((row) => ({
    id: row.id, staffId: row.staffId, date: dateKey(row.planDate), startTime: row.startTime, endTime: row.endTime,
    status: row.status, sourceType: row.sourceType, sourceId: row.sourceId, note: row.note,
    source: sourceOf(row), plannedBy: nameOf(row.plannedBy), createdAt: row.createdAt.toISOString(),
    overlaps: (overlaps.get(row.id) ?? []).map((other) => ({
      id: other.id, startTime: other.startTime ?? "", endTime: other.endTime ?? "", label: sourceOf(other).label,
    })),
  }));
}

/** One block with its overlap warning, after a change. */
async function blockDto(blockId: string): Promise<PlanBlockDto> {
  const row = await prisma.planBlock.findUniqueOrThrow({ where: { id: blockId }, include: blockInclude });
  const block = (await blocksOf(row.staffId, [dateKey(row.planDate)])).find((item) => item.id === blockId);
  if (!block) throw notFound("Plan block not found");
  return block;
}

async function notifyOwner(
  tx: Tx,
  staff: PlanStaff,
  blockId: string,
  notice: Pick<NotifyInput, "type" | "title" | "body">,
  actor: Actor,
  outbox: string[],
  week: string,
) {
  if (!staff.userId) return;
  await notify(tx, {
    ...notice, userId: staff.userId, entityType: "plan_block", entityId: blockId,
    linkUrl: `/my-day?staffId=${staff.id}&week=${week}`, actorUserId: actor.id,
  }, outbox);
}
const weekOfDate = (date: string) => currentWeek(new Date(`${date}T12:00:00Z`));

/** Own blocks are accepted at once. A block planned for someone else is a proposal until they accept it. */
export async function createBlock(input: CreateBlockInput, actor: Actor): Promise<{ block: PlanBlockDto; proposed: boolean }> {
  requirePlanWriter(actor);
  const staff = await requirePlanStaff(actor, input.staffId);
  const forSelf = staff.id === actor.staffId;
  if (!forSelf) requireCanPlanFor(actor, staff);
  await requireSource(input.sourceType, input.sourceId);

  const emails: string[] = [];
  const blockId = await prisma.$transaction(async (tx) => {
    const block = await tx.planBlock.create({
      data: {
        staffId: staff.id, sourceType: input.sourceType, sourceId: input.sourceId ?? null, planDate: parseDateKey(input.date),
        startTime: input.startTime ?? null, endTime: input.endTime ?? null,
        status: forSelf ? "ACCEPTED" : "PROPOSED", plannedById: actor.id, note: input.note ?? null,
      },
    });
    if (!forSelf) {
      await tx.planProposal.create({
        data: {
          blockId: block.id, proposedById: actor.id, proposedToStaffId: staff.id, type: "NEW",
          payload: { date: input.date, startTime: input.startTime ?? null, endTime: input.endTime ?? null, note: input.note ?? null },
        },
      });
      await notifyOwner(tx, staff, block.id, {
        type: "ASSIGNED", title: "New plan proposal", body: `${input.date}${input.startTime ? ` ${input.startTime}–${input.endTime}` : ""}: ${input.note ?? "a new block was planned for you"}. Accept or decline it in My Day.`,
      }, actor, emails, weekOfDate(input.date));
    }
    await writeAudit(tx, audit(actor, forSelf ? "plan_block.create" : "plan_block.propose", "plan_block", block.id, undefined, {
      staffId: staff.id, date: input.date, startTime: input.startTime ?? null, endTime: input.endTime ?? null,
    }));
    return block.id;
  });
  await enqueueEmails(emails);
  return { block: await blockDto(blockId), proposed: !forSelf };
}

/**
 * The owner moves, edits, finishes or reopens their own block. Changing the time of somebody else's
 * block sends them a proposal instead; the block is not moved until they accept.
 */
export async function updateBlock(id: string, input: UpdateBlockInput, actor: Actor): Promise<{ block: PlanBlockDto; proposed: boolean }> {
  requirePlanWriter(actor);
  const old = await prisma.planBlock.findUnique({ where: { id }, include: blockInclude });
  if (!old) throw notFound("Plan block not found");
  const staff = await prisma.staff.findUniqueOrThrow({ where: { id: old.staffId }, select: staffSelect });
  const own = old.staffId === actor.staffId;
  if (!own) requireCanPlanFor(actor, staff);

  const date = input.date ?? dateKey(old.planDate);
  const startTime = input.startTime === undefined ? old.startTime : input.startTime;
  const endTime = input.endTime === undefined ? old.endTime : input.endTime;
  const moved = date !== dateKey(old.planDate) || startTime !== old.startTime || endTime !== old.endTime;

  if (!own) {
    if (!moved) throw badRequest("Choose a new date or time to propose; notes and done are the owner's");
  } else if (old.status === "PROPOSED") {
    throw conflict("This block is still a proposal; accept or decline it first");
  }

  const emails: string[] = [];
  await prisma.$transaction(async (tx) => {
    if (!own) {
      await tx.planProposal.create({
        data: {
          blockId: id, proposedById: actor.id, proposedToStaffId: old.staffId, type: "TIME_CHANGE",
          payload: { date, startTime, endTime, reason: input.reason ?? null },
        },
      });
      await notifyOwner(tx, staff, id, {
        type: "ASSIGNED", title: "Proposed time change", body: `${date}${startTime ? ` ${startTime}–${endTime}` : " (untimed)"}: ${input.reason ?? "a new time was proposed for your block"}.`,
      }, actor, emails, weekOfDate(date));
      await writeAudit(tx, audit(actor, "plan_proposal.create", "plan_block", id, { date: dateKey(old.planDate), startTime: old.startTime, endTime: old.endTime }, { date, startTime, endTime }));
      return;
    }
    const status: PlanBlockStatus = input.done === true ? "DONE" : input.done === false && old.status === "DONE" ? "ACCEPTED" : old.status;
    await tx.planBlock.update({ where: { id }, data: { planDate: parseDateKey(date), startTime, endTime, note: input.note ?? old.note, status } });
    if (moved) {
      await tx.planBlockHistory.create({
        data: { blockId: id, oldStart: old.startTime, oldEnd: old.endTime, newStart: startTime, newEnd: endTime, changedById: actor.id, reason: input.reason ?? null },
      });
    }
    await writeAudit(tx, audit(actor, "plan_block.update", "plan_block", id, { date: dateKey(old.planDate), startTime: old.startTime, endTime: old.endTime, status: old.status }, { date, startTime, endTime, status }));
  });
  await enqueueEmails(emails);
  return { block: await blockDto(id), proposed: !own };
}

/** The owner, whoever planned it, or a Team Lead / Partner of the team may remove a block. */
export async function deleteBlock(id: string, actor: Actor): Promise<void> {
  requirePlanWriter(actor);
  const old = await prisma.planBlock.findUnique({ where: { id } });
  if (!old) throw notFound("Plan block not found");
  const staff = await prisma.staff.findUniqueOrThrow({ where: { id: old.staffId }, select: staffSelect });
  if (old.staffId !== actor.staffId && old.plannedById !== actor.id) requireCanPlanFor(actor, staff);
  await prisma.$transaction(async (tx) => {
    await tx.planBlock.delete({ where: { id } });
    await writeAudit(tx, audit(actor, "plan_block.delete", "plan_block", id, { staffId: old.staffId, date: dateKey(old.planDate), startTime: old.startTime, endTime: old.endTime }));
  });
}

// --- Time sessions ----------------------------------------------------------------------------------

export interface SessionDto {
  id: string; staffId: string; sourceType: PlanSourceType; sourceId: string | null; blockId: string | null;
  startedAt: string; endedAt: string | null; minutes: number; kind: TimeSessionKind; note: string | null; source: SourceInfo;
}

function toSession(
  row: { id: string; staffId: string; sourceType: PlanSourceType; sourceId: string | null; blockId: string | null; startedAt: Date; endedAt: Date | null; kind: TimeSessionKind; note: string | null },
  source: SourceInfo,
): SessionDto {
  return {
    id: row.id, staffId: row.staffId, sourceType: row.sourceType, sourceId: row.sourceId, blockId: row.blockId,
    startedAt: row.startedAt.toISOString(), endedAt: row.endedAt?.toISOString() ?? null,
    minutes: minutesBetween(row.startedAt, row.endedAt ?? new Date()), kind: row.kind, note: row.note, source,
  };
}

async function sessionsOf(staffId: string, where: Prisma.TimeSessionWhereInput): Promise<SessionDto[]> {
  const rows = await prisma.timeSession.findMany({ where: { staffId, ...where }, orderBy: { startedAt: "asc" } });
  const sourceOf = await sourceLookup(rows);
  return rows.map((row) => toSession(row, sourceOf(row)));
}

/** Starts the timer. One running timer per staff member: a second start is refused. */
export async function startTimer(input: { sourceType: PlanSourceType; sourceId?: string; blockId?: string; note?: string }, actor: Actor): Promise<SessionDto> {
  requirePlanWriter(actor);
  const staff = await requirePlanStaff(actor);
  await requireSource(input.sourceType, input.sourceId);
  const sessionId = await prisma.$transaction(async (tx) => {
    const running = await tx.timeSession.findFirst({ where: { staffId: staff.id, endedAt: null }, select: { id: true } });
    if (running) throw conflict("A timer is already running; stop it before starting another");
    if (input.blockId) {
      const block = await tx.planBlock.findFirst({ where: { id: input.blockId, staffId: staff.id }, select: { id: true } });
      if (!block) throw notFound("Plan block not found");
    }
    const session = await tx.timeSession.create({
      data: { staffId: staff.id, sourceType: input.sourceType, sourceId: input.sourceId ?? null, blockId: input.blockId ?? null, kind: "TIMER", note: input.note ?? null, startedAt: new Date() },
    });
    await writeAudit(tx, audit(actor, "time_session.start", "time_session", session.id, undefined, { sourceType: input.sourceType, sourceId: input.sourceId ?? null }));
    return session.id;
  });
  return (await sessionsOf(staff.id, { id: sessionId }))[0];
}

export async function stopTimer(actor: Actor): Promise<SessionDto> {
  requirePlanWriter(actor);
  const staff = await requirePlanStaff(actor);
  const sessionId = await prisma.$transaction(async (tx) => {
    const running = await tx.timeSession.findFirst({ where: { staffId: staff.id, endedAt: null }, select: { id: true, startedAt: true } });
    if (!running) throw conflict("No timer is running");
    await tx.timeSession.update({ where: { id: running.id }, data: { endedAt: new Date() } });
    await writeAudit(tx, audit(actor, "time_session.stop", "time_session", running.id, { startedAt: running.startedAt }, { endedAt: new Date() }));
    return running.id;
  });
  return (await sessionsOf(staff.id, { id: sessionId }))[0];
}

export async function runningSession(actor: Actor): Promise<SessionDto | null> {
  const staff = await requirePlanStaff(actor);
  return (await sessionsOf(staff.id, { endedAt: null }))[0] ?? null;
}

/** Time typed in after the fact. Same records as the timer, marked MANUAL. */
export async function addManualSession(
  input: { date: string; startTime: string; endTime: string; sourceType: PlanSourceType; sourceId?: string; note?: string },
  actor: Actor,
): Promise<SessionDto> {
  requirePlanWriter(actor);
  const staff = await requirePlanStaff(actor);
  await requireSource(input.sourceType, input.sourceId);
  const startedAt = istInstant(input.date, input.startTime);
  const endedAt = istInstant(input.date, input.endTime);
  if (endedAt <= startedAt) throw badRequest("The end time must be after the start time");
  const sessionId = await prisma.$transaction(async (tx) => {
    const session = await tx.timeSession.create({
      data: { staffId: staff.id, sourceType: input.sourceType, sourceId: input.sourceId ?? null, kind: "MANUAL", note: input.note ?? null, startedAt, endedAt },
    });
    await writeAudit(tx, audit(actor, "time_session.add", "time_session", session.id, undefined, { date: input.date, startTime: input.startTime, endTime: input.endTime }));
    return session.id;
  });
  return (await sessionsOf(staff.id, { id: sessionId }))[0];
}

// --- The week --------------------------------------------------------------------------------------

export interface DueItem {
  kind: "TASK" | "RECURRING"; id: string; label: string; link: string; state: string;
  client: string | null; date: string | null; overdue: boolean;
}

const taskSelect = {
  id: true, taskNo: true, title: true, stage: true, targetDate: true, client: { select: { legalName: true, status: true } },
} satisfies Prisma.TaskSelect;
const recordSelect = {
  id: true, serviceCode: true, periodKey: true, status: true, dueDate: true, client: { select: { legalName: true, status: true } },
} satisfies Prisma.RecurringRecordSelect;

const toDueItem = (kind: "TASK", row: Prisma.TaskGetPayload<{ select: typeof taskSelect }>, today: string): DueItem => ({
  kind, id: row.id, label: `${row.taskNo} ${row.title}`, link: `/tasks/${row.id}`, state: row.stage,
  client: row.client?.legalName ?? null, date: row.targetDate ? istDateKey(row.targetDate) : null, overdue: Boolean(row.targetDate && istDateKey(row.targetDate) < today),
});
const toRecordItem = (row: Prisma.RecurringRecordGetPayload<{ select: typeof recordSelect }>, today: string): DueItem => ({
  kind: "RECURRING", id: row.id, label: `${row.serviceCode} ${row.periodKey}`, link: `/recurring/${row.id}`, state: row.status,
  client: row.client.legalName, date: row.dueDate ? istDateKey(row.dueDate) : null, overdue: Boolean(row.dueDate && istDateKey(row.dueDate) < today),
});

/** Everything My Day shows for one staff member and one ISO week. */
export async function getMyDay(query: { week?: string; staffId?: string }, actor: Actor) {
  const staff = await requirePlanStaff(actor, query.staffId);
  const week = query.week ?? currentWeek();
  const dates = weekDates(week);
  const [start, end] = weekRangeUtc(dates);
  const today = istDateKey();
  const until = parseDateKey(dates[6]);

  const [blocks, sessions, tasks, records, holidays, hoursSetting, reminders] = await Promise.all([
    blocksOf(staff.id, dates),
    sessionsOf(staff.id, { OR: [{ startedAt: { gte: start, lt: end } }, { endedAt: null }] }),
    prisma.task.findMany({ where: { assigneeId: staff.id, deletedAt: null, stage: { not: "CLOSED" }, targetDate: { lte: until } }, orderBy: { targetDate: "asc" }, take: 50, select: taskSelect }),
    prisma.recurringRecord.findMany({ where: { assigneeId: staff.id, status: { not: "COMPLETED" }, dueDate: { lte: until } }, orderBy: { dueDate: "asc" }, take: 50, select: recordSelect }),
    prisma.holiday.findMany({ where: { date: { in: dates.map(parseDateKey) }, deletedAt: null }, select: { date: true, name: true } }),
    prisma.appSetting.findUnique({ where: { key: "office.working_hours" }, select: { value: true } }),
    // Reminders due in the week (Module 2.1), shown as markers in the calendar.
    staff.userId
      ? prisma.reminder.findMany({
          where: { ownerId: staff.userId, status: { in: ["PENDING", "ACKNOWLEDGED"] }, remindAt: { gte: start, lt: end } },
          orderBy: { remindAt: "asc" },
        })
      : Promise.resolve([] as Awaited<ReturnType<typeof prisma.reminder.findMany>>),
  ]);
  const hours = (hoursSetting?.value ?? DEFAULT_HOURS) as { start?: string; end?: string };

  const running = sessions.find((session) => session.endedAt === null) ?? null;
  const loggedMinutes = sessions
    .map((session) => minutesBetween(
      new Date(Math.max(new Date(session.startedAt).getTime(), start.getTime())),
      new Date(Math.min(new Date(session.endedAt ?? Date.now()).getTime(), end.getTime())),
    ))
    .reduce((sum, value) => sum + value, 0);
  const plannedMinutes = blocks
    .filter((block) => block.startTime && block.endTime && LIVE_BLOCKS.includes(block.status))
    .reduce((sum, block) => sum + minutesOf(block.endTime as string) - minutesOf(block.startTime as string), 0);

  return {
    week, dates, today,
    staff: { id: staff.id, fullName: staff.fullName },
    isOwn: staff.id === actor.staffId,
    canEdit: actor.role !== "HR_ADMIN",
    workingHours: { start: hours.start ?? DEFAULT_HOURS.start, end: hours.end ?? DEFAULT_HOURS.end },
    holidays: holidays.map((holiday) => ({ date: dateKey(holiday.date), name: holiday.name })),
    blocks,
    dueItems: [...tasks.map((task) => toDueItem("TASK", task, today)), ...records.map((record) => toRecordItem(record, today))],
    sessions,
    running,
    workload: { plannedMinutes, loggedMinutes },
    reminders: reminders.map((reminder) => ({
      id: reminder.id, title: reminder.title, kind: reminder.kind, status: reminder.status,
      remindAtIst: reminder.remindAt ? formatIst(reminder.remindAt).slice(0, 16) : null, taskId: reminder.taskId,
    })),
  };
}

// --- Attention -------------------------------------------------------------------------------------

/** What waits for the signed-in staff member: overdue work, reviews, transfer acknowledgements, blocked tasks. */
export async function getAttention(actor: Actor) {
  const staffId = actor.staffId ?? NO_STAFF;
  const today = istDayStartUtc(istDateKey());
  const [overdue, taskReviews, recordReviews, transfers, blockers, proposals, dueReminders] = await Promise.all([
    prisma.task.findMany({ where: { assigneeId: staffId, deletedAt: null, stage: { not: "CLOSED" }, targetDate: { lt: today } }, orderBy: { targetDate: "asc" }, take: 20, select: taskSelect }),
    prisma.task.findMany({ where: { reviewerId: staffId, deletedAt: null, stage: "IN_REVIEW" }, orderBy: { updatedAt: "asc" }, take: 20, select: taskSelect }),
    prisma.recurringRecord.findMany({ where: { reviewerId: staffId, status: "IN_REVIEW" }, orderBy: { updatedAt: "asc" }, take: 20, select: recordSelect }),
    prisma.taskTransfer.findMany({
      where: { toStaffId: staffId, status: "PENDING" }, orderBy: { createdAt: "asc" }, take: 20,
      select: { id: true, reason: true, createdAt: true, task: { select: { id: true, taskNo: true, title: true } }, fromStaff: { select: { fullName: true } } },
    }),
    prisma.task.findMany({ where: { assigneeId: staffId, deletedAt: null, stage: "WAITING_FOR_CLIENT" }, orderBy: { updatedAt: "asc" }, take: 20, select: taskSelect }),
    prisma.planProposal.count({ where: { proposedToStaffId: staffId, status: "PENDING" } }),
    prisma.reminder.findMany({
      where: { ownerId: actor.id, status: { in: ["PENDING", "ACKNOWLEDGED"] }, remindAt: { lte: new Date() } },
      orderBy: { remindAt: "asc" }, take: 10,
      select: { id: true, title: true, kind: true, remindAt: true, taskId: true },
    }),
  ]);
  return {
    overdue: overdue.map((task) => toDueItem("TASK", task, istDateKey())),
    reviews: [...taskReviews.map((task) => toDueItem("TASK", task, istDateKey())), ...recordReviews.map((record) => toRecordItem(record, istDateKey()))],
    acknowledgements: transfers.map((transfer) => ({
      id: transfer.id, link: `/tasks/${transfer.task.id}`, label: `${transfer.task.taskNo} ${transfer.task.title}`, from: transfer.fromStaff.fullName, reason: transfer.reason,
    })),
    blockers: blockers.map((task) => toDueItem("TASK", task, istDateKey())),
    proposals,
    reminders: dueReminders.map((reminder) => ({
      id: reminder.id, title: reminder.title, kind: reminder.kind, taskId: reminder.taskId,
      remindAtIst: reminder.remindAt ? formatIst(reminder.remindAt).slice(0, 16) : null,
      link: reminder.taskId ? `/tasks/${reminder.taskId}` : "/reminders",
    })),
  };
}

// --- Proposals -------------------------------------------------------------------------------------

const proposalInclude = {
  block: { select: { id: true, planDate: true, startTime: true, endTime: true, status: true, sourceType: true, sourceId: true } },
  proposedBy: { select: { loginId: true, staff: { select: { fullName: true, userId: true } } } },
  proposedTo: { select: { id: true, fullName: true } },
} satisfies Prisma.PlanProposalInclude;
type ProposalRow = Prisma.PlanProposalGetPayload<{ include: typeof proposalInclude }>;

export interface ProposalDto {
  id: string; type: "NEW" | "TIME_CHANGE"; status: "PENDING" | "ACCEPTED" | "DECLINED"; createdAt: string;
  proposedBy: string; proposedTo: { id: string; fullName: string };
  block: { id: string; date: string; startTime: string | null; endTime: string | null; source: SourceInfo };
  /** What is proposed: for a new block its note, for a time change the reason. */
  payload: { date: string; startTime: string | null; endTime: string | null; note: string | null; reason: string | null };
}

function payloadOf(value: Prisma.JsonValue): ProposalDto["payload"] {
  const raw = (value ?? {}) as Record<string, string | null | undefined>;
  return { date: raw.date ?? "", startTime: raw.startTime ?? null, endTime: raw.endTime ?? null, note: raw.note ?? null, reason: raw.reason ?? null };
}

async function toProposals(rows: ProposalRow[]): Promise<ProposalDto[]> {
  const sourceOf = await sourceLookup(rows.map((row) => ({ sourceType: row.block.sourceType, sourceId: row.block.sourceId })));
  return rows.map((row) => ({
    id: row.id, type: row.type, status: row.status, createdAt: row.createdAt.toISOString(),
    proposedBy: nameOf(row.proposedBy), proposedTo: row.proposedTo,
    block: { id: row.block.id, date: dateKey(row.block.planDate), startTime: row.block.startTime, endTime: row.block.endTime, source: sourceOf({ sourceType: row.block.sourceType, sourceId: row.block.sourceId }) },
    payload: payloadOf(row.payload),
  }));
}

export async function listProposals(actor: Actor): Promise<{ incoming: ProposalDto[]; outgoing: ProposalDto[] }> {
  const staffId = actor.staffId ?? NO_STAFF;
  const [incoming, outgoing] = await Promise.all([
    prisma.planProposal.findMany({ where: { proposedToStaffId: staffId, status: "PENDING" }, include: proposalInclude, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.planProposal.findMany({ where: { proposedById: actor.id }, include: proposalInclude, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  return { incoming: await toProposals(incoming), outgoing: await toProposals(outgoing) };
}

/** Only the person the plan is for may decide. Accepting makes a new block theirs, or moves an existing one. */
export async function decideProposal(id: string, accept: boolean, actor: Actor): Promise<ProposalDto> {
  requirePlanWriter(actor);
  const emails: string[] = [];
  await prisma.$transaction(async (tx) => {
    const proposal = await tx.planProposal.findUnique({ where: { id }, include: proposalInclude });
    if (!proposal) throw notFound("Proposal not found");
    if (proposal.proposedToStaffId !== actor.staffId) throw forbidden("Only the person this plan is for can decide it");
    if (proposal.status !== "PENDING") throw conflict("This proposal was already decided");

    const payload = payloadOf(proposal.payload);
    const block = proposal.block;
    if (accept) {
      await tx.planBlock.update({
        where: { id: block.id },
        data: proposal.type === "NEW"
          ? { status: "ACCEPTED" }
          : { planDate: parseDateKey(payload.date), startTime: payload.startTime, endTime: payload.endTime, ...(block.status === "PROPOSED" ? { status: "ACCEPTED" as const } : {}) },
      });
      if (proposal.type === "TIME_CHANGE") {
        await tx.planBlockHistory.create({
          data: { blockId: block.id, oldStart: block.startTime, oldEnd: block.endTime, newStart: payload.startTime, newEnd: payload.endTime, changedById: actor.id, reason: payload.reason ?? "Accepted proposal" },
        });
      }
    } else if (proposal.type === "NEW") {
      await tx.planBlock.update({ where: { id: block.id }, data: { status: "DECLINED" } });
    }
    await tx.planProposal.update({ where: { id }, data: { status: accept ? "ACCEPTED" : "DECLINED", decidedAt: new Date() } });
    await writeAudit(tx, audit(actor, accept ? "plan_proposal.accept" : "plan_proposal.decline", "plan_proposal", id, { type: proposal.type }, { blockId: block.id, payload }));

    if (proposal.proposedBy.staff?.userId) {
      await notify(tx, {
        userId: proposal.proposedBy.staff.userId, type: "REMINDER",
        title: `Plan proposal ${accept ? "accepted" : "declined"}`,
        body: `${payload.date}${payload.startTime ? ` ${payload.startTime}–${payload.endTime}` : ""}: ${proposal.proposedTo.fullName} ${accept ? "accepted" : "declined"} your plan.`,
        entityType: "plan_proposal", entityId: id, linkUrl: `/my-day?staffId=${proposal.proposedToStaffId}&week=${weekOfDate(payload.date)}`, actorUserId: actor.id,
      }, emails);
    }
  });
  await enqueueEmails(emails);
  return (await toProposals([await prisma.planProposal.findUniqueOrThrow({ where: { id }, include: proposalInclude })]))[0];
}

// --- Workload --------------------------------------------------------------------------------------

/** Planned and logged minutes per person for a week: everyone for a Partner, the team for a Team Lead, themselves for a Team Member. */
export async function getWorkload(query: { week?: string; teamId?: string }, actor: Actor) {
  const dates = weekDates(query.week ?? currentWeek());
  const [start, end] = weekRangeUtc(dates);

  let staffWhere: Prisma.StaffWhereInput;
  if (actor.role === "PARTNER" || actor.role === "HR_ADMIN") {
    staffWhere = { status: "ACTIVE", ...(query.teamId ? { teamId: query.teamId } : {}) };
  } else if (actor.role === "MANAGER_TL") {
    const me = await prisma.staff.findUnique({ where: { id: actor.staffId ?? NO_STAFF }, select: { teamId: true } });
    if (query.teamId && query.teamId !== me?.teamId) throw forbidden("A Team Lead sees only their own team's workload");
    staffWhere = { status: "ACTIVE", teamId: me?.teamId ?? NO_STAFF };
  } else {
    staffWhere = { id: actor.staffId ?? NO_STAFF };
  }
  const staff = await prisma.staff.findMany({
    where: staffWhere, orderBy: { fullName: "asc" },
    select: { id: true, fullName: true, role: true, team: { select: { name: true } } },
  });
  const ids = staff.map((member) => member.id);
  const [blocks, sessions] = await Promise.all([
    prisma.planBlock.findMany({
      where: { staffId: { in: ids }, planDate: { in: dates.map(parseDateKey) }, status: { in: LIVE_BLOCKS }, startTime: { not: null }, endTime: { not: null } },
      select: { staffId: true, startTime: true, endTime: true },
    }),
    prisma.timeSession.findMany({
      where: { staffId: { in: ids }, OR: [{ startedAt: { gte: start, lt: end } }, { endedAt: null }] },
      select: { staffId: true, startedAt: true, endedAt: true },
    }),
  ]);
  return {
    week: query.week ?? currentWeek(), dates,
    staff: staff.map((member) => {
      const plannedMinutes = blocks.filter((block) => block.staffId === member.id)
        .reduce((sum, block) => sum + minutesOf(block.endTime ?? "") - minutesOf(block.startTime ?? ""), 0);
      const own = sessions.filter((session) => session.staffId === member.id);
      const loggedMinutes = own.reduce((sum, session) => sum + minutesBetween(
        new Date(Math.max(session.startedAt.getTime(), start.getTime())),
        new Date(Math.min((session.endedAt ?? new Date()).getTime(), end.getTime())),
      ), 0);
      return { id: member.id, fullName: member.fullName, role: member.role, teamName: member.team?.name ?? "No team", plannedMinutes, loggedMinutes, running: own.some((session) => session.endedAt === null) };
    }),
  };
}
