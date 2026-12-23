import type { NextFunction, Request, Response } from "express";
import { prisma } from "../lib/db.js";
import { getSessionToken, hashSessionToken } from "../lib/session.js";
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
        },
      },
    },
  });

  if (!session || session.revokedAt || session.expiresAt <= new Date() || !session.user.isActive) {
    res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication required" } });
    return;
  }

  const user: AuthUser = {
    id: session.user.id,
    loginId: session.user.loginId,
    email: session.user.email,
    role: session.user.role,
    userType: session.user.userType,
    mustChangePassword: session.user.mustChangePassword,
  };

  res.locals.user = user;
  res.locals.sessionId = session.id;
  next();
}
