import { createHash } from "node:crypto";
import path from "node:path";
import type { Readable } from "node:stream";
import type { Prisma } from "../../generated/prisma/client.js";
import { ClientStatus, type FileCategory, type Role } from "../../generated/prisma/enums.js";
import { env } from "../../config/env.js";
import { writeAudit } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import { logger } from "../../lib/logger.js";
import { newStorageKey, storage } from "../../lib/storage.js";
import { AppError, badRequest, conflict, forbidden, notFound } from "../../middleware/error.js";
import { clientsInScope } from "../clients/clients.service.js";
import type { AddLinkInput, AddVersionInput, CreateFileInput, LinkEntityType } from "./files.schemas.js";

type Actor = { id: string; role: Role; staffId?: string; ip?: string | null };

/** The file as it arrives: raw bytes plus the name the browser gave it. */
export interface UploadedFile {
  originalName: string;
  data: Buffer;
}

// Downloads of these categories are written to audit_log (Build Plan 1.4 rules).
const SENSITIVE_CATEGORIES: readonly FileCategory[] = ["CLIENT_DOCUMENT"];
// Besides the uploader, only a Partner may delete a file.
const DELETE_ANY_ROLES: readonly Role[] = ["PARTNER"];
export const MAX_UPLOAD_BYTES = env.MAX_UPLOAD_MB * 1024 * 1024;

// --- File types ----------------------------------------------------------------------------

const startsWith = (data: Buffer, bytes: number[]) => bytes.every((byte, i) => data[i] === byte);
const ZIP = [0x50, 0x4b, 0x03, 0x04]; // docx / xlsx are zip containers
const OLE = [0xd0, 0xcf, 0x11, 0xe0]; // legacy doc / xls
const isText = (data: Buffer) => !data.subarray(0, 8192).includes(0);

/**
 * Allowed extensions, the MIME type we store and serve for each, and a check of the
 * first bytes. The browser's own Content-Type is never trusted. No HTML or SVG: they could
 * run script when previewed.
 */
const FILE_TYPES: Record<string, { mime: string; looksRight: (data: Buffer) => boolean }> = {
  ".pdf": { mime: "application/pdf", looksRight: (d) => d.subarray(0, 5).toString("latin1") === "%PDF-" },
  ".png": { mime: "image/png", looksRight: (d) => startsWith(d, [0x89, 0x50, 0x4e, 0x47]) },
  ".jpg": { mime: "image/jpeg", looksRight: (d) => startsWith(d, [0xff, 0xd8, 0xff]) },
  ".jpeg": { mime: "image/jpeg", looksRight: (d) => startsWith(d, [0xff, 0xd8, 0xff]) },
  ".webp": {
    mime: "image/webp",
    looksRight: (d) => d.subarray(0, 4).toString("latin1") === "RIFF" && d.subarray(8, 12).toString("latin1") === "WEBP",
  },
  ".doc": { mime: "application/msword", looksRight: (d) => startsWith(d, OLE) },
  ".docx": {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    looksRight: (d) => startsWith(d, ZIP),
  },
  ".xls": { mime: "application/vnd.ms-excel", looksRight: (d) => startsWith(d, OLE) },
  ".xlsx": {
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    looksRight: (d) => startsWith(d, ZIP),
  },
  ".csv": { mime: "text/csv", looksRight: isText },
  ".txt": { mime: "text/plain", looksRight: isText },
  ".zip": { mime: "application/zip", looksRight: (d) => startsWith(d, ZIP) },
};

export const ALLOWED_EXTENSIONS = Object.keys(FILE_TYPES);
const PREVIEWABLE = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"]);

/** Base name only, no control or reserved characters, at most 150 characters (extension kept). */
export function sanitizeFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "";
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f"<>:|?*]/g, "").replace(/\s+/g, " ").trim().replace(/^\.+/, "");
  const ext = path.extname(cleaned).toLowerCase();
  const stem = cleaned.slice(0, cleaned.length - ext.length).slice(0, 150 - ext.length).trim();
  return stem ? `${stem}${ext}` : `file${ext}`;
}

/** Checks type, size and content; returns what we store about the upload. */
function inspectUpload(file: UploadedFile) {
  const originalName = sanitizeFileName(file.originalName);
  const ext = path.extname(originalName).toLowerCase();
  const type = FILE_TYPES[ext];
  if (!type) {
    throw badRequest(`This file type is not allowed. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}`);
  }
  if (file.data.length === 0) throw badRequest("The file is empty");
  if (file.data.length > MAX_UPLOAD_BYTES) {
    throw new AppError(413, "PAYLOAD_TOO_LARGE", `The file is larger than ${env.MAX_UPLOAD_MB} MB`);
  }
  if (!type.looksRight(file.data)) {
    throw badRequest(`The file content does not match its ${ext} extension`);
  }
  return {
    originalName,
    mime: type.mime,
    size: file.data.length,
    checksum: createHash("sha256").update(file.data).digest("hex"),
  };
}

/** Writes the bytes first, so a failed transaction only leaves a blob we then remove. */
async function withStoredBlob<T>(
  file: UploadedFile,
  info: { originalName: string; mime: string },
  run: (storageKey: string) => Promise<T>,
): Promise<T> {
  const storageKey = newStorageKey(info.originalName);
  await storage.put(storageKey, file.data, info.mime);
  try {
    return await run(storageKey);
  } catch (err) {
    await storage.delete(storageKey).catch((cleanupErr: unknown) => {
      logger.warn({ err: cleanupErr, storageKey }, "Could not remove an orphaned upload");
    });
    throw err;
  }
}

// --- Access through the linked record ----------------------------------------------------------

interface LinkRef {
  entityType: string;
  entityId: string;
}

interface EntityAccess {
  visible: boolean;
  /** The record no longer accepts changes (e.g. an archived client). */
  locked: boolean;
}

/**
 * One access check per record type a file can be linked to. A file is visible only when the
 * actor can see at least one record it is linked to. Later modules (tasks, checkpoints,
 * requests, tickets) add their entry here.
 */
const ENTITY_ACCESS: Record<LinkEntityType, (ids: string[], actor: Actor) => Promise<Map<string, EntityAccess>>> = {
  CLIENT: async (ids, actor) => {
    const clients = await clientsInScope(ids, actor);
    return new Map(
      [...clients].map(([id, client]) => [id, { visible: true, locked: client.status === ClientStatus.ARCHIVED }]),
    );
  },
};

const linkKey = (link: LinkRef) => `${link.entityType}:${link.entityId}`;

async function accessForLinks(links: LinkRef[], actor: Actor): Promise<Map<string, EntityAccess>> {
  const result = new Map<string, EntityAccess>();
  for (const type of Object.keys(ENTITY_ACCESS) as LinkEntityType[]) {
    const ids = links.filter((link) => link.entityType === type).map((link) => link.entityId);
    if (ids.length === 0) continue;
    const access = await ENTITY_ACCESS[type](ids, actor);
    for (const [id, entry] of access) result.set(`${type}:${id}`, entry);
  }
  return result;
}

/** 404 when the record does not exist or the actor cannot see it; 409 when it is locked. */
async function requireEntity(link: LinkRef, actor: Actor, forWrite: boolean): Promise<void> {
  const access = (await accessForLinks([link], actor)).get(linkKey(link));
  if (!access?.visible) throw notFound("Record not found");
  if (forWrite && access.locked) throw conflict("This record is archived and can no longer be changed");
}

const fileInclude = {
  owner: { select: { id: true, loginId: true, staff: { select: { fullName: true } } } },
  versions: {
    orderBy: { versionNo: "desc" },
    include: { uploader: { select: { id: true, loginId: true, staff: { select: { fullName: true } } } } },
  },
  links: { select: { entityType: true, entityId: true } },
} satisfies Prisma.FileInclude;

type FileRow = Prisma.FileGetPayload<{ include: typeof fileInclude }>;

/**
 * Loads a live file the actor may see. Unknown, deleted and out-of-scope files all give the
 * same 404, so a file id cannot be probed. With `forWrite`, a file whose visible records are
 * all locked (archived) gives 409.
 */
async function requireFile(id: string, actor: Actor, forWrite = false): Promise<FileRow> {
  const row = await prisma.file.findFirst({ where: { id, deletedAt: null }, include: fileInclude });
  if (!row) throw notFound("File not found");

  const access = await accessForLinks(row.links, actor);
  const visible = row.links.map((link) => access.get(linkKey(link))).filter((entry) => entry?.visible);
  if (visible.length === 0) throw notFound("File not found");
  if (forWrite && visible.every((entry) => entry?.locked)) {
    throw conflict("This file belongs to an archived record and can no longer be changed");
  }
  return row;
}

/** For other modules that link a file as evidence: 404 unless the actor can see a record it is attached to. */
export async function requireFileVisible(id: string, actor: Actor): Promise<void> {
  await requireFile(id, actor);
}

// --- Shapes returned to the browser ----------------------------------------------------------

type Person = { id: string; loginId: string; staff: { fullName: string } | null };
const personOf = (user: Person) => ({ id: user.id, name: user.staff?.fullName ?? user.loginId });

function toVersion(row: FileRow["versions"][number]) {
  return {
    id: row.id,
    versionNo: row.versionNo,
    originalName: row.originalName,
    mime: row.mime,
    size: row.size,
    checksum: row.checksum,
    note: row.note,
    uploadedBy: personOf(row.uploader),
    createdAt: row.createdAt,
  };
}

function toFile(row: FileRow, actor: Actor) {
  const versions = row.versions.map(toVersion);
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    clientId: row.clientId,
    owner: personOf(row.owner),
    currentVersion: versions.find((version) => version.id === row.currentVersionId) ?? versions[0] ?? null,
    versions,
    links: row.links,
    previewable: PREVIEWABLE.has(versions[0]?.mime ?? ""),
    canDelete: row.ownerUserId === actor.id || DELETE_ANY_ROLES.includes(actor.role),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export type FileDto = ReturnType<typeof toFile>;

const auditSummary = (row: { title: string; category: FileCategory; clientId: string | null }) => ({
  title: row.title,
  category: row.category,
  clientId: row.clientId,
});

// --- Operations --------------------------------------------------------------------------------

export async function createFile(input: CreateFileInput, upload: UploadedFile, actor: Actor): Promise<FileDto> {
  const link = { entityType: input.entityType, entityId: input.entityId };
  await requireEntity(link, actor, true);
  const info = inspectUpload(upload);

  const id = await withStoredBlob(upload, info, (storageKey) =>
    prisma.$transaction(async (tx) => {
      const file = await tx.file.create({
        data: {
          title: input.title,
          category: input.category,
          clientId: input.entityType === "CLIENT" ? input.entityId : null,
          ownerUserId: actor.id,
          createdBy: actor.id,
          links: { create: { ...link, createdBy: actor.id } },
        },
      });
      const version = await tx.fileVersion.create({
        data: { fileId: file.id, versionNo: 1, storageKey, ...info, uploadedBy: actor.id, note: input.note ?? null },
      });
      await tx.file.update({ where: { id: file.id }, data: { currentVersionId: version.id } });

      await writeAudit(tx, {
        actorUserId: actor.id,
        actorRole: actor.role,
        action: "file.create",
        entityType: "file",
        entityId: file.id,
        after: { ...auditSummary(file), link, version: { versionNo: 1, ...info } },
        ip: actor.ip,
      });
      return file.id;
    }),
  );

  return toFile(await requireFile(id, actor), actor);
}

export async function getFile(id: string, actor: Actor): Promise<FileDto> {
  return toFile(await requireFile(id, actor), actor);
}

export async function addVersion(id: string, input: AddVersionInput, upload: UploadedFile, actor: Actor): Promise<FileDto> {
  await requireFile(id, actor, true);
  const info = inspectUpload(upload);

  await withStoredBlob(upload, info, (storageKey) =>
    prisma.$transaction(async (tx) => {
      // Take a row lock so two uploads at once cannot both get the same version number.
      await tx.$queryRaw`SELECT id FROM files WHERE id = ${id}::uuid FOR UPDATE`;
      const latest = await tx.fileVersion.aggregate({ where: { fileId: id }, _max: { versionNo: true } });
      const versionNo = (latest._max.versionNo ?? 0) + 1;

      const version = await tx.fileVersion.create({
        data: { fileId: id, versionNo, storageKey, ...info, uploadedBy: actor.id, note: input.note ?? null },
      });
      await tx.file.update({ where: { id }, data: { currentVersionId: version.id } });

      await writeAudit(tx, {
        actorUserId: actor.id,
        actorRole: actor.role,
        action: "file.version.add",
        entityType: "file",
        entityId: id,
        before: { versionNo: versionNo - 1 },
        after: { versionNo, ...info, note: input.note ?? null },
        ip: actor.ip,
      });
    }),
  );

  return toFile(await requireFile(id, actor), actor);
}

export async function addLink(id: string, input: AddLinkInput, actor: Actor): Promise<FileDto> {
  const file = await requireFile(id, actor, true);
  await requireEntity(input, actor, true);
  if (file.links.some((link) => linkKey(link) === linkKey(input))) {
    throw conflict("The file is already linked to this record");
  }

  await prisma.$transaction(async (tx) => {
    await tx.fileLink.create({ data: { fileId: id, ...input, createdBy: actor.id } });
    // A file keeps the first client it was attached to as its client.
    if (input.entityType === "CLIENT" && !file.clientId) {
      await tx.file.update({ where: { id }, data: { clientId: input.entityId } });
    }
    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "file.link.add",
      entityType: "file",
      entityId: id,
      after: { link: input },
      ip: actor.ip,
    });
  });

  return toFile(await requireFile(id, actor), actor);
}

/** Soft delete: the row and every stored version stay, for audit and recovery. */
export async function deleteFile(id: string, actor: Actor): Promise<void> {
  const file = await requireFile(id, actor, true);
  if (file.ownerUserId !== actor.id && !DELETE_ANY_ROLES.includes(actor.role)) {
    throw forbidden("Only the person who uploaded this file or a Partner can delete it");
  }

  await prisma.$transaction(async (tx) => {
    const updated = await tx.file.update({ where: { id }, data: { deletedAt: new Date() } });
    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "file.delete",
      entityType: "file",
      entityId: id,
      before: { ...auditSummary(file), deletedAt: null },
      after: { deletedAt: updated.deletedAt },
      ip: actor.ip,
    });
  });
}

export async function listEntityFiles(type: LinkEntityType, entityId: string, actor: Actor): Promise<FileDto[]> {
  await requireEntity({ entityType: type, entityId }, actor, false);
  const rows = await prisma.file.findMany({
    where: { deletedAt: null, links: { some: { entityType: type, entityId } } },
    include: fileInclude,
    orderBy: { updatedAt: "desc" },
  });
  return rows.map((row) => toFile(row, actor));
}

export interface FileContent {
  stream: Readable;
  originalName: string;
  mime: string;
  size: number;
}

/**
 * The bytes of one version (latest by default). `purpose` only changes the audit action;
 * downloads and previews of sensitive categories are both audited.
 */
export async function openFileContent(
  id: string,
  versionId: string | undefined,
  purpose: "download" | "preview",
  actor: Actor,
): Promise<FileContent> {
  const file = await requireFile(id, actor);
  const version = versionId
    ? file.versions.find((entry) => entry.id === versionId)
    : file.versions.find((entry) => entry.id === file.currentVersionId) ?? file.versions[0];
  if (!version) throw notFound("Version not found");
  if (purpose === "preview" && !PREVIEWABLE.has(version.mime)) {
    throw badRequest("Preview is available for PDF and image files only");
  }

  const stream = await storage.get(version.storageKey);

  if (SENSITIVE_CATEGORIES.includes(file.category)) {
    await writeAudit(prisma, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: `file.${purpose}`,
      entityType: "file",
      entityId: id,
      after: { versionId: version.id, versionNo: version.versionNo, category: file.category },
      ip: actor.ip,
    });
  }

  return { stream, originalName: version.originalName, mime: version.mime, size: version.size };
}
