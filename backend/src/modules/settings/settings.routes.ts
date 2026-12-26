import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authorize } from "../../lib/permissions.js";
import { badRequest, notFound } from "../../middleware/error.js";
import { getAuth, requireAuth } from "../../middleware/requireAuth.js";
import * as settingsService from "./settings.service.js";

export const settingsRouter = Router();

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const timeSchema = z.string().regex(TIME_RE, "Use HH:mm (24-hour)");

const workingHoursSchema = z
  .object({
    start: timeSchema,
    end: timeSchema,
  })
  .refine((value) => !TIME_RE.test(value.start) || !TIME_RE.test(value.end) || value.start < value.end, {
    message: "Start time must be before end time",
    path: ["end"],
  });

const thresholdsSchema = z.object({
  dueSoonDays: z.number().int().min(0).max(30),
  overdueEscalateDays: z.number().int().min(0).max(60),
});

const announcementSchema = z
  .object({
    text: z.string().trim().max(500),
    from: z.iso.date().nullable(),
    to: z.iso.date().nullable(),
  })
  .refine((value) => value.from === null || value.to === null || value.from <= value.to, {
    message: '"From" must be on or before "To"',
    path: ["to"],
  });

// One value schema per setting key.
const valueSchemas: Record<settingsService.SettingKey, z.ZodType<Record<string, unknown>>> = {
  "office.working_hours": workingHoursSchema,
  "reminders.thresholds": thresholdsSchema,
  "office.announcement": announcementSchema,
};

const settingKeySchema = z.object({
  key: z.string().min(1),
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

settingsRouter.get(
  "/settings/:key",
  requireAuth,
  authorize("settings:read"),
  async (req: Request, res: Response) => {
    const { key } = parseParams(settingKeySchema, req.params);
    if (!settingsService.isSettingKey(key)) throw notFound("Setting not found");
    const setting = await settingsService.getSetting(key);
    res.status(200).json({ data: { setting } });
  },
);

settingsRouter.put(
  "/settings/:key",
  requireAuth,
  authorize("settings:manage"),
  async (req: Request, res: Response) => {
    const actor = getAuth(res).user;
    const { key } = parseParams(settingKeySchema, req.params);
    if (!settingsService.isSettingKey(key)) throw notFound("Setting not found");
    const value = parseBody(valueSchemas[key], req.body);
    const setting = await settingsService.putSetting(key, value, {
      id: actor.id,
      role: actor.role,
      ip: req.ip,
    });
    res.status(200).json({ data: { setting } });
  },
);
