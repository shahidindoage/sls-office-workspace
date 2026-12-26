import { Prisma } from "../../generated/prisma/client.js";
import { StaffStatus, type Role } from "../../generated/prisma/enums.js";
import { writeAudit } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import { pageArgs, pageMeta, type PageQuery } from "../../lib/pagination.js";
import { badRequest, conflict, notFound } from "../../middleware/error.js";
import { requireActiveTeamLead } from "../staff/staff.service.js";

export interface TeamListQuery extends PageQuery {
  search?: string;
}

export interface CreateTeamInput {
  name: string;
  tlStaffId?: string | null;
}

export interface UpdateTeamInput {
  name?: string;
  tlStaffId?: string | null;
}

export interface Team {
  id: string;
  name: string;
  tlStaffId: string | null;
  tlName: string | null;
  tlStatus: StaffStatus | null;
  memberCount: number;
  createdAt: Date;
  updatedAt: Date;
}

type Actor = { id: string; role: Role; ip?: string | null };

const teamSelect = {
  id: true,
  name: true,
  tlStaffId: true,
  tl: { select: { fullName: true, status: true } },
  _count: { select: { members: true } },
  createdAt: true,
  updatedAt: true,
} as const;

type TeamRow = Prisma.TeamGetPayload<{ select: typeof teamSelect }>;

function toTeam(row: TeamRow): Team {
  return {
    id: row.id,
    name: row.name,
    tlStaffId: row.tlStaffId,
    tlName: row.tl?.fullName ?? null,
    tlStatus: row.tl?.status ?? null,
    memberCount: row._count.members,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Team names are unique among teams that have not been deleted. */
async function assertNameAvailable(
  tx: Prisma.TransactionClient,
  name: string,
  excludeTeamId?: string,
): Promise<void> {
  const taken = await tx.team.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      deletedAt: null,
      ...(excludeTeamId ? { id: { not: excludeTeamId } } : {}),
    },
    select: { id: true },
  });
  if (taken) throw conflict("A team with this name already exists");
}

export async function listTeams(query: TeamListQuery) {
  const where: Prisma.TeamWhereInput = { deletedAt: null };
  if (query.search) where.name = { contains: query.search, mode: "insensitive" };

  const [total, rows] = await prisma.$transaction([
    prisma.team.count({ where }),
    prisma.team.findMany({
      ...pageArgs(query),
      where,
      orderBy: { name: "asc" },
      select: teamSelect,
    }),
  ]);

  return { items: rows.map(toTeam), meta: pageMeta(total, query) };
}

export async function getTeamById(id: string): Promise<Team> {
  const row = await prisma.team.findFirst({ where: { id, deletedAt: null }, select: teamSelect });
  if (!row) throw notFound("Team not found");
  return toTeam(row);
}

export async function createTeam(input: CreateTeamInput, actor: Actor): Promise<Team> {
  const name = input.name.trim();

  return prisma.$transaction(async (tx) => {
    await assertNameAvailable(tx, name);
    if (input.tlStaffId) await requireActiveTeamLead(tx, input.tlStaffId);

    const row = await tx.team.create({
      data: { name, tlStaffId: input.tlStaffId ?? null, createdBy: actor.id },
      select: teamSelect,
    });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "team.created",
      entityType: "team",
      entityId: row.id,
      after: toTeam(row),
      ip: actor.ip ?? null,
    });

    return toTeam(row);
  });
}

export async function updateTeam(id: string, input: UpdateTeamInput, actor: Actor): Promise<Team> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.team.findFirst({ where: { id, deletedAt: null }, select: teamSelect });
    if (!existing) throw notFound("Team not found");

    const data: Prisma.TeamUpdateInput = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (name.toLowerCase() !== existing.name.toLowerCase()) await assertNameAvailable(tx, name, id);
      data.name = name;
    }
    if (input.tlStaffId !== undefined) {
      if (input.tlStaffId === null) {
        data.tl = { disconnect: true };
      } else {
        await requireActiveTeamLead(tx, input.tlStaffId);
        data.tl = { connect: { id: input.tlStaffId } };
      }
    }

    if (Object.keys(data).length === 0) throw badRequest("No changes provided");

    const updated = await tx.team.update({ where: { id }, data, select: teamSelect });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "team.updated",
      entityType: "team",
      entityId: id,
      before: toTeam(existing),
      after: toTeam(updated),
      ip: actor.ip ?? null,
    });

    return toTeam(updated);
  });
}

/** Soft delete. A team must be empty first — members keep their team in history. */
export async function deleteTeam(id: string, actor: Actor): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.team.findFirst({ where: { id, deletedAt: null }, select: teamSelect });
    if (!existing) throw notFound("Team not found");

    if (existing._count.members > 0) {
      throw conflict(
        `"${existing.name}" still has ${existing._count.members} member(s). Move them to another team first.`,
      );
    }

    const deletedAt = new Date();
    await tx.team.update({ where: { id }, data: { deletedAt } });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "team.deleted",
      entityType: "team",
      entityId: id,
      before: toTeam(existing),
      after: { deletedAt: deletedAt.toISOString() },
      ip: actor.ip ?? null,
    });
  });
}
