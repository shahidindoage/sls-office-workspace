import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authorize } from "../../lib/permissions.js";
import { badRequest } from "../../middleware/error.js";
import { getAuth, requireAuth } from "../../middleware/requireAuth.js";
import * as auditService from "./audit.service.js";
import { auditExportSchema, auditListSchema } from "./audit.schemas.js";

export const auditRouter = Router();

function parse<T>(schema: z.ZodType<T>, value: unknown, message = "Invalid request"): T {
  const result = schema.safeParse(value);
  if (!result.success) throw badRequest(message, result.error.flatten());
  return result.data;
}
function actorOf(res: Response) {
  const { user } = getAuth(res);
  return { id: user.id, role: user.role };
}

// Every audit route uses requireAuth followed by its permission guard; finance-scope rows are limited in the service.

auditRouter.get("/audit", requireAuth, authorize("audit:read"), async (req, res) => {
  const result = await auditService.listAudit(parse(auditListSchema, req.query), actorOf(res));
  res.json({ data: result.items, meta: result.meta });
});

auditRouter.get("/audit/facets", requireAuth, authorize("audit:read"), async (_req, res) => {
  res.json({ data: await auditService.auditFacets(actorOf(res)) });
});

auditRouter.get("/audit/export", requireAuth, authorize("audit:read"), async (req: Request, res: Response) => {
  const query = parse(auditExportSchema, req.query);
  const csv = await auditService.exportAuditCsv(query, actorOf(res));
  const stamp = query.from && query.to ? `${query.from}_to_${query.to}` : "all";
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="audit-log-${stamp}.csv"`);
  res.status(200).send(csv);
});
