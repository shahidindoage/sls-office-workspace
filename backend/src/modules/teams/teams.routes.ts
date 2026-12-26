import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authorize } from "../../lib/permissions.js";
import { pageQuerySchema } from "../../lib/pagination.js";
import { badRequest } from "../../middleware/error.js";
import { getAuth, requireAuth } from "../../middleware/requireAuth.js";
import * as teamsService from "./teams.service.js";

export const teamsRouter = Router();

const listTeamsSchema = pageQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
});

const teamIdSchema = z.object({
  id: z.string().uuid("Invalid team id"),
});

const createTeamSchema = z.object({
  name: z.string().trim().min(1, "Team name is required").max(80),
  tlStaffId: z.string().uuid("Invalid staff id").nullable().optional(),
});

const updateTeamSchema = z
  .object({
    name: z.string().trim().min(1, "Team name is required").max(80).optional(),
    tlStaffId: z.string().uuid("Invalid staff id").nullable().optional(),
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

teamsRouter.get("/teams", requireAuth, authorize("team:read"), async (req: Request, res: Response) => {
  const query = parseBody(listTeamsSchema, req.query);
  const result = await teamsService.listTeams(query);
  res.status(200).json({ data: result.items, meta: result.meta });
});

teamsRouter.get(
  "/teams/:id",
  requireAuth,
  authorize("team:read"),
  async (req: Request, res: Response) => {
    const { id } = parseParams(teamIdSchema, req.params);
    const team = await teamsService.getTeamById(id);
    res.status(200).json({ data: { team } });
  },
);

teamsRouter.post(
  "/teams",
  requireAuth,
  authorize("team:manage"),
  async (req: Request, res: Response) => {
    const actor = getAuth(res).user;
    const input = parseBody(createTeamSchema, req.body);
    const team = await teamsService.createTeam(input, {
      id: actor.id,
      role: actor.role,
      ip: req.ip,
    });
    res.status(201).json({ data: { team } });
  },
);

teamsRouter.patch(
  "/teams/:id",
  requireAuth,
  authorize("team:manage"),
  async (req: Request, res: Response) => {
    const actor = getAuth(res).user;
    const { id } = parseParams(teamIdSchema, req.params);
    const input = parseBody(updateTeamSchema, req.body);
    const team = await teamsService.updateTeam(id, input, {
      id: actor.id,
      role: actor.role,
      ip: req.ip,
    });
    res.status(200).json({ data: { team } });
  },
);

teamsRouter.delete(
  "/teams/:id",
  requireAuth,
  authorize("team:manage"),
  async (req: Request, res: Response) => {
    const actor = getAuth(res).user;
    const { id } = parseParams(teamIdSchema, req.params);
    await teamsService.deleteTeam(id, {
      id: actor.id,
      role: actor.role,
      ip: req.ip,
    });
    res.status(200).json({ data: { ok: true } });
  },
);
