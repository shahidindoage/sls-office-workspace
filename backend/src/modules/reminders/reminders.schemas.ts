import { z } from "zod";
import { pageQuerySchema } from "../../lib/pagination.js";

const uuid = z.string().uuid("Invalid id");
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
/** A date and time as typed in IST, e.g. "2027-01-05 15:30". */
export const istLocal = z.string().regex(/^\d{4}-\d{2}-\d{2} ([01]\d|2[0-3]):[0-5]\d$/, "Use YYYY-MM-DD HH:MM (IST)");

export const reminderKinds = ["CALL", "EMAIL", "MEETING", "FOLLOW_UP", "DIARY"] as const;
export const reminderStatuses = ["PENDING", "ACKNOWLEDGED", "DONE", "DECLINED"] as const;

const shape = {
  title: z.string().trim().min(1, "Give the reminder a title").max(160),
  kind: z.enum(reminderKinds),
  remindAt: istLocal.nullable().optional(),
  // Null or absent both mean "none": the form sends null for an empty field.
  taskId: uuid.nullable().optional(),
  clientId: uuid.nullable().optional(),
  needsScheduling: z.boolean().optional(),
};

/** Call, e-mail, meeting and follow-up reminders are about a task; a diary entry needs none. */
/** On an update that names a task kind, a task must be named too; the service re-checks the merged reminder. */
const needsTask = (value: { kind?: string | null; taskId?: string | null }) =>
  value.kind === undefined || value.kind === "DIARY" || Boolean(value.taskId);
/** Either a date, or a place in the "to schedule" queue. */
const needsDate = (value: { remindAt?: string | null; needsScheduling?: boolean }) =>
  value.needsScheduling ? value.remindAt == null : value.remindAt != null;

export const createReminderSchema = z
  .object({ ...shape, ownerId: uuid.optional() })
  .refine(needsTask, { message: "A call, e-mail, meeting or follow-up reminder must be linked to a task", path: ["taskId"] })
  .refine(needsDate, { message: "Give a date and time, or mark it to schedule", path: ["remindAt"] });
export type CreateReminderInput = z.infer<typeof createReminderSchema>;

export const updateReminderSchema = z
  .object({
    title: shape.title.optional(),
    kind: shape.kind.optional(),
    remindAt: istLocal.nullable().optional(),
    taskId: uuid.nullable().optional(),
    clientId: uuid.nullable().optional(),
    needsScheduling: z.boolean().optional(),
  })
  .refine(needsTask, { message: "A call, e-mail, meeting or follow-up reminder must be linked to a task", path: ["taskId"] });
export type UpdateReminderInput = z.infer<typeof updateReminderSchema>;

export const reminderListSchema = pageQuerySchema.extend({
  status: z.enum(reminderStatuses).optional(),
  /** Pending and acknowledged together: the "open" list. */
  open: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  kind: z.enum(reminderKinds).optional(),
  taskId: uuid.optional(),
  clientId: uuid.optional(),
  from: dateKey.optional(),
  to: dateKey.optional(),
});
export type ReminderListQuery = z.infer<typeof reminderListSchema>;

export const idParamsSchema = z.object({ id: uuid });

export const outcomeSchema = z.object({ outcomeNote: z.string().trim().max(2000).optional() });
