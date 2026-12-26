import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authorize } from "../../lib/permissions.js";
import { pageQuerySchema } from "../../lib/pagination.js";
import { badRequest } from "../../middleware/error.js";
import { getAuth, requireAuth } from "../../middleware/requireAuth.js";
import * as servicesService from "./services.service.js";

export const servicesRouter = Router();

const listServicesSchema = pageQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
});

const serviceIdSchema = z.object({
  id: z.string().uuid("Invalid service id"),
});

const createServiceSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9_]{0,19}$/, "Use 1–20 letters, digits or underscores, starting with a letter"),
  name: z.string().trim().min(1, "Name is required").max(80),
  frequency: z.enum(["MONTHLY", "QUARTERLY", "YEARLY", "ADHOC"]),
});

const updateServiceSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(80).optional(),
    frequency: z.enum(["MONTHLY", "QUARTERLY", "YEARLY", "ADHOC"]).optional(),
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

servicesRouter.get(
  "/services",
  requireAuth,
  authorize("service:read"),
  async (req: Request, res: Response) => {
    const query = parseBody(listServicesSchema, req.query);
    const result = await servicesService.listServices(query);
    res.status(200).json({ data: result.items, meta: result.meta });
  },
);

servicesRouter.get(
  "/services/:id",
  requireAuth,
  authorize("service:read"),
  async (req: Request, res: Response) => {
    const { id } = parseParams(serviceIdSchema, req.params);
    const service = await servicesService.getServiceById(id);
    res.status(200).json({ data: { service } });
  },
);

servicesRouter.post(
  "/services",
  requireAuth,
  authorize("service:manage"),
  async (req: Request, res: Response) => {
    const actor = getAuth(res).user;
    const input = parseBody(createServiceSchema, req.body);
    const service = await servicesService.createService(input, {
      id: actor.id,
      role: actor.role,
      ip: req.ip,
    });
    res.status(201).json({ data: { service } });
  },
);

servicesRouter.patch(
  "/services/:id",
  requireAuth,
  authorize("service:manage"),
  async (req: Request, res: Response) => {
    const actor = getAuth(res).user;
    const { id } = parseParams(serviceIdSchema, req.params);
    const input = parseBody(updateServiceSchema, req.body);
    const service = await servicesService.updateService(id, input, {
      id: actor.id,
      role: actor.role,
      ip: req.ip,
    });
    res.status(200).json({ data: { service } });
  },
);

servicesRouter.delete(
  "/services/:id",
  requireAuth,
  authorize("service:manage"),
  async (req: Request, res: Response) => {
    const actor = getAuth(res).user;
    const { id } = parseParams(serviceIdSchema, req.params);
    await servicesService.deleteService(id, {
      id: actor.id,
      role: actor.role,
      ip: req.ip,
    });
    res.status(200).json({ data: { ok: true } });
  },
);
