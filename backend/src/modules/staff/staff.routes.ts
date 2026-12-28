import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authorize } from "../../lib/permissions.js";
import { pageQuerySchema } from "../../lib/pagination.js";
import { badRequest } from "../../middleware/error.js";
import { getAuth, requireAuth } from "../../middleware/requireAuth.js";
import * as staffService from "./staff.service.js";

export const staffRouter = Router();

const staffRoleSchema = z.enum(["PARTNER", "MANAGER_TL", "TEAM_MEMBER", "HR_ADMIN"]);
const staffStatusSchema = z.enum(["ACTIVE", "INACTIVE"]);

const listStaffSchema = pageQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  teamId: z.string().uuid("Invalid team id").optional(),
  role: staffRoleSchema.optional(),
  status: staffStatusSchema.optional(),
});

const staffIdSchema = z.object({
  id: z.string().uuid("Invalid staff id"),
});

const createStaffSchema = z
  .object({
    fullName: z.string().trim().min(1, "Full name is required").max(120),
    email: z.string().trim().email("A valid email is required").max(200),
    employeeCode: z.string().trim().max(40).optional(),
    phone: z.string().trim().max(20).optional(),
    role: staffRoleSchema,
    teamId: z.string().uuid("Invalid team id").optional(),
    tlStaffId: z.string().uuid("Invalid staff id").optional(),
    skills: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
    joinedOn: z.iso.date().optional(),
    createLogin: z.boolean().default(false),
    loginId: z.string().trim().min(3, "Login ID must be at least 3 characters").max(60).optional(),
    password: z.string().min(8, "Password must be at least 8 characters").max(128).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.createLogin && !value.loginId) {
      ctx.addIssue({
        code: "custom",
        path: ["loginId"],
        message: "Login ID is required when creating a login",
      });
    }
    if (value.createLogin && !value.password) {
      ctx.addIssue({
        code: "custom",
        path: ["password"],
        message: "Password is required when creating a login",
      });
    }
  });

const updateStaffSchema = z
  .object({
    fullName: z.string().trim().min(1, "Full name is required").max(120).optional(),
    email: z.string().trim().email("A valid email is required").max(200).optional(),
    employeeCode: z.string().trim().max(40).nullable().optional(),
    phone: z.string().trim().max(20).nullable().optional(),
    role: staffRoleSchema.optional(),
    teamId: z.string().uuid("Invalid team id").nullable().optional(),
    tlStaffId: z.string().uuid("Invalid staff id").nullable().optional(),
    skills: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
    joinedOn: z.iso.date().nullable().optional(),
    status: staffStatusSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided",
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

staffRouter.get(
  "/staff",
  requireAuth,
  authorize("staff:read"),
  async (req: Request, res: Response) => {
    const { user } = getAuth(res);
    const query = parseBody(listStaffSchema, req.query);
    const result = await staffService.listStaff(query, user);
    res.status(200).json({ data: result.items, meta: result.meta });
  },
);

staffRouter.get(
  "/staff/stats",
  requireAuth,
  authorize("staff:read"),
  async (_req: Request, res: Response) => {
    const stats = await staffService.staffStats();
    res.status(200).json({ data: stats });
  },
);

staffRouter.get(
  "/staff/:id",
  requireAuth,
  authorize("staff:read"),
  async (req: Request, res: Response) => {
    const { user } = getAuth(res);
    const { id } = parseParams(staffIdSchema, req.params);
    const staff = await staffService.getStaffById(id, user);
    res.status(200).json({ data: { staff } });
  },
);

staffRouter.post(
  "/staff",
  requireAuth,
  authorize("staff:manage"),
  async (req: Request, res: Response) => {
    const actor = getAuth(res).user;
    const input = parseBody(createStaffSchema, req.body);
    const staff = await staffService.createStaff(input, {
      id: actor.id,
      role: actor.role,
      ip: req.ip,
    });
    res.status(201).json({ data: { staff } });
  },
);

staffRouter.patch(
  "/staff/:id",
  requireAuth,
  authorize("staff:manage"),
  async (req: Request, res: Response) => {
    const actor = getAuth(res).user;
    const { id } = parseParams(staffIdSchema, req.params);
    const input = parseBody(updateStaffSchema, req.body);
    const staff = await staffService.updateStaff(id, input, {
      id: actor.id,
      role: actor.role,
      ip: req.ip,
    });
    res.status(200).json({ data: { staff } });
  },
);
