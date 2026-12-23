import { createHash, randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import { parseCookie, stringifySetCookie } from "cookie";
import { env, isProduction } from "../config/env.js";

const SESSION_TTL_MS = env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function sessionExpiry(from = new Date()): Date {
  return new Date(from.getTime() + SESSION_TTL_MS);
}

/** Idle timeout: a session with no activity for this long is revoked. */
export const SESSION_IDLE_MS = env.SESSION_IDLE_HOURS * 60 * 60 * 1000;

/** How often (at most) requireAuth refreshes last_seen_at, to avoid a DB write per request. */
export const LAST_SEEN_REFRESH_MS = 60_000;

export function isSessionIdle(lastSeenAt: Date, now = new Date()): boolean {
  return now.getTime() - lastSeenAt.getTime() > SESSION_IDLE_MS;
}

export function getSessionToken(req: Request): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  const cookies = parseCookie(header);
  const value = cookies[env.SESSION_COOKIE_NAME];
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function setSessionCookie(res: Response, token: string, expiresAt: Date): void {
  res.append(
    "Set-Cookie",
    stringifySetCookie({
      name: env.SESSION_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: "lax",
      secure: isProduction,
      path: "/",
      expires: expiresAt,
    }),
  );
}

export function clearSessionCookie(res: Response): void {
  res.append(
    "Set-Cookie",
    stringifySetCookie({
      name: env.SESSION_COOKIE_NAME,
      value: "",
      httpOnly: true,
      sameSite: "lax",
      secure: isProduction,
      path: "/",
      maxAge: 0,
    }),
  );
}
