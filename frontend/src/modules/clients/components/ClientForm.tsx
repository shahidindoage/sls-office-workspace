import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatIst } from "@/lib/date";
import { CLIENT_ENTITY_TYPES, ENTITY_TYPE_LABELS, type Client, type ClientDetailsInput, type ClientEntityType } from "../api";

export interface ClientFormValues {
  legalName: string;
  tradeName: string;
  entityType: ClientEntityType;
  pan: string;
  tan: string;
  cinLlpin: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pincode: string;
  startPeriod: string;
}

export const emptyClientForm: ClientFormValues = {
  legalName: "",
  tradeName: "",
  entityType: "COMPANY",
  pan: "",
  tan: "",
  cinLlpin: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  pincode: "",
  startPeriod: "",
};

export function clientToForm(client: Client): ClientFormValues {
  return {
    legalName: client.legalName,
    tradeName: client.tradeName ?? "",
    entityType: client.entityType,
    pan: client.pan ?? "",
    tan: client.tan ?? "",
    cinLlpin: client.cinLlpin ?? "",
    addressLine1: client.addressLine1 ?? "",
    addressLine2: client.addressLine2 ?? "",
    city: client.city ?? "",
    state: client.state ?? "",
    pincode: client.pincode ?? "",
    startPeriod: client.startPeriod ?? "",
  };
}

function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

/** Create: blank optional fields are left out. */
export function clientFormToCreate(values: ClientFormValues): ClientDetailsInput {
  return {
    legalName: values.legalName.trim(),
    entityType: values.entityType,
    tradeName: optional(values.tradeName),
    pan: optional(values.pan),
    tan: optional(values.tan),
    cinLlpin: optional(values.cinLlpin),
    addressLine1: optional(values.addressLine1),
    addressLine2: optional(values.addressLine2),
    city: optional(values.city),
    state: optional(values.state),
    pincode: optional(values.pincode),
    startPeriod: optional(values.startPeriod),
  };
}

/** Update: blank optional fields are cleared (null). */
export function clientFormToUpdate(values: ClientFormValues): ClientDetailsInput {
  return {
    legalName: values.legalName.trim(),
    entityType: values.entityType,
    tradeName: optional(values.tradeName) ?? null,
    pan: optional(values.pan) ?? null,
    tan: optional(values.tan) ?? null,
    cinLlpin: optional(values.cinLlpin) ?? null,
    addressLine1: optional(values.addressLine1) ?? null,
    addressLine2: optional(values.addressLine2) ?? null,
    city: optional(values.city) ?? null,
    state: optional(values.state) ?? null,
    pincode: optional(values.pincode) ?? null,
    startPeriod: optional(values.startPeriod) ?? null,
  };
}

const formInput = "h-10 rounded-full border-black/15 bg-secondary/60 px-[13px] text-[13.5px] shadow-none focus-visible:bg-white focus-visible:ring-sls-lime";
const formSelect = "h-10 rounded-full border-black/15 bg-white text-[13.5px] shadow-none focus-visible:ring-sls-lime";

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-3.5 rounded-[14px] border border-black/10 bg-card p-4 sm:p-5">
      <legend className="px-1 text-[15px] font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

interface ClientFormProps {
  initial: ClientFormValues;
  /** Extra fields rendered above the buttons — the team pickers on the add page. */
  extra?: ReactNode;
  submitting: boolean;
  error: string | null;
  submitLabel: string;
  onSubmit: (values: ClientFormValues) => void;
  onCancel: () => void;
}

/** The client's own details: identity, tax ids, address. Formats are checked by the server. */
export function ClientForm({
  initial,
  extra,
  submitting,
  error,
  submitLabel,
  onSubmit,
  onCancel,
}: ClientFormProps) {
  const [values, setValues] = useState<ClientFormValues>(initial);

  const set = <K extends keyof ClientFormValues>(key: K, value: ClientFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(values);
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
      <FormSection title="Identity">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Legal name" htmlFor="legalName">
            <Input id="legalName" value={values.legalName} onChange={(e) => set("legalName", e.target.value)} maxLength={200} required className={formInput} placeholder="e.g. Acme Traders Pvt Ltd" autoFocus />
          </Field>
          <Field label="Trade name" htmlFor="tradeName" hint="What the client is called day to day, if different.">
            <Input id="tradeName" value={values.tradeName} onChange={(e) => set("tradeName", e.target.value)} maxLength={200} className={formInput} placeholder="Optional" />
          </Field>
          <Field label="Type of entity" htmlFor="entityType">
            <Select id="entityType" value={values.entityType} onChange={(e) => set("entityType", e.target.value as ClientEntityType)} className={formSelect}>
              {CLIENT_ENTITY_TYPES.map((type) => (<option key={type} value={type}>{ENTITY_TYPE_LABELS[type]}</option>))}
            </Select>
          </Field>
          <Field label="Work starts" htmlFor="startPeriod" hint="e.g. 2026-04 or FY2026-27">
            <Input id="startPeriod" value={values.startPeriod} onChange={(e) => set("startPeriod", e.target.value)} maxLength={20} className={formInput} placeholder="2026-04" />
          </Field>
          <Field label="PAN" htmlFor="pan" hint="5 letters, 4 digits, 1 letter, e.g. AAACS1234A">
            <Input id="pan" value={values.pan} onChange={(e) => set("pan", e.target.value.toUpperCase())} maxLength={10} autoComplete="off" className={formInput + " font-mono uppercase"} placeholder="AAACS1234A" />
          </Field>
          <Field label="TAN" htmlFor="tan" hint="4 letters, 5 digits, 1 letter, e.g. AHMA12345A">
            <Input id="tan" value={values.tan} onChange={(e) => set("tan", e.target.value.toUpperCase())} maxLength={10} autoComplete="off" className={formInput + " font-mono uppercase"} placeholder="AHMA12345A" />
          </Field>
          <Field label="CIN / LLPIN" htmlFor="cinLlpin" hint="21-character CIN or 7-8 digit LLPIN" className="sm:col-span-2">
            <Input id="cinLlpin" value={values.cinLlpin} onChange={(e) => set("cinLlpin", e.target.value.toUpperCase())} maxLength={21} autoComplete="off" className={formInput + " font-mono uppercase"} placeholder="Optional" />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Address">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Address line 1" htmlFor="addressLine1">
            <Input id="addressLine1" value={values.addressLine1} onChange={(e) => set("addressLine1", e.target.value)} maxLength={200} className={formInput} placeholder="Street / building" />
          </Field>
          <Field label="Address line 2" htmlFor="addressLine2">
            <Input id="addressLine2" value={values.addressLine2} onChange={(e) => set("addressLine2", e.target.value)} maxLength={200} className={formInput} placeholder="Optional" />
          </Field>
          <Field label="City" htmlFor="city">
            <Input id="city" value={values.city} onChange={(e) => set("city", e.target.value)} maxLength={80} className={formInput} placeholder="e.g. Kolkata" />
          </Field>
          <Field label="State" htmlFor="state">
            <Input id="state" value={values.state} onChange={(e) => set("state", e.target.value)} maxLength={80} className={formInput} placeholder="e.g. West Bengal" />
          </Field>
          <Field label="PIN code" htmlFor="pincode">
            <Input id="pincode" inputMode="numeric" value={values.pincode} onChange={(e) => set("pincode", e.target.value)} maxLength={6} className={formInput + " max-w-40"} placeholder="700001" />
          </Field>
        </div>
      </FormSection>

      {extra}

      {error ? (
        <p role="alert" className="rounded-[12px] border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-[13.5px] text-destructive">{error}</p>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-black/10 pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={submitting} className="h-10 rounded-full border-black/20 px-4 text-[13.5px] hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime">Cancel</Button>
        <Button type="submit" disabled={submitting} className="h-10 rounded-full bg-black px-5 text-[13.5px] text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime">
          {submitting ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}

/** One label / value pair of a read-only details grid. */
export function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-words text-[13.5px] leading-relaxed text-secondary-foreground">{value || "—"}</dd>
    </div>
  );
}

/** The client's details for people who cannot edit them: Team Members, and archived clients. */
export function ClientDetailsView({ client }: { client: Client }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-4 rounded-[14px] border border-black/10 bg-card p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
      <Detail label="Trade name" value={client.tradeName} />
      <Detail label="Type of entity" value={ENTITY_TYPE_LABELS[client.entityType]} />
      <Detail label="Work starts" value={client.startPeriod} />
      <Detail label="Added on" value={formatIst(client.createdAt, false)} />
      <Detail label="PAN" value={client.pan} />
      <Detail label="TAN" value={client.tan} />
      <Detail label="CIN / LLPIN" value={client.cinLlpin} />
      <Detail label="Address" value={[client.addressLine1, client.addressLine2].filter(Boolean).join(", ")} />
      <Detail label="City" value={client.city} />
      <Detail label="State" value={client.state} />
      <Detail label="PIN code" value={client.pincode} />
    </dl>
  );
}
