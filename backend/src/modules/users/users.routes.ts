import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authorize } from "../../lib/permissions.js";
import { pageQuerySchema } from "../../lib/pagination.js";
import { badRequest } from "../../middleware/error.js";
import { getAuth, requireAuth } from "../../middleware/requireAuth.js";
import * as usersService from "./users.service.js";

export const usersRouter = Router();

const createUserSchema = z.object({
  loginId: z.string().trim().min(3, "Login ID must be at least 3 characters"),
  email: z.string().trim().email("A valid email is required"),
  role: z.enum(["PARTNER", "MANAGER_TL", "TEAM_MEMBER", "HR_ADMIN", "CLIENT", "CLIENT_REP"]),
  userType: z.enum(["STAFF", "CLIENT"]),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const updateUserSchema = z
  .object({
    loginId: z.string().trim().min(3, "Login ID must be at least 3 characters").optional(),
    email: z.string().trim().email("A valid email is required").optional(),
    role: z.enum(["PARTNER", "MANAGER_TL", "TEAM_MEMBER", "HR_ADMIN", "CLIENT", "CLIENT_REP"]).optional(),
    userType: z.enum(["STAFF", "CLIENT"]).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided",
  });

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8, "Password must be at least 8 characters"),
});

const userIdSchema = z.object({
  id: z.string().uuid("Invalid user id"),
});

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw badRequest("Invalid request", result.error.flatten());
  }
  return result.data;
}

function parseParams<T>(schema: z.ZodType<T>, params: unknown): T {
  const result = schema.safeParse(params);
  if (!result.success) {
    throw badRequest("Invalid request parameters", result.error.flatten());
  }
  return result.data;
}

usersRouter.get(
  "/users",
  requireAuth,
  authorize("user:read"),
  async (req: Request, res: Response) => {
    const query = parseBody(pageQuerySchema, req.query);
    const result = await usersService.listUsers(query);
    res.status(200).json({ data: result.items, meta: result.meta });
  },
);

usersRouter.get(
  "/users/:id",
  requireAuth,
  authorize("user:read"),
  async (req: Request, res: Response) => {
    const { id } = parseParams(userIdSchema, req.params);
    const user = await usersService.getUserById(id);
    res.status(200).json({ data: { user } });
  },
);

usersRouter.post(
  "/users",
  requireAuth,
  authorize("user:manage"),
  async (req: Request, res: Response) => {
    const actor = getAuth(res).user;
    const input = parseBody(createUserSchema, req.body);
    const user = await usersService.createUser(input, {
      id: actor.id,
      role: actor.role,
      ip: req.ip,
    });
    res.status(201).json({ data: { user } });
  },
);

usersRouter.patch(
  "/users/:id",
  requireAuth,
  authorize("user:manage"),
  async (req: Request, res: Response) => {
    const actor = getAuth(res).user;
    const { id } = parseParams(userIdSchema, req.params);
    const input = parseBody(updateUserSchema, req.body);
    const user = await usersService.updateUser(id, input, {
      id: actor.id,
      role: actor.role,
      ip: req.ip,
    });
    res.status(200).json({ data: { user } });
  },
);

usersRouter.post(
  "/users/:id/reset-password",
  requireAuth,
  authorize("user:manage"),
  async (req: Request, res: Response) => {
    const actor = getAuth(res).user;
    const { id } = parseParams(userIdSchema, req.params);
    const input = parseBody(resetPasswordSchema, req.body);
    const result = await usersService.adminResetPassword(id, input.newPassword, {
      id: actor.id,
      role: actor.role,
      ip: req.ip,
    });
    res.status(200).json({ data: result });
  },
);
