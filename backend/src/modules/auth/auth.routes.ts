import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth, getAuth } from "../../middleware/requireAuth.js";
import { badRequest } from "../../middleware/error.js";
import { clearSessionCookie, setSessionCookie } from "../../lib/session.js";
import { rateLimit } from "../../lib/rateLimit.js";
import * as authService from "./auth.service.js";

export const authRouter = Router();

const FIFTEEN_MINUTES = 15 * 60 * 1000;
// IP-level backstops (per-account lockout lives in auth.service). Generous enough
// for a shared office IP, tight enough to blunt automated guessing.
const loginLimiter = rateLimit({ windowMs: FIFTEEN_MINUTES, max: 30 });
const forgotPasswordLimiter = rateLimit({ windowMs: FIFTEEN_MINUTES, max: 5 });
const resetPasswordLimiter = rateLimit({ windowMs: FIFTEEN_MINUTES, max: 10 });

const loginSchema = z.object({
  loginId: z.string().trim().min(1, "Login ID is required"),
  password: z.string().min(1, "Password is required"),
  // Spec values are lowercase ("staff" | "client"); accept uppercase too.
  mode: z
    .enum(["staff", "client", "STAFF", "CLIENT"])
    .transform((v) => v.toUpperCase() as "STAFF" | "CLIENT"),
});

const forgotPasswordSchema = z.object({
  loginId: z.string().trim().min(1, "Login ID is required"),
});

const resetPasswordSchema = z.object({
  token: z.string().min(1, "Reset token is required"),
  newPassword: z.string().min(8, "New password must be at least 8 characters"),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(8, "New password must be at least 8 characters"),
});

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw badRequest("Invalid request", result.error.flatten());
  }
  return result.data;
}

authRouter.post("/auth/login", loginLimiter, async (req: Request, res: Response) => {
  const input = parseBody(loginSchema, req.body);
  const result = await authService.login(input, {
    ip: req.ip,
    userAgent: req.header("user-agent") ?? null,
  });

  setSessionCookie(res, result.sessionToken, result.sessionExpiresAt);
  res.status(200).json({ data: { user: result.user } });
});

authRouter.post("/auth/logout", requireAuth, async (_req: Request, res: Response) => {
  const { sessionId, user } = getAuth(res);
  await authService.logout(sessionId, { id: user.id, role: user.role });
  clearSessionCookie(res);
  res.status(200).json({ data: { ok: true } });
});

authRouter.get("/auth/me", requireAuth, async (_req: Request, res: Response) => {
  const { user } = getAuth(res);
  const fresh = await authService.getCurrentUser(user.id);
  res.status(200).json({ data: { user: fresh } });
});

authRouter.post("/auth/change-password", requireAuth, async (req: Request, res: Response) => {
  const { user, sessionId } = getAuth(res);
  const input = parseBody(changePasswordSchema, req.body);
  await authService.changePassword(user.id, sessionId, input, { ip: req.ip });
  res.status(200).json({ data: { ok: true } });
});

authRouter.post("/auth/forgot-password", forgotPasswordLimiter, async (req: Request, res: Response) => {
  const input = parseBody(forgotPasswordSchema, req.body);
  await authService.forgotPassword(input.loginId);
  res.status(200).json({
    data: {
      ok: true,
      message: "If that account exists, a reset link has been sent.",
    },
  });
});

authRouter.post("/auth/reset-password", resetPasswordLimiter, async (req: Request, res: Response) => {
  const input = parseBody(resetPasswordSchema, req.body);
  await authService.resetPassword(input);
  clearSessionCookie(res);
  res.status(200).json({
    data: {
      ok: true,
      message: "Password has been reset. Please sign in with your new password.",
    },
  });
});
