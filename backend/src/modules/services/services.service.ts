import { Prisma } from "../../generated/prisma/client.js";
import { ServiceFrequency, type Role } from "../../generated/prisma/enums.js";
import { writeAudit } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import { pageArgs, pageMeta, type PageQuery } from "../../lib/pagination.js";
import { badRequest, conflict, notFound } from "../../middleware/error.js";

export interface ServiceListQuery extends PageQuery {
  search?: string;
}

export interface CreateServiceInput {
  code: string;
  name: string;
  frequency: ServiceFrequency;
}

export interface UpdateServiceInput {
  name?: string;
  frequency?: ServiceFrequency;
}

export interface Service {
  id: string;
  code: string;
  name: string;
  frequency: ServiceFrequency;
  createdAt: Date;
  updatedAt: Date;
}

type Actor = { id: string; role: Role; ip?: string | null };

const serviceSelect = {
  id: true,
  code: true,
  name: true,
  frequency: true,
  createdAt: true,
  updatedAt: true,
} as const;

type ServiceRow = Prisma.ServiceGetPayload<{ select: typeof serviceSelect }>;

/** Service codes are unique among services that have not been deleted. */
async function assertCodeAvailable(
  tx: Prisma.TransactionClient,
  code: string,
  excludeServiceId?: string,
): Promise<void> {
  const taken = await tx.service.findFirst({
    where: { code, deletedAt: null, ...(excludeServiceId ? { id: { not: excludeServiceId } } : {}) },
    select: { id: true },
  });
  if (taken) throw conflict(`Service code ${code} already exists`);
}

export async function listServices(query: ServiceListQuery) {
  const where: Prisma.ServiceWhereInput = { deletedAt: null };
  if (query.search) {
    where.OR = [
      { code: { contains: query.search, mode: "insensitive" } },
      { name: { contains: query.search, mode: "insensitive" } },
    ];
  }

  const [total, rows] = await prisma.$transaction([
    prisma.service.count({ where }),
    prisma.service.findMany({
      ...pageArgs(query),
      where,
      orderBy: { code: "asc" },
      select: serviceSelect,
    }),
  ]);

  return { items: rows, meta: pageMeta(total, query) };
}

export async function getServiceById(id: string): Promise<ServiceRow> {
  const row = await prisma.service.findFirst({ where: { id, deletedAt: null }, select: serviceSelect });
  if (!row) throw notFound("Service not found");
  return row;
}

export async function createService(input: CreateServiceInput, actor: Actor): Promise<ServiceRow> {
  const code = input.code.trim().toUpperCase();

  return prisma.$transaction(async (tx) => {
    await assertCodeAvailable(tx, code);

    const row = await tx.service.create({
      data: { code, name: input.name.trim(), frequency: input.frequency, createdBy: actor.id },
      select: serviceSelect,
    });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "service.created",
      entityType: "service",
      entityId: row.id,
      after: row,
      ip: actor.ip ?? null,
    });

    return row;
  });
}

export async function updateService(id: string, input: UpdateServiceInput, actor: Actor): Promise<ServiceRow> {
  // The code is the key other modules store (client services, templates), so it never changes.
  return prisma.$transaction(async (tx) => {
    const existing = await tx.service.findFirst({ where: { id, deletedAt: null }, select: serviceSelect });
    if (!existing) throw notFound("Service not found");

    const data: Prisma.ServiceUpdateInput = {};
    if (input.name !== undefined) data.name = input.name.trim();
    if (input.frequency !== undefined) data.frequency = input.frequency;

    if (Object.keys(data).length === 0) throw badRequest("No changes provided");

    const updated = await tx.service.update({ where: { id }, data, select: serviceSelect });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "service.updated",
      entityType: "service",
      entityId: id,
      before: existing,
      after: updated,
      ip: actor.ip ?? null,
    });

    return updated;
  });
}

/** Soft delete — client services and templates may still refer to the code. */
export async function deleteService(id: string, actor: Actor): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.service.findFirst({ where: { id, deletedAt: null }, select: serviceSelect });
    if (!existing) throw notFound("Service not found");

    const deletedAt = new Date();
    await tx.service.update({ where: { id }, data: { deletedAt } });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "service.deleted",
      entityType: "service",
      entityId: id,
      before: existing,
      after: { deletedAt: deletedAt.toISOString() },
      ip: actor.ip ?? null,
    });
  });
}
