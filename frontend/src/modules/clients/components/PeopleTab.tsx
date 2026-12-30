import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  addChild,
  PERSON_ROLES,
  PERSON_ROLE_LABELS,
  removeChild,
  updateChild,
  type Person,
  type PersonInput,
  type PersonRole,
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

interface PersonFormValues {
  name: string;
  role: PersonRole;
  panDin: string;
  /** Kept as text while typing; sent as a number, or null when blank. */
  shareholdingPct: string;
}

const blankPerson: PersonFormValues = {
  name: "",
  role: "DIRECTOR",
  panDin: "",
  shareholdingPct: "",
};

function fromPerson(row: Person): PersonFormValues {
  return {
    name: row.name,
    role: row.role,
    panDin: row.panDin ?? "",
    shareholdingPct: row.shareholdingPct === null ? "" : String(row.shareholdingPct),
  };
}

function toInput(values: PersonFormValues): PersonInput {
  return {
    name: values.name.trim(),
    role: values.role,
    panDin: values.panDin.trim() || null,
    shareholdingPct: values.shareholdingPct.trim() === "" ? null : Number(values.shareholdingPct),
  };
}

interface PersonFormProps {
  title: string;
  initial: PersonFormValues;
  submitting: boolean;
  onSave: (values: PersonFormValues) => void;
  onCancel: () => void;
}

function PersonForm({ title, initial, submitting, onSave, onCancel }: PersonFormProps) {
  const [values, setValues] = useState<PersonFormValues>(initial);
  const set = <K extends keyof PersonFormValues>(key: K, value: PersonFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  return (
    <ChildForm
      title={title}
      submitting={submitting}
      onSubmit={() => onSave(values)}
      onCancel={onCancel}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Name" htmlFor="person-name">
          <Input
            className={slsInput}
            id="person-name"
            value={values.name}
            onChange={(event) => set("name", event.target.value)}
            maxLength={120}
            required
          />
        </Field>
        <Field label="Role" htmlFor="person-role">
          <Select
            className={slsSelect}
            id="person-role"
            value={values.role}
            onChange={(event) => set("role", event.target.value as PersonRole)}
          >
            {PERSON_ROLES.map((role) => (
              <option key={role} value={role}>
                {PERSON_ROLE_LABELS[role]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="PAN / DIN" htmlFor="person-pan-din">
          <Input
            id="person-pan-din"
            value={values.panDin}
            onChange={(event) => set("panDin", event.target.value.toUpperCase())}
            maxLength={10}
            className={`${slsInput} font-mono uppercase`}
            autoComplete="off"
          />
        </Field>
        <Field label="Shareholding (%)" htmlFor="person-shareholding">
          <Input
            id="person-shareholding"
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step="0.01"
            value={values.shareholdingPct}
            onChange={(event) => set("shareholdingPct", event.target.value)}
            className={`${slsInput} max-w-40`}
          />
        </Field>
      </div>
    </ChildForm>
  );
}

/** Directors, partners and shareholders, with how much of the client each one holds. */
export function PeopleTab({ client, canEdit }: ClientTabProps) {
  const { save, pending, error } = useChildSave();
  const [editing, setEditing] = useState<string | null>(null);

  const total = Number(client.people.reduce((sum, person) => sum + (person.shareholdingPct ?? 0), 0).toFixed(2));

  const remove = (row: Person) => {
    if (window.confirm(`Remove ${row.name} from the people of this client?`)) {
      save(() => removeChild(client.id, "people", row.id));
    }
  };

  return (
    <section className="flex flex-col gap-3">
      <TabError error={error} />
      {canEdit && editing === null ? (
        <AddButton label="Add person" onClick={() => setEditing("new")} disabled={pending} />
      ) : null}

      {editing === "new" ? (
        <PersonForm
          title="Add person"
          initial={blankPerson}
          submitting={pending}
          onSave={(values) =>
            save(() => addChild(client.id, "people", toInput(values)), { onSuccess: () => setEditing(null) })
          }
          onCancel={() => setEditing(null)}
        />
      ) : null}

      {client.people.length === 0 && editing === null ? (
        <p className="rounded-[14px] border border-dashed border-black/15 bg-card px-5 py-[38px] text-center text-[13.5px] text-muted-foreground">
          No people recorded yet.
        </p>
      ) : null}

      <ChildList>
        {client.people.map((row) =>
          editing === row.id ? (
            <li key={row.id} className="p-3">
              <PersonForm
                title="Edit person"
                initial={fromPerson(row)}
                submitting={pending}
                onSave={(values) =>
                  save(() => updateChild(client.id, "people", row.id, toInput(values)), {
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
                {row.name}
                <Badge variant="outline">{PERSON_ROLE_LABELS[row.role]}</Badge>
              </p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                {[
                  row.panDin ? `PAN / DIN ${row.panDin}` : null,
                  row.shareholdingPct === null ? null : `${row.shareholdingPct}% shareholding`,
                ]
                  .filter(Boolean)
                  .join(" · ") || "No PAN / DIN or shareholding recorded"}
              </p>
            </ChildRow>
          ),
        )}
      </ChildList>

      {client.people.length > 0 ? (
        <p className={`text-[13px] ${total > 100 ? "font-medium text-amber-700" : "text-muted-foreground"}`}>
          Total shareholding: {total}%
          {total > 100 ? " — this adds up to more than 100%, please check the figures." : ""}
        </p>
      ) : null}
    </section>
  );
}
