import { z } from "zod";

export const taskStages = [
  "INTAKE",
  "AWAITING_ACCEPTANCE",
  "TODO",
  "IN_PROGRESS",
  "WAITING_FOR_CLIENT",
  "IN_REVIEW",
  "PARTNER_APPROVAL",
  "READY_FOR_DELIVERY",
  "CLOSED",
] as const;
export const taskPriorities = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export const taskSources = ["INTERNAL", "CLIENT_REQUEST"] as const;
export const requirementProviders = ["CLIENT", "INTERNAL", "THIRD_PARTY"] as const;
export const requirementStatuses = ["OPEN", "RECEIVED", "WAIVED"] as const;
export const deliveryTypes = ["FILING", "DELIVERY"] as const;

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const uuid = z.string().uuid();

export const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).optional(),
  clientId: uuid.optional(),
  assigneeId: uuid.optional(),
  reviewerId: uuid.optional(),
  partnerId: uuid.optional(),
  priority: z.enum(taskPriorities).default("MEDIUM"),
  source: z.enum(taskSources).default("INTERNAL"),
  targetDate: dateKey.optional(),
  needsPartnerApproval: z.boolean().default(false),
  parentTaskId: uuid.optional(),
});
export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  priority: z.enum(taskPriorities).optional(),
  assigneeId: uuid.optional(),
  reviewerId: uuid.nullable().optional(),
  partnerId: uuid.nullable().optional(),
});
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const transitionSchema = z.object({ to: z.enum(taskStages), reason: z.string().trim().max(1000).optional() });
export type TransitionInput = z.infer<typeof transitionSchema>;

export const commentSchema = z.object({ body: z.string().trim().min(1).max(5000) });
export const requirementSchema = z.object({
  description: z.string().trim().min(1).max(500),
  provider: z.enum(requirementProviders),
  followUpDate: dateKey.optional(),
});
export const updateRequirementSchema = z.object({ status: z.enum(requirementStatuses) });
export const deliverySchema = z.object({
  type: z.enum(deliveryTypes),
  referenceNo: z.string().trim().max(100).optional(),
  fileId: uuid.optional(),
  // An evidence row with neither a reference nor a file would satisfy the "evidence before closure" rule for free.
}).refine((value) => Boolean(value.referenceNo || value.fileId), { message: "A reference number or a file is required" });
export const dateChangeSchema = z.object({ newDate: dateKey.optional(), reason: z.string().trim().min(1).max(1000) });
export const transferSchema = z.object({ toStaffId: uuid, reason: z.string().trim().min(1).max(1000) });
export const transferDecisionSchema = z.object({ approve: z.boolean() });
export const submissionSchema = z.object({ note: z.string().trim().max(1000).optional() });
export const submissionDecisionSchema = z.object({ accept: z.boolean() });
export const reassignSchema = z.object({ assigneeId: uuid });
export const taskIdPairSchema = z.object({ id: uuid, transferId: uuid });

export const taskListSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  clientId: uuid.optional(),
  assigneeId: uuid.optional(),
  reviewerId: uuid.optional(),
  partnerId: uuid.optional(),
  stage: z.enum(taskStages).optional(),
  priority: z.enum(taskPriorities).optional(),
  overdue: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
  search: z.string().trim().max(100).optional(),
});
export type TaskListQuery = z.infer<typeof taskListSchema>;
