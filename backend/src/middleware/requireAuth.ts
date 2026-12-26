import type { NextFunction, Request, Response } from "express";
import { prisma } from "../lib/db.js";
import { getSessionToken, hashSessionToken, isSessionIdle, LAST_SEEN_REFRESH_MS } from "../lib/session.js";
import type { AuthUser } from "../lib/permissions.js";

export interface AuthedLocals {
  user: AuthUser;
  sessionId: string;
}

export function getAuth(res: Response): AuthedLocals {
  const user = res.locals.user as AuthUser | undefined;
  const sessionId = res.locals.sessionId as string | undefined;
  if (!user || !sessionId) {
    throw new Error("getAuth() called without an authenticated request");
  }
  return { user, sessionId };
}

/**
 * Loads the current session + user from the httpOnly cookie and sets res.locals.user.
 * Returns 401 when there is no valid session. Use before authorize() on protected routes.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = getSessionToken(req);
  if (!token) {
    res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication required" } });
    return;
  }

  const tokenHash = hashSessionToken(token);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          loginId: true,
          email: true,
          role: true,
          userType: true,
          isActive: true,
          mustChangePassword: true,
          staff: { select: { id: true } },
        },
      },
    },
  });

  if (!session || session.revokedAt || session.expiresAt <= new Date() || !session.user.isActive) {
    // A cookie was presented but the session is gone/expired/revoked: tell the client
    // distinctly (code SESSION_EXPIRED) so the UI can show the session-expired page.
    res.status(401).json({
      error: { code: "SESSION_EXPIRED", message: "Your session has expired. Please sign in again." },
    });
    return;
  }

  const now = new Date();

  if (isSessionIdle(session.lastSeenAt, now)) {
    await prisma.session.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: now },
    });
    res.status(401).json({
      error: { code: "SESSION_EXPIRED", message: "Your session has expired. Please sign in again." },
    });
    return;
  }

  // Refresh activity timestamp at most once a minute (sliding idle window).
  if (now.getTime() - session.lastSeenAt.getTime() > LAST_SEEN_REFRESH_MS) {
    await prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: now } });
  }

  const user: AuthUser = {
    id: session.user.id,
    loginId: session.user.loginId,
    email: session.user.email,
    role: session.user.role,
    userType: session.user.userType,
    mustChangePassword: session.user.mustChangePassword,
    staffId: session.user.staff?.id,
  };

  res.locals.user = user;
  res.locals.sessionId = session.id;

  // Accounts that must change their password may only reach the self-service
  // auth endpoints until they do (enforced server-side, not just in the UI).
  if (user.mustChangePassword) {
    const allowedSuffixes = ["/auth/me", "/auth/logout", "/auth/change-password"];
    const allowed = allowedSuffixes.some((suffix) => req.path.endsWith(suffix));
    if (!allowed) {
      res.status(403).json({
        error: {
          code: "PASSWORD_CHANGE_REQUIRED",
          message: "You must change your password before continuing.",
        },
      });
      return;
    }
  }

  next();
}
