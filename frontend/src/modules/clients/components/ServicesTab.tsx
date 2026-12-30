import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { apiErrorText } from "@/lib/api";
import { useServices } from "@/modules/services/api";
import { addChild, removeChild, updateChild, type ClientService } from "../api";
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

interface ServiceFormValues {
  serviceCode: string;
  startPeriod: string;
  isActive: boolean;
}

const blankService: ServiceFormValues = {
  serviceCode: "",
  startPeriod: "",
  isActive: true,
};

function fromService(row: ClientService): ServiceFormValues {
  return {
    serviceCode: row.serviceCode,
    startPeriod: row.startPeriod ?? "",
    isActive: row.isActive,
  };
}

interface ServiceFormProps {
  title: string;
  initial: ServiceFormValues;
  /** Create only: the services not yet on the client. */
  options?: { code: string; name: string }[];
  submitting: boolean;
  onSave: (values: ServiceFormValues) => void;
  onCancel: () => void;
}

function ServiceForm({ title, initial, options, submitting, onSave, onCancel }: ServiceFormProps) {
  const [values, setValues] = useState<ServiceFormValues>(initial);
  const set = <K extends keyof ServiceFormValues>(key: K, value: ServiceFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  return (
    <ChildForm
      title={title}
      submitting={submitting}
      onSubmit={() => onSave(values)}
      onCancel={onCancel}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Service" htmlFor="client-service-code">
          {options ? (
            <Select
              className={slsSelect}
              id="client-service-code"
              value={values.serviceCode}
              onChange={(event) => set("serviceCode", event.target.value)}
              required
            >
              <option value="" disabled>
                Select…
              </option>
              {options.map((service) => (
                <option key={service.code} value={service.code}>
                  {service.name}
                </option>
              ))}
            </Select>
          ) : (
            // A service cannot be swapped for another one; remove it and add the right one.
            <Input id="client-service-code" value={values.serviceCode} disabled className={slsInput} />
          )}
        </Field>
        <Field label="Since" htmlFor="client-service-start" hint="e.g. 2026-04 or FY2026-27">
          <Input
            className={slsInput}
            id="client-service-start"
            value={values.startPeriod}
            onChange={(event) => set("startPeriod", event.target.value)}
            maxLength={20}
          />
        </Field>
        <label className="flex items-center gap-2.5 text-[13.5px] font-medium sm:col-span-2">
          <input
            type="checkbox"
            className="size-4 accent-black"
            checked={values.isActive}
            onChange={(event) => set("isActive", event.target.checked)}
          />
          Active — SLS is currently doing this for the client
        </label>
      </div>
    </ChildForm>
  );
}

/** The services from the catalogue (Module 1.2) that SLS handles for this client. */
export function ServicesTab({ client, canEdit }: ClientTabProps) {
  const { save, pending, error } = useChildSave();
  const [editing, setEditing] = useState<string | null>(null);
  const catalog = useServices();

  const services = catalog.data?.data ?? [];
  const nameOf = (code: string) => services.find((service) => service.code === code)?.name ?? code;
  const onClient = new Set(client.services.map((row) => row.serviceCode));

  const remove = (row: ClientService) => {
    if (window.confirm(`Stop handling ${nameOf(row.serviceCode)} for this client? Past work is kept.`)) {
      save(() => removeChild(client.id, "services", row.id));
    }
  };

  return (
    <section className="flex flex-col gap-3">
      <TabError error={error} />
      {catalog.isError ? (
        <TabError error={`Could not load the service catalogue: ${apiErrorText(catalog.error)}`} />
      ) : null}
      {canEdit && editing === null ? (
        <AddButton label="Add service" onClick={() => setEditing("new")} disabled={pending} />
      ) : null}

      {editing === "new" ? (
        <ServiceForm
          title="Add service"
          initial={blankService}
          options={services.filter((service) => !onClient.has(service.code))}
          submitting={pending}
          onSave={(values) =>
            save(() => addChild(client.id, "services", values), { onSuccess: () => setEditing(null) })
          }
          onCancel={() => setEditing(null)}
        />
      ) : null}

      {client.services.length === 0 && editing === null ? (
        <p className="rounded-[14px] border border-dashed border-black/15 bg-card px-5 py-[38px] text-center text-[13.5px] text-muted-foreground">
          No services yet.
        </p>
      ) : null}

      <ChildList>
        {client.services.map((row) =>
          editing === row.id ? (
            <li key={row.id} className="p-3">
              <ServiceForm
                title={`Edit ${nameOf(row.serviceCode)}`}
                initial={fromService(row)}
                submitting={pending}
                onSave={(values) =>
                  save(() => updateChild(client.id, "services", row.id, values), {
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
                {nameOf(row.serviceCode)}
                <Badge variant="outline">{row.serviceCode}</Badge>
                {row.isActive ? null : <Badge variant="secondary">Inactive</Badge>}
              </p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                {row.startPeriod ? `Since ${row.startPeriod}` : "No start period recorded"}
              </p>
            </ChildRow>
          ),
        )}
      </ChildList>
    </section>
  );
}
