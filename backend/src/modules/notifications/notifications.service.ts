import { Prisma } from "../../generated/prisma/client.js";
import type { NotificationChannel, NotificationType, Role } from "../../generated/prisma/enums.js";
import { env } from "../../config/env.js";
import { writeAudit } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import { enqueueEmails } from "../../lib/jobs.js";
import { logger } from "../../lib/logger.js";
import { isMailConfigured, sendMail } from "../../lib/mailer.js";
import { pageArgs, pageMeta } from "../../lib/pagination.js";
import { dateKey, istDateKey, parseDateKey } from "../../lib/time.js";
import { notFound } from "../../middleware/error.js";
import {
  notificationChannels,
  notificationTypes,
  type NotificationListQuery,
  type PrefInput,
} from "./notifications.schemas.js";

export type Actor = { id: string; role: Role; ip?: string | null };

export interface NotifyInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  /** Path inside the web app, e.g. "/tasks/<id>". */
  linkUrl?: string;
  entityType?: string;
  entityId?: string;
  /** When a notification with this key already exists, nothing is created. */
  dedupeKey?: string;
  /** The user who triggered the event. They are never notified about their own action. */
  actorUserId?: string;
  createdBy?: string | null;
}

/**
 * Creates one notification inside the caller's transaction. An email delivery is only created when
 * SMTP is configured and the recipient switched email on for this type; its id is pushed to
 * `emailOutbox` so the caller can queue it after the transaction commits.
 * Returns the notification id, or null when nothing was created (own action or duplicate key).
 */
export async function notify(
  tx: Prisma.TransactionClient,
  input: NotifyInput,
  emailOutbox?: string[],
): Promise<string | null> {
  if (input.actorUserId && input.actorUserId === input.userId) return null;

  // Checked first rather than caught: a unique violation would abort the caller's transaction.
  if (input.dedupeKey) {
    const seen = await tx.notification.findUnique({ where: { dedupeKey: input.dedupeKey }, select: { id: true } });
    if (seen) return null;
  }

  const row = await tx.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      linkUrl: input.linkUrl ?? null,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      dedupeKey: input.dedupeKey ?? null,
      createdBy: input.createdBy ?? null,
    },
    select: { id: true },
  });

  if (isMailConfigured) {
    const pref = await tx.notificationPref.findUnique({
      where: { userId_type_channel: { userId: input.userId, type: input.type, channel: "EMAIL" } },
      select: { enabled: true },
    });
    if (pref?.enabled) {
      const delivery = await tx.notificationDelivery.create({
        data: { notificationId: row.id, channel: "EMAIL" },
        select: { id: true },
      });
      emailOutbox?.push(delivery.id);
    }
  }

  return row.id;
}

/** notify() in its own transaction, for callers that have no transaction (the scan). */
async function notifyNow(input: NotifyInput): Promise<string | null> {
  const outbox: string[] = [];
  const id = await prisma.$transaction((tx) => notify(tx, input, outbox));
  await enqueueEmails(outbox);
  return id;
}

// --- Reading and preferences ---------------------------------------------------------------

const notificationSelect = {
  id: true,
  type: true,
  title: true,
  body: true,
  linkUrl: true,
  entityType: true,
  entityId: true,
  readAt: true,
  createdAt: true,
} satisfies Prisma.NotificationSelect;

type NotificationRow = Prisma.NotificationGetPayload<{ select: typeof notificationSelect }>;

export interface NotificationDto {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  linkUrl: string | null;
  entityType: string | null;
  entityId: string | null;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

function toDto(row: NotificationRow): NotificationDto {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    linkUrl: row.linkUrl,
    entityType: row.entityType,
    entityId: row.entityId,
    read: row.readAt !== null,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** The signed-in user's own notifications, newest first, with the unread total across all pages. */
export async function listNotifications(query: NotificationListQuery, actor: Actor) {
  const where: Prisma.NotificationWhereInput = { userId: actor.id };
  if (query.filter === "unread") where.readAt = null;
  if (query.type) where.type = query.type;

  const [total, unread, rows] = await prisma.$transaction([
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId: actor.id, readAt: null } }),
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: notificationSelect,
      ...pageArgs(query),
    }),
  ]);

  return { items: rows.map(toDto), meta: { ...pageMeta(total, query), unread } };
}

export async function unreadCount(actor: Actor): Promise<number> {
  return prisma.notification.count({ where: { userId: actor.id, readAt: null } });
}

/** Only the recipient can mark a notification; anyone else gets the same 404 as an unknown id. */
export async function markRead(id: string, actor: Actor): Promise<void> {
  const row = await prisma.notification.findFirst({ where: { id, userId: actor.id }, select: { readAt: true } });
  if (!row) throw notFound("Notification not found");
  if (!row.readAt) await prisma.notification.update({ where: { id }, data: { readAt: new Date() } });
}

export async function markAllRead(actor: Actor): Promise<number> {
  const result = await prisma.notification.updateMany({
    where: { userId: actor.id, readAt: null },
    data: { readAt: new Date() },
  });
  return result.count;
}

export interface PrefDto {
  type: NotificationType;
  channel: NotificationChannel;
  enabled: boolean;
}

const prefKey = (userId: string, type: NotificationType, channel: NotificationChannel) => ({
  userId_type_channel: { userId, type, channel },
});

/** Every type for in-app and email. A missing row means the default: in-app on, email off. */
export async function getPrefs(actor: Actor): Promise<PrefDto[]> {
  const rows = await prisma.notificationPref.findMany({ where: { userId: actor.id } });
  const saved = new Map(rows.map((row) => [`${row.type}:${row.channel}`, row.enabled]));
  return notificationTypes.flatMap((type) =>
    notificationChannels.map((channel) => ({
      type,
      channel,
      enabled: saved.get(`${type}:${channel}`) ?? channel === "IN_APP",
    })),
  );
}

export async function setPref(input: PrefInput, actor: Actor): Promise<PrefDto> {
  return prisma.$transaction(async (tx) => {
    const before = await tx.notificationPref.findUnique({
      where: prefKey(actor.id, input.type, input.channel),
      select: { enabled: true },
    });
    const row = await tx.notificationPref.upsert({
      where: prefKey(actor.id, input.type, input.channel),
      create: { userId: actor.id, type: input.type, channel: input.channel, enabled: input.enabled, createdBy: actor.id },
      update: { enabled: input.enabled },
      select: { id: true, enabled: true },
    });
    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "notification_pref.updated",
      entityType: "notification_pref",
      entityId: row.id,
      before: { type: input.type, channel: input.channel, enabled: before?.enabled ?? input.channel === "IN_APP" },
      after: { type: input.type, channel: input.channel, enabled: row.enabled },
      ip: actor.ip ?? null,
    });
    return { type: input.type, channel: input.channel, enabled: row.enabled };
  });
}

// --- Background work ----------------------------------------------------------------------

/**
 * Due-soon and overdue notifications for every open task with a target date. Idempotent: each
 * notification carries "<TYPE>:<task id>:<IST date>", so a task is notified once per type and day.
 */
export async function runDueDateScan(): Promise<{ dueSoon: number; overdue: number; escalations: number }> {
  const { dueSoonDays, overdueEscalateDays } = await readThresholds();
  const today = istDateKey();
  const escalateFrom = addDays(today, -overdueEscalateDays);

  const tasks = await prisma.task.findMany({
    where: {
      deletedAt: null,
      stage: { not: "CLOSED" },
      targetDate: { not: null, lte: parseDateKey(addDays(today, dueSoonDays)) },
      assignee: { status: "ACTIVE", user: { isActive: true } },
    },
    select: {
      id: true,
      taskNo: true,
      title: true,
      targetDate: true,
      assignee: { select: { fullName: true, userId: true, tl: { select: { userId: true } } } },
    },
    orderBy: { targetDate: "asc" },
  });

  const counts = { dueSoon: 0, overdue: 0, escalations: 0 };

  for (const task of tasks) {
    const target = task.targetDate ? dateKey(task.targetDate) : null;
    if (!target || !task.assignee.userId) continue;
    const label = `${task.taskNo} ${task.title}`;
    const base = { linkUrl: `/tasks/${task.id}`, entityType: "task", entityId: task.id };

    if (target < today) {
      const overdue = await notifyNow({
        ...base,
        userId: task.assignee.userId,
        type: "OVERDUE",
        title: `Overdue: ${label}`,
        body: `This task was due on ${target} and is still open.`,
        dedupeKey: `OVERDUE:${task.id}:${today}`,
      });
      if (overdue) counts.overdue++;

      if (target <= escalateFrom && task.assignee.tl?.userId) {
        const escalation = await notifyNow({
          ...base,
          userId: task.assignee.tl.userId,
          type: "ESCALATION",
          title: `Escalation: ${label}`,
          body: `${task.assignee.fullName}'s task was due on ${target}, more than ${overdueEscalateDays} days ago, and is still open.`,
          dedupeKey: `ESCALATION:${task.id}:${today}`,
        });
        if (escalation) counts.escalations++;
      }
    } else {
      const dueSoon = await notifyNow({
        ...base,
        userId: task.assignee.userId,
        type: "DUE_SOON",
        title: `Due soon: ${label}`,
        body: target === today ? "This task is due today." : `This task is due on ${target}.`,
        dedupeKey: `DUE_SOON:${task.id}:${target}`,
      });
      if (dueSoon) counts.dueSoon++;
    }
  }

  logger.info({ ...counts, scanned: tasks.length }, "Due-date scan finished");
  return counts;
}

/** Thresholds come from Office Settings (Module 1.2), never from code. */
async function readThresholds(): Promise<{ dueSoonDays: number; overdueEscalateDays: number }> {
  const row = await prisma.appSetting.findUnique({ where: { key: "reminders.thresholds" }, select: { value: true } });
  const value = (row?.value ?? {}) as { dueSoonDays?: unknown; overdueEscalateDays?: unknown };
  const number = (input: unknown, fallback: number) => (typeof input === "number" && Number.isFinite(input) ? input : fallback);
  return { dueSoonDays: number(value.dueSoonDays, 2), overdueEscalateDays: number(value.overdueEscalateDays, 3) };
}

/** Adds whole days to a "YYYY-MM-DD" key (dates are stored as UTC midnight, so UTC arithmetic is safe). */
function addDays(key: string, days: number): string {
  const date = parseDateKey(key);
  date.setUTCDate(date.getUTCDate() + days);
  return dateKey(date);
}

/** A send that fails stays PENDING for the next sweep; after this many attempts it is FAILED for good. */
const MAX_EMAIL_ATTEMPTS = 3;
/** After this many failures in a row the mail server is probably down: stop and leave the rest for the sweep. */
const MAX_FAILURES_IN_A_ROW = 3;

/**
 * Sends pending notification emails. With ids, just those; without, everything pending for at least
 * a minute (the sweep that catches deliveries whose queue job was lost while jobs were off).
 */
export async function deliverPendingEmails(deliveryIds: string[]): Promise<{ sent: number; failed: number }> {
  const where: Prisma.NotificationDeliveryWhereInput = { channel: "EMAIL", state: "PENDING" };
  if (deliveryIds.length > 0) where.id = { in: deliveryIds };
  else where.createdAt = { lt: new Date(Date.now() - 60_000) };

  const rows = await prisma.notificationDelivery.findMany({
    where,
    take: 50,
    orderBy: { createdAt: "asc" },
    include: {
      notification: { select: { title: true, body: true, linkUrl: true, user: { select: { email: true } } } },
    },
  });

  let sent = 0;
  let failed = 0;
  let retrying = 0;
  let failuresInARow = 0;
  for (const row of rows) {
    if (failuresInARow >= MAX_FAILURES_IN_A_ROW) break;
    const { notification } = row;
    const link = notification.linkUrl ? `${env.WEB_ORIGIN}${notification.linkUrl}` : "";
    const result = await sendMail({
      to: notification.user.email,
      subject: notification.title,
      text: `${notification.body}${link ? `\n\nOpen: ${link}` : ""}`,
    });
    failuresInARow = result.queued ? 0 : failuresInARow + 1;

    const state = result.queued ? "SENT" : row.attempts + 1 >= MAX_EMAIL_ATTEMPTS ? "FAILED" : "PENDING";
    if (state === "SENT") sent++;
    else if (state === "FAILED") failed++;
    else retrying++;
    await prisma.notificationDelivery.update({
      where: { id: row.id },
      data: {
        attempts: { increment: 1 },
        state,
        error: result.error ?? null,
        ...(result.queued ? { sentAt: new Date() } : {}),
      },
    });
  }

  if (rows.length > 0) logger.info({ sent, failed, retrying }, "Notification emails processed");
  return { sent, failed };
}
