import { randomUUID } from "node:crypto";
import { Prisma } from "../../generated/prisma/client.js";
import {
  ClientRegistrationType,
  ClientStatus,
  type CheckpointState,
  type RecurringEvidenceType,
  type RecurringStatus,
  type Role,
} from "../../generated/prisma/enums.js";
import { writeAudit } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import { enqueueEmails } from "../../lib/jobs.js";
import { pageArgs, pageMeta } from "../../lib/pagination.js";
import { istDateKey, istDayStartUtc, parseDateKey } from "../../lib/time.js";
import { badRequest, conflict, forbidden, notFound } from "../../middleware/error.js";
import { clientScopeWhere, clientsInScope } from "../clients/clients.service.js";
import { requireFileVisible } from "../files/files.service.js";
import { notify, type NotifyInput } from "../notifications/notifications.service.js";
import type { QueryListQuery, RecurringListQuery } from "./recurring.schemas.js";

type Actor = { id: string; role: Role; staffId?: string; ip?: string | null };
type Tx = Prisma.TransactionClient;

const REVIEWER_ROLES: Role[] = ["PARTNER", "MANAGER_TL"];
// Matches no row: used when a staff-scoped actor has no staff record, so an undefined id never widens the filter.
const NO_STAFF = "00000000-0000-0000-0000-000000000000";
/** Services with one record per registration (GST per GSTIN, TDS per TAN). The others are per client. */
const REGISTRATIONS_OF: Record<string, ClientRegistrationType[]> = { GST: ["GST"], TDS: ["TAN"] };
const EDITABLE: RecurringStatus[] = ["PENDING", "IN_PROGRESS"];

const staffSelect = { id: true, fullName: true, userId: true } satisfies Prisma.StaffSelect;
const nameOf = (user: { loginId: string; staff: { fullName: string } | null } | null) =>
  user?.staff?.fullName ?? user?.loginId ?? "Someone";
const isOverdue = (row: { dueDate: Date | null; status: RecurringStatus }) =>
  row.dueDate !== null && row.status !== "COMPLETED" && row.dueDate < istDayStartUtc(istDateKey());

// --- Templates -------------------------------------------------------------------------------

const templateInclude = {
  checkpoints: { orderBy: { seq: "asc" as const } },
  _count: { select: { records: true } },
} satisfies Prisma.ServiceTemplateInclude;
type TemplateRow = Prisma.ServiceTemplateGetPayload<{ include: typeof templateInclude }>;

export interface TemplateDto {
  id: string; serviceCode: string; version: number; name: string; isActive: boolean; inUse: number;
  checkpoints: { id: string; seq: number; title: string; needsEvidence: boolean }[];
}

function toTemplate(row: TemplateRow): TemplateDto {
  return {
    id: row.id, serviceCode: row.serviceCode, version: row.version, name: row.name,
    isActive: row.isActive, inUse: row._count.records,
    checkpoints: row.checkpoints.map((item) => ({ id: item.id, seq: item.seq, title: item.title, needsEvidence: item.needsEvidence })),
  };
}

const templateAudit = (actor: Actor, action: string, id: string, before?: unknown, after?: unknown) => ({
  actorUserId: actor.id, actorRole: actor.role, action, entityType: "service_template", entityId: id, before, after, ip: actor.ip,
});

export async function listTemplates(): Promise<TemplateDto[]> {
  const rows = await prisma.serviceTemplate.findMany({
    orderBy: [{ serviceCode: "asc" }, { version: "desc" }],
    include: templateInclude,
  });
  return rows.map(toTemplate);
}

/** Always a new version: records keep the checkpoints they were generated with. */
export async function createTemplate(
  input: { serviceCode: string; name: string; checkpoints: { title: string; needsEvidence: boolean }[] },
  actor: Actor,
): Promise<TemplateDto> {
  const service = await prisma.service.findFirst({ where: { code: input.serviceCode, deletedAt: null }, select: { id: true } });
  if (!service) throw badRequest("Unknown service");

  const row = await prisma.$transaction(async (tx) => {
    const latest = await tx.serviceTemplate.aggregate({ where: { serviceCode: input.serviceCode }, _max: { version: true } });
    const version = (latest._max.version ?? 0) + 1;
    await tx.serviceTemplate.updateMany({ where: { serviceCode: input.serviceCode, isActive: true }, data: { isActive: false } });
    const template = await tx.serviceTemplate.create({
      data: {
        serviceCode: input.serviceCode, version, name: input.name, createdBy: actor.id,
        checkpoints: {
          create: input.checkpoints.map((item, index) => ({ seq: index + 1, title: item.title, needsEvidence: item.needsEvidence })),
        },
      },
      include: templateInclude,
    });
    await writeAudit(tx, templateAudit(actor, "template.create", template.id, undefined, {
      serviceCode: input.serviceCode, version, name: input.name, checkpoints: input.checkpoints,
    }));
    return template;
  });
  return toTemplate(row);
}

export async function activateTemplate(id: string, actor: Actor): Promise<TemplateDto> {
  const row = await prisma.$transaction(async (tx) => {
    const template = await tx.serviceTemplate.findUnique({ where: { id }, include: templateInclude });
    if (!template) throw notFound("Template not found");
    await tx.serviceTemplate.updateMany({
      where: { serviceCode: template.serviceCode, isActive: true, id: { not: id } },
      data: { isActive: false },
    });
    const updated = await tx.serviceTemplate.update({ where: { id }, data: { isActive: true }, include: templateInclude });
    await writeAudit(tx, templateAudit(actor, "template.activate", id, { isActive: template.isActive }, { isActive: true }));
    return updated;
  });
  return toTemplate(row);
}

export async function deleteTemplate(id: string, actor: Actor): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const template = await tx.serviceTemplate.findUnique({ where: { id }, include: { _count: { select: { records: true } } } });
    if (!template) throw notFound("Template not found");
    if (template._count.records > 0) {
      throw conflict("This template was used to generate records and cannot be deleted; deactivate it instead");
    }
    await tx.serviceTemplate.delete({ where: { id } });
    await writeAudit(tx, templateAudit(actor, "template.delete", id, {
      serviceCode: template.serviceCode, version: template.version, name: template.name,
    }));
  });
}

// --- Records: scope and shapes ----------------------------------------------------------------

/**
 * Partner and HR & Admin see everything, a Team Member only records assigned to them, a Team Lead
 * the records they review and the records of their own team's clients. Unknown and out-of-scope ids both give 404.
 */
async function recordScope(actor: Actor): Promise<Prisma.RecurringRecordWhereInput> {
  if (actor.role === "PARTNER" || actor.role === "HR_ADMIN") return {};
  if (actor.role === "TEAM_MEMBER") return { assigneeId: actor.staffId ?? NO_STAFF };
  return { OR: [{ reviewerId: actor.staffId ?? NO_STAFF }, { client: await clientScopeWhere(actor) }] };
}

const listInclude = {
  client: { select: { id: true, clientCode: true, legalName: true, status: true } },
  registration: { select: { type: true, number: true } },
  assignee: { select: staffSelect },
  reviewer: { select: staffSelect },
  template: { select: { version: true, name: true } },
  checkpoints: {
    orderBy: { seq: "asc" as const },
    select: { id: true, seq: true, title: true, state: true, naReason: true, isCustom: true, needsEvidence: true },
  },
  _count: { select: { evidence: true } },
} satisfies Prisma.RecurringRecordInclude;
type RecordRow = Prisma.RecurringRecordGetPayload<{ include: typeof listInclude }>;

const detailInclude = {
  ...listInclude,
  checkpoints: {
    orderBy: { seq: "asc" as const },
    include: { doneBy: { select: { loginId: true, staff: { select: { fullName: true } } } } },
  },
  evidence: {
    orderBy: { createdAt: "desc" as const },
    include: { file: { select: { id: true, title: true } }, addedBy: { select: { loginId: true, staff: { select: { fullName: true } } } } },
  },
  queries: { where: { status: "OPEN" as const }, orderBy: { createdAt: "desc" as const } },
} satisfies Prisma.RecurringRecordInclude;
type DetailRow = Prisma.RecurringRecordGetPayload<{ include: typeof detailInclude }>;

export interface RecurringListItem {
  id: string; serviceCode: string; periodKey: string; status: RecurringStatus;
  client: { id: string; clientCode: string; legalName: string; status: ClientStatus };
  registration: { type: string; number: string } | null;
  assignee: { id: string; fullName: string } | null; reviewer: { id: string; fullName: string } | null;
  template: { version: number; name: string };
  dueDate: string | null; overdue: boolean;
  progress: { done: number; total: number };
  checkpoints: { id: string; seq: number; title: string; state: CheckpointState; needsEvidence: boolean; isCustom: boolean }[];
  evidenceCount: number;
}

export type RecurringCheckpointDto = RecurringListItem["checkpoints"][number] & {
  naReason: string | null; doneBy: string | null; doneAt: string | null;
};

export interface RecurringDetail extends Omit<RecurringListItem, "checkpoints"> {
  createdAt: string; completedAt: string | null;
  checkpoints: RecurringCheckpointDto[];
  evidence: { id: string; type: RecurringEvidenceType; referenceNo: string; file: { id: string; title: string } | null; addedBy: string; createdAt: string }[];
  queries: { id: string; description: string; raisedPeriod: string; createdAt: string }[];
  /** What the signed-in user may do next. The service checks again on every call. */
  permissions: { edit: boolean; prepare: boolean; judge: boolean };
}

const staffOf = (staff: { id: string; fullName: string } | null) => (staff ? { id: staff.id, fullName: staff.fullName } : null);

function toListItem(row: RecordRow): RecurringListItem {
  const done = row.checkpoints.filter((item) => item.state === "DONE" || item.state === "NA").length;
  return {
    id: row.id, serviceCode: row.serviceCode, periodKey: row.periodKey, status: row.status,
    client: row.client,
    registration: row.registration,
    assignee: staffOf(row.assignee), reviewer: staffOf(row.reviewer),
    template: row.template,
    dueDate: row.dueDate ? istDateKey(row.dueDate) : null,
    overdue: isOverdue(row),
    progress: { done, total: row.checkpoints.length },
    checkpoints: row.checkpoints.map((item) => ({
      id: item.id, seq: item.seq, title: item.title, state: item.state, needsEvidence: item.needsEvidence, isCustom: item.isCustom,
    })),
    evidenceCount: row._count.evidence,
  };
}

function toDetail(row: DetailRow): Omit<RecurringDetail, "permissions"> {
  return {
    ...toListItem(row),
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
    checkpoints: row.checkpoints.map((item) => ({
      id: item.id, seq: item.seq, title: item.title, state: item.state, naReason: item.naReason,
      needsEvidence: item.needsEvidence, isCustom: item.isCustom,
      doneBy: nameOf(item.doneBy), doneAt: item.doneAt?.toISOString() ?? null,
    })),
    evidence: row.evidence.map((item) => ({
      id: item.id, type: item.type, referenceNo: item.referenceNo, file: item.file,
      addedBy: nameOf(item.addedBy), createdAt: item.createdAt.toISOString(),
    })),
    queries: row.queries.map((item) => ({ id: item.id, description: item.description, raisedPeriod: item.raisedPeriod, createdAt: item.createdAt.toISOString() })),
  };
}

async function requireRecord(tx: Tx | typeof prisma, id: string, actor: Actor, forWrite = false): Promise<DetailRow> {
  const row = await tx.recurringRecord.findFirst({ where: { id, ...await recordScope(actor) }, include: detailInclude });
  if (!row) throw notFound("Recurring record not found");
  if (forWrite) {
    // HR & Admin has visibility only; the recurring:update permission already excludes the role.
    if (actor.role === "HR_ADMIN") throw forbidden("HR & Admin has view-only access to recurring work");
    if (row.client.status === ClientStatus.ARCHIVED) throw conflict("This client is archived; its recurring work is read-only");
    if (row.status === "COMPLETED") throw conflict("This record is completed and cannot be changed");
  }
  return row;
}

/** The record plus what the signed-in user may do with it: change it, prepare checkpoints, or review. */
async function detailFor(tx: Tx | typeof prisma, id: string, actor: Actor): Promise<RecurringDetail> {
  const row = await requireRecord(tx, id, actor);
  const edit = actor.role !== "HR_ADMIN" && row.status !== "COMPLETED";
  const judge = edit && REVIEWER_ROLES.includes(actor.role);
  return {
    ...toDetail(row),
    permissions: {
      edit,
      prepare: edit && EDITABLE.includes(row.status) && (judge || row.assigneeId === actor.staffId),
      judge,
    },
  };
}

const audit = (actor: Actor, action: string, id: string, before?: unknown, after?: unknown, entityType = "recurring_record") => ({
  actorUserId: actor.id, actorRole: actor.role, action, entityType, entityId: id, before, after, ip: actor.ip,
});

// --- Notifications ----------------------------------------------------------------------------

async function notifyStaff(
  tx: Tx,
  staff: { userId: string | null } | null,
  recordId: string,
  notice: Pick<NotifyInput, "type" | "title" | "body">,
  actor: Actor,
  outbox: string[],
): Promise<void> {
  if (!staff?.userId) return;
  await notify(tx, {
    ...notice, userId: staff.userId, entityType: "recurring_record", entityId: recordId,
    linkUrl: `/recurring/${recordId}`, actorUserId: actor.id,
  }, outbox);
}

const label = (row: { client: { legalName: string }; serviceCode: string; periodKey: string }) =>
  `${row.serviceCode} ${row.periodKey} for ${row.client.legalName}`;

// --- Generate ---------------------------------------------------------------------------------

/**
 * Creates the period's records for applicable clients only: active clients in the actor's scope that
 * have the service, one per registration where the service is per registration. Clients that already
 * have the record are skipped, so generating twice never duplicates.
 */
export async function generatePeriod(
  input: { serviceCode: string; periodKey: string; clientIds?: string[]; dueDate?: string },
  actor: Actor,
): Promise<{ created: number; applicable: number; skipped: number; templateVersion: number }> {
  const template = await prisma.serviceTemplate.findFirst({
    where: { serviceCode: input.serviceCode, isActive: true },
    orderBy: { version: "desc" },
    include: { checkpoints: { orderBy: { seq: "asc" } } },
  });
  if (!template || template.checkpoints.length === 0) {
    throw badRequest(`There is no active checklist for ${input.serviceCode}; create one under Recurring Templates`);
  }

  const clients = await prisma.client.findMany({
    where: {
      status: ClientStatus.ACTIVE,
      services: { some: { serviceCode: input.serviceCode, isActive: true, deletedAt: null } },
      ...(input.clientIds && input.clientIds.length > 0 ? { id: { in: input.clientIds } } : {}),
      ...(await clientScopeWhere(actor)),
    },
    select: {
      id: true, defaultTmStaffId: true, tlStaffId: true,
      registrations: {
        where: { isActive: true, deletedAt: null, type: { in: REGISTRATIONS_OF[input.serviceCode] ?? [] } },
        select: { id: true },
      },
    },
    orderBy: { legalName: "asc" },
  });
  // Typed by hand, so it is stored as unverified whatever the caller sends.
  const dueDate = input.dueDate ? parseDateKey(input.dueDate) : null;

  const created = await prisma.$transaction(async (tx) => {
    // One generator at a time per service and period, so the existence check below cannot race another run.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`recurring:${input.serviceCode}:${input.periodKey}`}))`;
    const existing = new Set(
      (await tx.recurringRecord.findMany({
        where: { serviceCode: input.serviceCode, periodKey: input.periodKey, clientId: { in: clients.map((client) => client.id) } },
        select: { clientId: true, registrationId: true },
      })).map((row) => `${row.clientId}|${row.registrationId ?? ""}`),
    );

    const records: Prisma.RecurringRecordCreateManyInput[] = [];
    const checkpoints: Prisma.RecurringCheckpointCreateManyInput[] = [];
    for (const client of clients) {
      // One record per matching registration, or one for the client when the service needs none.
      for (const registrationId of client.registrations.length > 0 ? client.registrations.map((item) => item.id) : [null]) {
        if (existing.has(`${client.id}|${registrationId ?? ""}`)) continue;
        const id = randomUUID();
        records.push({
          id, clientId: client.id, registrationId, serviceCode: input.serviceCode, periodKey: input.periodKey,
          dueDate, assigneeId: client.defaultTmStaffId, reviewerId: client.tlStaffId, templateId: template.id, createdBy: actor.id,
        });
        for (const item of template.checkpoints) {
          checkpoints.push({ recordId: id, seq: item.seq, title: item.title, needsEvidence: item.needsEvidence });
        }
      }
    }
    if (records.length > 0) {
      await tx.recurringRecord.createMany({ data: records });
      await tx.recurringCheckpoint.createMany({ data: checkpoints });
      await writeAudit(tx, audit(actor, "recurring.generate", `${input.serviceCode}:${input.periodKey}`, undefined, {
        created: records.length, applicable: clients.length, dueDate: input.dueDate ?? null, templateVersion: template.version,
      }));
    }
    return records.length;
  });

  return { created, applicable: clients.length, skipped: clients.length - created, templateVersion: template.version };
}

// --- List and detail --------------------------------------------------------------------------

export async function listRecords(query: RecurringListQuery, actor: Actor) {
  const where: Prisma.RecurringRecordWhereInput = {
    ...await recordScope(actor),
    ...(query.clientId ? { clientId: query.clientId } : {}),
    ...(query.serviceCode ? { serviceCode: query.serviceCode } : {}),
    ...(query.periodKey ? { periodKey: query.periodKey } : {}),
    ...(query.assigneeId ? { assigneeId: query.assigneeId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.pendingOnly ? { status: { not: "COMPLETED" } } : {}),
    ...(query.overdue ? { dueDate: { lt: istDayStartUtc(istDateKey()) }, status: { not: "COMPLETED" } } : {}),
    ...(query.search ? { client: { legalName: { contains: query.search, mode: "insensitive" } } } : {}),
  };
  const [total, rows] = await prisma.$transaction([
    prisma.recurringRecord.count({ where }),
    prisma.recurringRecord.findMany({
      where, ...pageArgs(query), include: listInclude,
      orderBy: [{ serviceCode: "asc" }, { periodKey: "desc" }, { client: { legalName: "asc" } }],
    }),
  ]);
  return { items: rows.map(toListItem), meta: pageMeta(total, query) };
}

export async function getRecord(id: string, actor: Actor): Promise<RecurringDetail> {
  return detailFor(prisma, id, actor);
}

// --- Checkpoints ------------------------------------------------------------------------------

/** A Team Lead or Partner may do anything; the assignee only prepares checkpoints, and only before review. */
function requireCheckpointWriter(row: DetailRow, actor: Actor): boolean {
  const reviewer = REVIEWER_ROLES.includes(actor.role);
  if (!reviewer && !EDITABLE.includes(row.status)) {
    throw forbidden("This record is in review; only a Team Lead or Partner can change its checkpoints now");
  }
  return reviewer;
}

export async function updateCheckpoint(
  id: string,
  checkpointId: string,
  input: { state: CheckpointState; naReason?: string },
  actor: Actor,
): Promise<RecurringDetail> {
  return prisma.$transaction(async (tx) => {
    const record = await requireRecord(tx, id, actor, true);
    const reviewer = requireCheckpointWriter(record, actor);
    const checkpoint = record.checkpoints.find((item) => item.id === checkpointId);
    if (!checkpoint) throw notFound("Checkpoint not found");

    const naReason = input.state === "NA" ? input.naReason?.trim() : undefined;
    if (input.state === "NA" && !naReason) throw badRequest("A reason is required to mark a checkpoint N/A");
    if (!reviewer && input.state === "DONE") throw forbidden("Only a Team Lead or Partner can mark a checkpoint done");

    const finished = input.state === "DONE" || input.state === "NA";
    await tx.recurringCheckpoint.update({
      where: { id: checkpointId },
      data: { state: input.state, naReason: naReason ?? null, doneById: finished ? actor.id : null, doneAt: finished ? new Date() : null },
    });
    if (record.status === "PENDING") await tx.recurringRecord.update({ where: { id }, data: { status: "IN_PROGRESS" } });
    await writeAudit(tx, audit(actor, "recurring.checkpoint.update", id, { checkpointId, state: checkpoint.state }, { checkpointId, state: input.state, naReason: naReason ?? null }));
    return detailFor(tx, id, actor);
  });
}

export async function addCustomCheckpoint(id: string, title: string, actor: Actor): Promise<RecurringDetail> {
  return prisma.$transaction(async (tx) => {
    const record = await requireRecord(tx, id, actor, true);
    requireCheckpointWriter(record, actor);
    const seq = record.checkpoints.reduce((max, item) => Math.max(max, item.seq), 0) + 1;
    const checkpoint = await tx.recurringCheckpoint.create({ data: { recordId: id, seq, title, isCustom: true } });
    if (record.status === "PENDING") await tx.recurringRecord.update({ where: { id }, data: { status: "IN_PROGRESS" } });
    await writeAudit(tx, audit(actor, "recurring.checkpoint.add", id, undefined, { checkpointId: checkpoint.id, title }));
    return detailFor(tx, id, actor);
  });
}

// --- Review flow ------------------------------------------------------------------------------

/** The assignee or a Team Lead / Partner. Nothing may still be pending. */
export async function submitForReview(id: string, actor: Actor): Promise<RecurringDetail> {
  const emails: string[] = [];
  return prisma.$transaction(async (tx) => {
    const record = await requireRecord(tx, id, actor, true);
    if (!REVIEWER_ROLES.includes(actor.role) && record.assigneeId !== actor.staffId) {
      throw forbidden("Only the assignee, a Team Lead or a Partner can submit a record");
    }
    if (!EDITABLE.includes(record.status)) throw conflict("Only a record that is pending or in progress can be submitted");
    const pending = record.checkpoints.filter((item) => item.state === "PENDING").length;
    if (pending > 0) throw conflict(pending === 1 ? "1 checkpoint is still pending" : `${pending} checkpoints are still pending`);

    await tx.recurringRecord.update({ where: { id }, data: { status: "IN_REVIEW" } });
    await writeAudit(tx, audit(actor, "recurring.submit", id, { status: record.status }, { status: "IN_REVIEW" }));
    const name = label(record);
    await notifyStaff(tx, record.reviewer, id, {
      type: "REVIEW_REQUESTED", title: `Review requested: ${name}`, body: `${name} is ready for review.`,
    }, actor, emails);
    return detailFor(tx, id, actor);
  }).then(async (row) => {
    await enqueueEmails(emails);
    return row;
  });
}

/** Team Lead or Partner only. Checkpoints waiting for review become done; evidence is collected next. */
export async function approveRecord(id: string, actor: Actor): Promise<RecurringDetail> {
  if (!REVIEWER_ROLES.includes(actor.role)) throw forbidden("Only a Team Lead or Partner can approve a record");
  const emails: string[] = [];
  return prisma.$transaction(async (tx) => {
    const record = await requireRecord(tx, id, actor, true);
    if (record.status !== "IN_REVIEW") throw conflict("Only a record in review can be approved");

    await tx.recurringCheckpoint.updateMany({
      where: { recordId: id, state: "REVIEW" },
      data: { state: "DONE", doneById: actor.id, doneAt: new Date() },
    });
    await tx.recurringRecord.update({ where: { id }, data: { status: "EVIDENCE" } });
    await writeAudit(tx, audit(actor, "recurring.approve", id, { status: "IN_REVIEW" }, { status: "EVIDENCE" }));
    const name = label(record);
    await notifyStaff(tx, record.assignee, id, {
      type: "REMINDER", title: `Approved: ${name}`, body: `${name} passed review. Add the filing acknowledgement, UDIN or delivery note.`,
    }, actor, emails);
    return detailFor(tx, id, actor);
  }).then(async (row) => {
    await enqueueEmails(emails);
    return row;
  });
}

export async function returnRecord(id: string, reason: string, actor: Actor): Promise<RecurringDetail> {
  if (!REVIEWER_ROLES.includes(actor.role)) throw forbidden("Only a Team Lead or Partner can return a record");
  const emails: string[] = [];
  return prisma.$transaction(async (tx) => {
    const record = await requireRecord(tx, id, actor, true);
    if (record.status !== "IN_REVIEW") throw conflict("Only a record in review can be returned");

    await tx.recurringRecord.update({ where: { id }, data: { status: "IN_PROGRESS" } });
    await writeAudit(tx, audit(actor, "recurring.return", id, { status: "IN_REVIEW" }, { status: "IN_PROGRESS", reason }));
    const name = label(record);
    await notifyStaff(tx, record.assignee, id, {
      type: "REMINDER", title: `Returned to you: ${name}`, body: `Review returned ${name}: ${reason}`,
    }, actor, emails);
    return detailFor(tx, id, actor);
  }).then(async (row) => {
    await enqueueEmails(emails);
    return row;
  });
}

export async function addEvidence(
  id: string,
  input: { type: RecurringEvidenceType; referenceNo: string; fileId?: string },
  actor: Actor,
): Promise<RecurringDetail> {
  return prisma.$transaction(async (tx) => {
    await requireRecord(tx, id, actor, true);
    // Evidence must be a file the actor may see, checked with the same rule as a download.
    if (input.fileId) await requireFileVisible(input.fileId, actor);
    const evidence = await tx.recurringEvidence.create({
      data: { recordId: id, type: input.type, referenceNo: input.referenceNo, fileId: input.fileId ?? null, addedById: actor.id },
    });
    await writeAudit(tx, audit(actor, "recurring.evidence.add", id, undefined, { evidenceId: evidence.id, type: input.type, referenceNo: input.referenceNo }));
    return detailFor(tx, id, actor);
  });
}

/** Team Lead or Partner only. A record whose checklist asks for evidence needs at least one evidence entry. */
export async function completeRecord(id: string, actor: Actor): Promise<RecurringDetail> {
  if (!REVIEWER_ROLES.includes(actor.role)) throw forbidden("Only a Team Lead or Partner can complete a record");
  const emails: string[] = [];
  return prisma.$transaction(async (tx) => {
    const record = await requireRecord(tx, id, actor, true);
    if (record.status !== "EVIDENCE") throw conflict("Approve the record before completing it");
    const needsEvidence = record.checkpoints.some((item) => item.needsEvidence && item.state !== "NA");
    if (needsEvidence && record.evidence.length === 0) {
      throw conflict("Add the filing acknowledgement, UDIN or delivery note before completing this record");
    }

    await tx.recurringRecord.update({ where: { id }, data: { status: "COMPLETED", completedAt: new Date() } });
    await writeAudit(tx, audit(actor, "recurring.complete", id, { status: "EVIDENCE" }, { status: "COMPLETED" }));
    const name = label(record);
    await notifyStaff(tx, record.assignee, id, { type: "REMINDER", title: `Completed: ${name}`, body: `${name} is completed.` }, actor, emails);
    return detailFor(tx, id, actor);
  }).then(async (row) => {
    await enqueueEmails(emails);
    return row;
  });
}

// --- Queries ----------------------------------------------------------------------------------

/**
 * Partner and HR & Admin see every query, a Team Member the ones on their records or raised by them,
 * a Team Lead the ones on records they review or of their own team's clients.
 */
async function queryScope(actor: Actor): Promise<Prisma.RecurringQueryWhereInput> {
  if (actor.role === "PARTNER" || actor.role === "HR_ADMIN") return {};
  if (actor.role === "TEAM_MEMBER") return { OR: [{ record: { assigneeId: actor.staffId ?? NO_STAFF } }, { raisedById: actor.id }] };
  return { OR: [{ record: { reviewerId: actor.staffId ?? NO_STAFF } }, { client: await clientScopeWhere(actor) }] };
}

const queryInclude = {
  client: { select: { id: true, clientCode: true, legalName: true, status: true } },
  record: { select: { id: true, serviceCode: true, periodKey: true } },
  raisedBy: { select: { loginId: true, staff: { select: { fullName: true } } } },
} satisfies Prisma.RecurringQueryInclude;
type QueryRow = Prisma.RecurringQueryGetPayload<{ include: typeof queryInclude }>;

export interface QueryDto {
  id: string; description: string; raisedPeriod: string; status: "OPEN" | "CLOSED"; resolution: string | null;
  client: { id: string; clientCode: string; legalName: string };
  record: { id: string; serviceCode: string; periodKey: string } | null;
  raisedBy: string; createdAt: string;
}

function toQuery(row: QueryRow): QueryDto {
  return {
    id: row.id, description: row.description, raisedPeriod: row.raisedPeriod, status: row.status, resolution: row.resolution,
    client: row.client, record: row.record, raisedBy: nameOf(row.raisedBy), createdAt: row.createdAt.toISOString(),
  };
}

export async function listQueries(query: QueryListQuery, actor: Actor) {
  const where: Prisma.RecurringQueryWhereInput = {
    ...await queryScope(actor),
    ...(query.clientId ? { clientId: query.clientId } : {}),
    ...(query.recordId ? { recordId: query.recordId } : {}),
    ...(query.periodKey ? { raisedPeriod: query.periodKey } : {}),
    ...(query.status ? { status: query.status } : {}),
  };
  const [total, rows] = await prisma.$transaction([
    prisma.recurringQuery.count({ where }),
    prisma.recurringQuery.findMany({
      where, ...pageArgs(query), include: queryInclude,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    }),
  ]);
  return { items: rows.map(toQuery), meta: pageMeta(total, query) };
}

async function requireQuery(tx: Tx, id: string, actor: Actor): Promise<QueryRow> {
  const row = await tx.recurringQuery.findFirst({ where: { id, ...await queryScope(actor) }, include: queryInclude });
  if (!row) throw notFound("Query not found");
  if (actor.role === "HR_ADMIN") throw forbidden("HR & Admin has view-only access to recurring work");
  if (row.client.status === ClientStatus.ARCHIVED) throw conflict("This client is archived; its queries are read-only");
  return row;
}

export async function createQuery(
  input: { recordId?: string; clientId?: string; description: string },
  actor: Actor,
): Promise<QueryDto> {
  const row = await prisma.$transaction(async (tx) => {
    let clientId: string;
    let recordId: string | null = null;
    let raisedPeriod: string;
    if (input.recordId) {
      // Scope, archived-client and view-only rules come with the record.
      const record = await requireRecord(tx, input.recordId, actor, true);
      clientId = record.clientId;
      recordId = record.id;
      raisedPeriod = record.periodKey;
    } else if (input.clientId) {
      const inScope = await clientsInScope([input.clientId], actor);
      if (!inScope.has(input.clientId)) throw notFound("Client not found");
      if (inScope.get(input.clientId)?.status === ClientStatus.ARCHIVED) throw conflict("This client is archived; its queries are read-only");
      clientId = input.clientId;
      raisedPeriod = istDateKey().slice(0, 7);
    } else {
      throw badRequest("Choose a record or a client");
    }
    const query = await tx.recurringQuery.create({
      data: { recordId, clientId, description: input.description, raisedPeriod, raisedById: actor.id },
      include: queryInclude,
    });
    await writeAudit(tx, audit(actor, "recurring_query.create", query.id, undefined, { recordId, description: input.description }, "recurring_query"));
    return query;
  });
  return toQuery(row);
}

export async function closeQuery(id: string, resolution: string | undefined, actor: Actor): Promise<QueryDto> {
  const row = await prisma.$transaction(async (tx) => {
    const query = await requireQuery(tx, id, actor);
    if (query.status !== "OPEN") throw conflict("This query is already closed");
    if (resolution !== undefined && !resolution.trim()) throw badRequest("The resolution cannot be blank");
    const updated = await tx.recurringQuery.update({
      where: { id }, data: { status: "CLOSED", resolution: resolution?.trim() || null }, include: queryInclude,
    });
    await writeAudit(tx, audit(actor, "recurring_query.close", id, { status: "OPEN" }, { status: "CLOSED" }, "recurring_query"));
    return updated;
  });
  return toQuery(row);
}

/** Closes this query and opens the same question on the next period's record, linked back to this one. */
export async function carryQuery(id: string, targetRecordId: string, actor: Actor): Promise<{ carried: QueryDto; next: QueryDto }> {
  const rows = await prisma.$transaction(async (tx) => {
    const query = await requireQuery(tx, id, actor);
    if (query.status !== "OPEN") throw conflict("Only an open query can be carried forward");
    const target = await requireRecord(tx, targetRecordId, actor, true);
    if (target.clientId !== query.clientId) throw badRequest("Carry a query only to a record of the same client");

    const next = await tx.recurringQuery.create({
      data: {
        recordId: target.id, clientId: query.clientId, description: query.description,
        raisedPeriod: target.periodKey, carriedFromQueryId: query.id, raisedById: actor.id,
      },
      include: queryInclude,
    });
    const carried = await tx.recurringQuery.update({
      where: { id }, data: { status: "CLOSED", resolution: `Carried to ${target.periodKey}` }, include: queryInclude,
    });
    const entry = { actorUserId: actor.id, actorRole: actor.role, entityType: "recurring_query", ip: actor.ip };
    await writeAudit(tx, { ...entry, action: "recurring_query.carry", entityId: id, before: { status: "OPEN" }, after: { status: "CLOSED", nextQueryId: next.id } });
    await writeAudit(tx, { ...entry, action: "recurring_query.create", entityId: next.id, after: { carriedFromQueryId: id, recordId: target.id } });
    return { carried, next };
  });
  return { carried: toQuery(rows.carried), next: toQuery(rows.next) };
}
