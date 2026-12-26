import { env } from "../config/env.js";

export const APP_TIMEZONE = env.APP_TIMEZONE; // Asia/Kolkata by default

/** "now" as a Date — stored as timestamptz (UTC) in the database. */
export function nowUtc(): Date {
  return new Date();
}

export function toUtc(date: Date | string): Date {
  return date instanceof Date ? date : new Date(date);
}

const istParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

/** "yyyy-mm-dd hh:mm:ss" in IST for a UTC instant. */
export function formatIst(date: Date | string, withTime = true): string {
  const parts = Object.fromEntries(
    istParts.formatToParts(toUtc(date)).map((p) => [p.type, p.value]),
  ) as Record<string, string>;
  const day = `${parts.year}-${parts.month}-${parts.day}`;
  if (!withTime) return day;
  return `${day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

/** Calendar date string (YYYY-MM-DD) of an instant in IST — for due dates and day buckets. */
export function istDateKey(date: Date | string = new Date()): string {
  return formatIst(date, false);
}

/**
 * Start of an IST calendar day expressed as a UTC instant.
 * IST is UTC+5:30 year-round (no DST), so 00:00 IST = 18:30 UTC the previous day.
 */
export function istDayStartUtc(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) throw new Error(`Invalid date key: ${dateKey}`);
  // 00:00 IST = previous day 18:30 UTC
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0) - 5.5 * 60 * 60 * 1000);
}

/** A `date` column (no time zone) read back from the database as a "YYYY-MM-DD" string. */
export function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** A "YYYY-MM-DD" string as the Date to store in a `date` column (UTC midnight, so it reads back unchanged). */
export function parseDateKey(key: string): Date {
  return new Date(`${key}T00:00:00Z`);
}
