import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "../../generated/prisma/client.js";
import type { Role, UserType } from "../../generated/prisma/enums.js";
import { env, isDevelopment } from "../../config/env.js";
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

type LoginFailureReason = "wrong_password" | "wrong_mode" | "inactive";

interface LockableUser {
  id: string;
  role: Role;
  failedLoginCount: number;
  lockedUntil: Date | null;
}

function isLocked(user: LockableUser, now: Date): boolean {
  return user.lockedUntil !== null && user.lockedUntil.getTime() > now.getTime();
}

/** Best-effort audit for an event that has no surrounding business transaction. */
async function auditAuthEvent(
  user: { id: string; role: Role },
  action: string,
  after: Record<string, unknown>,
  ip?: string | null,
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorUserId: user.id,
        actorRole: user.role,
        action,
        entityType: "user",
        entityId: user.id,
        after: JSON.parse(JSON.stringify(after)) as Prisma.InputJsonValue,
        ip: ip ?? null,
      },
    });
  } catch (error) {
    logger.warn({ err: error, action, userId: user.id }, "Failed to write auth audit entry");
  }
}

/**
 * Count a failed login for an existing account. At LOGIN_MAX_FAILURES the account is
 * locked for LOGIN_LOCK_MINUTES. Failures while already locked do not extend the lock
 * (so an attacker cannot keep a victim locked out indefinitely). An expired lock
 * resets the counter before counting this failure.
 */
async function registerLoginFailure(
  user: LockableUser,
  reason: LoginFailureReason,
  ip?: string | null,
  now = new Date(),
): Promise<{ failedLoginCount: number; lockedUntil: Date | null }> {
  if (isLocked(user, now)) {
    await auditAuthEvent(user, "auth.login_failed", { reason, locked: true }, ip);
    return { failedLoginCount: user.failedLoginCount, lockedUntil: user.lockedUntil };
  }

  const lockExpired = user.lockedUntil !== null && user.lockedUntil.getTime() <= now.getTime();
  const failedLoginCount = (lockExpired ? 0 : user.failedLoginCount) + 1;
  const lockedUntil =
    failedLoginCount >= env.LOGIN_MAX_FAILURES
      ? new Date(now.getTime() + env.LOGIN_LOCK_MINUTES * 60 * 1000)
      : null;

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount, lockedUntil },
    select: { failedLoginCount: true, lockedUntil: true },
  });

  await auditAuthEvent(
    user,
    "auth.login_failed",
    { reason, failedLoginCount: updated.failedLoginCount, locked: updated.lockedUntil !== null },
    ip,
  );

  return updated;
}

export async function login(
  input: LoginInput,
  meta: { ip?: string | null; userAgent?: string | null },
): Promise<{ user: AuthenticatedUser; sessionToken: string; sessionExpiresAt: Date }> {
  const loginId = input.loginId.trim();
  const generic = () => unauthenticated("Invalid login ID, password, or login mode");
  const now = new Date();

  const user = await prisma.user.findUnique({
    where: { loginId },
  });

  // Always run exactly one Argon2 verification (real hash, or a dummy for unknown
  // users) so response timing does not reveal whether an account exists.
  const passwordOk = user
    ? await verifyPassword(user.passwordHash, input.password)
    : await verifyPassword(
        "$argon2id$v=19$m=65536,t=3,p=4$c2FsdHNhbHRzYWx0$8q4v0wX7q9m1mQm8mKq9lA",
        input.password,
      );

  const credentialsOk = !!user && user.isActive && passwordOk;
  const modeOk = !!user && user.userType === input.mode;

  if (!credentialsOk || !modeOk || !user) {
    if (user) {
      const reason: LoginFailureReason = !user.isActive
        ? "inactive"
        : !modeOk
          ? "wrong_mode"
          : "wrong_password";
      await registerLoginFailure(user, reason, meta.ip, now);
    }
    throw generic();
  }

  if (isLocked(user, now)) {
    await auditAuthEvent(user, "auth.login_locked", { lockedUntil: user.lockedUntil }, meta.ip);
    throw new AppError(
      429,
      "ACCOUNT_LOCKED",
      "This account is temporarily locked after too many failed sign-in attempts. Please try again later.",
    );
  }

  const sessionToken = generateSessionToken();
  const tokenHash = hashSessionToken(sessionToken);
  const sessionExpiresAt = sessionExpiry(now);

  let updatedUser: Awaited<ReturnType<typeof getCurrentUser>> | null = null;

  await prisma.$transaction(async (tx) => {
    await tx.session.create({
      data: {
        userId: user.id,
        tokenHash,
        ip: meta.ip ?? null,
        userAgent: meta.userAgent ?? null,
        expiresAt: sessionExpiresAt,
        lastSeenAt: now,
        createdBy: user.id,
      },
    });
    updatedUser = await tx.user.update({
      where: { id: user.id },
      data: { lastLoginAt: now, failedLoginCount: 0, lockedUntil: null },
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
    await writeAudit(tx, {
      actorUserId: user.id,
      actorRole: user.role,
      action: "auth.login",
      entityType: "user",
      entityId: user.id,
      before: { lastLoginAt: user.lastLoginAt?.toISOString() ?? null },
      after: { lastLoginAt: now.toISOString() },
      ip: meta.ip ?? null,
    });
  });

  // The transaction above always sets this; asserted for the type checker.
  const currentUser = updatedUser as Awaited<ReturnType<typeof getCurrentUser>> | null;
  if (!currentUser) throw new Error("Login transaction did not return a user");

  return { user: toAuthUser(currentUser), sessionToken, sessionExpiresAt };
}

export async function logout(sessionId: string, actor: { id: string; role: Role }): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await writeAudit(tx, { actorUserId: actor.id, actorRole: actor.role, action: "auth.logout", entityType: "session", entityId: sessionId });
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

  // Invalidate any outstanding reset tokens, then issue exactly one live token.
  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    await tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
        createdBy: user.id,
      },
    });
    // The token itself is never recorded, only that one was issued.
    await writeAudit(tx, { actorUserId: user.id, actorRole: user.role, action: "auth.password_reset.request", entityType: "user", entityId: user.id });
  });

  const resetUrl = `${env.WEB_ORIGIN.replace(/\/$/, "")}/reset-password?token=${encodeURIComponent(rawToken)}`;

  await sendMail({
    to: user.email,
    subject: "Reset your SLS Workspace password",
    text: `Use this link to reset your password (valid for 1 hour): ${resetUrl}`,
    html: `<p>Use this link to reset your password (valid for 1 hour):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
  });

  // Dev-friendly: log the link so it can be tested without real email delivery.
  // Never log live reset links outside development.
  if (isDevelopment) {
    logger.info(
      { loginId: user.loginId, resetUrl, expiresAt: expiresAt.toISOString() },
      "Password reset link generated",
    );
  }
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
