import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  addChild,
  REGISTRATION_TYPES,
  removeChild,
  updateChild,
  type Registration,
  type RegistrationType,
} from "../api";
import {
  AddButton,
  ChildForm,
  ChildList,
  ChildRow,
  RowActions,
  TabError,
  useChildSave,
  type ClientTabProps,
} from "./ChildPanel";

const slsInput = "h-10 rounded-full border-black/15 bg-secondary/60 px-[13px] text-[13.5px] shadow-none focus-visible:bg-white focus-visible:ring-sls-lime";
const slsSelect = "h-10 rounded-full border-black/15 bg-white text-[13.5px] shadow-none focus-visible:ring-sls-lime";

interface RegistrationFormValues {
  type: RegistrationType;
  number: string;
  state: string;
  address: string;
  isActive: boolean;
}

const blankRegistration: RegistrationFormValues = {
  type: "GST",
  number: "",
  state: "",
  address: "",
  isActive: true,
};

function fromRegistration(row: Registration): RegistrationFormValues {
  return {
    type: row.type,
    number: row.number,
    state: row.state ?? "",
    address: row.address ?? "",
    isActive: row.isActive,
  };
}

interface RegistrationFormProps {
  title: string;
  initial: RegistrationFormValues;
  submitting: boolean;
  onSave: (values: RegistrationFormValues) => void;
  onCancel: () => void;
}

function RegistrationForm({ title, initial, submitting, onSave, onCancel }: RegistrationFormProps) {
  const [values, setValues] = useState<RegistrationFormValues>(initial);
  const set = <K extends keyof RegistrationFormValues>(key: K, value: RegistrationFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const hint =
    values.type === "GST"
      ? "15-character GSTIN, e.g. 27AAACS1234A1Z1"
      : values.type === "TAN"
        ? "10 characters, e.g. AHMA12345A"
        : undefined;

  return (
    <ChildForm
      title={title}
      submitting={submitting}
      onSubmit={() => onSave(values)}
      onCancel={onCancel}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Type" htmlFor="registration-type">
          <Select
            className={slsSelect}
            id="registration-type"
            value={values.type}
            onChange={(event) => set("type", event.target.value as RegistrationType)}
          >
            {REGISTRATION_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Number" htmlFor="registration-number" hint={hint}>
          <Input
            id="registration-number"
            value={values.number}
            onChange={(event) => set("number", event.target.value.toUpperCase())}
            maxLength={40}
            className={`${slsInput} font-mono uppercase`}
            autoComplete="off"
            required
          />
        </Field>
        {values.type === "GST" ? (
          <>
            <Field label="State" htmlFor="registration-state">
              <Input
                className={slsInput}
                id="registration-state"
                value={values.state}
                onChange={(event) => set("state", event.target.value)}
                maxLength={60}
              />
            </Field>
            <Field label="Address on the GST registration" htmlFor="registration-address">
              <Input
                className={slsInput}
                id="registration-address"
                value={values.address}
                onChange={(event) => set("address", event.target.value)}
                maxLength={300}
              />
            </Field>
          </>
        ) : null}
        <label className="flex items-center gap-2.5 text-[13.5px] font-medium sm:col-span-2">
          <input
            type="checkbox"
            className="size-4 accent-black"
            checked={values.isActive}
            onChange={(event) => set("isActive", event.target.checked)}
          />
          Active
        </label>
      </div>
    </ChildForm>
  );
}

/** GST, TAN, PF and ESI registrations. A GST or TAN number can be on only one client. */
export function RegistrationsTab({ client, canEdit }: ClientTabProps) {
  const { save, pending, error } = useChildSave();
  // The row being edited, or "new" while adding.
  const [editing, setEditing] = useState<string | null>(null);

  const remove = (row: Registration) => {
    if (window.confirm(`Remove this ${row.type} registration (${row.number})?`)) {
      save(() => removeChild(client.id, "registrations", row.id));
    }
  };

  return (
    <section className="flex flex-col gap-3">
      <TabError error={error} />
      {canEdit && editing === null ? (
        <AddButton label="Add registration" onClick={() => setEditing("new")} disabled={pending} />
      ) : null}

      {editing === "new" ? (
        <RegistrationForm
          title="Add registration"
          initial={blankRegistration}
          submitting={pending}
          onSave={(values) =>
            save(() => addChild(client.id, "registrations", values), { onSuccess: () => setEditing(null) })
          }
          onCancel={() => setEditing(null)}
        />
      ) : null}

      {client.registrations.length === 0 && editing === null ? (
        <p className="rounded-[14px] border border-dashed border-black/15 bg-card px-5 py-[38px] text-center text-[13.5px] text-muted-foreground">
          No registrations yet.
        </p>
      ) : null}

      <ChildList>
        {client.registrations.map((row) =>
          editing === row.id ? (
            <li key={row.id} className="p-3">
              <RegistrationForm
                title={`Edit ${row.type} registration`}
                initial={fromRegistration(row)}
                submitting={pending}
                onSave={(values) =>
                  save(() => updateChild(client.id, "registrations", row.id, values), {
                    onSuccess: () => setEditing(null),
                  })
                }
                onCancel={() => setEditing(null)}
              />
            </li>
          ) : (
            <ChildRow
              key={row.id}
              actions={
                canEdit ? (
                  <RowActions onEdit={() => setEditing(row.id)} onDelete={() => remove(row)} disabled={pending} />
                ) : undefined
              }
            >
              <p className="flex flex-wrap items-center gap-2 text-[14.5px] font-semibold leading-snug">
                <span className="font-mono text-[13.5px] font-semibold tracking-[0.02em]">{row.number}</span>
                <Badge variant="outline">{row.type}</Badge>
                {row.isActive ? null : <Badge variant="secondary">Inactive</Badge>}
              </p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                {[row.state, row.address].filter(Boolean).join(" · ") || "No state or address recorded"}
              </p>
            </ChildRow>
          ),
        )}
      </ChildList>
    </section>
  );
}
