import { Prisma } from "../../generated/prisma/client.js";
import { StaffStatus, type Role } from "../../generated/prisma/enums.js";
import { writeAudit } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import { pageArgs, pageMeta, type PageQuery } from "../../lib/pagination.js";
import { hashPassword } from "../../lib/password.js";
import { dateKey, parseDateKey } from "../../lib/time.js";
import { badRequest, conflict, notFound } from "../../middleware/error.js";

/** Staff roles only — CLIENT / CLIENT_REP logins never have a staff record. */
export const STAFF_ROLES = [
  "PARTNER",
  "MANAGER_TL",
  "TEAM_MEMBER",
  "HR_ADMIN",
] as const satisfies readonly Role[];
export type StaffRole = (typeof STAFF_ROLES)[number];

// Only a Partner or a Manager (TL) can lead a team or be someone's reporting TL.
const TEAM_LEAD_ROLES: Role[] = ["PARTNER", "MANAGER_TL"];

export interface StaffListQuery extends PageQuery {
  search?: string;
  teamId?: string;
  role?: StaffRole;
  status?: StaffStatus;
}

export interface CreateStaffInput {
  fullName: string;
  email: string;
  employeeCode?: string;
  phone?: string;
  role: StaffRole;
  teamId?: string;
  tlStaffId?: string;
  skills: string[];
  joinedOn?: string;
  createLogin: boolean;
  loginId?: string;
  password?: string;
}

export interface UpdateStaffInput {
  fullName?: string;
  email?: string;
  employeeCode?: string | null;
  phone?: string | null;
  role?: StaffRole;
  teamId?: string | null;
  tlStaffId?: string | null;
  skills?: string[];
  joinedOn?: string | null;
  status?: StaffStatus;
}

/** What every staff role sees. Team Members get only this. */
export interface StaffRecord {
  id: string;
  fullName: string;
  role: Role;
  status: StaffStatus;
  teamId: string | null;
  teamName: string | null;
}

/** Full record — Partner, Manager (TL) and HR & Admin. */
export interface StaffDetails extends StaffRecord {
  employeeCode: string | null;
  email: string;
  phone: string | null;
  tlStaffId: string | null;
  tlName: string | null;
  skills: string[];
  joinedOn: string | null;
  loginId: string | null;
  loginActive: boolean | null;
  createdAt: Date;
  updatedAt: Date;
}

type Actor = { id: string; role: Role; ip?: string | null };

const staffSelect = {
  id: true,
  employeeCode: true,
  fullName: true,
  email: true,
  phone: true,
  role: true,
  teamId: true,
  team: { select: { name: true } },
  tlStaffId: true,
  tl: { select: { fullName: true } },
  skills: true,
  status: true,
  joinedOn: true,
  userId: true,
  user: { select: { id: true, loginId: true, isActive: true } },
  createdAt: true,
  updatedAt: true,
} as const;

type StaffRow = Prisma.StaffGetPayload<{ select: typeof staffSelect }>;

function isUniqueConstraintError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

function toRecord(row: StaffRow): StaffRecord {
  return {
    id: row.id,
    fullName: row.fullName,
    role: row.role,
    status: row.status,
    teamId: row.teamId,
    teamName: row.team?.name ?? null,
  };
}

function toDetails(row: StaffRow): StaffDetails {
  return {
    ...toRecord(row),
    employeeCode: row.employeeCode,
    email: row.email,
    phone: row.phone,
    tlStaffId: row.tlStaffId,
    tlName: row.tl?.fullName ?? null,
    skills: row.skills,
    joinedOn: row.joinedOn ? dateKey(row.joinedOn) : null,
    loginId: row.user?.loginId ?? null,
    loginActive: row.user?.isActive ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The editable fields, for audit before/after. */
function snapshot(row: StaffRow) {
  return {
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    employeeCode: row.employeeCode,
    role: row.role,
    teamId: row.teamId,
    tlStaffId: row.tlStaffId,
    skills: row.skills,
    status: row.status,
    joinedOn: row.joinedOn ? dateKey(row.joinedOn) : null,
  };
}

/**
 * A team-lead reference (team TL or reporting TL) must point at an ACTIVE
 * Partner or Manager (TL). Inactive staff are never offered or accepted.
 */
export async function requireActiveTeamLead(
  tx: Prisma.TransactionClient,
  staffId: string,
): Promise<void> {
  const tl = await tx.staff.findFirst({
    where: { id: staffId, status: StaffStatus.ACTIVE, role: { in: TEAM_LEAD_ROLES } },
    select: { id: true },
  });
  if (!tl) throw badRequest("Team lead must be an active Partner or Manager (TL)");
}

async function requireLiveTeam(tx: Prisma.TransactionClient, teamId: string): Promise<void> {
  const team = await tx.team.findFirst({
    where: { id: teamId, deletedAt: null },
    select: { id: true },
  });
  if (!team) throw notFound("Team not found");
}

async function requireFreeEmployeeCode(
  tx: Prisma.TransactionClient,
  employeeCode: string,
  excludeStaffId?: string,
): Promise<void> {
  const taken = await tx.staff.findUnique({ where: { employeeCode }, select: { id: true } });
  if (taken && taken.id !== excludeStaffId) throw conflict("Employee code is already in use");
}

export async function listStaff(query: StaffListQuery, actor: { role: Role }) {
  // Team Members see names only: the extra fields are never sent to them.
  const limited = actor.role === "TEAM_MEMBER";

  const where: Prisma.StaffWhereInput = {};
  if (query.teamId) where.teamId = query.teamId;
  if (query.role) where.role = query.role;
  if (query.status) where.status = query.status;
  if (query.search) {
    const search = { contains: query.search, mode: "insensitive" } as const;
    where.OR = [
      { fullName: search },
      ...(limited ? [] : [{ email: search }, { employeeCode: search }]),
    ];
  }

  const [total, rows] = await prisma.$transaction([
    prisma.staff.count({ where }),
    prisma.staff.findMany({
      ...pageArgs(query),
      where,
      orderBy: [{ fullName: "asc" }],
      select: staffSelect,
    }),
  ]);

  return {
    items: rows.map((row) => (limited ? toRecord(row) : toDetails(row))),
    meta: pageMeta(total, query),
  };
}

/** Counts for the Staff page stat cards. Same visibility as listStaff; respects the same scoping (none — directory is firm-wide). */
export async function staffStats() {
  const [total, active, inactive, namedTeams] = await Promise.all([
    prisma.staff.count(),
    prisma.staff.count({ where: { status: StaffStatus.ACTIVE } }),
    prisma.staff.count({ where: { status: StaffStatus.INACTIVE } }),
    prisma.team.count({ where: { deletedAt: null, members: { some: {} } } }),
  ]);
  return { total, active, inactive, namedTeams };
}

export async function getStaffById(id: string, actor: { role: Role }) {
  const row = await prisma.staff.findUnique({ where: { id }, select: staffSelect });
  if (!row) throw notFound("Staff member not found");
  return actor.role === "TEAM_MEMBER" ? toRecord(row) : toDetails(row);
}

export async function createStaff(input: CreateStaffInput, actor: Actor): Promise<StaffDetails> {
  const email = input.email.trim().toLowerCase();
  const employeeCode = input.employeeCode?.trim() || undefined;
  const loginId = input.createLogin ? input.loginId?.trim() : undefined;
  const passwordHash = input.password ? await hashPassword(input.password) : null;

  try {
    return await prisma.$transaction(async (tx) => {
      if (input.teamId) await requireLiveTeam(tx, input.teamId);
      if (input.tlStaffId) await requireActiveTeamLead(tx, input.tlStaffId);
      if (employeeCode) await requireFreeEmployeeCode(tx, employeeCode);

      // The linked login is created in the same transaction as the staff record.
      let login: { id: string; loginId: string } | null = null;
      if (input.createLogin) {
        if (!loginId || !passwordHash) {
          throw badRequest("Login ID and password are required to create a login");
        }
        const taken = await tx.user.findUnique({ where: { loginId }, select: { id: true } });
        if (taken) throw conflict("A user with this login ID already exists");

        login = await tx.user.create({
          data: {
            loginId,
            email,
            role: input.role,
            userType: "STAFF",
            passwordHash,
            mustChangePassword: true,
            createdBy: actor.id,
          },
          select: { id: true, loginId: true },
        });

        await writeAudit(tx, {
          actorUserId: actor.id,
          actorRole: actor.role,
          action: "user.created",
          entityType: "user",
          entityId: login.id,
          after: { loginId, email, role: input.role, userType: "STAFF", mustChangePassword: true },
          ip: actor.ip ?? null,
        });
      }

      const created = await tx.staff.create({
        data: {
          userId: login?.id ?? null,
          employeeCode,
          fullName: input.fullName.trim(),
          email,
          phone: input.phone?.trim() || null,
          role: input.role,
          teamId: input.teamId ?? null,
          tlStaffId: input.tlStaffId ?? null,
          skills: input.skills,
          joinedOn: input.joinedOn ? parseDateKey(input.joinedOn) : null,
          createdBy: actor.id,
        },
        select: staffSelect,
      });

      await writeAudit(tx, {
        actorUserId: actor.id,
        actorRole: actor.role,
        action: "staff.created",
        entityType: "staff",
        entityId: created.id,
        after: snapshot(created),
        ip: actor.ip ?? null,
      });

      return toDetails(created);
    });
  } catch (err) {
    if (isUniqueConstraintError(err)) throw conflict("Employee code or login ID is already in use");
    throw err;
  }
}

export async function updateStaff(id: string, input: UpdateStaffInput, actor: Actor): Promise<StaffDetails> {
  const nextEmail = input.email?.trim().toLowerCase();

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.staff.findUnique({ where: { id }, select: staffSelect });
      if (!existing) throw notFound("Staff member not found");

      const data: Prisma.StaffUpdateInput = {};
      if (input.fullName !== undefined) data.fullName = input.fullName.trim();
      if (nextEmail !== undefined) data.email = nextEmail;
      if (input.employeeCode !== undefined) data.employeeCode = input.employeeCode?.trim() || null;
      if (input.phone !== undefined) data.phone = input.phone?.trim() || null;
      if (input.role !== undefined) data.role = input.role;
      if (input.skills !== undefined) data.skills = input.skills;
      if (input.joinedOn !== undefined) data.joinedOn = input.joinedOn ? parseDateKey(input.joinedOn) : null;
      if (input.status !== undefined) data.status = input.status;

      if (input.teamId !== undefined) {
        if (input.teamId === null) {
          data.team = { disconnect: true };
        } else {
          await requireLiveTeam(tx, input.teamId);
          data.team = { connect: { id: input.teamId } };
        }
      }

      if (input.tlStaffId !== undefined) {
        if (input.tlStaffId === null) {
          data.tl = { disconnect: true };
        } else {
          if (input.tlStaffId === id) throw badRequest("A staff member cannot report to themselves");
          await requireActiveTeamLead(tx, input.tlStaffId);
          data.tl = { connect: { id: input.tlStaffId } };
        }
      }

      const nextEmployeeCode =
        input.employeeCode === undefined ? undefined : input.employeeCode?.trim() || null;
      if (nextEmployeeCode !== undefined && nextEmployeeCode !== (existing.employeeCode ?? null)) {
        if (nextEmployeeCode) await requireFreeEmployeeCode(tx, nextEmployeeCode, id);
      }

      const statusChanged = input.status !== undefined && input.status !== existing.status;
      if (statusChanged && input.status === StaffStatus.INACTIVE && existing.userId === actor.id) {
        throw badRequest("You cannot deactivate your own account");
      }

      if (Object.keys(data).length === 0) throw badRequest("No changes provided");

      await tx.staff.update({ where: { id }, data });

      // Keep the linked login in step: role, email and sign-in access follow the staff record.
      if (existing.userId) {
        const userData: Prisma.UserUpdateInput = {};
        if (input.role !== undefined && input.role !== existing.role) userData.role = input.role;
        if (nextEmail !== undefined && nextEmail !== existing.email) userData.email = nextEmail;
        if (statusChanged) userData.isActive = input.status === StaffStatus.ACTIVE;

        if (Object.keys(userData).length > 0) {
          const user = await tx.user.update({
            where: { id: existing.userId },
            data: userData,
            select: { role: true, email: true, isActive: true },
          });
          await writeAudit(tx, {
            actorUserId: actor.id,
            actorRole: actor.role,
            action: "user.updated",
            entityType: "user",
            entityId: existing.userId,
            before: {
              role: existing.role,
              email: existing.email,
              isActive: existing.user?.isActive ?? null,
            },
            after: user,
            ip: actor.ip ?? null,
          });
        }

        // Deactivating staff signs them out right away.
        if (statusChanged && input.status === StaffStatus.INACTIVE) {
          await tx.session.updateMany({
            where: { userId: existing.userId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
      }

      // Read back only after the login sync, so `loginActive` reflects this change too.
      const updated = await tx.staff.findUniqueOrThrow({ where: { id }, select: staffSelect });

      await writeAudit(tx, {
        actorUserId: actor.id,
        actorRole: actor.role,
        action: statusChanged
          ? input.status === StaffStatus.INACTIVE
            ? "staff.deactivated"
            : "staff.reactivated"
          : "staff.updated",
        entityType: "staff",
        entityId: updated.id,
        before: snapshot(existing),
        after: snapshot(updated),
        ip: actor.ip ?? null,
      });

      return toDetails(updated);
    });
  } catch (err) {
    if (isUniqueConstraintError(err)) throw conflict("Employee code is already in use");
    throw err;
  }
}
