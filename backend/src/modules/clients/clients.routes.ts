import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { authorize } from "../../lib/permissions.js";
import { pageQuerySchema } from "../../lib/pagination.js";
import { badRequest } from "../../middleware/error.js";
import { getAuth, requireAuth } from "../../middleware/requireAuth.js";
import * as clientsService from "./clients.service.js";
import {
  createClientSchema,
  createClientServiceSchema,
  createContactSchema,
  createPersonSchema,
  createRegistrationSchema,
  updateClientSchema,
  updateClientServiceSchema,
  updateContactSchema,
  updatePersonSchema,
  updateRegistrationSchema,
} from "./clients.schemas.js";

export const clientsRouter = Router();

// --- Validation helpers (same shape as the other modules) --------------------------------

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw badRequest("Invalid request", result.error.flatten());
  }
  return result.data;
}

function parseParams<T>(schema: z.ZodType<T>, params: unknown): T {
  const result = schema.safeParse(params);
  if (!result.success) {
    throw badRequest("Invalid request parameters", result.error.flatten());
  }
  return result.data;
}

const idParams = z.object({ id: z.string().uuid("Invalid client id") });
const childParams = z.object({
  id: z.string().uuid("Invalid client id"),
  childId: z.string().uuid("Invalid id"),
});

const listClientsSchema = pageQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
  partnerStaffId: z.string().uuid("Invalid staff id").optional(),
  tlStaffId: z.string().uuid("Invalid staff id").optional(),
  entityType: z.enum(["COMPANY", "LLP", "PARTNERSHIP", "PROPRIETOR", "TRUST", "INDIVIDUAL", "OTHER"]).optional(),
  service: z.string().trim().max(20).optional(),
});

/** The signed-in caller as the service needs them: role, staff link and IP for the audit row. */
function actorOf(req: Request, res: Response) {
  const user = getAuth(res).user;
  return { id: user.id, role: user.role, staffId: user.staffId, ip: req.ip };
}

// --- Client -------------------------------------------------------------------------------

clientsRouter.get(
  "/clients",
  requireAuth,
  authorize("client:read"),
  async (req: Request, res: Response) => {
    const query = parseBody(listClientsSchema, req.query);
    const result = await clientsService.listClients(query, actorOf(req, res));
    res.status(200).json({ data: result.items, meta: result.meta });
  },
);

clientsRouter.get(
  "/clients/stats",
  requireAuth,
  authorize("client:read"),
  async (req: Request, res: Response) => {
    const stats = await clientsService.clientStats(actorOf(req, res));
    res.status(200).json({ data: stats });
  },
);

clientsRouter.get(
  "/clients/:id",
  requireAuth,
  authorize("client:read"),
  async (req: Request, res: Response) => {
    const { id } = parseParams(idParams, req.params);
    const client = await clientsService.getClientById(id, actorOf(req, res));
    res.status(200).json({ data: { client } });
  },
);

clientsRouter.post(
  "/clients",
  requireAuth,
  authorize("client:write"),
  async (req: Request, res: Response) => {
    const input = parseBody(createClientSchema, req.body);
    const result = await clientsService.createClient(input, actorOf(req, res));
    res.status(201).json({ data: { client: result.client, warnings: result.warnings } });
  },
);

clientsRouter.patch(
  "/clients/:id",
  requireAuth,
  authorize("client:write"),
  async (req: Request, res: Response) => {
    const { id } = parseParams(idParams, req.params);
    const input = parseBody(updateClientSchema, req.body);
    const result = await clientsService.updateClient(id, input, actorOf(req, res));
    res.status(200).json({ data: { client: result.client, warnings: result.warnings } });
  },
);

clientsRouter.post(
  "/clients/:id/archive",
  requireAuth,
  authorize("client:write"),
  async (req: Request, res: Response) => {
    const { id } = parseParams(idParams, req.params);
    const client = await clientsService.archiveClient(id, actorOf(req, res));
    res.status(200).json({ data: { client } });
  },
);

// --- Child lists: registrations, contacts, people, services -------------------------------

/**
 * Adds POST /clients/:id/<kind>, PATCH and DELETE /clients/:id/<kind>/:childId for one
 * child list. Every call is scope-checked on the client, so a child of an out-of-scope
 * client is a 404.
 */
function mountChild<C, U>(
  kind: string,
  schemas: { create: z.ZodType<C>; update: z.ZodType<U> },
  service: {
    add: (clientId: string, input: C, actor: ReturnType<typeof actorOf>) => Promise<unknown>;
    update: (clientId: string, childId: string, input: U, actor: ReturnType<typeof actorOf>) => Promise<unknown>;
    remove: (clientId: string, childId: string, actor: ReturnType<typeof actorOf>) => Promise<void>;
  },
): void {
  const path = `/clients/:id/${kind}`;
  const childPath = `${path}/:childId`;

  clientsRouter.post(path, requireAuth, authorize("client:write"), async (req: Request, res: Response) => {
    const { id } = parseParams(idParams, req.params);
    const input = parseBody(schemas.create, req.body);
    const row = await service.add(id, input, actorOf(req, res));
    res.status(201).json({ data: row });
  });

  clientsRouter.patch(childPath, requireAuth, authorize("client:write"), async (req: Request, res: Response) => {
    const { id, childId } = parseParams(childParams, req.params);
    const input = parseBody(schemas.update, req.body);
    const row = await service.update(id, childId, input, actorOf(req, res));
    res.status(200).json({ data: row });
  });

  clientsRouter.delete(childPath, requireAuth, authorize("client:write"), async (req: Request, res: Response) => {
    const { id, childId } = parseParams(childParams, req.params);
    await service.remove(id, childId, actorOf(req, res));
    res.status(200).json({ data: { ok: true } });
  });
}

mountChild(
  "registrations",
  { create: createRegistrationSchema, update: updateRegistrationSchema },
  {
    add: clientsService.addRegistration,
    update: clientsService.updateRegistration,
    remove: clientsService.removeRegistration,
  },
);

mountChild("contacts", { create: createContactSchema, update: updateContactSchema }, {
  add: clientsService.addContact,
  update: clientsService.updateContact,
  remove: clientsService.removeContact,
});

mountChild("people", { create: createPersonSchema, update: updatePersonSchema }, {
  add: clientsService.addPerson,
  update: clientsService.updatePerson,
  remove: clientsService.removePerson,
});

mountChild("services", { create: createClientServiceSchema, update: updateClientServiceSchema }, {
  add: clientsService.addClientService,
  update: clientsService.updateClientService,
  remove: clientsService.removeClientService,
});
