const DAY = 86_400_000;
const IST = "Asia/Kolkata";

const keyOf = (date: Date) => date.toISOString().slice(0, 10);
const noon = (key: string) => new Date(`${key}T12:00:00Z`);

/** The Monday of an ISO week. Week 1 is the week that contains 4 January. */
export function mondayOf(week: string): Date {
  const year = Number(week.slice(0, 4));
  const weekNumber = Number(week.slice(6));
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Weekday = (jan4.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(jan4.getTime() - jan4Weekday * DAY + (weekNumber - 1) * 7 * DAY);
}

/** ISO week of a calendar date, e.g. "2027-W02". The week's Thursday decides the year. */
export function weekOf(key: string): string {
  const weekday = (noon(key).getUTCDay() + 6) % 7;
  const thursday = new Date(noon(key).getTime() + (3 - weekday) * DAY);
  const year = thursday.getUTCFullYear();
  // The Thursday of ISO week n falls in days 7(n-1)+1 … 7n of its year, so this never rounds up to a week too many.
  const week = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / (7 * DAY)) + 1;
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** Monday to Sunday of the week, as YYYY-MM-DD. */
export function weekDates(week: string): string[] {
  return Array.from({ length: 7 }, (_, index) => keyOf(new Date(mondayOf(week).getTime() + index * DAY)));
}

export function addWeeks(week: string, count: number): string {
  return weekOf(keyOf(new Date(mondayOf(week).getTime() + 12 * 3_600_000 + count * 7 * DAY)));
}

/** Today's calendar date in IST. */
export function todayIst(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Current time of day in IST, in minutes after midnight. */
export function nowMinutesIst(now = new Date()): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: IST, hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(now).map((part) => [part.type, part.value]),
  );
  return Number(parts.hour) * 60 + Number(parts.minute);
}

export function currentWeek(): string {
  return weekOf(todayIst());
}

const shortDate = (key: string) => noon(key).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "6 Jan – 12 Jan 2027" */
export function weekLabel(week: string): string {
  const dates = weekDates(week);
  return `${shortDate(dates[0])} – ${shortDate(dates[6])} ${dates[6].slice(0, 4)}`;
}

export function dayLabel(key: string, index: number): string {
  return `${dayNames[index]} ${Number(key.slice(8))}`;
}

export const minutesOf = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
export const clockOf = (total: number) => `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
export const durationLabel = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
