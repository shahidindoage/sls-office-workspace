import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authorize } from "../../lib/permissions.js";
import { badRequest } from "../../middleware/error.js";
import { getAuth, requireAuth } from "../../middleware/requireAuth.js";
import * as tasksService from "./tasks.service.js";
import {
  commentSchema,
  createTaskSchema,
  dateChangeSchema,
  deliverySchema,
  reassignSchema,
  requirementSchema,
  submissionDecisionSchema,
  submissionSchema,
  transferDecisionSchema,
  transferSchema,
  taskListSchema,
  transitionSchema,
  updateRequirementSchema,
  updateTaskSchema,
} from "./tasks.schemas.js";

export const tasksRouter = Router();

function parse<T>(schema: z.ZodType<T>, value: unknown, message = "Invalid request"): T {
  const result = schema.safeParse(value);
  if (!result.success) throw badRequest(message, result.error.flatten());
  return result.data;
}
function actorOf(req: Request, res: Response) {
  const { user } = getAuth(res);
  return { id: user.id, role: user.role, staffId: user.staffId, ip: req.ip };
}
const idSchema = z.object({ id: z.string().uuid("Invalid task id") });
const requirementParams = z.object({ id: z.string().uuid(), requirementId: z.string().uuid() });
const submissionParams = z.object({ id: z.string().uuid(), submissionId: z.string().uuid() });
const transferParams = z.object({ id: z.string().uuid(), transferId: z.string().uuid() });

// Every task route uses requireAuth followed by its permission guard.
tasksRouter.get("/tasks", requireAuth, authorize("task:read"), async (req, res) => {
  const result = await tasksService.listTasks(parse(taskListSchema, req.query), actorOf(req, res));
  res.json({ data: result.items, meta: result.meta });
});

tasksRouter.post("/tasks", requireAuth, authorize("task:create"), async (req, res) => {
  res.status(201).json({ data: await tasksService.createTask(parse(createTaskSchema, req.body), actorOf(req, res)) });
});

tasksRouter.get("/tasks/:id", requireAuth, authorize("task:read"), async (req, res) => {
  const { id } = parse(idSchema, req.params);
  res.json({ data: await tasksService.getTask(id, actorOf(req, res)) });
});

tasksRouter.patch("/tasks/:id", requireAuth, authorize("task:create"), async (req, res) => {
  const { id } = parse(idSchema, req.params);
  res.json({ data: await tasksService.updateTask(id, parse(updateTaskSchema, req.body), actorOf(req, res)) });
});

tasksRouter.post("/tasks/:id/transition", requireAuth, authorize("task:review"), async (req, res) => {
  const { id } = parse(idSchema, req.params);
  res.json({ data: await tasksService.transitionTask(id, parse(transitionSchema, req.body), actorOf(req, res)) });
});

tasksRouter.post("/tasks/:id/accept", requireAuth, authorize("task:review"), async (req, res) => {
  const { id } = parse(idSchema, req.params);
  res.json({ data: await tasksService.acceptTask(id, actorOf(req, res)) });
});

tasksRouter.post("/tasks/:id/reopen", requireAuth, authorize("task:review"), async (req, res) => {
  const { id } = parse(idSchema, req.params);
  const body = parse(z.object({ reason: z.string().trim().min(1).max(1000) }), req.body);
  res.json({ data: await tasksService.reopenTask(id, body.reason, actorOf(req, res)) });
});

tasksRouter.post("/tasks/:id/reassign", requireAuth, authorize("task:create"), async (req, res) => {
  const { id } = parse(idSchema, req.params);
  res.json({ data: await tasksService.reassignTask(id, parse(reassignSchema, req.body).assigneeId, actorOf(req, res)) });
});

tasksRouter.post("/tasks/:id/transfer", requireAuth, authorize("task:create"), async (req, res) => {
  const { id } = parse(idSchema, req.params);
  const body = parse(transferSchema, req.body);
  res.status(201).json({ data: await tasksService.createTransfer(id, body.toStaffId, body.reason, actorOf(req, res)) });
});

tasksRouter.post("/tasks/:id/transfer/:transferId/decision", requireAuth, authorize("task:review"), async (req, res) => {
  const params = parse(transferParams, req.params);
  res.json({ data: await tasksService.decideTransfer(params.id, params.transferId, parse(transferDecisionSchema, req.body).approve, actorOf(req, res)) });
});

tasksRouter.post("/tasks/:id/transfer/:transferId/acknowledge", requireAuth, authorize("task:read"), async (req, res) => {
  const params = parse(transferParams, req.params);
  res.json({ data: await tasksService.acknowledgeTransfer(params.id, params.transferId, actorOf(req, res)) });
});

tasksRouter.post("/tasks/:id/submissions", requireAuth, authorize("task:create"), async (req, res) => {
  const { id } = parse(idSchema, req.params);
  const body = parse(submissionSchema, req.body);
  res.status(201).json({ data: await tasksService.addSubmission(id, body.note, actorOf(req, res)) });
});

tasksRouter.post("/tasks/:id/submissions/:submissionId/decision", requireAuth, authorize("task:review"), async (req, res) => {
  const params = parse(submissionParams, req.params);
  res.json({ data: await tasksService.decideSubmission(params.id, params.submissionId, parse(submissionDecisionSchema, req.body).accept, actorOf(req, res)) });
});

tasksRouter.post("/tasks/:id/subtasks", requireAuth, authorize("task:create"), async (req, res) => {
  const { id } = parse(idSchema, req.params);
  res.status(201).json({ data: await tasksService.createSubtask(id, parse(createTaskSchema, req.body), actorOf(req, res)) });
});

tasksRouter.post("/tasks/:id/comments", requireAuth, authorize("task:read"), async (req, res) => {
  const { id } = parse(idSchema, req.params);
  res.status(201).json({ data: await tasksService.addComment(id, parse(commentSchema, req.body).body, actorOf(req, res)) });
});

tasksRouter.post("/tasks/:id/requirements", requireAuth, authorize("task:create"), async (req, res) => {
  const { id } = parse(idSchema, req.params);
  res.status(201).json({ data: await tasksService.addRequirement(id, parse(requirementSchema, req.body), actorOf(req, res)) });
});

tasksRouter.patch("/tasks/:id/requirements/:requirementId", requireAuth, authorize("task:create"), async (req, res) => {
  const { id, requirementId } = parse(requirementParams, req.params);
  res.json({ data: await tasksService.updateRequirement(id, requirementId, parse(updateRequirementSchema, req.body).status, actorOf(req, res)) });
});

tasksRouter.post("/tasks/:id/deliveries", requireAuth, authorize("task:create"), async (req, res) => {
  const { id } = parse(idSchema, req.params);
  res.status(201).json({ data: await tasksService.addDelivery(id, parse(deliverySchema, req.body), actorOf(req, res)) });
});

tasksRouter.post("/tasks/:id/change-target-date", requireAuth, authorize("task:create"), async (req, res) => {
  const { id } = parse(idSchema, req.params);
  const input = parse(dateChangeSchema, req.body);
  res.json({ data: await tasksService.changeTargetDate(id, input.newDate, input.reason, actorOf(req, res)) });
});

// Explicit placeholders are intentionally absent: transfer and submission workflows are added
// only after their approval/acknowledgement policy is finalized. The core state machine is live.
