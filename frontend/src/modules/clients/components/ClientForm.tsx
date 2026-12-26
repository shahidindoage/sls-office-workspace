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
      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-semibold">Identity</legend>
        <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
        <Field label="Legal name" htmlFor="legalName">
          <Input
            id="legalName"
            value={values.legalName}
            onChange={(event) => set("legalName", event.target.value)}
            maxLength={200}
            required
          />
        </Field>
        <Field label="Trade name" htmlFor="tradeName" hint="What the client is called day to day, if different.">
          <Input
            id="tradeName"
            value={values.tradeName}
            onChange={(event) => set("tradeName", event.target.value)}
            maxLength={200}
          />
        </Field>
        <Field label="Type of entity" htmlFor="entityType">
          <Select
            id="entityType"
            value={values.entityType}
            onChange={(event) => set("entityType", event.target.value as ClientEntityType)}
          >
            {CLIENT_ENTITY_TYPES.map((type) => (
              <option key={type} value={type}>
                {ENTITY_TYPE_LABELS[type]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Work starts" htmlFor="startPeriod" hint="e.g. 2026-04 or FY2026-27">
          <Input
            id="startPeriod"
            value={values.startPeriod}
            onChange={(event) => set("startPeriod", event.target.value)}
            maxLength={20}
          />
        </Field>
        <Field label="PAN" htmlFor="pan" hint="5 letters, 4 digits, 1 letter, e.g. AAACS1234A">
          <Input
            id="pan"
            value={values.pan}
            onChange={(event) => set("pan", event.target.value.toUpperCase())}
            maxLength={10}
            className="font-mono uppercase"
            autoComplete="off"
          />
        </Field>
        <Field label="TAN" htmlFor="tan" hint="4 letters, 5 digits, 1 letter, e.g. AHMA12345A">
          <Input
            id="tan"
            value={values.tan}
            onChange={(event) => set("tan", event.target.value.toUpperCase())}
            maxLength={10}
            className="font-mono uppercase"
            autoComplete="off"
          />
        </Field>
        <Field label="CIN / LLPIN" htmlFor="cinLlpin" hint="21-character CIN or 7–8 digit LLPIN" className="sm:col-span-2">
          <Input
            id="cinLlpin"
            value={values.cinLlpin}
            onChange={(event) => set("cinLlpin", event.target.value.toUpperCase())}
            maxLength={21}
            className="font-mono uppercase"
            autoComplete="off"
          />
        </Field>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-semibold">Address</legend>
        <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
        <Field label="Address line 1" htmlFor="addressLine1">
          <Input
            id="addressLine1"
            value={values.addressLine1}
            onChange={(event) => set("addressLine1", event.target.value)}
            maxLength={200}
          />
        </Field>
        <Field label="Address line 2" htmlFor="addressLine2">
          <Input
            id="addressLine2"
            value={values.addressLine2}
            onChange={(event) => set("addressLine2", event.target.value)}
            maxLength={200}
          />
        </Field>
        <Field label="City" htmlFor="city">
          <Input
            id="city"
            value={values.city}
            onChange={(event) => set("city", event.target.value)}
            maxLength={80}
          />
        </Field>
        <Field label="State" htmlFor="state">
          <Input
            id="state"
            value={values.state}
            onChange={(event) => set("state", event.target.value)}
            maxLength={80}
          />
        </Field>
        <Field label="PIN code" htmlFor="pincode">
          <Input
            id="pincode"
            inputMode="numeric"
            value={values.pincode}
            onChange={(event) => set("pincode", event.target.value)}
            maxLength={6}
            className="max-w-40"
          />
        </Field>
        </div>
      </fieldset>

      {extra}

      {error ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : submitLabel}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** One label / value pair of a read-only details grid. */
export function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words text-sm">{value || "—"}</dd>
    </div>
  );
}

/** The client's details for people who cannot edit them: Team Members, and archived clients. */
export function ClientDetailsView({ client }: { client: Client }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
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
