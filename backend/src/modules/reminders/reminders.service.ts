import { Prisma } from "../../generated/prisma/client.js";
import type { ReminderKind, ReminderStatus, Role } from "../../generated/prisma/enums.js";
import { writeAudit } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import { enqueueEmails } from "../../lib/jobs.js";
import { pageArgs, pageMeta } from "../../lib/pagination.js";
import { logger } from "../../lib/logger.js";
import { formatIst, istDayStartUtc } from "../../lib/time.js";
import { badRequest, conflict, forbidden, notFound } from "../../middleware/error.js";
import { clientsInScope } from "../clients/clients.service.js";
import { notify, type NotifyInput } from "../notifications/notifications.service.js";
import { getTask } from "../tasks/tasks.service.js";
import type { CreateReminderInput, ReminderListQuery, UpdateReminderInput } from "./reminders.schemas.js";

type Actor = { id: string; role: Role; staffId?: string; ip?: string | null };
type Tx = Prisma.TransactionClient;

const DAY = 86_400_000;
const TASK_KINDS: ReminderKind[] = ["CALL", "EMAIL", "MEETING", "FOLLOW_UP"];
const OPEN: ReminderStatus[] = ["PENDING", "ACKNOWLEDGED"];

// --- Times -----------------------------------------------------------------------------------------

/** "2027-01-05 15:30" typed in IST as a UTC instant (IST is UTC+5:30 all year). */
function parseIstLocal(value: string): Date {
  const [date, time] = value.split(" ");
  const [hour, minute] = time.split(":").map(Number);
  return new Date(istDayStartUtc(date).getTime() + (hour * 60 + minute) * 60_000);
}
/** A UTC instant as "2027-01-05 15:30" in IST. */
const toIstLocal = (date: Date) => formatIst(date).slice(0, 16);

// --- Scope -----------------------------------------------------------------------------------------

/** Reminders are personal. A Team Lead may set them for their team and a Partner for anyone. */
async function requireOwner(ownerId: string | undefined, actor: Actor) {
  const id = ownerId ?? actor.id;
  if (id !== actor.id && actor.role !== "PARTNER") {
    const teamMember = actor.role === "MANAGER_TL" && actor.staffId
      ? await prisma.staff.findFirst({ where: { userId: id, tlStaffId: actor.staffId }, select: { id: true } })
      : null;
    if (!teamMember) {
      throw forbidden(actor.role === "MANAGER_TL" ? "A Team Lead can set reminders only for their own team" : "You can set reminders only for yourself");
    }
  }
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, loginId: true, isActive: true, staff: { select: { fullName: true } } },
  });
  if (!user?.isActive) throw notFound("User not found");
  return { id: user.id, loginId: user.loginId, fullName: user.staff?.fullName ?? user.loginId };
}

/** The linked task and client must exist and be visible to the actor. */
async function requireLinks(input: { kind: ReminderKind; taskId?: string | null; clientId?: string | null }, actor: Actor) {
  if (TASK_KINDS.includes(input.kind) && !input.taskId) throw badRequest("A call, e-mail, meeting or follow-up reminder must be linked to a task");
  if (input.taskId) await getTask(input.taskId, actor);
  if (input.clientId && !(await clientsInScope([input.clientId], actor)).has(input.clientId)) throw notFound("Client not found");
}

/** Only the owner changes or sees a reminder; anyone else gets 404, like an unknown id. */
async function requireOwn(tx: Tx | typeof prisma, id: string, actor: Actor, forChange = false) {
  const row = await tx.reminder.findFirst({ where: { id, ownerId: actor.id }, include: reminderInclude });
  if (!row) throw notFound("Reminder not found");
  if (forChange && (row.status === "DONE" || row.status === "DECLINED")) throw conflict("This reminder is closed");
  return row;
}

const audit = (actor: Actor, action: string, id: string, before?: unknown, after?: unknown) => ({
  actorUserId: actor.id, actorRole: actor.role, action, entityType: "reminder", entityId: id, before, after, ip: actor.ip,
});

// --- Shape -----------------------------------------------------------------------------------------

const reminderInclude = {
  owner: { select: { loginId: true, staff: { select: { fullName: true } } } },
  task: { select: { id: true, taskNo: true, title: true, stage: true } },
  client: { select: { id: true, clientCode: true, legalName: true } },
} satisfies Prisma.ReminderInclude;
type ReminderRow = Prisma.ReminderGetPayload<{ include: typeof reminderInclude }>;

export interface ReminderDto {
  id: string;
  ownerId: string;
  owner: string;
  title: string;
  kind: ReminderKind;
  remindAt: string | null;
  /** "2027-01-05 15:30" in IST. */
  remindAtIst: string | null;
  taskId: string | null;
  task: { id: string; taskNo: string; title: string; stage: string } | null;
  clientId: string | null;
  client: { id: string; clientCode: string; legalName: string } | null;
  status: ReminderStatus;
  outcomeNote: string | null;
  needsScheduling: boolean;
  /** The due reminder has produced its notification. */
  notified: boolean;
  createdAt: string;
}

function toDto(row: ReminderRow): ReminderDto {
  return {
    id: row.id, ownerId: row.ownerId, owner: row.owner.staff?.fullName ?? row.owner.loginId,
    title: row.title, kind: row.kind,
    remindAt: row.remindAt?.toISOString() ?? null, remindAtIst: row.remindAt ? toIstLocal(row.remindAt) : null,
    taskId: row.taskId, task: row.task, clientId: row.clientId, client: row.client,
    status: row.status, outcomeNote: row.outcomeNote, needsScheduling: row.needsScheduling,
    notified: row.notifiedAt !== null, createdAt: row.createdAt.toISOString(),
  };
}

// --- Create and change -----------------------------------------------------------------------------

export async function createReminder(input: CreateReminderInput, actor: Actor): Promise<ReminderDto> {
  const owner = await requireOwner(input.ownerId, actor);
  await requireLinks(input, actor);
  const row = await prisma.$transaction(async (tx) => {
    const reminder = await tx.reminder.create({
      data: {
        ownerId: owner.id, title: input.title, kind: input.kind,
        remindAt: input.remindAt ? parseIstLocal(input.remindAt) : null,
        taskId: input.taskId ?? null, clientId: input.clientId ?? null,
        needsScheduling: input.needsScheduling ?? false, createdBy: actor.id,
      },
      include: reminderInclude,
    });
    await writeAudit(tx, audit(actor, "reminder.create", reminder.id, undefined, { title: input.title, kind: input.kind, remindAtIst: toDto(reminder).remindAtIst, taskId: input.taskId ?? null }));
    return reminder;
  });
  return toDto(row);
}

/** Date, title, kind and links. Closing a reminder goes through acknowledge, complete or decline. */
export async function updateReminder(id: string, input: UpdateReminderInput, actor: Actor): Promise<ReminderDto> {
  await requireLinks({ kind: input.kind ?? "DIARY", taskId: input.taskId, clientId: input.clientId }, actor);
  return toDto(await prisma.$transaction(async (tx) => {
    const old = await requireOwn(tx, id, actor, true);
    const nextKind = input.kind ?? old.kind;
    if (TASK_KINDS.includes(nextKind) && !(input.taskId === undefined ? old.taskId : input.taskId)) {
      throw badRequest("A call, e-mail, meeting or follow-up reminder must be linked to a task");
    }
    const needsScheduling = input.needsScheduling ?? old.needsScheduling;
    const remindAt = input.remindAt === undefined ? old.remindAt : input.remindAt ? parseIstLocal(input.remindAt) : null;
    if (needsScheduling && remindAt) throw badRequest("A reminder in the to-schedule queue has no date yet");
    if (!needsScheduling && !remindAt) throw badRequest("Give a date and time, or mark it to schedule");

    const reminder = await tx.reminder.update({
      where: { id },
      data: {
        title: input.title ?? old.title, kind: nextKind, remindAt,
        taskId: input.taskId === undefined ? old.taskId : input.taskId,
        clientId: input.clientId === undefined ? old.clientId : input.clientId,
        needsScheduling,
      },
      include: reminderInclude,
    });
    await writeAudit(tx, audit(actor, "reminder.update", id, { title: old.title, kind: old.kind, remindAtIst: old.remindAt ? toIstLocal(old.remindAt) : null }, { title: reminder.title, kind: reminder.kind, remindAtIst: reminder.remindAt ? toIstLocal(reminder.remindAt) : null }));
    return reminder;
  }));
}

export async function deleteReminder(id: string, actor: Actor): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const old = await requireOwn(tx, id, actor);
    await tx.reminder.delete({ where: { id } });
    await writeAudit(tx, audit(actor, "reminder.delete", id, { title: old.title, kind: old.kind }));
  });
}

export async function acknowledgeReminder(id: string, actor: Actor): Promise<ReminderDto> {
  return toDto(await prisma.$transaction(async (tx) => {
    const old = await requireOwn(tx, id, actor, true);
    if (old.status !== "PENDING") throw conflict("Only a pending reminder can be acknowledged");
    const reminder = await tx.reminder.update({ where: { id }, data: { status: "ACKNOWLEDGED" }, include: reminderInclude });
    await writeAudit(tx, audit(actor, "reminder.acknowledge", id, { status: "PENDING" }, { status: "ACKNOWLEDGED" }));
    return reminder;
  }));
}

export async function declineReminder(id: string, note: string | undefined, actor: Actor): Promise<ReminderDto> {
  return toDto(await prisma.$transaction(async (tx) => {
    const old = await requireOwn(tx, id, actor, true);
    if (!OPEN.includes(old.status)) throw conflict("This reminder is closed");
    const reminder = await tx.reminder.update({ where: { id }, data: { status: "DECLINED", outcomeNote: note?.trim() || null }, include: reminderInclude });
    await writeAudit(tx, audit(actor, "reminder.decline", id, { status: old.status }, { status: "DECLINED", outcomeNote: reminder.outcomeNote }));
    return reminder;
  }));
}

/**
 * Completes the reminder. The outcome of a call is written to the linked task as a comment and the
 * task's assignee and reviewer are told; the task's stage is never changed by this.
 */
export async function completeReminder(id: string, outcomeNote: string | undefined, actor: Actor): Promise<ReminderDto> {
  const emails: string[] = [];
  const row = await prisma.$transaction(async (tx) => {
    const old = await requireOwn(tx, id, actor, true);
    if (!OPEN.includes(old.status)) throw conflict("This reminder is closed");
    const note = outcomeNote?.trim() || null;

    let taskAfter: unknown = undefined;
    if (old.kind === "CALL" && old.taskId) {
      const task = await tx.task.findUnique({
        where: { id: old.taskId },
        select: { id: true, taskNo: true, title: true, stage: true, assignee: { select: { userId: true } }, reviewer: { select: { userId: true } }, client: { select: { legalName: true } } },
      });
      if (task) {
        const outcome = `Call outcome (${formatIst(new Date()).slice(0, 16)} IST): ${note ?? "call completed, no note"}`;
        await tx.taskComment.create({ data: { taskId: task.id, authorId: actor.id, body: outcome } });
        const name = `${task.taskNo} ${task.title}`;
        const notice: Pick<NotifyInput, "type" | "title" | "body"> = { type: "REMINDER", title: `Call outcome: ${name}`, body: outcome };
        for (const staff of [task.assignee, task.reviewer]) {
          if (staff?.userId) await notify(tx, { ...notice, userId: staff.userId, entityType: "task", entityId: task.id, linkUrl: `/tasks/${task.id}`, actorUserId: actor.id }, emails);
        }
        taskAfter = { commentAdded: true, stageUnchanged: task.stage };
      }
    }

    const reminder = await tx.reminder.update({ where: { id }, data: { status: "DONE", outcomeNote: note }, include: reminderInclude });
    await writeAudit(tx, audit(actor, "reminder.complete", id, { status: old.status }, { status: "DONE", outcomeNote: note, task: taskAfter }));
    return reminder;
  });
  await enqueueEmails(emails);
  return toDto(row);
}

// --- Lists -----------------------------------------------------------------------------------------

export async function listReminders(query: ReminderListQuery, actor: Actor) {
  const where: Prisma.ReminderWhereInput = {
    ownerId: actor.id,
    ...(query.open ? { status: { in: OPEN } } : query.status ? { status: query.status } : {}),
    ...(query.kind ? { kind: query.kind } : {}),
    ...(query.taskId ? { taskId: query.taskId } : {}),
    ...(query.clientId ? { clientId: query.clientId } : {}),
    ...(query.from || query.to
      ? {
          remindAt: {
            gte: query.from ? istDayStartUtc(query.from) : undefined,
            lt: query.to ? new Date(istDayStartUtc(query.to).getTime() + DAY) : undefined,
          },
        }
      : {}),
  };
  const [total, rows] = await prisma.$transaction([
    prisma.reminder.count({ where }),
    prisma.reminder.findMany({ where, ...pageArgs(query), include: reminderInclude, orderBy: [{ remindAt: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }] }),
  ]);
  return { items: rows.map(toDto), meta: pageMeta(total, query) };
}

/** Follow-ups that still need a date. */
export async function listToSchedule(actor: Actor): Promise<ReminderDto[]> {
  const rows = await prisma.reminder.findMany({
    where: { ownerId: actor.id, needsScheduling: true, status: "PENDING" },
    include: reminderInclude,
    orderBy: { createdAt: "asc" },
  });
  return rows.map(toDto);
}

// --- The job ----------------------------------------------------------------------------------------

/**
 * Notifies reminders whose time has come — once each. The row is claimed inside the same
 * transaction as the notification (and the notification carries a unique key), so a second run
 * or two workers together still produce a single notification.
 */
export async function fireDueReminders(): Promise<{ notified: number }> {
  const due = await prisma.reminder.findMany({
    where: { status: "PENDING", notifiedAt: null, remindAt: { lte: new Date() } },
    take: 100,
    include: { task: { select: { taskNo: true, title: true } } },
  });
  let notified = 0;
  for (const reminder of due) {
    const emails: string[] = [];
    try {
      await prisma.$transaction(async (tx) => {
        const claimed = await tx.reminder.updateMany({ where: { id: reminder.id, notifiedAt: null }, data: { notifiedAt: new Date() } });
        if (claimed.count === 0) return;
        const what = reminder.task ? `${reminder.task.taskNo} ${reminder.task.title}` : reminder.title;
        await notify(tx, {
          userId: reminder.ownerId, type: "REMINDER",
          title: reminder.task ? `Reminder: ${reminder.title} — ${what}` : `Reminder: ${reminder.title}`,
          body: `${reminder.kind.toLowerCase()} due at ${toIstLocal(reminder.remindAt as Date)}.`,
          linkUrl: reminder.taskId ? `/tasks/${reminder.taskId}` : "/reminders",
          entityType: "reminder", entityId: reminder.id, dedupeKey: `REMINDER:${reminder.id}`,
        }, emails);
        notified += 1;
      });
      await enqueueEmails(emails);
    } catch (error) {
      logger.warn({ err: error, reminderId: reminder.id }, "Could not fire a reminder");
    }
  }
  if (notified > 0) logger.info({ notified }, "Reminders fired");
  return { notified };
}
