import { z } from "zod";
import { pageQuerySchema } from "../../lib/pagination.js";

export const notificationTypes = [
  "DUE_SOON",
  "OVERDUE",
  "ESCALATION",
  "REVIEW_REQUESTED",
  "APPROVAL_REQUESTED",
  "ASSIGNED",
  "TRANSFER",
  "REMINDER",
  "MENTION",
] as const;

/** Channels a user can switch on or off. WhatsApp stays out until Module 5.6. */
export const notificationChannels = ["IN_APP", "EMAIL"] as const;

export const listNotificationsSchema = pageQuerySchema.extend({
  filter: z.enum(["all", "unread"]).default("all"),
  type: z.enum(notificationTypes).optional(),
});
export type NotificationListQuery = z.infer<typeof listNotificationsSchema>;

export const notificationIdSchema = z.object({
  id: z.string().uuid("Invalid notification id"),
});

export const prefSchema = z.object({
  type: z.enum(notificationTypes),
  channel: z.enum(notificationChannels),
  enabled: z.boolean(),
});
export type PrefInput = z.infer<typeof prefSchema>;
