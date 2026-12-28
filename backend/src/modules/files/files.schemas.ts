import { z } from "zod";
import type { FileCategory } from "../../generated/prisma/enums.js";

export const FILE_CATEGORIES = [
  "CLIENT_DOCUMENT",
  "WORKING_PAPER",
  "DELIVERABLE",
  "EVIDENCE",
  "OTHER",
] as const satisfies readonly FileCategory[];

/** Record types a file can be linked to. Each one has an access check in files.service. */
export const LINK_ENTITY_TYPES = ["CLIENT"] as const;
export type LinkEntityType = (typeof LINK_ENTITY_TYPES)[number];

const entityType = z.enum(LINK_ENTITY_TYPES, { error: "Unknown record type" });
const entityId = z.string().uuid("Invalid record id");

// Upload metadata travels in the query string; the request body is the file itself.
export const createFileQuerySchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  category: z.enum(FILE_CATEGORIES),
  entityType,
  entityId,
  note: z.string().trim().max(500).optional(),
});
export type CreateFileInput = z.infer<typeof createFileQuerySchema>;

export const addVersionQuerySchema = z.object({
  note: z.string().trim().max(500).optional(),
});
export type AddVersionInput = z.infer<typeof addVersionQuerySchema>;

export const addLinkSchema = z.object({ entityType, entityId });
export type AddLinkInput = z.infer<typeof addLinkSchema>;

export const entityParamsSchema = z.object({ type: entityType, id: entityId });

export const downloadQuerySchema = z.object({
  versionId: z.string().uuid("Invalid version id").optional(),
});
