import { Prisma } from "../../generated/prisma/client.js";
import type { Role, UserType } from "../../generated/prisma/enums.js";
import { writeAudit } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import { hashPassword } from "../../lib/password.js";
import { badRequest, conflict, notFound } from "../../middleware/error.js";
import { pageArgs, pageMeta, type PageQuery } from "../../lib/pagination.js";

export interface CreateUserInput {
  loginId: string;
  email: string;
  role: Role;
  userType: UserType;
  password: string;
}

export interface UpdateUserInput {
  loginId?: string;
  email?: string;
  role?: Role;
  userType?: UserType;
  isActive?: boolean;
}

const userSelect = {
  id: true,
  loginId: true,
  email: true,
  role: true,
  userType: true,
  isActive: true,
  mustChangePassword: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  createdBy: true,
} as const;

function isUniqueConstraintError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

export async function listUsers(query: PageQuery) {
  const [total, items] = await prisma.$transaction([
    prisma.user.count(),
    prisma.user.findMany({
      ...pageArgs(query),
      orderBy: [{ createdAt: "desc" }],
      select: userSelect,
    }),
  ]);

  return { items, meta: pageMeta(total, query) };
}

export async function getUserById(id: string) {
  const user = await prisma.user.findUnique({ where: { id }, select: userSelect });
  if (!user) throw notFound("User not found");
  return user;
}

export async function createUser(
  input: CreateUserInput,
  actor: { id: string; role: Role; ip?: string | null },
) {
  const loginId = input.loginId.trim();
  const email = input.email.trim().toLowerCase();

  if (!loginId) throw badRequest("Login ID is required");

  const passwordHash = await hashPassword(input.password);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          loginId,
          email,
          role: input.role,
          userType: input.userType,
          passwordHash,
          mustChangePassword: true,
          isActive: true,
          createdBy: actor.id,
        },
        select: userSelect,
      });

      await writeAudit(tx, {
        actorUserId: actor.id,
        actorRole: actor.role,
        action: "user.created",
        entityType: "user",
        entityId: user.id,
        after: {
          loginId: user.loginId,
          email: user.email,
          role: user.role,
          userType: user.userType,
          isActive: user.isActive,
          mustChangePassword: user.mustChangePassword,
        },
        ip: actor.ip ?? null,
      });

      return user;
    });

    return created;
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw conflict("A user with this login ID already exists");
    }
    throw err;
  }
}

export async function updateUser(
  id: string,
  input: UpdateUserInput,
  actor: { id: string; role: Role; ip?: string | null },
) {
  const existing = await prisma.user.findUnique({ where: { id }, select: userSelect });
  if (!existing) throw notFound("User not found");

  const data: Prisma.UserUpdateInput = {};
  if (input.loginId !== undefined) data.loginId = input.loginId.trim();
  if (input.email !== undefined) data.email = input.email.trim().toLowerCase();
  if (input.role !== undefined) data.role = input.role;
  if (input.userType !== undefined) data.userType = input.userType;
  if (input.isActive !== undefined) data.isActive = input.isActive;

  if (Object.keys(data).length === 0) {
    throw badRequest("No changes provided");
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data,
        select: userSelect,
      });

      // If the account is deactivated, revoke active sessions.
      if (input.isActive === false && existing.isActive === true) {
        await tx.session.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await writeAudit(tx, {
        actorUserId: actor.id,
        actorRole: actor.role,
        action: "user.updated",
        entityType: "user",
        entityId: user.id,
        before: {
          loginId: existing.loginId,
          email: existing.email,
          role: existing.role,
          userType: existing.userType,
          isActive: existing.isActive,
        },
        after: {
          loginId: user.loginId,
          email: user.email,
          role: user.role,
          userType: user.userType,
          isActive: user.isActive,
        },
        ip: actor.ip ?? null,
      });

      return user;
    });

    return updated;
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw conflict("A user with this login ID already exists");
    }
    throw err;
  }
}

export async function adminResetPassword(
  id: string,
  newPassword: string,
  actor: { id: string; role: Role; ip?: string | null },
) {
  const existing = await prisma.user.findUnique({
    where: { id },
    select: { id: true, loginId: true, role: true, isActive: true, mustChangePassword: true },
  });
  if (!existing) throw notFound("User not found");

  const passwordHash = await hashPassword(newPassword);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: { passwordHash, mustChangePassword: true },
    });
    await tx.session.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: now },
    });
    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "user.password_admin_reset",
      entityType: "user",
      entityId: id,
      before: { mustChangePassword: existing.mustChangePassword },
      after: { mustChangePassword: true, sessionsRevoked: true },
      ip: actor.ip ?? null,
    });
  });

  return { ok: true as const };
}
