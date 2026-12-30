import type { Prisma } from "../../generated/prisma/client.js";
import { ClientStatus, type Role } from "../../generated/prisma/enums.js";
import { writeAudit } from "../../lib/audit.js";
import { nextFormattedNumber } from "../../lib/counters.js";
import { prisma } from "../../lib/db.js";
import { pageArgs, pageMeta } from "../../lib/pagination.js";
import { istDateKey, parseDateKey } from "../../lib/time.js";
import { badRequest, conflict, forbidden, notFound } from "../../middleware/error.js";
import { clientsInScope } from "../clients/clients.service.js";
import type { CreateTaskInput, TaskListQuery, TransitionInput, UpdateTaskInput } from "./tasks.schemas.js";

export type Actor = { id: string; role: Role; staffId?: string; ip?: string | null };
export type TaskStage = "INTAKE" | "AWAITING_ACCEPTANCE" | "TODO" | "IN_PROGRESS" | "WAITING_FOR_CLIENT" | "IN_REVIEW" | "PARTNER_APPROVAL" | "READY_FOR_DELIVERY" | "CLOSED";

export const LEGAL_TRANSITIONS: Record<TaskStage, readonly TaskStage[]> = {
  INTAKE: ["AWAITING_ACCEPTANCE"],
  AWAITING_ACCEPTANCE: ["TODO"],
  TODO: ["IN_PROGRESS"],
  IN_PROGRESS: ["WAITING_FOR_CLIENT", "IN_REVIEW"],
  WAITING_FOR_CLIENT: ["IN_PROGRESS", "IN_REVIEW"],
  IN_REVIEW: ["TODO", "IN_PROGRESS", "WAITING_FOR_CLIENT", "PARTNER_APPROVAL"],
  PARTNER_APPROVAL: ["READY_FOR_DELIVERY", "IN_REVIEW"],
  READY_FOR_DELIVERY: ["CLOSED", "IN_REVIEW"],
  CLOSED: ["TODO"],
};

const staffSelect = { id: true, fullName: true, role: true, teamId: true, tlStaffId: true } satisfies Prisma.StaffSelect;
const taskInclude = {
  client: { select: { id: true, clientCode: true, legalName: true, status: true } },
  creator: { select: { id: true, loginId: true, staff: { select: { fullName: true } } } },
  assignee: { select: staffSelect },
  reviewer: { select: staffSelect },
  partner: { select: staffSelect },
  parent: { select: { id: true, taskNo: true, title: true, stage: true } },
  subtasks: { where: { deletedAt: null }, select: { id: true, taskNo: true, title: true, stage: true, assignee: { select: { id: true, fullName: true } } } },
  history: { orderBy: { at: "desc" as const }, take: 50 },
  comments: { orderBy: { createdAt: "desc" as const }, take: 50, include: { author: { select: { id: true, loginId: true, staff: { select: { fullName: true } } } } } },
  requirements: { orderBy: { createdAt: "asc" as const } },
  submissions: { orderBy: { createdAt: "desc" as const }, take: 20 },
  transfers: { orderBy: { createdAt: "desc" as const }, take: 20 },
  deliveries: { orderBy: { deliveredAt: "desc" as const }, take: 20, include: { file: { select: { id: true, title: true, category: true } } } },
  dateChanges: { orderBy: { at: "desc" as const }, take: 20 },
} satisfies Prisma.TaskInclude;
type TaskRow = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;

export interface TaskDto {
  id: string; taskNo: string; title: string; description: string | null;
  client: { id: string; clientCode: string; legalName: string; status: ClientStatus } | null;
  creator: { id: string; name: string }; assignee: { id: string; name: string; role: Role };
  reviewer: { id: string; name: string; role: Role } | null; partner: { id: string; name: string } | null;
  stage: TaskStage; priority: string; source: string; targetDate: string | null; needsPartnerApproval: boolean;
  parent: { id: string; taskNo: string; title: string; stage: TaskStage } | null;
  subtasks: { id: string; taskNo: string; title: string; stage: TaskStage; assignee: { id: string; name: string } }[];
  openSubtaskCount: number; closedAt: string | null; reopenCount: number; createdAt: string; updatedAt: string;
  history: { fromStage: TaskStage | null; toStage: TaskStage; reason: string | null; at: string }[];
  requirements: { id: string; description: string; provider: string; status: string; followUpDate: string | null }[];
  comments: { id: string; body: string; author: { id: string; name: string }; createdAt: string }[];
}

function nameOf(user: { id: string; loginId?: string; staff?: { fullName: string } | null }) {
  return { id: user.id, name: user.staff?.fullName ?? user.loginId ?? "User" };
}
function staffOf(staff: { id: string; fullName: string; role: Role }) {
  return { id: staff.id, name: staff.fullName, role: staff.role };
}
function toTask(row: TaskRow): TaskDto {
  return {
    id: row.id, taskNo: row.taskNo, title: row.title, description: row.description,
    client: row.client, creator: nameOf(row.creator), assignee: staffOf(row.assignee),
    reviewer: row.reviewer ? staffOf(row.reviewer) : null,
    partner: row.partner ? { id: row.partner.id, name: row.partner.fullName } : null,
    stage: row.stage, priority: row.priority, source: row.source,
    targetDate: row.targetDate ? istDateKey(row.targetDate) : null,
    needsPartnerApproval: row.needsPartnerApproval, parent: row.parent,
    subtasks: row.subtasks.map((task) => ({
      id: task.id,
      taskNo: task.taskNo,
      title: task.title,
      stage: task.stage,
      assignee: { id: task.assignee.id, name: task.assignee.fullName },
    })),
    openSubtaskCount: row.subtasks.filter((task) => task.stage !== "CLOSED").length,
    closedAt: row.closedAt?.toISOString() ?? null, reopenCount: row.reopenCount,
    createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
    history: row.history.map((item) => ({ fromStage: item.fromStage, toStage: item.toStage, reason: item.reason, at: item.at.toISOString() })),
    requirements: row.requirements.map((item) => ({
      id: item.id,
      description: item.description,
      provider: item.provider,
      status: item.status,
      followUpDate: item.followUpDate ? istDateKey(item.followUpDate) : null,
    })),
    comments: row.comments.map((item) => ({ id: item.id, body: item.body, author: nameOf(item.author), createdAt: item.createdAt.toISOString() })),
  };
}

async function requireActiveAssignee(tx: Prisma.TransactionClient, id: string, actor: Actor) {
  const staff = await tx.staff.findFirst({ where: { id, status: "ACTIVE", user: { isActive: true } }, select: staffSelect });
  if (!staff) throw notFound("Staff member not found or inactive");
  if (actor.role === "TEAM_MEMBER" && staff.id !== actor.staffId) throw forbidden("Team members can only assign tasks to themselves");
  if (actor.role === "MANAGER_TL") {
    const actorTeam = await tx.staff.findUnique({
      where: { id: actor.staffId },
      select: { teamId: true },
    });
    if (staff.teamId !== actorTeam?.teamId) {
      throw forbidden("A Team Lead can assign only within their team");
    }
  }
  return staff;
}

async function requireTask(tx: Prisma.TransactionClient | typeof prisma, id: string, actor: Actor, forWrite = false): Promise<TaskRow> {
  const row = await tx.task.findFirst({ where: { id, deletedAt: null }, include: taskInclude });
  if (!row) throw notFound("Task not found");
  if (forWrite && row.client?.status === ClientStatus.ARCHIVED) throw conflict("Archived client tasks are read-only");
  if (actor.role === "PARTNER" || actor.role === "HR_ADMIN") return row;
  if (actor.role === "TEAM_MEMBER" && row.assigneeId === actor.staffId) return row;
  if (actor.role === "MANAGER_TL" && (row.reviewerId === actor.staffId || row.assignee.tlStaffId === actor.staffId || row.partnerId === actor.staffId)) return row;
  if (row.clientId && (await clientsInScope([row.clientId], actor)).has(row.clientId)) return row;
  throw notFound("Task not found");
}

function auditInput(actor: Actor, action: string, id: string, before?: unknown, after?: unknown) {
  return { actorUserId: actor.id, actorRole: actor.role, action, entityType: "task", entityId: id, before, after, ip: actor.ip };
}

export async function createTask(input: CreateTaskInput, actor: Actor): Promise<TaskDto> {
  return prisma.$transaction(async (tx) => {
    if (input.clientId) {
      const client = (await clientsInScope([input.clientId], actor)).get(input.clientId);
      if (!client) throw notFound("Client not found");
      if (client.status === ClientStatus.ARCHIVED) throw conflict("Archived clients cannot receive new tasks");
    }
    const assigneeId = input.assigneeId ?? actor.staffId;
    if (!assigneeId) throw badRequest("An assignee is required");
    const assignee = await requireActiveAssignee(tx, assigneeId, actor);
    if (input.parentTaskId) {
      const parent = await requireTask(tx, input.parentTaskId, actor);
      if ((parent.clientId ?? null) !== (input.clientId ?? null)) throw badRequest("Subtask must use the same client as its parent");
    }
    const taskNo = await nextFormattedNumber(tx, "TSK", new Date().getFullYear());
    const stage = input.source === "CLIENT_REQUEST" ? "INTAKE" : "TODO";
    const row = await tx.task.create({
      data: {
        taskNo,
        title: input.title,
        description: input.description ?? null,
        clientId: input.clientId,
        createdBy: actor.id,
        assigneeId: assignee.id,
        reviewerId: input.reviewerId ?? assignee.tlStaffId,
        partnerId: input.partnerId,
        priority: input.priority,
        source: input.source,
        targetDate: input.targetDate ? parseDateKey(input.targetDate) : null,
        needsPartnerApproval: input.needsPartnerApproval,
        parentTaskId: input.parentTaskId,
        stage,
      },
      include: taskInclude,
    });
    await tx.taskStageHistory.create({ data: { taskId: row.id, fromStage: null, toStage: stage, byUserId: actor.id } });
    await writeAudit(tx, auditInput(actor, "task.create", row.id, undefined, { taskNo, stage, assigneeId: row.assigneeId }));
    return toTask(row);
  });
}

export async function listTasks(query: TaskListQuery, actor: Actor) {
  const scope: Prisma.TaskWhereInput =
    actor.role === "PARTNER" || actor.role === "HR_ADMIN"
      ? {}
      : actor.role === "TEAM_MEMBER"
        ? { assigneeId: actor.staffId ?? "00000000-0000-4000-8000-000000000000" }
        : {
            OR: [
              { reviewerId: actor.staffId },
              { assignee: { tlStaffId: actor.staffId } },
              { partnerId: actor.staffId },
            ],
          };
  const where: Prisma.TaskWhereInput = { deletedAt: null, ...scope };
  if (query.clientId) { if (!(await clientsInScope([query.clientId], actor)).has(query.clientId)) throw notFound("Client not found"); where.clientId = query.clientId; }
  if (query.assigneeId) where.assigneeId = query.assigneeId;
  if (query.reviewerId) where.reviewerId = query.reviewerId;
  if (query.partnerId) where.partnerId = query.partnerId;
  if (query.stage) where.stage = query.stage;
  if (query.priority) where.priority = query.priority;
  if (query.search) where.OR = [{ title: { contains: query.search, mode: "insensitive" } }, { taskNo: { contains: query.search, mode: "insensitive" } }];
  if (query.overdue) { where.targetDate = { lt: parseDateKey(istDateKey()) }; where.stage = { not: "CLOSED" }; }
  const [rows, total] = await Promise.all([
    prisma.task.findMany({
      where,
      include: taskInclude,
      orderBy: [{ targetDate: "asc" }, { updatedAt: "desc" }],
      ...pageArgs(query),
    }),
    prisma.task.count({ where }),
  ]);
  return { items: rows.map(toTask), meta: pageMeta(total, query) };
}

export async function getTask(id: string, actor: Actor) {
  return toTask(await requireTask(prisma, id, actor));
}

export async function updateTask(id: string, input: UpdateTaskInput, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const old = await requireTask(tx, id, actor, true);
    if (old.stage === "CLOSED") throw conflict("Reopen the task before editing it");
    if (input.assigneeId) await requireActiveAssignee(tx, input.assigneeId, actor);
    const row = await tx.task.update({
      where: { id },
      data: {
        title: input.title,
        description: input.description,
        priority: input.priority,
        assigneeId: input.assigneeId,
        reviewerId: input.reviewerId,
        partnerId: input.partnerId,
      },
      include: taskInclude,
    });
    await writeAudit(tx, auditInput(actor, "task.update", id, { title: old.title, assigneeId: old.assigneeId }, { title: row.title, assigneeId: row.assigneeId }));
    return toTask(row);
  });
}

export async function transitionTask(id: string, input: TransitionInput, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const old = await requireTask(tx, id, actor, true);
    if (!LEGAL_TRANSITIONS[old.stage].includes(input.to)) throw conflict(`Cannot move a task from ${old.stage} to ${input.to}`);
    if (old.stage === "PARTNER_APPROVAL" && actor.role !== "PARTNER") throw forbidden("Only a Partner can approve this task");
    if (old.stage === "IN_REVIEW" && old.reviewerId !== actor.staffId && actor.role !== "PARTNER") throw forbidden("Only the reviewer or Partner can decide the review");
    if (
      ["INTAKE", "AWAITING_ACCEPTANCE"].includes(old.stage) &&
      !["PARTNER", "MANAGER_TL"].includes(actor.role)
    ) {
      throw forbidden("Only a Team Lead or Partner can accept an intake");
    }
    if (old.stage === "CLOSED" && !input.reason?.trim()) throw badRequest("A reason is required to reopen a task");
    if (input.to === "CLOSED") {
      const openSubtasks = old.subtasks.filter((subtask) => subtask.stage !== "CLOSED");
      if (openSubtasks.length > 0) {
        const names = openSubtasks.slice(0, 3).map((subtask) => subtask.taskNo).join(", ");
        const extra = openSubtasks.length > 3 ? ` and ${openSubtasks.length - 3} more` : "";
        throw conflict(`Open subtasks block closure: ${names}${extra}. Close them first.`);
      }
      if (old.needsPartnerApproval && old.deliveries.length === 0) throw conflict("Delivery or filing evidence is required before closure");
    }
    if (old.source === "CLIENT_REQUEST" && old.stage === "INTAKE" && input.to !== "AWAITING_ACCEPTANCE") throw conflict("Client-request intake must be accepted first");
    const isReopen = input.to === "TODO" && old.stage === "CLOSED";
    const row = await tx.task.update({
      where: { id },
      data: {
        stage: input.to,
        closedAt: input.to === "CLOSED" ? new Date() : isReopen ? null : undefined,
        reopenCount: isReopen ? { increment: 1 } : undefined,
      },
      include: taskInclude,
    });
    await tx.taskStageHistory.create({ data: { taskId: id, fromStage: old.stage, toStage: input.to, byUserId: actor.id, reason: input.reason ?? null } });
    await writeAudit(tx, auditInput(actor, "task.transition", id, { stage: old.stage }, { stage: input.to, reason: input.reason }));
    return toTask(row);
  });
}

export async function addComment(id: string, body: string, actor: Actor) {
  await requireTask(prisma, id, actor, true);
  return prisma.$transaction(async (tx) => {
    const row = await tx.taskComment.create({ data: { taskId: id, authorId: actor.id, body } });
    await writeAudit(tx, auditInput(actor, "task.comment.add", id, undefined, { commentId: row.id }));
    return row;
  });
}
export async function addRequirement(
  id: string,
  input: { description: string; provider: "CLIENT" | "INTERNAL" | "THIRD_PARTY"; followUpDate?: string },
  actor: Actor,
) {
  await requireTask(prisma, id, actor, true);
  return prisma.$transaction(async (tx) => {
    const row = await tx.taskRequirement.create({
      data: {
        taskId: id,
        description: input.description,
        provider: input.provider,
        followUpDate: input.followUpDate ? parseDateKey(input.followUpDate) : null,
      },
    });
    await writeAudit(tx, auditInput(actor, "task.requirement.add", id, undefined, { requirementId: row.id }));
    return row;
  });
}
export async function updateRequirement(
  id: string,
  requirementId: string,
  status: "OPEN" | "RECEIVED" | "WAIVED",
  actor: Actor,
) {
  await requireTask(prisma, id, actor, true);
  const old = await prisma.taskRequirement.findFirst({ where: { id: requirementId, taskId: id } });
  if (!old) throw notFound("Requirement not found");
  return prisma.$transaction(async (tx) => {
    const row = await tx.taskRequirement.update({ where: { id: requirementId }, data: { status } });
    await writeAudit(tx, auditInput(actor, "task.requirement.update", id, { status: old.status }, { status }));
    return row;
  });
}
export async function addDelivery(
  id: string,
  input: { type: "FILING" | "DELIVERY"; referenceNo?: string; fileId?: string },
  actor: Actor,
) {
  const task = await requireTask(prisma, id, actor, true);
  if (task.stage === "CLOSED") throw conflict("Closed tasks cannot be changed");
  return prisma.$transaction(async (tx) => {
    const row = await tx.fileDelivery.create({
      data: { taskId: id, type: input.type, referenceNo: input.referenceNo ?? null, fileId: input.fileId ?? null },
    });
    await writeAudit(tx, auditInput(actor, "task.delivery.add", id, undefined, { deliveryId: row.id }));
    return row;
  });
}
export async function changeTargetDate(id: string, newDate: string | undefined, reason: string, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const old = await requireTask(tx, id, actor, true);
    if (old.stage === "CLOSED") throw conflict("Closed tasks cannot be changed");
    const date = newDate ? parseDateKey(newDate) : null;
    await tx.task.update({ where: { id }, data: { targetDate: date } });
    await tx.taskDateChange.create({
      data: { taskId: id, oldDate: old.targetDate, newDate: date, reason, byUserId: actor.id },
    });
    await writeAudit(tx, auditInput(actor, "task.target-date.change", id, { targetDate: old.targetDate }, { targetDate: date, reason }));
    return toTask(await requireTask(tx, id, actor));
  });
}

export async function acceptTask(id: string, actor: Actor): Promise<TaskDto> {
  if (actor.role !== "PARTNER" && actor.role !== "MANAGER_TL") throw forbidden("Only a Team Lead or Partner can accept client-request intake");
  return prisma.$transaction(async (tx) => {
    const old = await requireTask(tx, id, actor, true);
    if (old.stage !== "INTAKE") throw conflict("Only intake tasks can be accepted");
    if (!old.assigneeId || !old.reviewerId) throw conflict("An intake needs an assignee and reviewer before acceptance");
    const row = await tx.task.update({ where: { id }, data: { stage: "TODO" }, include: taskInclude });
    await tx.taskStageHistory.createMany({ data: [
      { taskId: id, fromStage: "INTAKE", toStage: "AWAITING_ACCEPTANCE", byUserId: actor.id, reason: "Accepted for allocation" },
      { taskId: id, fromStage: "AWAITING_ACCEPTANCE", toStage: "TODO", byUserId: actor.id, reason: "Allocated to assignee" },
    ] });
    await writeAudit(tx, auditInput(actor, "task.accept", id, { stage: old.stage }, { stage: row.stage, assigneeId: row.assigneeId }));
    return toTask(row);
  });
}

export async function reopenTask(id: string, reason: string, actor: Actor): Promise<TaskDto> {
  return transitionTask(id, { to: "TODO", reason }, actor);
}

export async function reassignTask(id: string, assigneeId: string, actor: Actor): Promise<TaskDto> {
  return prisma.$transaction(async (tx) => {
    const old = await requireTask(tx, id, actor, true);
    if (actor.role === "TEAM_MEMBER" && old.assigneeId !== actor.staffId) throw forbidden("Only the assignee or a Team Lead can reassign this task");
    const assignee = await requireActiveAssignee(tx, assigneeId, actor);
    const row = await tx.task.update({ where: { id }, data: { assigneeId, reviewerId: assignee.tlStaffId ?? old.reviewerId }, include: taskInclude });
    await writeAudit(tx, auditInput(actor, "task.reassign", id, { assigneeId: old.assigneeId }, { assigneeId }));
    return toTask(row);
  });
}

export async function createTransfer(id: string, toStaffId: string, reason: string, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const task = await requireTask(tx, id, actor, true);
    if (
      task.assigneeId !== actor.staffId &&
      actor.role !== "PARTNER" &&
      actor.role !== "MANAGER_TL"
    ) {
      throw forbidden("Only the assignee, Team Lead or Partner can request a transfer");
    }
    if (toStaffId === task.assigneeId) throw badRequest("The transfer recipient must be different");
    await requireActiveAssignee(tx, toStaffId, actor);
    const transfer = await tx.taskTransfer.create({ data: { taskId: id, fromStaffId: task.assigneeId, toStaffId, reason } });
    await writeAudit(tx, auditInput(actor, "task.transfer.request", id, undefined, { transferId: transfer.id, toStaffId }));
    return transfer;
  });
}

export async function decideTransfer(id: string, transferId: string, approve: boolean, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const task = await requireTask(tx, id, actor, true);
    if (actor.role !== "PARTNER" && !(actor.role === "MANAGER_TL" && task.reviewerId === actor.staffId)) throw forbidden("Only the reviewer or Partner can approve a transfer");
    const transfer = await tx.taskTransfer.findFirst({ where: { id: transferId, taskId: id, status: "PENDING" } });
    if (!transfer) throw notFound("Pending transfer not found");
    const status = approve ? "APPROVED" : "REJECTED";
    const updated = await tx.taskTransfer.update({ where: { id: transferId }, data: { status, approverId: actor.id } });
    await writeAudit(tx, auditInput(actor, "task.transfer.decide", id, { status: transfer.status }, { status, transferId }));
    return updated;
  });
}

export async function acknowledgeTransfer(id: string, transferId: string, actor: Actor): Promise<TaskDto> {
  return prisma.$transaction(async (tx) => {
    const task = await requireTask(tx, id, actor, true);
    const transfer = await tx.taskTransfer.findFirst({ where: { id: transferId, taskId: id, status: "APPROVED" } });
    if (!transfer) throw notFound("Approved transfer not found");
    if (transfer.toStaffId !== actor.staffId) throw forbidden("Only the transfer recipient can acknowledge it");
    const recipient = await tx.staff.findUnique({
      where: { id: transfer.toStaffId },
      select: { tlStaffId: true },
    });
    const row = await tx.task.update({
      where: { id },
      data: { assigneeId: transfer.toStaffId, reviewerId: recipient?.tlStaffId ?? task.reviewerId },
      include: taskInclude,
    });
    await tx.taskTransfer.update({ where: { id: transferId }, data: { status: "ACKNOWLEDGED" } });
    await writeAudit(tx, auditInput(actor, "task.transfer.acknowledge", id, { assigneeId: task.assigneeId }, { assigneeId: row.assigneeId, transferId }));
    return toTask(row);
  });
}

export async function addSubmission(id: string, note: string | undefined, actor: Actor) {
  const task = await requireTask(prisma, id, actor, true);
  if (task.assigneeId !== actor.staffId && actor.role !== "PARTNER") throw forbidden("Only the assignee can submit work");
  if (!["IN_PROGRESS", "WAITING_FOR_CLIENT"].includes(task.stage)) throw conflict("Work can only be submitted from an active task");
  return prisma.$transaction(async (tx) => {
    const submission = await tx.taskSubmission.create({ data: { taskId: id, submittedBy: actor.id, note: note ?? null } });
    const row = await tx.task.update({ where: { id }, data: { stage: "IN_REVIEW" }, include: taskInclude });
    await tx.taskStageHistory.create({ data: { taskId: id, fromStage: task.stage, toStage: "IN_REVIEW", byUserId: actor.id, reason: "Submitted for review" } });
    await writeAudit(tx, auditInput(actor, "task.submit", id, { stage: task.stage }, { stage: row.stage, submissionId: submission.id }));
    return toTask(row);
  });
}

export async function decideSubmission(id: string, submissionId: string, accept: boolean, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const task = await requireTask(tx, id, actor, true);
    if (task.reviewerId !== actor.staffId && actor.role !== "PARTNER") throw forbidden("Only the reviewer or Partner can decide a submission");
    const submission = await tx.taskSubmission.findFirst({ where: { id: submissionId, taskId: id, status: "SUBMITTED" } });
    if (!submission) throw notFound("Submitted work not found");
    const status = accept ? "ACCEPTED" : "RETURNED";
    await tx.taskSubmission.update({ where: { id: submissionId }, data: { status } });
    await writeAudit(tx, auditInput(actor, "task.submission.decide", id, { status: submission.status }, { status, submissionId }));
    return status;
  });
}

export async function createSubtask(parentId: string, input: CreateTaskInput, actor: Actor): Promise<TaskDto> {
  const parent = await requireTask(prisma, parentId, actor, true);
  if (input.clientId && input.clientId !== parent.clientId) throw badRequest("Subtask must use the same client as its parent");
  return createTask({ ...input, clientId: parent.clientId ?? undefined, parentTaskId: parentId }, actor);
}
