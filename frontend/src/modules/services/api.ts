import { useQuery } from "@tanstack/react-query";
import { apiFetch, apiFetchWithMeta, toQuery, type PageMeta } from "@/lib/api";

export type ServiceFrequency = "MONTHLY" | "QUARTERLY" | "YEARLY" | "ADHOC";

export const SERVICE_FREQUENCIES: ServiceFrequency[] = ["MONTHLY", "QUARTERLY", "YEARLY", "ADHOC"];

export const FREQUENCY_LABELS: Record<ServiceFrequency, string> = {
  MONTHLY: "Monthly",
  QUARTERLY: "Quarterly",
  YEARLY: "Yearly",
  ADHOC: "Ad hoc",
};

export interface Service {
  id: string;
  code: string;
  name: string;
  frequency: ServiceFrequency;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceInput {
  code: string;
  name: string;
  frequency: ServiceFrequency;
}

export const servicesKeys = {
  all: ["services"] as const,
  list: ["services", "list"] as const,
};

export function listServices(search = "") {
  return apiFetchWithMeta<Service[], PageMeta>(`/services${toQuery({ pageSize: 100, search })}`);
}

export function createService(input: ServiceInput) {
  return apiFetch<{ service: Service }>("/services", { method: "POST", body: input }).then(
    (result) => result.service,
  );
}

/** The code is the key other modules store, so it cannot be changed after creation. */
export function updateService(id: string, input: { name: string; frequency: ServiceFrequency }) {
  return apiFetch<{ service: Service }>(`/services/${id}`, { method: "PATCH", body: input }).then(
    (result) => result.service,
  );
}

export function deleteService(id: string) {
  return apiFetch<{ ok: true }>(`/services/${id}`, { method: "DELETE" });
}

export function useServices() {
  return useQuery({ queryKey: servicesKeys.list, queryFn: () => listServices() });
}
