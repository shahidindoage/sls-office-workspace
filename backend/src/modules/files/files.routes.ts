import { Router, type Request, type Response } from "express";
import multer from "multer";
import { z } from "zod";
import { authorize } from "../../lib/permissions.js";
import { badRequest } from "../../middleware/error.js";
import { getAuth, requireAuth } from "../../middleware/requireAuth.js";
import * as filesService from "./files.service.js";
import {
  addLinkSchema,
  addVersionQuerySchema,
  createFileQuerySchema,
  downloadQuerySchema,
  entityParamsSchema,
} from "./files.schemas.js";

export const filesRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: filesService.MAX_UPLOAD_BYTES },
});

function parse<T>(schema: z.ZodType<T>, value: unknown, message = "Invalid request"): T {
  const result = schema.safeParse(value);
  if (!result.success) throw badRequest(message, result.error.flatten());
  return result.data;
}

function actorOf(req: Request, res: Response) {
  const { user } = getAuth(res);
  return { id: user.id, role: user.role, staffId: user.staffId, ip: req.ip };
}

function uploaded(req: Request): filesService.UploadedFile {
  if (!req.file) throw badRequest("File is required");
  return { originalName: req.file.originalname, data: req.file.buffer };
}

function sendFile(res: Response, content: filesService.FileContent, inline: boolean): void {
  res.setHeader("Content-Type", content.mime);
  res.setHeader("Content-Length", String(content.size));
  res.setHeader("Content-Disposition", `${inline ? "inline" : "attachment"}; filename="${content.originalName.replaceAll('"', "")}"`);
  content.stream.pipe(res);
}

filesRouter.post(
  "/files",
  requireAuth,
  authorize("file:upload"),
  upload.single("file"),
  async (req, res) => {
    const input = parse(createFileQuerySchema, req.body);
    const file = await filesService.createFile(input, uploaded(req), actorOf(req, res));
    res.status(201).json({ data: file });
  },
);

filesRouter.get(
  "/files/:id",
  requireAuth,
  authorize("file:read"),
  async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params, "Invalid file id");
    res.json({ data: await filesService.getFile(id, actorOf(req, res)) });
  },
);

filesRouter.post(
  "/files/:id/versions",
  requireAuth,
  authorize("file:upload"),
  upload.single("file"),
  async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params, "Invalid file id");
    const input = parse(addVersionQuerySchema, req.body);
    const file = await filesService.addVersion(id, input, uploaded(req), actorOf(req, res));
    res.status(201).json({ data: file });
  },
);

filesRouter.post(
  "/files/:id/links",
  requireAuth,
  authorize("file:upload"),
  async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params, "Invalid file id");
    const input = parse(addLinkSchema, req.body);
    res.status(201).json({ data: await filesService.addLink(id, input, actorOf(req, res)) });
  },
);

filesRouter.get(
  "/files/:id/download",
  requireAuth,
  authorize("file:read"),
  async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params, "Invalid file id");
    const { versionId } = parse(downloadQuerySchema, req.query);
    const content = await filesService.openFileContent(id, versionId, "download", actorOf(req, res));
    sendFile(res, content, false);
  },
);

filesRouter.get(
  "/files/:id/preview",
  requireAuth,
  authorize("file:read"),
  async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params, "Invalid file id");
    const { versionId } = parse(downloadQuerySchema, req.query);
    const content = await filesService.openFileContent(id, versionId, "preview", actorOf(req, res));
    sendFile(res, content, true);
  },
);

filesRouter.delete(
  "/files/:id",
  requireAuth,
  authorize("file:delete"),
  async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params, "Invalid file id");
    await filesService.deleteFile(id, actorOf(req, res));
    res.status(204).send();
  },
);

filesRouter.get(
  "/entities/:type/:id/files",
  requireAuth,
  authorize("file:read"),
  async (req, res) => {
    const params = parse(entityParamsSchema, req.params, "Invalid linked record");
    res.json({ data: await filesService.listEntityFiles(params.type, params.id, actorOf(req, res)) });
  },
);
