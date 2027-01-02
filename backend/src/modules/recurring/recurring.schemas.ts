import { z } from "zod";
import { pageQuerySchema } from "../../lib/pagination.js";

const uuid = z.string().uuid("Invalid id");
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const serviceCode = z.string().trim().min(1, "Choose a service").max(40);
/** Typed as given: `2026-04`, `2027-Q1`, `FY2026-27`. Never computed from a statutory calendar here. */
const periodKey = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,19}$/, "Use a period like 2026-04 or FY2026-27");

export const recurringStatuses = ["PENDING", "IN_PROGRESS", "IN_REVIEW", "EVIDENCE", "COMPLETED"] as const;
export const checkpointStates = ["PENDING", "REVIEW", "DONE", "NA"] as const;
export const evidenceTypes = ["FILING_ACK", "UDIN", "DELIVERY"] as const;
export const queryStatuses = ["OPEN", "CLOSED"] as const;

// --- Templates -------------------------------------------------------------------------------

export const templateCheckpointSchema = z.object({
  title: z.string().trim().min(1, "Checkpoint title is required").max(120),
  needsEvidence: z.boolean().default(false),
});

export const createTemplateSchema = z.object({
  serviceCode,
  name: z.string().trim().min(1, "Name is required").max(120),
  checkpoints: z.array(templateCheckpointSchema).min(1, "Add at least one checkpoint").max(40),
});

export const idParamsSchema = z.object({ id: uuid });

// --- Records ---------------------------------------------------------------------------------

export const generateSchema = z.object({
  serviceCode,
  periodKey,
  clientIds: z.array(uuid).max(200).optional(),
  // Typed in by hand: saved as unverified until due dates come from the Compliance Calendar (2.2).
  dueDate: dateKey.optional(),
});

const flag = z.enum(["true", "false"]).transform((value) => value === "true");

export const recurringListSchema = pageQuerySchema.extend({
  clientId: uuid.optional(),
  serviceCode: z.string().trim().max(40).optional(),
  periodKey: z.string().trim().max(20).optional(),
  assigneeId: uuid.optional(),
  status: z.enum(recurringStatuses).optional(),
  pendingOnly: flag.optional(),
  overdue: flag.optional(),
  search: z.string().trim().max(100).optional(),
});
export type RecurringListQuery = z.infer<typeof recurringListSchema>;

export const checkpointParamsSchema = z.object({ id: uuid, checkpointId: uuid });

export const updateCheckpointSchema = z.object({
  state: z.enum(checkpointStates),
  naReason: z.string().trim().max(300).optional(),
});

export const customCheckpointSchema = z.object({
  title: z.string().trim().min(1, "Checkpoint title is required").max(120),
});

export const reasonSchema = z.object({ reason: z.string().trim().min(1, "A reason is required").max(1000) });

export const evidenceSchema = z.object({
  type: z.enum(evidenceTypes),
  referenceNo: z.string().trim().min(1, "A reference number is required").max(80),
  fileId: uuid.optional(),
});

// --- Queries ---------------------------------------------------------------------------------

export const queryListSchema = pageQuerySchema.extend({
  clientId: uuid.optional(),
  recordId: uuid.optional(),
  periodKey: z.string().trim().max(20).optional(),
  status: z.enum(queryStatuses).optional(),
});
export type QueryListQuery = z.infer<typeof queryListSchema>;

export const createQuerySchema = z.object({
  recordId: uuid.optional(),
  clientId: uuid.optional(),
  description: z.string().trim().min(1, "Describe the query").max(1000),
});
