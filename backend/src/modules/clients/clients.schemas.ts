import { z } from "zod";

// --- Indian identifier formats ---------------------------------------------------------

export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const TAN_RE = /^[A-Z]{4}[0-9]{5}[A-Z]$/;
const CIN_RE = /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/;
const LLPIN_RE = /^[0-9]{7,8}$/;
const SERVICE_CODE_RE = /^[A-Z][A-Z0-9_]{0,19}$/;

const panSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(PAN_RE, "PAN must be 5 letters, 4 digits and 1 letter, e.g. AAACS1234A");
const tanSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(TAN_RE, "TAN must be 4 letters, 5 digits and 1 letter, e.g. AHMA12345A");
const cinLlpinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((value) => CIN_RE.test(value) || LLPIN_RE.test(value), "Enter a valid CIN (21 characters) or LLPIN (7–8 digits)");

const staffId = (label: string) => z.string().uuid(`Invalid ${label} id`);

const short = (max: number) => z.string().trim().max(max);

// --- Client ----------------------------------------------------------------------------

export const createClientSchema = z.object({
  legalName: z.string().trim().min(1, "Legal name is required").max(200),
  tradeName: short(200).optional(),
  entityType: z.enum(["COMPANY", "LLP", "PARTNERSHIP", "PROPRIETOR", "TRUST", "INDIVIDUAL", "OTHER"]),
  pan: panSchema.optional(),
  tan: tanSchema.optional(),
  cinLlpin: cinLlpinSchema.optional(),
  partnerStaffId: staffId("staff").optional(),
  tlStaffId: staffId("staff").optional(),
  defaultTmStaffId: staffId("staff").optional(),
  addressLine1: short(200).optional(),
  addressLine2: short(200).optional(),
  city: short(80).optional(),
  state: short(80).optional(),
  pincode: z.string().trim().regex(/^[0-9]{6}$/, "PIN code must be 6 digits").optional(),
  startPeriod: short(20).optional(),
});

/** Every field is optional; a `null` clears the field. The client code never changes. */
export const updateClientSchema = z
  .object({
    legalName: z.string().trim().min(1, "Legal name is required").max(200).optional(),
    tradeName: short(200).nullable().optional(),
    entityType: z.enum(["COMPANY", "LLP", "PARTNERSHIP", "PROPRIETOR", "TRUST", "INDIVIDUAL", "OTHER"]).optional(),
    pan: panSchema.nullable().optional(),
    tan: tanSchema.nullable().optional(),
    cinLlpin: cinLlpinSchema.nullable().optional(),
    partnerStaffId: staffId("staff").nullable().optional(),
    tlStaffId: staffId("staff").nullable().optional(),
    defaultTmStaffId: staffId("staff").nullable().optional(),
    addressLine1: short(200).nullable().optional(),
    addressLine2: short(200).nullable().optional(),
    city: short(80).nullable().optional(),
    state: short(80).nullable().optional(),
    pincode: z.string().trim().regex(/^[0-9]{6}$/, "PIN code must be 6 digits").nullable().optional(),
    startPeriod: short(20).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field must be provided" });

// --- Registrations ---------------------------------------------------------------------

const registrationFields = {
  type: z.enum(["GST", "TAN", "PF", "ESI", "OTHER"]),
  // The GSTIN, TAN, PF or ESI number. GST and TAN numbers are format-checked.
  number: z.string().trim().toUpperCase().min(1, "Number is required").max(40),
  state: short(60).nullable().optional(),
  address: short(300).nullable().optional(),
};

const numberIsValid = (type: string, number: string) =>
  type === "GST" ? GSTIN_RE.test(number) : type === "TAN" ? TAN_RE.test(number) : true;

export const createRegistrationSchema = z
  .object(registrationFields)
  .refine((value) => numberIsValid(value.type, value.number), {
    message: "Enter a valid number for this registration type (GST: 15-character GSTIN, TAN: 10 characters)",
    path: ["number"],
  });

export const updateRegistrationSchema = z
  .object({ ...registrationFields, isActive: z.boolean().optional() })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field must be provided" })
  .refine((value) => value.type === undefined || value.number === undefined || numberIsValid(value.type, value.number), {
    message: "Enter a valid number for this registration type (GST: 15-character GSTIN, TAN: 10 characters)",
    path: ["number"],
  });

// --- Contacts --------------------------------------------------------------------------

const contactFields = {
  name: z.string().trim().min(1, "Name is required").max(120),
  // null clears the email.
  email: z.string().trim().email("A valid email is required").max(200).nullable().optional(),
  phone: short(20).nullable().optional(),
  designation: short(80).nullable().optional(),
  // The one contact SLS deals with by default. Making a contact main clears the flag on the others.
  isMain: z.boolean().default(false),
};

export const createContactSchema = z.object(contactFields);

export const updateContactSchema = z
  .object({ ...contactFields, isMain: z.boolean().optional() })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field must be provided" });

// --- People (directors / partners / shareholders) ---------------------------------------

const personFields = {
  name: z.string().trim().min(1, "Name is required").max(120),
  // null clears it. Optional: a shareholder of a small firm often has no DIN on record.
  panDin: z.string().trim().toUpperCase().max(10, "PAN / DIN is at most 10 characters").nullable().optional(),
  role: z.enum(["DIRECTOR", "PARTNER", "SHAREHOLDER"]),
  shareholdingPct: z.number().min(0).max(100).nullable().optional(),
};

export const createPersonSchema = z.object(personFields);

export const updatePersonSchema = z
  .object(personFields)
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field must be provided" });

// --- Services in scope -------------------------------------------------------------------

export const createClientServiceSchema = z.object({
  // A code from the service catalog (Module 1.2), e.g. GST, TDS, ACCOUNTS.
  serviceCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(SERVICE_CODE_RE, "Use 1–20 letters, digits or underscores, starting with a letter"),
  startPeriod: short(20).optional(),
});

/** The service itself cannot be changed — remove it and add another instead. */
export const updateClientServiceSchema = z
  .object({
    startPeriod: short(20).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: "At least one field must be provided" });

export type CreateClientInput = z.infer<typeof createClientSchema>;
export type UpdateClientInput = z.infer<typeof updateClientSchema>;
export type CreateRegistrationInput = z.infer<typeof createRegistrationSchema>;
export type UpdateRegistrationInput = z.infer<typeof updateRegistrationSchema>;
export type CreateContactInput = z.infer<typeof createContactSchema>;
export type UpdateContactInput = z.infer<typeof updateContactSchema>;
export type CreatePersonInput = z.infer<typeof createPersonSchema>;
export type UpdatePersonInput = z.infer<typeof updatePersonSchema>;
export type CreateClientServiceInput = z.infer<typeof createClientServiceSchema>;
export type UpdateClientServiceInput = z.infer<typeof updateClientServiceSchema>;
