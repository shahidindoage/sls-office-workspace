import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authorize } from "../../lib/permissions.js";
import { pageQuerySchema } from "../../lib/pagination.js";
import { badRequest } from "../../middleware/error.js";
import { getAuth, requireAuth } from "../../middleware/requireAuth.js";
import * as holidaysService from "./holidays.service.js";

export const holidaysRouter = Router();

const listHolidaysSchema = pageQuerySchema.extend({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

const holidayIdSchema = z.object({
  id: z.string().uuid("Invalid holiday id"),
});

const createHolidaySchema = z.object({
  date: z.iso.date(),
  name: z.string().trim().min(1, "Name is required").max(80),
});

const updateHolidaySchema = z
  .object({
    date: z.iso.date().optional(),
    name: z.string().trim().min(1, "Name is required").max(80).optional(),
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

holidaysRouter.get(
  "/holidays",
  requireAuth,
  authorize("holiday:read"),
  async (req: Request, res: Response) => {
    const query = parseBody(listHolidaysSchema, req.query);
    const result = await holidaysService.listHolidays(query);
    res.status(200).json({ data: result.items, meta: result.meta });
  },
);

holidaysRouter.get(
  "/holidays/:id",
  requireAuth,
  authorize("holiday:read"),
  async (req: Request, res: Response) => {
    const { id } = parseParams(holidayIdSchema, req.params);
    const holiday = await holidaysService.getHolidayById(id);
    res.status(200).json({ data: { holiday } });
  },
);

holidaysRouter.post(
  "/holidays",
  requireAuth,
  authorize("holiday:manage"),
  async (req: Request, res: Response) => {
    const actor = getAuth(res).user;
    const input = parseBody(createHolidaySchema, req.body);
    const holiday = await holidaysService.createHoliday(input, {
      id: actor.id,
      role: actor.role,
      ip: req.ip,
    });
    res.status(201).json({ data: { holiday } });
  },
);

holidaysRouter.patch(
  "/holidays/:id",
  requireAuth,
  authorize("holiday:manage"),
  async (req: Request, res: Response) => {
    const actor = getAuth(res).user;
    const { id } = parseParams(holidayIdSchema, req.params);
    const input = parseBody(updateHolidaySchema, req.body);
    const holiday = await holidaysService.updateHoliday(id, input, {
      id: actor.id,
      role: actor.role,
      ip: req.ip,
    });
    res.status(200).json({ data: { holiday } });
  },
);

holidaysRouter.delete(
  "/holidays/:id",
  requireAuth,
  authorize("holiday:manage"),
  async (req: Request, res: Response) => {
    const actor = getAuth(res).user;
    const { id } = parseParams(holidayIdSchema, req.params);
    await holidaysService.deleteHoliday(id, {
      id: actor.id,
      role: actor.role,
      ip: req.ip,
    });
    res.status(200).json({ data: { ok: true } });
  },
);
