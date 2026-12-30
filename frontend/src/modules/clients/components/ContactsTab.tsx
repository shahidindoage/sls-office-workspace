import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  addChild,
  removeChild,
  updateChild,
  type Contact,
  type ContactInput,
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

interface ContactFormValues {
  name: string;
  designation: string;
  email: string;
  phone: string;
  isMain: boolean;
}

const blankContact: ContactFormValues = {
  name: "",
  designation: "",
  email: "",
  phone: "",
  isMain: false,
};

function fromContact(row: Contact): ContactFormValues {
  return {
    name: row.name,
    designation: row.designation ?? "",
    email: row.email ?? "",
    phone: row.phone ?? "",
    isMain: row.isMain,
  };
}

function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

/** Blank optional fields are sent as null, so they are stored empty rather than as "". */
function toInput(values: ContactFormValues): ContactInput {
  return {
    name: values.name.trim(),
    email: optional(values.email) ?? null,
    phone: optional(values.phone) ?? null,
    designation: optional(values.designation) ?? null,
    isMain: values.isMain,
  };
}

interface ContactFormProps {
  title: string;
  initial: ContactFormValues;
  submitting: boolean;
  onSave: (values: ContactFormValues) => void;
  onCancel: () => void;
}

function ContactForm({ title, initial, submitting, onSave, onCancel }: ContactFormProps) {
  const [values, setValues] = useState<ContactFormValues>(initial);
  const set = <K extends keyof ContactFormValues>(key: K, value: ContactFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  return (
    <ChildForm
      title={title}
      submitting={submitting}
      onSubmit={() => onSave(values)}
      onCancel={onCancel}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Name" htmlFor="contact-name">
          <Input
            className={slsInput}
            id="contact-name"
            value={values.name}
            onChange={(event) => set("name", event.target.value)}
            maxLength={120}
            required
          />
        </Field>
        <Field label="Designation" htmlFor="contact-designation">
          <Input
            className={slsInput}
            id="contact-designation"
            value={values.designation}
            onChange={(event) => set("designation", event.target.value)}
            maxLength={80}
          />
        </Field>
        <Field label="Email" htmlFor="contact-email">
          <Input
            className={slsInput}
            id="contact-email"
            type="email"
            value={values.email}
            onChange={(event) => set("email", event.target.value)}
            maxLength={200}
          />
        </Field>
        <Field label="Phone" htmlFor="contact-phone">
          <Input
            className={slsInput}
            id="contact-phone"
            type="tel"
            value={values.phone}
            onChange={(event) => set("phone", event.target.value)}
            maxLength={20}
          />
        </Field>
        <label className="flex items-center gap-2.5 text-[13.5px] font-medium sm:col-span-2">
          <input
            type="checkbox"
            checked={values.isMain}
            onChange={(event) => set("isMain", event.target.checked)}
            className="size-4 accent-black"
          />
          Main contact — SLS writes to this person first
        </label>
      </div>
    </ChildForm>
  );
}

/** People at the client SLS deals with. One of them is the main contact. */
export function ContactsTab({ client, canEdit }: ClientTabProps) {
  const { save, pending, error } = useChildSave();
  const [editing, setEditing] = useState<string | null>(null);

  // The first contact of a client becomes the main one by default.
  const blank: ContactFormValues = {
    ...blankContact,
    isMain: !client.contacts.some((contact) => contact.isMain),
  };

  const remove = (row: Contact) => {
    if (window.confirm(`Remove ${row.name} from the contacts?`)) {
      save(() => removeChild(client.id, "contacts", row.id));
    }
  };

  return (
    <section className="flex flex-col gap-3">
      <TabError error={error} />
      {canEdit && editing === null ? (
        <AddButton label="Add contact" onClick={() => setEditing("new")} disabled={pending} />
      ) : null}

      {editing === "new" ? (
        <ContactForm
          title="Add contact"
          initial={blank}
          submitting={pending}
          onSave={(values) =>
            save(() => addChild(client.id, "contacts", toInput(values)), { onSuccess: () => setEditing(null) })
          }
          onCancel={() => setEditing(null)}
        />
      ) : null}

      {client.contacts.length === 0 && editing === null ? (
        <p className="rounded-[14px] border border-dashed border-black/15 bg-card px-5 py-[38px] text-center text-[13.5px] text-muted-foreground">
          No contacts yet.
        </p>
      ) : null}

      <ChildList>
        {client.contacts.map((row) =>
          editing === row.id ? (
            <li key={row.id} className="p-3">
              <ContactForm
                title="Edit contact"
                initial={fromContact(row)}
                submitting={pending}
                onSave={(values) =>
                  save(() => updateChild(client.id, "contacts", row.id, toInput(values)), {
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
                {row.isMain ? <Badge variant="success">Main contact</Badge> : null}
              </p>
              <p className="mt-0.5 break-words text-[13px] leading-relaxed text-muted-foreground">
                {[row.designation, row.email, row.phone].filter(Boolean).join(" · ") ||
                  "No designation or contact details"}
              </p>
            </ChildRow>
          ),
        )}
      </ChildList>
    </section>
  );
}
