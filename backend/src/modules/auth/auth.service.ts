import { createHash, randomBytes } from "node:crypto";
import type { Role, UserType } from "../../generated/prisma/enums.js";
import { env } from "../../config/env.js";
import { writeAudit } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import { logger } from "../../lib/logger.js";
import { sendMail } from "../../lib/mailer.js";
import { hashPassword, verifyPassword } from "../../lib/password.js";
import { generateSessionToken, hashSessionToken, sessionExpiry } from "../../lib/session.js";
import { AppError, badRequest, unauthenticated } from "../../middleware/error.js";

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

export interface LoginInput {
  loginId: string;
  password: string;
  mode: UserType;
}

export interface AuthenticatedUser {
  id: string;
  loginId: string;
  email: string;
  role: Role;
  userType: UserType;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: Date | null;
}

function toAuthUser(user: {
  id: string;
  loginId: string;
  email: string;
  role: Role;
  userType: UserType;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: Date | null;
}): AuthenticatedUser {
  return {
    id: user.id,
    loginId: user.loginId,
    email: user.email,
    role: user.role,
    userType: user.userType,
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: user.lastLoginAt,
  };
}

export async function login(
  input: LoginInput,
  meta: { ip?: string | null; userAgent?: string | null },
): Promise<{ user: AuthenticatedUser; sessionToken: string; sessionExpiresAt: Date }> {
  const loginId = input.loginId.trim();
  const generic = () => unauthenticated("Invalid login ID, password, or login mode");

  const user = await prisma.user.findUnique({
    where: { loginId },
  });

  if (!user || !user.isActive) {
    // Perform a dummy hash comparison to reduce timing-based user enumeration.
    await verifyPassword(
      "$argon2id$v=19$m=65536,t=3,p=4$c2FsdHNhbHRzYWx0$8q4v0wX7q9m1mQm8mKq9lA",
      input.password,
    );
    throw generic();
  }

  if (user.userType !== input.mode) {
    throw generic();
  }

  const ok = await verifyPassword(user.passwordHash, input.password);
  if (!ok) {
    throw generic();
  }

  const sessionToken = generateSessionToken();
  const tokenHash = hashSessionToken(sessionToken);
  const sessionExpiresAt = sessionExpiry();

  const [, updatedUser] = await prisma.$transaction([
    prisma.session.create({
      data: {
        userId: user.id,
        tokenHash,
        ip: meta.ip ?? null,
        userAgent: meta.userAgent ?? null,
        expiresAt: sessionExpiresAt,
        createdBy: user.id,
      },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
      select: {
        id: true,
        loginId: true,
        email: true,
        role: true,
        userType: true,
        isActive: true,
        mustChangePassword: true,
        lastLoginAt: true,
      },
    }),
  ]);

  return { user: toAuthUser(updatedUser), sessionToken, sessionExpiresAt };
}

export async function logout(sessionId: string): Promise<void> {
  await prisma.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getCurrentUser(userId: string): Promise<AuthenticatedUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      loginId: true,
      email: true,
      role: true,
      userType: true,
      isActive: true,
      mustChangePassword: true,
      lastLoginAt: true,
    },
  });
  if (!user) throw unauthenticated("Authentication required");
  return toAuthUser(user);
}

export async function changePassword(
  userId: string,
  sessionId: string,
  input: { currentPassword: string; newPassword: string },
  meta: { ip?: string | null },
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.isActive) throw unauthenticated("Authentication required");

  const ok = await verifyPassword(user.passwordHash, input.currentPassword);
  if (!ok) {
    throw new AppError(400, "BAD_REQUEST", "Current password is incorrect");
  }
  if (input.currentPassword === input.newPassword) {
    throw badRequest("New password must be different from the current password");
  }

  const passwordHash = await hashPassword(input.newPassword);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash, mustChangePassword: false },
    });
    await tx.session.updateMany({
      where: { userId: user.id, revokedAt: null, id: { not: sessionId } },
      data: { revokedAt: now },
    });
    await writeAudit(tx, {
      actorUserId: user.id,
      actorRole: user.role,
      action: "user.password_changed",
      entityType: "user",
      entityId: user.id,
      before: { mustChangePassword: user.mustChangePassword },
      after: { mustChangePassword: false },
      ip: meta.ip ?? null,
    });
  });
}

function makeRawToken(): string {
  return randomBytes(32).toString("base64url");
}

function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function forgotPassword(loginIdRaw: string): Promise<void> {
  const loginId = loginIdRaw.trim();
  const user = await prisma.user.findUnique({ where: { loginId } });

  // Always return success to avoid user enumeration.
  if (!user || !user.isActive) {
    return;
  }

  const rawToken = makeRawToken();
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
      createdBy: user.id,
    },
  });

  const resetUrl = `${env.WEB_ORIGIN.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(rawToken)}`;

  await sendMail({
    to: user.email,
    subject: "Reset your SLS Workspace password",
    text: `Use this link to reset your password (valid for 1 hour): ${resetUrl}`,
    html: `<p>Use this link to reset your password (valid for 1 hour):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
  });

  // Dev-friendly: log the link so it can be tested without real email delivery.
  logger.info(
    { loginId: user.loginId, resetUrl, expiresAt: expiresAt.toISOString() },
    "Password reset link generated",
  );
}

export async function resetPassword(input: { token: string; newPassword: string }): Promise<void> {
  const tokenHash = hashResetToken(input.token);
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!record || record.usedAt || record.expiresAt <= new Date() || !record.user.isActive) {
    throw badRequest("This reset link is invalid or has expired");
  }

  const passwordHash = await hashPassword(input.newPassword);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: now },
    });
    await tx.passwordResetToken.updateMany({
      where: { userId: record.userId, usedAt: null, id: { not: record.id } },
      data: { usedAt: now },
    });
    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash, mustChangePassword: false },
    });
    await tx.session.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: now },
    });
    await writeAudit(tx, {
      actorUserId: record.userId,
      actorRole: record.user.role,
      action: "user.password_reset",
      entityType: "user",
      entityId: record.userId,
      before: { mustChangePassword: record.user.mustChangePassword },
      after: { mustChangePassword: false, passwordResetAt: now.toISOString() },
      ip: null,
    });
  });
}
