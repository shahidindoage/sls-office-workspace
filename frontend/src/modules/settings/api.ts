import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";

/** Keys owned by Module 1.2 — each has its own value shape. */
export const SETTING_KEYS = {
  workingHours: "office.working_hours",
  thresholds: "reminders.thresholds",
  announcement: "office.announcement",
} as const;

export interface WorkingHours {
  start: string;
  end: string;
  timezone?: string;
}

export interface ReminderThresholds {
  dueSoonDays: number;
  overdueEscalateDays: number;
}

/** `from` / `to` are "YYYY-MM-DD" or null; both null means the announcement has no date window. */
export interface Announcement {
  text: string;
  from: string | null;
  to: string | null;
}

export interface Setting<T> {
  key: string;
  value: T;
  updatedAt: string;
}

export function getSetting<T>(key: string): Promise<Setting<T>> {
  return apiFetch<{ setting: Setting<T> }>(`/settings/${key}`).then((result) => result.setting);
}

/** Replaces the whole value. The body is the value itself. */
export function putSetting<T>(key: string, value: T): Promise<Setting<T>> {
  return apiFetch<{ setting: Setting<T> }>(`/settings/${key}`, { method: "PUT", body: value }).then(
    (result) => result.setting,
  );
}

export function useSetting<T>(key: string) {
  return useQuery({ queryKey: ["settings", key], queryFn: () => getSetting<T>(key) });
}
