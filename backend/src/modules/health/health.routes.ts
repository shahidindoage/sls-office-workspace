import { Router, type Request, type Response } from "express";
import { authorize } from "../../lib/permissions.js";
import { checkHealth } from "./health.service.js";

export const healthRouter = Router();

healthRouter.get("/health", authorize("health:read"), async (_req: Request, res: Response) => {
  const data = await checkHealth();
  res.status(data.database === "ok" ? 200 : 503).json({ data });
});
