import { BellRing } from "lucide-react";
import type { MouseEvent } from "react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";
import { clockOf, dayLabel, minutesOf, nowMinutesIst } from "@/lib/week";
import type { DayReminder } from "@/modules/reminders/api";
import type { PlanBlock } from "../api";

const SLOT = 30; // minutes per row
const ROW = 28; // px per row

const SOURCE_CLASS: Record<PlanBlock["sourceType"], string> = {
  TASK: "border-lime-600 bg-sls-lime/45",
  RECURRING: "border-sky-600 bg-sky-200/70",
  OTHER: "border-black/30 bg-black/10",
};

interface Props {
  dates: string[];
  blocks: PlanBlock[];
  workingHours: { start: string; end: string };
  holidays: { date: string; name: string }[];
  today: string;
  /** Office hours only, or the whole day. */
  fullDay: boolean;
  /** On a phone one day at a time; null shows all seven. */
  visibleDay: number | null;
  /** Reminders due in the week, drawn as small amber markers at their time. */
  reminders: DayReminder[];
  onAddSlot: (date: string, startTime: string | null, endTime: string | null) => void;
  onOpenBlock: (block: PlanBlock) => void;
}

type Timed = PlanBlock & { startTime: string; endTime: string };

/** Monday–Sunday grid in IST wall-clock time, 30-minute rows. Overlapping blocks sit side by side. */
export function WeekGrid({ dates, blocks, workingHours, holidays, today, fullDay, visibleDay, reminders, onAddSlot, onOpenBlock }: Props) {
  const timed = blocks.filter((block): block is Timed => Boolean(block.startTime && block.endTime));

  let start = fullDay ? 0 : Math.floor(minutesOf(workingHours.start) / 60) * 60;
  let end = fullDay ? 24 * 60 : Math.ceil(minutesOf(workingHours.end) / 60) * 60;
  for (const block of timed) {
    start = Math.min(start, Math.floor(minutesOf(block.startTime) / SLOT) * SLOT);
    end = Math.max(end, Math.ceil(minutesOf(block.endTime) / SLOT) * SLOT);
  }
  // A reminder outside office hours stretches the grid too, so its marker sits at its own time.
  for (const reminder of reminders) {
    if (!reminder.remindAtIst) continue;
    const minutes = minutesOf(reminder.remindAtIst.slice(11));
    start = Math.min(start, Math.floor(minutes / SLOT) * SLOT);
    end = Math.max(end, Math.ceil(minutes / SLOT) * SLOT);
  }
  const slots = (end - start) / SLOT;
  const topOf = (clock: string) => ((minutesOf(clock) - start) / SLOT) * ROW;
  const days = visibleDay === null ? dates.map((date, index) => ({ date, index })) : [{ date: dates[visibleDay] ?? dates[0], index: visibleDay }];
  const holidayOf = new Map(holidays.map((holiday) => [holiday.date, holiday.name]));
  const now = nowMinutesIst();

  /** Blocks that overlap each other share a cluster and are laid out side by side inside it. */
  const clustersOf = (date: string) => {
    const clusters: { end: number; blocks: Timed[] }[] = [];
    for (const block of timed.filter((item) => item.date === date).sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime))) {
      const cluster = clusters.find((item) => item.end > minutesOf(block.startTime));
      if (cluster) {
        cluster.blocks.push(block);
        cluster.end = Math.max(cluster.end, minutesOf(block.endTime));
      } else {
        clusters.push({ end: minutesOf(block.endTime), blocks: [block] });
      }
    }
    return clusters;
  };

  const onColumnClick = (date: string) => (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const offset = Math.min(Math.max(event.clientY - rect.top, 0), slots * ROW - 1);
    const slot = Math.floor(offset / ROW);
    onAddSlot(date, clockOf(start + slot * SLOT), clockOf(start + (slot + 1) * SLOT));
  };

  return (
    <div className="overflow-x-auto rounded-[14px] border border-black/10 bg-card">
      <div className={cn("grid", visibleDay === null && "min-w-[46rem]")} style={{ gridTemplateColumns: `3.25rem repeat(${days.length}, minmax(0, 1fr))` }}>
        <div className="border-b border-black/10" />
        {days.map(({ date, index }) => (
          <div
            key={date}
            className={cn("border-b border-l border-black/10 px-2 py-2 text-center", holidayOf.has(date) && "bg-amber-50", date === today && "bg-sls-lime/15")}
          >
            <div className="text-[12px] font-semibold">{dayLabel(date, index)}</div>
            <div className="truncate text-[11px] text-muted-foreground">{holidayOf.get(date) ?? (date === today ? "today" : "")}</div>
          </div>
        ))}

        <div className="relative" style={{ height: slots * ROW }}>
          {Array.from({ length: slots }, (_, index) => start + index * SLOT)
            .filter((minutes) => minutes % 60 === 0)
            .map((minutes) => (
              <div key={minutes} className="absolute right-1.5 -translate-y-1/2 text-[10px] leading-none text-muted-foreground" style={{ top: ((minutes - start) / SLOT) * ROW }}>
                {clockOf(minutes)}
              </div>
            ))}
        </div>

        {days.map(({ date }) => {
          const clusters = clustersOf(date);
          const showNow = date === today && now >= start && now <= end;
          return (
            <div
              key={date}
              role="gridcell"
              aria-label={`Plan for ${date}`}
              className={cn("relative cursor-pointer border-l border-t border-black/10", holidayOf.has(date) && "bg-amber-50/60", date === today && "bg-sls-lime/10")}
              style={{ height: slots * ROW }}
              onClick={onColumnClick(date)}
            >
              {Array.from({ length: slots }, (_, index) => (
                <div
                  key={index}
                  className={cn("absolute inset-x-0 border-t", (start + index * SLOT) % 60 === 0 ? "border-black/10" : "border-black/[0.04]")}
                  style={{ top: index * ROW }}
                />
              ))}
              {reminders
                .filter((reminder) => reminder.remindAtIst !== null && reminder.remindAtIst.slice(0, 10) === date)
                .map((reminder) => (
                  <Link
                    key={reminder.id}
                    to={reminder.taskId ? `/tasks/${reminder.taskId}` : "/reminders"}
                    title={`${reminder.remindAtIst} · ${reminder.title}`}
                    onClick={(event) => event.stopPropagation()}
                    className={cn(
                      "absolute z-30 flex max-w-[calc(100%-4px)] items-center gap-1 truncate rounded-full border border-amber-400 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime",
                      reminder.status === "ACKNOWLEDGED" && "opacity-70",
                    )}
                    style={{ top: Math.min(Math.max(2, topOf(reminder.remindAtIst?.slice(11) ?? "00:00") - 12), slots * ROW - 20), left: 2 }}
                  >
                    <BellRing className="size-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{reminder.remindAtIst?.slice(11)} {reminder.title}</span>
                  </Link>
                ))}
              {showNow ? (
                <div className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-red-500" style={{ top: ((now - start) / SLOT) * ROW }} />
              ) : null}
              {clusters.flatMap((cluster) =>
                cluster.blocks.map((block, position) => (
                  <button
                    key={block.id}
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpenBlock(block);
                    }}
                    title={`${block.startTime}–${block.endTime} · ${block.source.label}${block.overlaps.length > 0 ? " · overlaps another block" : ""}`}
                    className={cn(
                      "absolute z-20 overflow-hidden rounded-md border-l-4 px-1 py-0.5 text-left text-[11px] leading-tight transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime",
                      SOURCE_CLASS[block.sourceType],
                      block.status === "PROPOSED" && "border-dashed",
                      block.status === "DONE" && "opacity-50",
                    )}
                    style={{
                      top: topOf(block.startTime) + 1,
                      height: Math.max(((minutesOf(block.endTime) - minutesOf(block.startTime)) / SLOT) * ROW - 2, 14),
                      left: `calc(${(position / cluster.blocks.length) * 100}% + 1px)`,
                      width: `calc(${100 / cluster.blocks.length}% - 2px)`,
                    }}
                  >
                    <span className="block truncate font-semibold">
                      {block.startTime}–{block.endTime}
                      {block.overlaps.length > 0 ? <span aria-label="overlaps" className="ml-1 text-red-700">⚠</span> : null}
                    </span>
                    <span className="block truncate">{block.source.label}</span>
                  </button>
                )),
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
