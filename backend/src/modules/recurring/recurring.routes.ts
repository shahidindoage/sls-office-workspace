import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authorize } from "../../lib/permissions.js";
import { badRequest } from "../../middleware/error.js";
import { getAuth, requireAuth } from "../../middleware/requireAuth.js";
import * as recurringService from "./recurring.service.js";
import {
  checkpointParamsSchema,
  createQuerySchema,
  createTemplateSchema,
  customCheckpointSchema,
  evidenceSchema,
  generateSchema,
  idParamsSchema,
  queryListSchema,
  reasonSchema,
  recurringListSchema,
  updateCheckpointSchema,
} from "./recurring.schemas.js";

export const recurringRouter = Router();

function parse<T>(schema: z.ZodType<T>, value: unknown, message = "Invalid request"): T {
  const result = schema.safeParse(value);
  if (!result.success) throw badRequest(message, result.error.flatten());
  return result.data;
}
function actorOf(req: Request, res: Response) {
  const { user } = getAuth(res);
  return { id: user.id, role: user.role, staffId: user.staffId, ip: req.ip };
}

// Every recurring route uses requireAuth followed by its permission guard.

// --- Templates (checklists) -------------------------------------------------------------------

recurringRouter.get("/recurring-templates", requireAuth, authorize("recurring:read"), async (_req, res) => {
  res.json({ data: await recurringService.listTemplates() });
});

recurringRouter.post("/recurring-templates", requireAuth, authorize("template:manage"), async (req, res) => {
  res.status(201).json({ data: await recurringService.createTemplate(parse(createTemplateSchema, req.body), actorOf(req, res)) });
});

recurringRouter.post("/recurring-templates/:id/activate", requireAuth, authorize("template:manage"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  res.json({ data: await recurringService.activateTemplate(id, actorOf(req, res)) });
});

recurringRouter.delete("/recurring-templates/:id", requireAuth, authorize("template:manage"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  await recurringService.deleteTemplate(id, actorOf(req, res));
  res.status(204).end();
});

// --- Records ----------------------------------------------------------------------------------

// Declared before /recurring/:id so "generate" is never read as a record id.
recurringRouter.post("/recurring/generate", requireAuth, authorize("recurring:generate"), async (req, res) => {
  res.status(201).json({ data: await recurringService.generatePeriod(parse(generateSchema, req.body), actorOf(req, res)) });
});

recurringRouter.get("/recurring", requireAuth, authorize("recurring:read"), async (req, res) => {
  const result = await recurringService.listRecords(parse(recurringListSchema, req.query), actorOf(req, res));
  res.json({ data: result.items, meta: result.meta });
});

recurringRouter.get("/recurring/:id", requireAuth, authorize("recurring:read"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  res.json({ data: await recurringService.getRecord(id, actorOf(req, res)) });
});

recurringRouter.patch("/recurring/:id/checkpoints/:checkpointId", requireAuth, authorize("recurring:update"), async (req, res) => {
  const { id, checkpointId } = parse(checkpointParamsSchema, req.params);
  res.json({ data: await recurringService.updateCheckpoint(id, checkpointId, parse(updateCheckpointSchema, req.body), actorOf(req, res)) });
});

recurringRouter.post("/recurring/:id/checkpoints", requireAuth, authorize("recurring:update"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  const body = parse(customCheckpointSchema, req.body);
  res.status(201).json({ data: await recurringService.addCustomCheckpoint(id, body.title, actorOf(req, res)) });
});

recurringRouter.post("/recurring/:id/submit-review", requireAuth, authorize("recurring:update"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  res.json({ data: await recurringService.submitForReview(id, actorOf(req, res)) });
});

// Approving, returning and completing are review actions: Team Lead or Partner.
recurringRouter.post("/recurring/:id/approve", requireAuth, authorize("recurring:review"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  res.json({ data: await recurringService.approveRecord(id, actorOf(req, res)) });
});

recurringRouter.post("/recurring/:id/return", requireAuth, authorize("recurring:review"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  const body = parse(reasonSchema, req.body);
  res.json({ data: await recurringService.returnRecord(id, body.reason, actorOf(req, res)) });
});

recurringRouter.post("/recurring/:id/evidence", requireAuth, authorize("recurring:update"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  res.status(201).json({ data: await recurringService.addEvidence(id, parse(evidenceSchema, req.body), actorOf(req, res)) });
});

recurringRouter.post("/recurring/:id/complete", requireAuth, authorize("recurring:review"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  res.json({ data: await recurringService.completeRecord(id, actorOf(req, res)) });
});

// --- Query register ---------------------------------------------------------------------------

recurringRouter.get("/recurring-queries", requireAuth, authorize("recurring:read"), async (req, res) => {
  const result = await recurringService.listQueries(parse(queryListSchema, req.query), actorOf(req, res));
  res.json({ data: result.items, meta: result.meta });
});

recurringRouter.post("/recurring-queries", requireAuth, authorize("recurring:update"), async (req, res) => {
  res.status(201).json({ data: await recurringService.createQuery(parse(createQuerySchema, req.body), actorOf(req, res)) });
});

recurringRouter.post("/recurring-queries/:id/close", requireAuth, authorize("recurring:update"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  const body = parse(z.object({ resolution: z.string().trim().max(1000).optional() }), req.body);
  res.json({ data: await recurringService.closeQuery(id, body.resolution, actorOf(req, res)) });
});

recurringRouter.post("/recurring-queries/:id/carry", requireAuth, authorize("recurring:update"), async (req, res) => {
  const { id } = parse(idParamsSchema, req.params);
  const body = parse(z.object({ recordId: z.string().uuid("Invalid record id") }), req.body);
  res.json({ data: await recurringService.carryQuery(id, body.recordId, actorOf(req, res)) });
});
