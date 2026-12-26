import { Prisma } from "../../generated/prisma/client.js";
import type { Role } from "../../generated/prisma/enums.js";
import { writeAudit } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import { pageArgs, pageMeta, type PageQuery } from "../../lib/pagination.js";
import { dateKey, parseDateKey } from "../../lib/time.js";
import { badRequest, conflict, notFound } from "../../middleware/error.js";

export interface HolidayListQuery extends PageQuery {
  /** "YYYY-MM-DD" — inclusive lower bound, for calendar views like My Day. */
  from?: string;
  /** "YYYY-MM-DD" — inclusive upper bound. */
  to?: string;
}

export interface HolidayInput {
  date: string;
  name: string;
}

export interface Holiday {
  id: string;
  /** "YYYY-MM-DD" */
  date: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

type Actor = { id: string; role: Role; ip?: string | null };

const holidaySelect = {
  id: true,
  date: true,
  name: true,
  createdAt: true,
  updatedAt: true,
} as const;

type HolidayRow = Prisma.HolidayGetPayload<{ select: typeof holidaySelect }>;

function toHoliday(row: HolidayRow): Holiday {
  return { ...row, date: dateKey(row.date) };
}

async function assertDateAvailable(
  tx: Prisma.TransactionClient,
  date: Date,
  excludeHolidayId?: string,
): Promise<void> {
  const taken = await tx.holiday.findFirst({
    where: { date, deletedAt: null, ...(excludeHolidayId ? { id: { not: excludeHolidayId } } : {}) },
    select: { id: true },
  });
  if (taken) throw conflict(`A holiday already exists on ${dateKey(date)}`);
}

export async function listHolidays(query: HolidayListQuery) {
  const where: Prisma.HolidayWhereInput = { deletedAt: null };
  if (query.from || query.to) {
    where.date = {
      ...(query.from ? { gte: parseDateKey(query.from) } : {}),
      ...(query.to ? { lte: parseDateKey(query.to) } : {}),
    };
  }

  const [total, rows] = await prisma.$transaction([
    prisma.holiday.count({ where }),
    prisma.holiday.findMany({
      ...pageArgs(query),
      where,
      orderBy: [{ date: "desc" }],
      select: holidaySelect,
    }),
  ]);

  return { items: rows.map(toHoliday), meta: pageMeta(total, query) };
}

export async function getHolidayById(id: string): Promise<Holiday> {
  const row = await prisma.holiday.findFirst({ where: { id, deletedAt: null }, select: holidaySelect });
  if (!row) throw notFound("Holiday not found");
  return toHoliday(row);
}

export async function createHoliday(input: HolidayInput, actor: Actor): Promise<Holiday> {
  const date = parseDateKey(input.date);

  return prisma.$transaction(async (tx) => {
    await assertDateAvailable(tx, date);

    const row = await tx.holiday.create({
      data: { date, name: input.name.trim(), createdBy: actor.id },
      select: holidaySelect,
    });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "holiday.created",
      entityType: "holiday",
      entityId: row.id,
      after: toHoliday(row),
      ip: actor.ip ?? null,
    });

    return toHoliday(row);
  });
}

export async function updateHoliday(
  id: string,
  input: Partial<HolidayInput>,
  actor: Actor,
): Promise<Holiday> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.holiday.findFirst({ where: { id, deletedAt: null }, select: holidaySelect });
    if (!existing) throw notFound("Holiday not found");

    const data: Prisma.HolidayUpdateInput = {};
    if (input.date !== undefined) {
      const date = parseDateKey(input.date);
      if (date.getTime() !== existing.date.getTime()) await assertDateAvailable(tx, date, id);
      data.date = date;
    }
    if (input.name !== undefined) data.name = input.name.trim();

    if (Object.keys(data).length === 0) throw badRequest("No changes provided");

    const updated = await tx.holiday.update({ where: { id }, data, select: holidaySelect });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "holiday.updated",
      entityType: "holiday",
      entityId: id,
      before: toHoliday(existing),
      after: toHoliday(updated),
      ip: actor.ip ?? null,
    });

    return toHoliday(updated);
  });
}

export async function deleteHoliday(id: string, actor: Actor): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.holiday.findFirst({ where: { id, deletedAt: null }, select: holidaySelect });
    if (!existing) throw notFound("Holiday not found");

    const deletedAt = new Date();
    await tx.holiday.update({ where: { id }, data: { deletedAt } });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "holiday.deleted",
      entityType: "holiday",
      entityId: id,
      before: toHoliday(existing),
      after: { deletedAt: deletedAt.toISOString() },
      ip: actor.ip ?? null,
    });
  });
}
