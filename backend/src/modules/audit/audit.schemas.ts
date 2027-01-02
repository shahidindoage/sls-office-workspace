import { z } from "zod";
import { pageQuerySchema } from "../../lib/pagination.js";

const uuid = z.string().uuid("Invalid id");
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const auditScopes = ["OPERATIONAL", "FINANCE"] as const;

/** Both the list and the CSV export take the same filters. */
export const auditFilterShape = {
  entityType: z.string().trim().max(60).optional(),
  action: z.string().trim().max(80).optional(),
  actorUserId: uuid.optional(),
  from: dateKey.optional(),
  to: dateKey.optional(),
  scope: z.enum(auditScopes).optional(),
  /** Part of an entity id or of an action name. */
  q: z.string().trim().max(120).optional(),
};

export const auditListSchema = pageQuerySchema.extend(auditFilterShape).refine((value) => !(value.from && value.to) || value.from <= value.to, {
  message: "The from date must not be after the to date",
  path: ["from"],
});
export type AuditListQuery = z.infer<typeof auditListSchema>;

export const auditExportSchema = z.object(auditFilterShape).refine((value) => !(value.from && value.to) || value.from <= value.to, {
  message: "The from date must not be after the to date",
  path: ["from"],
});
export type AuditExportQuery = z.infer<typeof auditExportSchema>;
