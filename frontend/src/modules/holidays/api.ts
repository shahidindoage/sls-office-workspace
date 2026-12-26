import { useQuery } from "@tanstack/react-query";
import { apiFetch, apiFetchWithMeta, toQuery, type PageMeta } from "@/lib/api";
import { formatIst } from "@/lib/date";

export interface Holiday {
  id: string;
  /** "YYYY-MM-DD" */
  date: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface HolidayInput {
  date: string;
  name: string;
}

export const holidaysKeys = {
  all: ["holidays"] as const,
  list: (params: { from?: string; to?: string }) => ["holidays", "list", params] as const,
};

/** Newest first. Pass `from` / `to` ("YYYY-MM-DD") for a date range, e.g. a calendar week. */
export function listHolidays(params: { from?: string; to?: string } = {}) {
  return apiFetchWithMeta<Holiday[], PageMeta>(`/holidays${toQuery({ ...params, pageSize: 100 })}`);
}

export function createHoliday(input: HolidayInput) {
  return apiFetch<{ holiday: Holiday }>("/holidays", { method: "POST", body: input }).then(
    (result) => result.holiday,
  );
}

export function updateHoliday(id: string, input: Partial<HolidayInput>) {
  return apiFetch<{ holiday: Holiday }>(`/holidays/${id}`, { method: "PATCH", body: input }).then(
    (result) => result.holiday,
  );
}

export function deleteHoliday(id: string) {
  return apiFetch<{ ok: true }>(`/holidays/${id}`, { method: "DELETE" });
}

export function useHolidays(params: { from?: string; to?: string } = {}) {
  return useQuery({ queryKey: holidaysKeys.list(params), queryFn: () => listHolidays(params) });
}

/** "2027-01-26" -> "26 Jan 2027" in IST. */
export function formatHolidayDate(date: string): string {
  return formatIst(date, false);
}
