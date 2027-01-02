import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authorize } from "../../lib/permissions.js";
import { badRequest } from "../../middleware/error.js";
import { getAuth, requireAuth } from "../../middleware/requireAuth.js";
import * as myDayService from "./myday.service.js";
import {
  createBlockSchema,
  idParamsSchema,
  manualSessionSchema,
  myDayQuerySchema,
  timerStartSchema,
  updateBlockSchema,
  workloadQuerySchema,
} from "./myday.schemas.js";

export const myDayRouter = Router();

function parse<T>(schema: z.ZodType<T>, value: unknown, message = "Invalid request"): T {
  const result = schema.safeParse(value);
  if (!result.success) throw badRequest(message, result.error.flatten());
  return result.data;
}
function actorOf(req: Request, res: Response) {
  const { user } = getAuth(res);
  return { id: user.id, role: user.role, staffId: user.staffId, ip: req.ip };
}

// Every My Day route uses requireAuth followed by its permission guard; who may see whose plan is in the service.

myDayRouter.get("/my-day", requireAuth, authorize("myday:read"), async (req, res) => {
  res.json({ data: await myDayService.getMyDay(parse(myDayQuerySchema, req.query), actorOf(req, res)) });
});

myDayRouter.get("/attention", requireAuth, authorize("myday:read"), async (req, res) => {
  res.json({ data: await myDayService.getAttention(actorOf(req, res)) });
});

myDayRouter.get("/workload", requireAuth, authorize("myday:read"), async (req, res) => {
  res.json({ data: await myDayService.getWorkload(parse(workloadQuerySchema, req.query), actorOf(req, res)) });
});

myDayRouter.post("/plan-blocks", requireAuth, authorize("myday:update"), async (req, res) => {
  res.status(201).json({ data: await myDayService.createBlock(parse(createBlockSchema, req.body), actorOf(req, res)) });
});

myDayRouter.patch("/plan-blocks/:id", requireAuth, authorize("myday:update"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  res.json({ data: await myDayService.updateBlock(id, parse(updateBlockSchema, req.body), actorOf(req, res)) });
});

myDayRouter.delete("/plan-blocks/:id", requireAuth, authorize("myday:update"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  await myDayService.deleteBlock(id, actorOf(req, res));
  res.status(204).end();
});

myDayRouter.get("/timer", requireAuth, authorize("myday:read"), async (req, res) => {
  res.json({ data: await myDayService.runningSession(actorOf(req, res)) });
});

// One running timer per staff member: the service refuses a second start.
myDayRouter.post("/timer/start", requireAuth, authorize("myday:update"), async (req, res) => {
  res.status(201).json({ data: await myDayService.startTimer(parse(timerStartSchema, req.body), actorOf(req, res)) });
});

myDayRouter.post("/timer/stop", requireAuth, authorize("myday:update"), async (req, res) => {
  res.json({ data: await myDayService.stopTimer(actorOf(req, res)) });
});

myDayRouter.post("/time-sessions", requireAuth, authorize("myday:update"), async (req, res) => {
  res.status(201).json({ data: await myDayService.addManualSession(parse(manualSessionSchema, req.body), actorOf(req, res)) });
});

myDayRouter.get("/proposals", requireAuth, authorize("myday:read"), async (req, res) => {
  res.json({ data: await myDayService.listProposals(actorOf(req, res)) });
});

myDayRouter.post("/proposals/:id/accept", requireAuth, authorize("myday:update"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  res.json({ data: await myDayService.decideProposal(id, true, actorOf(req, res)) });
});

myDayRouter.post("/proposals/:id/decline", requireAuth, authorize("myday:update"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  res.json({ data: await myDayService.decideProposal(id, false, actorOf(req, res)) });
});
