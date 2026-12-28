import { useQuery } from "@tanstack/react-query";
import { apiFetch, apiFetchWithMeta, toQuery, type PageMeta } from "@/lib/api";
import type { Role } from "@/lib/auth";

export type ClientEntityType = "COMPANY" | "LLP" | "PARTNERSHIP" | "PROPRIETOR" | "TRUST" | "INDIVIDUAL" | "OTHER";

export const CLIENT_ENTITY_TYPES: ClientEntityType[] = [
  "COMPANY",
  "LLP",
  "PARTNERSHIP",
  "PROPRIETOR",
  "TRUST",
  "INDIVIDUAL",
  "OTHER",
];

export const ENTITY_TYPE_LABELS: Record<ClientEntityType, string> = {
  COMPANY: "Company",
  LLP: "LLP",
  PARTNERSHIP: "Partnership",
  PROPRIETOR: "Proprietorship",
  TRUST: "Trust",
  INDIVIDUAL: "Individual",
  OTHER: "Other",
};

export type ClientStatus = "ACTIVE" | "ARCHIVED";

export type RegistrationType = "GST" | "TAN" | "PF" | "ESI" | "OTHER";
export const REGISTRATION_TYPES: RegistrationType[] = ["GST", "TAN", "PF", "ESI", "OTHER"];

export type PersonRole = "DIRECTOR" | "PARTNER" | "SHAREHOLDER";
export const PERSON_ROLES: PersonRole[] = ["DIRECTOR", "PARTNER", "SHAREHOLDER"];

export const PERSON_ROLE_LABELS: Record<PersonRole, string> = {
  DIRECTOR: "Director",
  PARTNER: "Partner",
  SHAREHOLDER: "Shareholder",
};

/** Roles that may add, change and archive clients — the same list as `client:write` on the backend. */
export const CLIENT_WRITER_ROLES: Role[] = ["PARTNER", "MANAGER_TL", "HR_ADMIN"];

export interface Registration {
  id: string;
  type: RegistrationType;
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
  /** The one contact SLS deals with by default. */
  isMain: boolean;
}

/** A director, partner or shareholder of the client. */
export interface Person {
  id: string;
  name: string;
  panDin: string | null;
  role: PersonRole;
  shareholdingPct: number | null;
}

/** One service of the catalogue (Module 1.2) that SLS handles for this client. */
export interface ClientService {
  id: string;
  serviceCode: string;
  startPeriod: string | null;
  isActive: boolean;
}

/** Sent back when a saved client's PAN is also on another client. Allowed, but worth a look. */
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
  entityType: ClientEntityType;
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
  archivedAt: string | null;
  registrations: Registration[];
  contacts: Contact[];
  people: Person[];
  services: ClientService[];
  createdAt: string;
  updatedAt: string;
}

export interface ClientListParams {
  page?: number;
  pageSize?: number;
  /** Name, trade name, client code, PAN or any registration number (e.g. GSTIN). */
  search?: string;
  status?: ClientStatus;
  partnerStaffId?: string;
  tlStaffId?: string;
  entityType?: ClientEntityType;
  /** Service code, e.g. GST. */
  service?: string;
}

/** The client's own details. On create, leave a field out to leave it empty; on update, send null to clear it. */
export interface ClientDetailsInput {
  legalName: string;
  entityType: ClientEntityType;
  tradeName?: string | null;
  pan?: string | null;
  tan?: string | null;
  cinLlpin?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  startPeriod?: string | null;
}

/** Who the client is assigned to. A field left out is not changed; null clears it. */
export interface ClientTeamInput {
  partnerStaffId?: string | null;
  tlStaffId?: string | null;
  defaultTmStaffId?: string | null;
}

export interface CreateClientInput extends ClientDetailsInput, ClientTeamInput {}

export interface UpdateClientInput extends Partial<ClientDetailsInput>, ClientTeamInput {}

export interface RegistrationInput {
  type: RegistrationType;
  number: string;
  state?: string | null;
  address?: string | null;
  isActive?: boolean;
}

export interface ContactInput {
  name: string;
  email?: string | null;
  phone?: string | null;
  designation?: string | null;
  isMain?: boolean;
}

export interface PersonInput {
  name: string;
  role: PersonRole;
  panDin?: string | null;
  shareholdingPct?: number | null;
}

export interface ClientServiceInput {
  /** Required when adding; a service cannot be changed to another one afterwards. */
  serviceCode?: string;
  startPeriod?: string | null;
  isActive?: boolean;
}

export interface ClientSaveResult {
  client: Client;
  warnings: ClientWarning[];
}

export const clientKeys = {
  all: ["clients"] as const,
  list: (params: ClientListParams) => ["clients", "list", params] as const,
  detail: (id: string) => ["clients", "detail", id] as const,
};

export function listClients(params: ClientListParams = {}) {
  return apiFetchWithMeta<Client[], PageMeta>(`/clients${toQuery({ ...params })}`);
}

export function getClient(id: string) {
  return apiFetch<{ client: Client }>(`/clients/${id}`).then((result) => result.client);
}

export function createClient(input: CreateClientInput): Promise<ClientSaveResult> {
  return apiFetch<ClientSaveResult>("/clients", { method: "POST", body: input });
}

export function updateClient(id: string, input: UpdateClientInput): Promise<ClientSaveResult> {
  return apiFetch<ClientSaveResult>(`/clients/${id}`, { method: "PATCH", body: input });
}

/** Archive keeps the client's history. An archived client cannot be changed or get new work. */
export function archiveClient(id: string) {
  return apiFetch<{ client: Client }>(`/clients/${id}/archive`, { method: "POST" }).then(
    (result) => result.client,
  );
}

// --- Child lists: registrations, contacts, people, services --------------------------------

type ChildKind = "registrations" | "contacts" | "people" | "services";

interface ChildInputs {
  registrations: RegistrationInput;
  contacts: ContactInput;
  people: PersonInput;
  services: ClientServiceInput;
}

const childPath = (clientId: string, kind: ChildKind, childId?: string) =>
  `/clients/${clientId}/${kind}${childId ? `/${childId}` : ""}`;

/** Adds one row to a client's child list. The server checks the client is in the caller's scope. */
export function addChild<K extends ChildKind>(clientId: string, kind: K, input: ChildInputs[K]) {
  return apiFetch(childPath(clientId, kind), { method: "POST", body: input });
}

export function updateChild<K extends ChildKind>(
  clientId: string,
  kind: K,
  childId: string,
  input: ChildInputs[K],
) {
  return apiFetch(childPath(clientId, kind, childId), { method: "PATCH", body: input });
}

export function removeChild(clientId: string, kind: ChildKind, childId: string) {
  return apiFetch<{ ok: true }>(childPath(clientId, kind, childId), { method: "DELETE" });
}

export interface ClientStats {
  total: number;
  active: number;
  archived: number;
  entityTypes: number;
  teamCount: number;
}

export function getClientStats() {
  return apiFetch<ClientStats>("/clients/stats");
}

export function useClientStats() {
  return useQuery({ queryKey: ["clients", "stats"] as const, queryFn: getClientStats });
}

export function useClientList(params: ClientListParams) {
  return useQuery({ queryKey: clientKeys.list(params), queryFn: () => listClients(params) });
}

export function useClient(id: string, enabled = true) {
  return useQuery({ queryKey: clientKeys.detail(id), queryFn: () => getClient(id), enabled });
}
