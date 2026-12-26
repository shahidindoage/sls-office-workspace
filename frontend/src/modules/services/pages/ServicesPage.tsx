import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { apiErrorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import {
  FREQUENCY_LABELS,
  SERVICE_FREQUENCIES,
  createService,
  deleteService,
  servicesKeys,
  updateService,
  useServices,
  type Service,
  type ServiceFrequency,
} from "../api";

/** `id` is null while adding a service. */
interface ServiceDraft {
  id: string | null;
  code: string;
  name: string;
  frequency: ServiceFrequency;
}

const emptyDraft: ServiceDraft = { id: null, code: "", name: "", frequency: "MONTHLY" };

export function ServicesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canManage = user?.role === "PARTNER" || user?.role === "HR_ADMIN";

  const servicesQuery = useServices();
  const [draft, setDraft] = useState<ServiceDraft | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: servicesKeys.all });
  };

  const saveMutation = useMutation({
    mutationFn: (values: ServiceDraft) =>
      values.id
        ? updateService(values.id, { name: values.name.trim(), frequency: values.frequency })
        : createService({
            code: values.code.trim().toUpperCase(),
            name: values.name.trim(),
            frequency: values.frequency,
          }),
    onSuccess: async () => {
      await refresh();
      setDraft(null);
      setError(null);
    },
    onError: (err) => setError(apiErrorText(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteService(id),
    onSuccess: async () => {
      await refresh();
      setError(null);
    },
    onError: (err) => setError(apiErrorText(err)),
  });

  const services = servicesQuery.data?.data ?? [];

  const startCreate = () => {
    setError(null);
    setDraft(emptyDraft);
  };

  const startEdit = (service: Service) => {
    setError(null);
    setDraft({ id: service.id, code: service.code, name: service.name, frequency: service.frequency });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (draft) saveMutation.mutate(draft);
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">Services</h1>
          <p className="text-sm text-muted-foreground">
            The service catalog used for clients, recurring work and templates.
          </p>
        </div>
        {canManage && !draft ? (
          <Button size="sm" onClick={startCreate}>
            <Plus className="size-4" />
            Add service
          </Button>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {draft ? (
        <Card>
          <CardContent className="p-4">
            <form className="grid grid-cols-1 gap-4 sm:grid-cols-3" onSubmit={handleSubmit}>
              <Field
                label="Code"
                htmlFor="serviceCode"
                hint={draft.id ? "The code cannot be changed after creation." : "Letters, digits or underscores, e.g. GST or IT_AUDIT."}
              >
                <Input
                  id="serviceCode"
                  value={draft.code}
                  onChange={(event) => setDraft({ ...draft, code: event.target.value })}
                  placeholder="e.g. GST"
                  maxLength={20}
                  pattern="[A-Za-z][A-Za-z0-9_]{0,19}"
                  disabled={!!draft.id}
                  autoFocus={!draft.id}
                  required
                />
              </Field>
              <Field label="Name" htmlFor="serviceName">
                <Input
                  id="serviceName"
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  placeholder="e.g. GST Returns"
                  maxLength={80}
                  required
                />
              </Field>
              <Field label="Frequency" htmlFor="serviceFrequency">
                <Select
                  id="serviceFrequency"
                  value={draft.frequency}
                  onChange={(event) =>
                    setDraft({ ...draft, frequency: event.target.value as ServiceFrequency })
                  }
                >
                  {SERVICE_FREQUENCIES.map((frequency) => (
                    <option key={frequency} value={frequency}>
                      {FREQUENCY_LABELS[frequency]}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="flex gap-2 sm:col-span-3">
                <Button type="submit" disabled={saveMutation.isPending}>
                  {saveMutation.isPending ? "Saving…" : draft.id ? "Save changes" : "Add service"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setDraft(null)} disabled={saveMutation.isPending}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {servicesQuery.isPending ? <LoadingState label="Loading services…" /> : null}

      {servicesQuery.isError ? (
        <EmptyState title="Could not load services" description={apiErrorText(servicesQuery.error)} />
      ) : null}

      {servicesQuery.isSuccess && services.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No services yet"
          action={
            canManage && !draft ? (
              <Button size="sm" onClick={startCreate}>
                <Plus className="size-4" />
                Add service
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {services.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Code</th>
                <th scope="col" className="px-3 py-2 font-medium">Name</th>
                <th scope="col" className="px-3 py-2 font-medium">Frequency</th>
                {canManage ? (
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y">
              {services.map((service) => (
                <tr key={service.id}>
                  <td className="px-3 py-2 font-mono text-xs">{service.code}</td>
                  <td className="px-3 py-2">{service.name}</td>
                  <td className="px-3 py-2">
                    <Badge variant="secondary">{FREQUENCY_LABELS[service.frequency]}</Badge>
                  </td>
                  {canManage ? (
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label={`Edit ${service.name}`}
                          disabled={!!draft}
                          onClick={() => startEdit(service)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          aria-label={`Delete ${service.name}`}
                          disabled={deleteMutation.isPending}
                          onClick={() => {
                            if (window.confirm(`Delete service "${service.name}"?`)) {
                              deleteMutation.mutate(service.id);
                            }
                          }}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
