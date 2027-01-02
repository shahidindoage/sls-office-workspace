import { z } from "zod";

const uuid = z.string().uuid("Invalid id");
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
export const weekKey = z.string().regex(/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/, "Use a week like 2027-W02");
/** 24-hour IST wall-clock time, as typed in the plan. */
export const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24-hour, IST)");

export const sourceTypes = ["TASK", "RECURRING", "OTHER"] as const;
const sourceType = z.enum(sourceTypes);

const bothTimes = (start: string | null | undefined, end: string | null | undefined) =>
  (start === undefined || start === null) === (end === undefined || end === null);
const ordered = (start: string | null | undefined, end: string | null | undefined) =>
  !start || !end || start < end;

export const myDayQuerySchema = z.object({
  week: weekKey.optional(),
  staffId: uuid.optional(),
});

export const createBlockSchema = z
  .object({
    staffId: uuid.optional(),
    sourceType,
    sourceId: uuid.optional(),
    date: dateKey,
    startTime: clock.optional(),
    endTime: clock.optional(),
    note: z.string().trim().max(500).optional(),
  })
  .refine((value) => bothTimes(value.startTime, value.endTime), { message: "Give both a start and an end time, or neither for an untimed block", path: ["endTime"] })
  .refine((value) => ordered(value.startTime, value.endTime), { message: "The end time must be after the start time", path: ["endTime"] })
  .refine((value) => value.sourceType === "OTHER" || Boolean(value.sourceId), { message: "Choose the task or recurring record this block is for", path: ["sourceId"] });
export type CreateBlockInput = z.infer<typeof createBlockSchema>;

export const updateBlockSchema = z
  .object({
    date: dateKey.optional(),
    startTime: clock.nullable().optional(),
    endTime: clock.nullable().optional(),
    note: z.string().trim().max(500).nullable().optional(),
    done: z.boolean().optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((value) => bothTimes(value.startTime, value.endTime), { message: "Clear both times for an untimed block", path: ["endTime"] })
  .refine((value) => ordered(value.startTime, value.endTime), { message: "The end time must be after the start time", path: ["endTime"] });
export type UpdateBlockInput = z.infer<typeof updateBlockSchema>;

export const idParamsSchema = z.object({ id: uuid });

export const timerStartSchema = z.object({
  sourceType,
  sourceId: uuid.optional(),
  blockId: uuid.optional(),
  note: z.string().trim().max(500).optional(),
});

export const manualSessionSchema = z
  .object({
    date: dateKey,
    startTime: clock,
    endTime: clock,
    sourceType,
    sourceId: uuid.optional(),
    note: z.string().trim().max(500).optional(),
  })
  .refine((value) => ordered(value.startTime, value.endTime), { message: "The end time must be after the start time", path: ["endTime"] });

export const workloadQuerySchema = z.object({
  week: weekKey.optional(),
  teamId: uuid.optional(),
});
