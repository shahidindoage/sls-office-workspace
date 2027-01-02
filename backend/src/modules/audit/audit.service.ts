import { Prisma } from "../../generated/prisma/client.js";
import type { Role } from "../../generated/prisma/enums.js";
import { prisma } from "../../lib/db.js";
import { pageArgs, pageMeta } from "../../lib/pagination.js";
import { formatIst, istDayStartUtc } from "../../lib/time.js";
import { forbidden } from "../../middleware/error.js";
import type { AuditExportQuery, AuditListQuery } from "./audit.schemas.js";

type Actor = { id: string; role: Role };
type Filter = AuditExportQuery & { page?: number; pageSize?: number };

const DAY = 86_400_000;
/** Enough for a month of busy use; the viewer stays paged. */
const EXPORT_LIMIT = 20_000;
const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export interface AuditChange {
  field: string;
  before: string;
  after: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  /** "yyyy-mm-dd hh:mm:ss" in IST. */
  atIst: string;
  actor: { id: string; loginId: string; name: string } | null;
  actorRole: Role | null;
  action: string;
  entityType: string;
  entityId: string;
  /** The record's name when it still exists, e.g. "TSK-2027-0001 April GST". */
  entityLabel: string | null;
  scope: "OPERATIONAL" | "FINANCE";
  ip: string | null;
  before: unknown;
  after: unknown;
  /** Top-level keys whose value differs between before and after. */
  changes: AuditChange[];
}

/** Partner and HR & Admin read the log; finance-scope entries are for Partners only. */
async function auditWhere(query: Filter, actor: Actor): Promise<Prisma.AuditLogWhereInput> {
  if (query.scope === "FINANCE" && actor.role !== "PARTNER") throw forbidden("Finance-scope audit entries are visible to Partners only");
  const visible: Prisma.AuditLogWhereInput = actor.role === "PARTNER" ? {} : { scope: "OPERATIONAL" };
  return {
    ...visible,
    ...(query.entityType ? { entityType: query.entityType } : {}),
    ...(query.action ? { action: query.action } : {}),
    ...(query.actorUserId ? { actorUserId: query.actorUserId } : {}),
    ...(query.scope ? { scope: query.scope } : {}),
    ...(query.from || query.to
      ? {
          at: {
            ...(query.from ? { gte: istDayStartUtc(query.from) } : {}),
            ...(query.to ? { lt: new Date(istDayStartUtc(query.to).getTime() + DAY) } : {}),
          },
        }
      : {}),
    ...(query.q ? { OR: [{ entityId: { contains: query.q } }, { action: { contains: query.q, mode: "insensitive" as const } }] } : {}),
  };
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const textOf = (value: unknown) => (value === undefined ? "—" : value === null ? "(none)" : typeof value === "object" ? JSON.stringify(value) : String(value));

function changesOf(before: unknown, after: unknown): AuditChange[] {
  const old = asRecord(before);
  const next = asRecord(after);
  return [...new Set([...Object.keys(old), ...Object.keys(next)])]
    .filter((key) => JSON.stringify(old[key]) !== JSON.stringify(next[key]))
    .map((key) => ({ field: key, before: textOf(old[key]), after: textOf(next[key]) }));
}

/** How to name each entity type for the viewer and the export. Types not listed show their id. */
const LABELLERS: Record<string, (ids: string[]) => Promise<{ id: string; label: string }[]>> = {
  task: async (ids) => (await prisma.task.findMany({ where: { id: { in: ids } }, select: { id: true, taskNo: true, title: true } })).map((row) => ({ id: row.id, label: `${row.taskNo} ${row.title}` })),
  client: async (ids) => (await prisma.client.findMany({ where: { id: { in: ids } }, select: { id: true, clientCode: true, legalName: true } })).map((row) => ({ id: row.id, label: `${row.clientCode} ${row.legalName}` })),
  user: async (ids) => (await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, loginId: true } })).map((row) => ({ id: row.id, label: row.loginId })),
  staff: async (ids) => (await prisma.staff.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true, employeeCode: true } })).map((row) => ({ id: row.id, label: `${row.employeeCode ?? ""} ${row.fullName}`.trim() })),
  team: async (ids) => (await prisma.team.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((row) => ({ id: row.id, label: row.name })),
  service: async (ids) => (await prisma.service.findMany({ where: { id: { in: ids } }, select: { id: true, code: true, name: true } })).map((row) => ({ id: row.id, label: `${row.code} ${row.name}` })),
  holiday: async (ids) => (await prisma.holiday.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, date: true } })).map((row) => ({ id: row.id, label: `${row.name} (${row.date.toISOString().slice(0, 10)})` })),
  file: async (ids) => (await prisma.file.findMany({ where: { id: { in: ids } }, select: { id: true, title: true } })).map((row) => ({ id: row.id, label: row.title })),
  recurring_record: async (ids) => (await prisma.recurringRecord.findMany({ where: { id: { in: ids } }, select: { id: true, serviceCode: true, periodKey: true, client: { select: { legalName: true } } } })).map((row) => ({ id: row.id, label: `${row.serviceCode} ${row.periodKey} · ${row.client.legalName}` })),
  recurring_query: async (ids) => (await prisma.recurringQuery.findMany({ where: { id: { in: ids } }, select: { id: true, description: true } })).map((row) => ({ id: row.id, label: row.description.slice(0, 80) })),
  service_template: async (ids) => (await prisma.serviceTemplate.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, version: true } })).map((row) => ({ id: row.id, label: `${row.name} (v${row.version})` })),
  plan_block: async (ids) => (await prisma.planBlock.findMany({ where: { id: { in: ids } }, select: { id: true, planDate: true, startTime: true, endTime: true } })).map((row) => ({ id: row.id, label: `Plan block ${row.planDate.toISOString().slice(0, 10)}${row.startTime ? ` ${row.startTime}–${row.endTime}` : ""}` })),
  plan_proposal: async (ids) => (await prisma.planProposal.findMany({ where: { id: { in: ids } }, select: { id: true, type: true } })).map((row) => ({ id: row.id, label: `Plan proposal (${row.type === "NEW" ? "new block" : "time change"})` })),
  time_session: async (ids) => (await prisma.timeSession.findMany({ where: { id: { in: ids } }, select: { id: true, startedAt: true, kind: true } })).map((row) => ({ id: row.id, label: `${row.kind === "TIMER" ? "Timer" : "Manual time"} from ${formatIst(row.startedAt)} IST` })),
};

type AuditRow = Awaited<ReturnType<typeof prisma.auditLog.findMany>>[number];

async function toEntries(rows: AuditRow[]): Promise<AuditEntry[]> {
  const actorIds = [...new Set(rows.map((row) => row.actorUserId).filter((id): id is string => id !== null))];
  const users = actorIds.length > 0
    ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, loginId: true, staff: { select: { fullName: true } } } })
    : [];
  const actorOf = new Map(users.map((user) => [user.id, { id: user.id, loginId: user.loginId, name: user.staff?.fullName ?? user.loginId }]));

  const labels = new Map<string, string>();
  for (const [type, label] of Object.entries(LABELLERS)) {
    const ids = [...new Set(rows.filter((row) => row.entityType === type && isUuid(row.entityId)).map((row) => row.entityId))];
    if (ids.length === 0) continue;
    for (const item of await label(ids)) labels.set(`${type}:${item.id}`, item.label);
  }

  return rows.map((row) => ({
    id: row.id,
    at: row.at.toISOString(),
    atIst: formatIst(row.at),
    actor: row.actorUserId ? (actorOf.get(row.actorUserId) ?? null) : null,
    actorRole: row.actorRole,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    entityLabel: labels.get(`${row.entityType}:${row.entityId}`) ?? null,
    scope: row.scope,
    ip: row.ip,
    before: row.before,
    after: row.after,
    changes: changesOf(row.before, row.after),
  }));
}

export async function listAudit(query: AuditListQuery, actor: Actor): Promise<{ items: AuditEntry[]; meta: ReturnType<typeof pageMeta> }> {
  const where = await auditWhere(query, actor);
  const [total, rows] = await prisma.$transaction([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ where, ...pageArgs(query), orderBy: { at: "desc" } }),
  ]);
  return { items: await toEntries(rows), meta: pageMeta(total, query) };
}

/** The values offered in the filters, taken from the entries this actor may see. */
export async function auditFacets(actor: Actor): Promise<{ entityTypes: string[]; actions: string[]; actors: { id: string; loginId: string; name: string }[] }> {
  const where = await auditWhere({}, actor);
  const [types, actions, actorGroups] = await Promise.all([
    prisma.auditLog.groupBy({ by: ["entityType"], where, _count: { _all: true } }),
    prisma.auditLog.groupBy({ by: ["action"], where, _count: { _all: true } }),
    prisma.auditLog.groupBy({ by: ["actorUserId"], where, _count: { _all: true } }),
  ]);
  const actorIds = actorGroups.map((group) => group.actorUserId).filter((id): id is string => id !== null);
  const users = actorIds.length > 0
    ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, loginId: true, staff: { select: { fullName: true } } }, orderBy: { loginId: "asc" } })
    : [];
  return {
    entityTypes: types.map((group) => group.entityType).sort(),
    actions: actions.map((group) => group.action).sort(),
    actors: users.map((user) => ({ id: user.id, loginId: user.loginId, name: user.staff?.fullName ?? user.loginId })),
  };
}

/** CSV with the same filters as the viewer. A cell that starts with = + - or @ is prefixed so spreadsheets do not treat it as a formula. */
export async function exportAuditCsv(query: AuditExportQuery, actor: Actor): Promise<string> {
  const where = await auditWhere(query, actor);
  const rows = await prisma.auditLog.findMany({ where, orderBy: { at: "desc" }, take: EXPORT_LIMIT });
  const entries = await toEntries(rows);
  const cell = (value: unknown) => {
    let text = value === null || value === undefined ? "" : String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const header = ["at (IST)", "actor login", "actor name", "actor role", "action", "entity type", "entity id", "entity", "scope", "ip", "before", "after"];
  return [
    header.map(cell).join(","),
    ...entries.map((entry) => [
      entry.atIst, entry.actor?.loginId ?? "", entry.actor?.name ?? "", entry.actorRole ?? "", entry.action, entry.entityType, entry.entityId,
      entry.entityLabel ?? "", entry.scope, entry.ip ?? "", JSON.stringify(entry.before ?? null), JSON.stringify(entry.after ?? null),
    ].map(cell).join(",")),
  ].join("\r\n");
}
