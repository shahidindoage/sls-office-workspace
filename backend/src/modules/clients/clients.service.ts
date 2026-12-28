import { Prisma } from "../../generated/prisma/client.js";
import { ClientEntityType, ClientRegistrationType, ClientStatus, type Role } from "../../generated/prisma/enums.js";
import { writeAudit } from "../../lib/audit.js";
import { nextFormattedNumber } from "../../lib/counters.js";
import { prisma } from "../../lib/db.js";
import { pageArgs, pageMeta, type PageQuery } from "../../lib/pagination.js";
import { istDateKey } from "../../lib/time.js";
import { badRequest, conflict, forbidden, notFound } from "../../middleware/error.js";
import { requireActiveTeamLead } from "../staff/staff.service.js";
import type {
  CreateClientInput,
  CreateClientServiceInput,
  CreateContactInput,
  CreatePersonInput,
  CreateRegistrationInput,
  UpdateClientInput,
  UpdateClientServiceInput,
  UpdateContactInput,
  UpdatePersonInput,
  UpdateRegistrationInput,
} from "./clients.schemas.js";

type Actor = { id: string; role: Role; staffId?: string; ip?: string | null };
type Db = Pick<Prisma.TransactionClient, "client">;

// Partner and HR & Admin see every client.
const SEES_ALL: readonly Role[] = ["PARTNER", "HR_ADMIN"];
const CLIENT_CODE_KEY = "CLT";
// Prisma cannot say "match nothing" with an empty OR, so a caller with no staff record is compared to the nil UUID.
const NIL_UUID = "00000000-0000-4000-8000-000000000000";

export interface ClientListQuery extends PageQuery {
  /** Name, trade name, client code, PAN or any registration number (e.g. GSTIN). */
  search?: string;
  status?: ClientStatus;
  partnerStaffId?: string;
  tlStaffId?: string;
  entityType?: ClientEntityType;
  /** Service code, e.g. GST. */
  service?: string;
}

export interface ClientWarning {
  code: "DUPLICATE_PAN";
  message: string;
  clientId: string;
}

export interface Client {
  id: string;
  clientCode: string;
  legalName: string;
  tradeName: string | null;
  entityType: string;
  pan: string | null;
  tan: string | null;
  cinLlpin: string | null;
  status: ClientStatus;
  partnerStaffId: string | null;
  partnerName: string | null;
  tlStaffId: string | null;
  tlName: string | null;
  defaultTmStaffId: string | null;
  defaultTmName: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  startPeriod: string | null;
  archivedAt: Date | null;
  registrations: Registration[];
  contacts: Contact[];
  people: Person[];
  services: ClientService[];
  createdAt: Date;
  updatedAt: Date;
}

export interface Registration {
  id: string;
  type: string;
  number: string;
  state: string | null;
  address: string | null;
  isActive: boolean;
}

export interface Contact {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  designation: string | null;
  isMain: boolean;
}

export interface Person {
  id: string;
  name: string;
  panDin: string | null;
  role: string;
  shareholdingPct: number | null;
}

export interface ClientService {
  id: string;
  serviceCode: string;
  startPeriod: string | null;
  isActive: boolean;
}

// Child lists only ever show rows that were not deleted. (Kept outside the `as const` select so the sort arrays stay mutable.)
const liveRegistrations = { where: { deletedAt: null }, orderBy: [{ createdAt: "asc" as const }] };
const liveContacts = { where: { deletedAt: null }, orderBy: [{ isMain: "desc" as const }, { name: "asc" as const }] };
const livePeople = { where: { deletedAt: null }, orderBy: [{ name: "asc" as const }] };
const liveServices = { where: { deletedAt: null }, orderBy: [{ serviceCode: "asc" as const }] };

const clientSelect = {
  id: true,
  clientCode: true,
  legalName: true,
  tradeName: true,
  entityType: true,
  pan: true,
  tan: true,
  cinLlpin: true,
  status: true,
  partnerStaffId: true,
  tlStaffId: true,
  defaultTmStaffId: true,
  partner: { select: { fullName: true } },
  tl: { select: { fullName: true } },
  defaultTm: { select: { fullName: true } },
  addressLine1: true,
  addressLine2: true,
  city: true,
  state: true,
  pincode: true,
  startPeriod: true,
  archivedAt: true,
  registrations: liveRegistrations,
  contacts: liveContacts,
  people: livePeople,
  services: liveServices,
  createdAt: true,
  updatedAt: true,
} as const;

type ClientRow = Prisma.ClientGetPayload<{ select: typeof clientSelect }>;

const registrationSelect = { id: true, type: true, number: true, state: true, address: true, isActive: true } as const;
const contactSelect = { id: true, name: true, email: true, phone: true, designation: true, isMain: true } as const;
const personSelect = { id: true, name: true, panDin: true, role: true, shareholdingPct: true } as const;
const clientServiceSelect = { id: true, serviceCode: true, startPeriod: true, isActive: true } as const;

function isUniqueConstraintError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

function currentYear(): number {
  return Number(istDateKey().slice(0, 4));
}

function text(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function toClient(row: ClientRow): Client {
  return {
    id: row.id,
    clientCode: row.clientCode,
    legalName: row.legalName,
    tradeName: row.tradeName,
    entityType: row.entityType,
    pan: row.pan,
    tan: row.tan,
    cinLlpin: row.cinLlpin,
    status: row.status,
    partnerStaffId: row.partnerStaffId,
    partnerName: row.partner?.fullName ?? null,
    tlStaffId: row.tlStaffId,
    tlName: row.tl?.fullName ?? null,
    defaultTmStaffId: row.defaultTmStaffId,
    defaultTmName: row.defaultTm?.fullName ?? null,
    addressLine1: row.addressLine1,
    addressLine2: row.addressLine2,
    city: row.city,
    state: row.state,
    pincode: row.pincode,
    startPeriod: row.startPeriod,
    archivedAt: row.archivedAt,
    registrations: row.registrations,
    contacts: row.contacts,
    people: row.people.map((person) => ({
      id: person.id,
      name: person.name,
      panDin: person.panDin,
      role: person.role,
      shareholdingPct: person.shareholdingPct === null ? null : Number(person.shareholdingPct),
    })),
    services: row.services,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The client's own fields (not its child lists), for audit before/after. */
function coreFields(row: ClientRow) {
  return {
    legalName: row.legalName,
    tradeName: row.tradeName,
    entityType: row.entityType,
    pan: row.pan,
    tan: row.tan,
    cinLlpin: row.cinLlpin,
    status: row.status,
    partnerStaffId: row.partnerStaffId,
    tlStaffId: row.tlStaffId,
    defaultTmStaffId: row.defaultTmStaffId,
    city: row.city,
    state: row.state,
    startPeriod: row.startPeriod,
  };
}

// --- Scope -------------------------------------------------------------------------------

async function loadStaffScope(actor: Actor): Promise<{ staffId: string | null; tlStaffId: string | null }> {
  if (!actor.staffId) return { staffId: null, tlStaffId: null };
  const row = await prisma.staff.findUnique({ where: { id: actor.staffId }, select: { tlStaffId: true } });
  return { staffId: actor.staffId, tlStaffId: row?.tlStaffId ?? null };
}

/**
 * Partner and HR & Admin see every client. A Manager (TL) sees clients where they are the
 * partner, TL or default TM. A Team Member sees clients assigned to them plus the clients
 * handled by the TL they report to.
 */
function scopeWhere(
  actor: Actor,
  staff: { staffId: string | null; tlStaffId: string | null },
): Prisma.ClientWhereInput {
  if (SEES_ALL.includes(actor.role)) return {};

  const own: Prisma.ClientWhereInput[] = [];
  if (staff.staffId) {
    own.push({ partnerStaffId: staff.staffId }, { tlStaffId: staff.staffId }, { defaultTmStaffId: staff.staffId });
  }
  if (actor.role === "TEAM_MEMBER" && staff.tlStaffId) own.push({ tlStaffId: staff.tlStaffId });

  return own.length === 0 ? { id: NIL_UUID } : { OR: own };
}

/** Unknown id and out-of-scope client both give the same 404, so scope cannot be probed. */
async function requireClientInScope(db: Db, id: string, actor: Actor): Promise<ClientRow> {
  const row = await db.client.findFirst({
    where: { id, ...scopeWhere(actor, await loadStaffScope(actor)) },
    select: clientSelect,
  });
  if (!row) throw notFound("Client not found");
  return row;
}

/**
 * Which of these client ids the actor may see, with each one's status.
 * Used by other modules (files, later tasks) that attach records to a client.
 */
export async function clientsInScope(
  ids: string[],
  actor: Actor,
): Promise<Map<string, { status: ClientStatus }>> {
  if (ids.length === 0) return new Map();
  const rows = await prisma.client.findMany({
    where: { id: { in: ids }, ...scopeWhere(actor, await loadStaffScope(actor)) },
    select: { id: true, status: true },
  });
  return new Map(rows.map((row) => [row.id, { status: row.status }]));
}

/** Prisma filter for "clients this actor may see", for joins from other modules. */
export async function clientScopeWhere(actor: Actor): Promise<Prisma.ClientWhereInput> {
  return scopeWhere(actor, await loadStaffScope(actor));
}

function requireNotArchived(client: { status: ClientStatus }) {
  if (client.status === ClientStatus.ARCHIVED) {
    throw conflict("This client is archived and can no longer be changed");
  }
}

/** A Manager (TL) only manages clients of their own team. */
function requireOwnTeam(actor: Actor, tlStaffId: string | null) {
  if (actor.role === "MANAGER_TL" && tlStaffId !== (actor.staffId ?? null)) {
    throw forbidden("A Manager (TL) can only manage clients of their own team");
  }
}

async function requireActiveStaff(
  tx: Prisma.TransactionClient,
  staffId: string,
  roles: readonly Role[] | null,
  label: string,
): Promise<void> {
  const row = await tx.staff.findFirst({
    where: { id: staffId, status: "ACTIVE", ...(roles ? { role: { in: [...roles] } } : {}) },
    select: { id: true },
  });
  if (!row) throw badRequest(`${label} must be an active staff member${roles ? ` (${roles.join(" or ")})` : ""}`);
}

async function assertTeamIsValid(
  tx: Prisma.TransactionClient,
  team: { partnerStaffId?: string | null; tlStaffId?: string | null; defaultTmStaffId?: string | null },
): Promise<void> {
  if (team.partnerStaffId) await requireActiveStaff(tx, team.partnerStaffId, ["PARTNER"], "Partner");
  if (team.tlStaffId) await requireActiveTeamLead(tx, team.tlStaffId);
  if (team.defaultTmStaffId) await requireActiveStaff(tx, team.defaultTmStaffId, null, "Default TM");
}

/** The same PAN on two clients is allowed (e.g. a proprietor's firms) but is flagged. */
async function duplicatePanWarnings(tx: Prisma.TransactionClient, pan: string, clientId: string): Promise<ClientWarning[]> {
  const other = await tx.client.findFirst({
    where: { pan, id: { not: clientId } },
    select: { id: true, clientCode: true, legalName: true },
  });
  if (!other) return [];
  return [
    {
      code: "DUPLICATE_PAN",
      clientId: other.id,
      message: `PAN ${pan} is also on ${other.legalName} (${other.clientCode}).`,
    },
  ];
}

// --- Client ------------------------------------------------------------------------------

export async function listClients(query: ClientListQuery, actor: Actor) {
  const where: Prisma.ClientWhereInput = {
    ...scopeWhere(actor, await loadStaffScope(actor)),
  };
  if (query.status) where.status = query.status;
  if (query.partnerStaffId) where.partnerStaffId = query.partnerStaffId;
  if (query.tlStaffId) where.tlStaffId = query.tlStaffId;
  if (query.entityType) where.entityType = query.entityType;
  if (query.service) where.services = { some: { serviceCode: query.service, deletedAt: null } };
  if (query.search) {
    const search = { contains: query.search.trim(), mode: "insensitive" } as const;
    where.AND = [
      {
        OR: [
          { legalName: search },
          { tradeName: search },
          { clientCode: search },
          { pan: search },
          { registrations: { some: { number: search, deletedAt: null } } },
        ],
      },
    ];
  }

  const [total, rows] = await prisma.$transaction([
    prisma.client.count({ where }),
    prisma.client.findMany({
      ...pageArgs(query),
      where,
      orderBy: [{ legalName: "asc" }],
      select: clientSelect,
    }),
  ]);

  return { items: rows.map(toClient), meta: pageMeta(total, query) };
}

/** Counts for the Clients page stat cards — caller's scope, ignoring list filters and paging. */
export async function clientStats(actor: Actor) {
  const where: Prisma.ClientWhereInput = {
    ...scopeWhere(actor, await loadStaffScope(actor)),
  };
  const [total, active, archived, entityGroups, teamRows] = await Promise.all([
    prisma.client.count({ where }),
    prisma.client.count({ where: { ...where, status: ClientStatus.ACTIVE } }),
    prisma.client.count({ where: { ...where, status: ClientStatus.ARCHIVED } }),
    prisma.client.groupBy({ by: ["entityType"], where }),
    prisma.client.findMany({
      where,
      select: { partnerStaffId: true, tlStaffId: true, defaultTmStaffId: true },
    }),
  ]);
  const teamIds = new Set<string>();
  for (const row of teamRows) {
    if (row.partnerStaffId) teamIds.add(row.partnerStaffId);
    if (row.tlStaffId) teamIds.add(row.tlStaffId);
    if (row.defaultTmStaffId) teamIds.add(row.defaultTmStaffId);
  }
  return { total, active, archived, entityTypes: entityGroups.length, teamCount: teamIds.size };
}

export async function getClientById(id: string, actor: Actor): Promise<Client> {
  return toClient(await requireClientInScope(prisma, id, actor));
}

export async function createClient(input: CreateClientInput, actor: Actor): Promise<{ client: Client; warnings: ClientWarning[] }> {
  const tlStaffId =
    input.tlStaffId ?? (actor.role === "MANAGER_TL" ? (actor.staffId ?? null) : null);
  requireOwnTeam(actor, tlStaffId);

  try {
    return await prisma.$transaction(async (tx) => {
      await assertTeamIsValid(tx, {
        partnerStaffId: input.partnerStaffId,
        tlStaffId,
        defaultTmStaffId: input.defaultTmStaffId,
      });

      const created = await tx.client.create({
        data: {
          clientCode: await nextFormattedNumber(tx, CLIENT_CODE_KEY, currentYear()),
          legalName: input.legalName.trim(),
          tradeName: text(input.tradeName),
          entityType: input.entityType,
          pan: input.pan || null,
          tan: input.tan || null,
          cinLlpin: input.cinLlpin || null,
          partnerStaffId: input.partnerStaffId ?? null,
          tlStaffId,
          defaultTmStaffId: input.defaultTmStaffId ?? null,
          addressLine1: text(input.addressLine1),
          addressLine2: text(input.addressLine2),
          city: text(input.city),
          state: text(input.state),
          pincode: input.pincode || null,
          startPeriod: text(input.startPeriod),
          createdBy: actor.id,
        },
        select: clientSelect,
      });

      const warnings = created.pan ? await duplicatePanWarnings(tx, created.pan, created.id) : [];

      await writeAudit(tx, {
        actorUserId: actor.id,
        actorRole: actor.role,
        action: "client.created",
        entityType: "client",
        entityId: created.id,
        after: coreFields(created),
        ip: actor.ip ?? null,
      });

      return { client: toClient(created), warnings };
    });
  } catch (err) {
    if (isUniqueConstraintError(err)) throw conflict("Could not allocate a client code — please retry");
    throw err;
  }
}

export async function updateClient(
  id: string,
  input: UpdateClientInput,
  actor: Actor,
): Promise<{ client: Client; warnings: ClientWarning[] }> {
  return prisma.$transaction(async (tx) => {
    const existing = await requireClientInScope(tx, id, actor);
    requireNotArchived(existing);

    // The TL after this change must still be a TL editing their own team's client.
    requireOwnTeam(actor, input.tlStaffId === undefined ? existing.tlStaffId : input.tlStaffId);
    await assertTeamIsValid(tx, input);

    const data: Prisma.ClientUncheckedUpdateInput = {};
    if (input.legalName !== undefined) data.legalName = input.legalName.trim();
    if (input.tradeName !== undefined) data.tradeName = text(input.tradeName);
    if (input.entityType !== undefined) data.entityType = input.entityType;
    if (input.pan !== undefined) data.pan = input.pan || null;
    if (input.tan !== undefined) data.tan = input.tan || null;
    if (input.cinLlpin !== undefined) data.cinLlpin = input.cinLlpin || null;
    if (input.partnerStaffId !== undefined) data.partnerStaffId = input.partnerStaffId;
    if (input.tlStaffId !== undefined) data.tlStaffId = input.tlStaffId;
    if (input.defaultTmStaffId !== undefined) data.defaultTmStaffId = input.defaultTmStaffId;
    if (input.addressLine1 !== undefined) data.addressLine1 = text(input.addressLine1);
    if (input.addressLine2 !== undefined) data.addressLine2 = text(input.addressLine2);
    if (input.city !== undefined) data.city = text(input.city);
    if (input.state !== undefined) data.state = text(input.state);
    if (input.pincode !== undefined) data.pincode = input.pincode || null;
    if (input.startPeriod !== undefined) data.startPeriod = text(input.startPeriod);

    if (Object.keys(data).length === 0) throw badRequest("No changes provided");

    const updated = await tx.client.update({ where: { id }, data, select: clientSelect });
    const warnings = updated.pan ? await duplicatePanWarnings(tx, updated.pan, id) : [];

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "client.updated",
      entityType: "client",
      entityId: id,
      before: coreFields(existing),
      after: coreFields(updated),
      ip: actor.ip ?? null,
    });

    return { client: toClient(updated), warnings };
  });
}

/** Archive keeps all history. An archived client cannot be changed and (from Module 1.5) cannot get new tasks. */
export async function archiveClient(id: string, actor: Actor): Promise<Client> {
  const row = await prisma.$transaction(async (tx) => {
    const existing = await requireClientInScope(tx, id, actor);
    if (existing.status === ClientStatus.ARCHIVED) throw conflict("This client is already archived");

    const updated = await tx.client.update({
      where: { id },
      data: { status: ClientStatus.ARCHIVED, archivedAt: new Date() },
      select: clientSelect,
    });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "client.archived",
      entityType: "client",
      entityId: id,
      before: coreFields(existing),
      after: coreFields(updated),
      ip: actor.ip ?? null,
    });

    return updated;
  });

  return toClient(row);
}

// --- Registrations -----------------------------------------------------------------------

async function assertRegistrationNumberIsFree(
  tx: Prisma.TransactionClient,
  type: ClientRegistrationType,
  number: string,
  clientId: string,
  excludeId?: string,
): Promise<void> {
  // "OTHER" covers free-form numbers that may legitimately repeat.
  if (type === "OTHER") return;
  const taken = await tx.clientRegistration.findFirst({
    where: { type, number, deletedAt: null, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { clientId: true },
  });
  if (taken) {
    throw conflict(
      taken.clientId === clientId
        ? `${type} number ${number} is already on this client`
        : `${type} number ${number} is already registered to another client`,
    );
  }
}

export async function addRegistration(clientId: string, input: CreateRegistrationInput, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const client = await requireClientInScope(tx, clientId, actor);
    requireNotArchived(client);

    const number = input.number.trim().toUpperCase();
    await assertRegistrationNumberIsFree(tx, input.type, number, clientId);

    const row = await tx.clientRegistration.create({
      data: { clientId, type: input.type, number, state: text(input.state), address: text(input.address), createdBy: actor.id },
      select: registrationSelect,
    });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "client_registration.created",
      entityType: "client_registration",
      entityId: row.id,
      after: { clientId, ...row },
      ip: actor.ip ?? null,
    });

    return row;
  });
}

export async function updateRegistration(
  clientId: string,
  registrationId: string,
  input: UpdateRegistrationInput,
  actor: Actor,
) {
  return prisma.$transaction(async (tx) => {
    const client = await requireClientInScope(tx, clientId, actor);
    requireNotArchived(client);

    const existing = await tx.clientRegistration.findFirst({
      where: { id: registrationId, clientId, deletedAt: null },
      select: registrationSelect,
    });
    if (!existing) throw notFound("Registration not found");

    const data: Prisma.ClientRegistrationUpdateInput = {};
    if (input.type !== undefined) data.type = input.type;
    if (input.number !== undefined) data.number = input.number.trim().toUpperCase();
    if (input.state !== undefined) data.state = text(input.state);
    if (input.address !== undefined) data.address = text(input.address);
    if (input.isActive !== undefined) data.isActive = input.isActive;

    const nextType = input.type ?? existing.type;
    const nextNumber = input.number?.trim().toUpperCase() ?? existing.number;
    if (nextType !== existing.type || nextNumber !== existing.number) {
      await assertRegistrationNumberIsFree(tx, nextType, nextNumber, clientId, registrationId);
    }

    const row = await tx.clientRegistration.update({
      where: { id: registrationId },
      data,
      select: registrationSelect,
    });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "client_registration.updated",
      entityType: "client_registration",
      entityId: row.id,
      before: { clientId, ...existing },
      after: { clientId, ...row },
      ip: actor.ip ?? null,
    });

    return row;
  });
}

export async function removeRegistration(clientId: string, registrationId: string, actor: Actor): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const client = await requireClientInScope(tx, clientId, actor);
    requireNotArchived(client);

    const existing = await tx.clientRegistration.findFirst({
      where: { id: registrationId, clientId, deletedAt: null },
      select: registrationSelect,
    });
    if (!existing) throw notFound("Registration not found");

    await tx.clientRegistration.update({ where: { id: registrationId }, data: { deletedAt: new Date() } });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "client_registration.deleted",
      entityType: "client_registration",
      entityId: registrationId,
      before: { clientId, ...existing },
      ip: actor.ip ?? null,
    });
  });
}

// --- Contacts ----------------------------------------------------------------------------

async function clearOtherMainContacts(tx: Prisma.TransactionClient, clientId: string, keepId: string) {
  await tx.clientContact.updateMany({
    where: { clientId, isMain: true, deletedAt: null, id: { not: keepId } },
    data: { isMain: false },
  });
}

export async function addContact(clientId: string, input: CreateContactInput, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const client = await requireClientInScope(tx, clientId, actor);
    requireNotArchived(client);

    const row = await tx.clientContact.create({
      data: {
        clientId,
        name: input.name.trim(),
        email: text(input.email)?.toLowerCase() ?? null,
        phone: text(input.phone),
        designation: text(input.designation),
        isMain: input.isMain,
        createdBy: actor.id,
      },
      select: contactSelect,
    });
    if (row.isMain) await clearOtherMainContacts(tx, clientId, row.id);

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "client_contact.created",
      entityType: "client_contact",
      entityId: row.id,
      after: { clientId, ...row },
      ip: actor.ip ?? null,
    });

    return row;
  });
}

export async function updateContact(clientId: string, contactId: string, input: UpdateContactInput, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const client = await requireClientInScope(tx, clientId, actor);
    requireNotArchived(client);

    const existing = await tx.clientContact.findFirst({
      where: { id: contactId, clientId, deletedAt: null },
      select: contactSelect,
    });
    if (!existing) throw notFound("Contact not found");

    const data: Prisma.ClientContactUpdateInput = {};
    if (input.name !== undefined) data.name = input.name.trim();
    if (input.email !== undefined) data.email = text(input.email)?.toLowerCase() ?? null;
    if (input.phone !== undefined) data.phone = text(input.phone);
    if (input.designation !== undefined) data.designation = text(input.designation);
    if (input.isMain !== undefined) data.isMain = input.isMain;

    const row = await tx.clientContact.update({ where: { id: contactId }, data, select: contactSelect });
    if (row.isMain) await clearOtherMainContacts(tx, clientId, row.id);

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "client_contact.updated",
      entityType: "client_contact",
      entityId: row.id,
      before: { clientId, ...existing },
      after: { clientId, ...row },
      ip: actor.ip ?? null,
    });

    return row;
  });
}

export async function removeContact(clientId: string, contactId: string, actor: Actor): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const client = await requireClientInScope(tx, clientId, actor);
    requireNotArchived(client);

    const existing = await tx.clientContact.findFirst({
      where: { id: contactId, clientId, deletedAt: null },
      select: contactSelect,
    });
    if (!existing) throw notFound("Contact not found");

    await tx.clientContact.update({ where: { id: contactId }, data: { deletedAt: new Date() } });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "client_contact.deleted",
      entityType: "client_contact",
      entityId: contactId,
      before: { clientId, ...existing },
      ip: actor.ip ?? null,
    });
  });
}

// --- People (directors / partners / shareholders) -----------------------------------------

export async function addPerson(clientId: string, input: CreatePersonInput, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const client = await requireClientInScope(tx, clientId, actor);
    requireNotArchived(client);

    const row = await tx.clientPerson.create({
      data: {
        clientId,
        name: input.name.trim(),
        panDin: text(input.panDin)?.toUpperCase() ?? null,
        role: input.role,
        shareholdingPct: input.shareholdingPct ?? null,
        createdBy: actor.id,
      },
      select: personSelect,
    });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "client_person.created",
      entityType: "client_person",
      entityId: row.id,
      after: { clientId, ...row },
      ip: actor.ip ?? null,
    });

    return row;
  });
}

export async function updatePerson(clientId: string, personId: string, input: UpdatePersonInput, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const client = await requireClientInScope(tx, clientId, actor);
    requireNotArchived(client);

    const existing = await tx.clientPerson.findFirst({
      where: { id: personId, clientId, deletedAt: null },
      select: personSelect,
    });
    if (!existing) throw notFound("Person not found");

    const data: Prisma.ClientPersonUpdateInput = {};
    if (input.name !== undefined) data.name = input.name.trim();
    if (input.panDin !== undefined) data.panDin = text(input.panDin)?.toUpperCase() ?? null;
    if (input.role !== undefined) data.role = input.role;
    if (input.shareholdingPct !== undefined) data.shareholdingPct = input.shareholdingPct;

    const row = await tx.clientPerson.update({ where: { id: personId }, data, select: personSelect });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "client_person.updated",
      entityType: "client_person",
      entityId: row.id,
      before: { clientId, ...existing },
      after: { clientId, ...row },
      ip: actor.ip ?? null,
    });

    return { ...row, shareholdingPct: row.shareholdingPct === null ? null : Number(row.shareholdingPct) };
  });
}

export async function removePerson(clientId: string, personId: string, actor: Actor): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const client = await requireClientInScope(tx, clientId, actor);
    requireNotArchived(client);

    const existing = await tx.clientPerson.findFirst({
      where: { id: personId, clientId, deletedAt: null },
      select: personSelect,
    });
    if (!existing) throw notFound("Person not found");

    await tx.clientPerson.update({ where: { id: personId }, data: { deletedAt: new Date() } });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "client_person.deleted",
      entityType: "client_person",
      entityId: personId,
      before: { clientId, ...existing },
      ip: actor.ip ?? null,
    });
  });
}

// --- Services in scope ---------------------------------------------------------------------

async function requireKnownServiceCode(tx: Prisma.TransactionClient, serviceCode: string): Promise<void> {
  const service = await tx.service.findFirst({ where: { code: serviceCode, deletedAt: null }, select: { id: true } });
  if (!service) throw badRequest(`Unknown service code ${serviceCode}`);
}

async function assertServiceNotOnClient(
  tx: Prisma.TransactionClient,
  clientId: string,
  serviceCode: string,
  excludeId?: string,
): Promise<void> {
  const taken = await tx.clientService.findFirst({
    where: { clientId, serviceCode, deletedAt: null, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
  if (taken) throw conflict(`Service ${serviceCode} is already on this client`);
}

export async function addClientService(clientId: string, input: CreateClientServiceInput, actor: Actor) {
  return prisma.$transaction(async (tx) => {
    const client = await requireClientInScope(tx, clientId, actor);
    requireNotArchived(client);

    const serviceCode = input.serviceCode.trim().toUpperCase();
    await requireKnownServiceCode(tx, serviceCode);
    await assertServiceNotOnClient(tx, clientId, serviceCode);

    const row = await tx.clientService.create({
      data: { clientId, serviceCode, startPeriod: text(input.startPeriod), createdBy: actor.id },
      select: clientServiceSelect,
    });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "client_service.created",
      entityType: "client_service",
      entityId: row.id,
      after: { clientId, ...row },
      ip: actor.ip ?? null,
    });

    return row;
  });
}

export async function updateClientService(
  clientId: string,
  clientServiceId: string,
  input: UpdateClientServiceInput,
  actor: Actor,
) {
  return prisma.$transaction(async (tx) => {
    const client = await requireClientInScope(tx, clientId, actor);
    requireNotArchived(client);

    const existing = await tx.clientService.findFirst({
      where: { id: clientServiceId, clientId, deletedAt: null },
      select: clientServiceSelect,
    });
    if (!existing) throw notFound("Service not found on this client");

    const data: Prisma.ClientServiceUpdateInput = {};
    if (input.startPeriod !== undefined) data.startPeriod = text(input.startPeriod);
    if (input.isActive !== undefined) data.isActive = input.isActive;

    const row = await tx.clientService.update({ where: { id: clientServiceId }, data, select: clientServiceSelect });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "client_service.updated",
      entityType: "client_service",
      entityId: row.id,
      before: { clientId, ...existing },
      after: { clientId, ...row },
      ip: actor.ip ?? null,
    });

    return row;
  });
}

export async function removeClientService(clientId: string, clientServiceId: string, actor: Actor): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const client = await requireClientInScope(tx, clientId, actor);
    requireNotArchived(client);

    const existing = await tx.clientService.findFirst({
      where: { id: clientServiceId, clientId, deletedAt: null },
      select: clientServiceSelect,
    });
    if (!existing) throw notFound("Service not found on this client");

    await tx.clientService.update({ where: { id: clientServiceId }, data: { deletedAt: new Date() } });

    await writeAudit(tx, {
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "client_service.deleted",
      entityType: "client_service",
      entityId: clientServiceId,
      before: { clientId, ...existing },
      ip: actor.ip ?? null,
    });
  });
}
