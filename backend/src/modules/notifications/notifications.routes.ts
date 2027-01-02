import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authorize } from "../../lib/permissions.js";
import { badRequest } from "../../middleware/error.js";
import { getAuth, requireAuth } from "../../middleware/requireAuth.js";
import * as notificationsService from "./notifications.service.js";
import { listNotificationsSchema, notificationIdSchema, prefSchema } from "./notifications.schemas.js";

export const notificationsRouter = Router();

function parse<T>(schema: z.ZodType<T>, value: unknown, message = "Invalid request"): T {
  const result = schema.safeParse(value);
  if (!result.success) throw badRequest(message, result.error.flatten());
  return result.data;
}

/** Every route reads and changes the signed-in user's own notifications only. */
function actorOf(req: Request, res: Response): notificationsService.Actor {
  const { user } = getAuth(res);
  return { id: user.id, role: user.role, ip: req.ip };
}

notificationsRouter.get("/notifications", requireAuth, authorize("notification:read"), async (req, res) => {
  const result = await notificationsService.listNotifications(parse(listNotificationsSchema, req.query), actorOf(req, res));
  res.json({ data: result.items, meta: result.meta });
});

notificationsRouter.get("/notifications/unread-count", requireAuth, authorize("notification:read"), async (req, res) => {
  res.json({ data: { count: await notificationsService.unreadCount(actorOf(req, res)) } });
});

notificationsRouter.post("/notifications/read-all", requireAuth, authorize("notification:read"), async (req, res) => {
  res.json({ data: { updated: await notificationsService.markAllRead(actorOf(req, res)) } });
});

notificationsRouter.get("/notifications/prefs", requireAuth, authorize("notification:read"), async (req, res) => {
  res.json({ data: await notificationsService.getPrefs(actorOf(req, res)) });
});

notificationsRouter.put("/notifications/prefs", requireAuth, authorize("notification:read"), async (req, res) => {
  const pref = await notificationsService.setPref(parse(prefSchema, req.body), actorOf(req, res));
  res.json({ data: pref });
});

notificationsRouter.post("/notifications/:id/read", requireAuth, authorize("notification:read"), async (req, res) => {
  const { id } = parse(notificationIdSchema, req.params, "Invalid notification parameters");
  await notificationsService.markRead(id, actorOf(req, res));
  res.json({ data: { ok: true } });
});
