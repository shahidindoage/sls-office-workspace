import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authorize } from "../../lib/permissions.js";
import { badRequest } from "../../middleware/error.js";
import { getAuth, requireAuth } from "../../middleware/requireAuth.js";
import * as remindersService from "./reminders.service.js";
import {
  createReminderSchema,
  idParamsSchema,
  outcomeSchema,
  reminderListSchema,
  updateReminderSchema,
} from "./reminders.schemas.js";

export const remindersRouter = Router();

function parse<T>(schema: z.ZodType<T>, value: unknown, message = "Invalid request"): T {
  const result = schema.safeParse(value);
  if (!result.success) throw badRequest(message, result.error.flatten());
  return result.data;
}
function actorOf(req: Request, res: Response) {
  const { user } = getAuth(res);
  return { id: user.id, role: user.role, staffId: user.staffId, ip: req.ip };
}

// Every reminder route uses requireAuth followed by its permission guard; the service shows each person only their own.

// Declared before /reminders/:id so "to-schedule" is never read as a reminder id.
remindersRouter.get("/reminders/to-schedule", requireAuth, authorize("reminder:read"), async (_req, res) => {
  res.json({ data: await remindersService.listToSchedule(actorOf(_req, res)) });
});

remindersRouter.get("/reminders", requireAuth, authorize("reminder:read"), async (req, res) => {
  const result = await remindersService.listReminders(parse(reminderListSchema, req.query), actorOf(req, res));
  res.json({ data: result.items, meta: result.meta });
});

remindersRouter.post("/reminders", requireAuth, authorize("reminder:manage"), async (req, res) => {
  res.status(201).json({ data: await remindersService.createReminder(parse(createReminderSchema, req.body), actorOf(req, res)) });
});

remindersRouter.patch("/reminders/:id", requireAuth, authorize("reminder:manage"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  res.json({ data: await remindersService.updateReminder(id, parse(updateReminderSchema, req.body), actorOf(req, res)) });
});

remindersRouter.delete("/reminders/:id", requireAuth, authorize("reminder:manage"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  await remindersService.deleteReminder(id, actorOf(req, res));
  res.status(204).end();
});

remindersRouter.post("/reminders/:id/acknowledge", requireAuth, authorize("reminder:manage"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  res.json({ data: await remindersService.acknowledgeReminder(id, actorOf(req, res)) });
});

// Completing a call reminder writes its outcome to the linked task; the task is never closed by it.
remindersRouter.post("/reminders/:id/complete", requireAuth, authorize("reminder:manage"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  const body = parse(outcomeSchema, req.body ?? {});
  res.json({ data: await remindersService.completeReminder(id, body.outcomeNote, actorOf(req, res)) });
});

remindersRouter.post("/reminders/:id/decline", requireAuth, authorize("reminder:manage"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  const body = parse(outcomeSchema, req.body ?? {});
  res.json({ data: await remindersService.declineReminder(id, body.outcomeNote, actorOf(req, res)) });
});
