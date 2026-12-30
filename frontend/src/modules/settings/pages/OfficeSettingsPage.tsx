import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, CalendarOff, ChevronDown, Clock, Megaphone, Plus, Trash2, type LucideIcon } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorText } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  createHoliday,
  deleteHoliday,
  formatHolidayDate,
  holidaysKeys,
  useHolidays,
} from "@/modules/holidays/api";
import {
  SETTING_KEYS,
  putSetting,
  useSetting,
  type Announcement,
  type ReminderThresholds,
  type WorkingHours,
} from "../api";

const inputClass = "h-10 rounded-full border-black/15 bg-secondary/60 px-[13px] text-[13.5px] shadow-none focus-visible:bg-white focus-visible:ring-sls-lime";
const textareaClass = "rounded-[14px] border-black/15 bg-secondary/60 px-[13px] py-2 text-[13.5px] shadow-none focus-visible:bg-white focus-visible:ring-sls-lime";

/** Saves one setting, then refreshes its cached value. */
function useSaveSetting<T>(key: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (value: T) => putSetting<T>(key, value),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["settings", key] });
    },
  });
}

function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-[12px] border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-[13.5px] text-destructive">
      {apiErrorText(error)}
    </p>
  );
}

function SaveButton({ saving, dirty, saved }: { saving: boolean; dirty: boolean; saved: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-black/10 pt-4">
      {saved && !dirty ? <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-black"><span aria-hidden="true" className="size-1.5 rounded-full bg-sls-lime" />Saved.</span> : null}
      <Button type="submit" disabled={saving || (saved && !dirty)} className="h-10 rounded-full bg-black px-5 text-[13.5px] text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime disabled:opacity-50">
        {saving ? "Saving…" : "Save"}
      </Button>
    </div>
  );
}

function SettingCard({
  icon: Icon,
  title,
  description,
  defaultOpen = false,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = `setting-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section className="overflow-hidden rounded-[14px] border border-black/10 bg-card">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-start gap-3 p-4 text-left transition-colors hover:bg-sls-lime/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sls-lime sm:p-5 sm:pb-4"
      >
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-black text-sls-lime">
          <Icon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[19px] font-semibold leading-tight">{title}</span>
          <span className="mt-1 block text-[13px] leading-relaxed text-muted-foreground">{description}</span>
        </span>
        <ChevronDown aria-hidden="true" className={cn("mt-1 size-5 shrink-0 text-muted-foreground transition-transform duration-200", open && "rotate-180")} />
      </button>
      {open ? (
        <div id={panelId} className="px-4 pb-4 sm:px-5 sm:pb-5">
          {children}
        </div>
      ) : null}
    </section>
  );
}
// --- Working hours ---------------------------------------------------------------------

function WorkingHoursFields({ initial }: { initial: WorkingHours }) {
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [dirty, setDirty] = useState(false);
  const save = useSaveSetting<WorkingHours>(SETTING_KEYS.workingHours);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(
      { start, end },
      {
        onSuccess: () => setDirty(false),
      },
    );
  };

  return (
    <form className="flex flex-col gap-3.5" onSubmit={handleSubmit}>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Day starts" htmlFor="workingHoursStart">
          <Input
            id="workingHoursStart"
            type="time"
            value={start}
            onChange={(event) => {
              setStart(event.target.value);
              setDirty(true);
            }}
            required
            className={inputClass}
          />
        </Field>
        <Field label="Day ends" htmlFor="workingHoursEnd">
          <Input
            id="workingHoursEnd"
            type="time"
            value={end}
            onChange={(event) => {
              setEnd(event.target.value);
              setDirty(true);
            }}
            required
            className={inputClass}
          />
        </Field>
      </div>
      <FormError error={save.error} />
      <SaveButton saving={save.isPending} dirty={dirty} saved={save.isSuccess} />
    </form>
  );
}

function WorkingHoursSetting() {
  const query = useSetting<WorkingHours>(SETTING_KEYS.workingHours);
  if (query.isPending) return <LoadingState label="Loading…" skeletonOnly />;
  if (query.isError) return <FormError error={query.error} />;
  if (!query.data) return <p className="text-[13.5px] text-muted-foreground">Not set yet.</p>;
  return <WorkingHoursFields initial={query.data.value} />;
}

// --- Reminder thresholds ---------------------------------------------------------------

function ThresholdsFields({ initial }: { initial: ReminderThresholds }) {
  const [dueSoonDays, setDueSoonDays] = useState(String(initial.dueSoonDays));
  const [overdueEscalateDays, setOverdueEscalateDays] = useState(String(initial.overdueEscalateDays));
  const [dirty, setDirty] = useState(false);
  const save = useSaveSetting<ReminderThresholds>(SETTING_KEYS.thresholds);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(
      { dueSoonDays: Number(dueSoonDays), overdueEscalateDays: Number(overdueEscalateDays) },
      {
        onSuccess: () => setDirty(false),
      },
    );
  };

  return (
    <form className="flex flex-col gap-3.5" onSubmit={handleSubmit}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Due soon: days before the due date" htmlFor="dueSoonDays">
          <Input
            id="dueSoonDays"
            type="number"
            min={0}
            max={30}
            value={dueSoonDays}
            onChange={(event) => {
              setDueSoonDays(event.target.value);
              setDirty(true);
            }}
            required
            className={inputClass}
          />
        </Field>
        <Field label="Escalate when overdue: days after the due date" htmlFor="overdueEscalateDays">
          <Input
            id="overdueEscalateDays"
            type="number"
            min={0}
            max={60}
            value={overdueEscalateDays}
            onChange={(event) => {
              setOverdueEscalateDays(event.target.value);
              setDirty(true);
            }}
            required
            className={inputClass}
          />
        </Field>
      </div>
      <FormError error={save.error} />
      <SaveButton saving={save.isPending} dirty={dirty} saved={save.isSuccess} />
    </form>
  );
}

function ThresholdsSetting() {
  const query = useSetting<ReminderThresholds>(SETTING_KEYS.thresholds);
  if (query.isPending) return <LoadingState label="Loading…" skeletonOnly />;
  if (query.isError) return <FormError error={query.error} />;
  if (!query.data) return <p className="text-[13.5px] text-muted-foreground">Not set yet.</p>;
  return <ThresholdsFields initial={query.data.value} />;
}

// --- Announcement ----------------------------------------------------------------------

function AnnouncementFields({ initial }: { initial: Announcement }) {
  const [text, setText] = useState(initial.text);
  const [from, setFrom] = useState(initial.from ?? "");
  const [to, setTo] = useState(initial.to ?? "");
  const [dirty, setDirty] = useState(false);
  const save = useSaveSetting<Announcement>(SETTING_KEYS.announcement);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(
      { text, from: from || null, to: to || null },
      {
        onSuccess: () => setDirty(false),
      },
    );
  };

  return (
    <form className="flex flex-col gap-3.5" onSubmit={handleSubmit}>
      <Field label="Announcement" htmlFor="announcementText" hint="Leave the text empty to show no announcement. Up to 500 characters.">
        <Textarea
          id="announcementText"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setDirty(true);
          }}
          maxLength={500}
          rows={3}
          placeholder="e.g. Office closed on Friday for training."
          className={textareaClass}
        />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Show from" htmlFor="announcementFrom" hint="Optional. Leave empty to always show.">
          <Input
            id="announcementFrom"
            type="date"
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              setDirty(true);
            }}
            className={inputClass}
          />
        </Field>
        <Field label="Show until" htmlFor="announcementTo" hint="Optional.">
          <Input
            id="announcementTo"
            type="date"
            value={to}
            onChange={(event) => {
              setTo(event.target.value);
              setDirty(true);
            }}
            className={inputClass}
          />
        </Field>
      </div>
      <FormError error={save.error} />
      <SaveButton saving={save.isPending} dirty={dirty} saved={save.isSuccess} />
    </form>
  );
}

function AnnouncementSetting() {
  const query = useSetting<Announcement>(SETTING_KEYS.announcement);
  if (query.isPending) return <LoadingState label="Loading…" skeletonOnly />;
  if (query.isError) return <FormError error={query.error} />;
  if (!query.data) return <p className="text-[13.5px] text-muted-foreground">Not set yet.</p>;
  return <AnnouncementFields initial={query.data.value} />;
}

// --- Holidays --------------------------------------------------------------------------

function HolidaysSection() {
  const queryClient = useQueryClient();
  const holidaysQuery = useHolidays();
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<unknown>(null);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: holidaysKeys.all });
  };

  const addMutation = useMutation({
    mutationFn: () => createHoliday({ date, name: name.trim() }),
    onSuccess: async () => {
      await refresh();
      setDate("");
      setName("");
      setError(null);
    },
    onError: (err) => setError(err),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteHoliday(id),
    onSuccess: async () => {
      await refresh();
      setError(null);
    },
    onError: (err) => setError(err),
  });

  const holidays = holidaysQuery.data?.data ?? [];

  const handleAdd = (event: FormEvent) => {
    event.preventDefault();
    addMutation.mutate();
  };

  return (
    <div className="flex flex-col gap-3.5">
      <form onSubmit={handleAdd} className="grid grid-cols-1 gap-4 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
        <Field label="Date" htmlFor="holidayDate">
          <Input
            id="holidayDate"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
            className={inputClass}
          />
        </Field>
        <Field label="Holiday" htmlFor="holidayName">
          <Input
            id="holidayName"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Republic Day"
            maxLength={80}
            required
            className={inputClass}
          />
        </Field>
        <Button type="submit" disabled={addMutation.isPending} className="h-10 rounded-full bg-black px-5 text-[13.5px] text-sls-lime hover:bg-neutral-800 focus-visible:ring-sls-lime">
          <Plus className="size-4" />
          Add
        </Button>
      </form>

      <FormError error={error} />
      {holidaysQuery.isPending ? <LoadingState label="Loading holidays…" skeletonOnly /> : null}
      {holidaysQuery.isError ? (
        <EmptyState title="Could not load holidays" description={apiErrorText(holidaysQuery.error)} />
      ) : null}
      {holidaysQuery.isSuccess && holidays.length === 0 ? (
        <p className="rounded-[12px] border border-dashed border-black/15 bg-secondary/60 px-4 py-3 text-[13px] text-muted-foreground">No holidays yet.</p>
      ) : null}

      {holidays.length > 0 ? (
        <ul className="divide-y divide-black/10 overflow-hidden rounded-[14px] border border-black/10 bg-card">
          {holidays.map((holiday) => (
            <li key={holiday.id} className="flex items-center justify-between gap-3 px-4 py-[11px] transition-colors hover:bg-sls-lime/[0.07]">
              <span className="min-w-0">
                <span className="text-[14px] font-semibold">{formatHolidayDate(holiday.date)}</span>
                <span className="text-[13.5px] text-muted-foreground"> · {holiday.name}</span>
              </span>
              <Button
                variant="outline"
                size="sm"
                aria-label={`Delete ${holiday.name}`}
                disabled={deleteMutation.isPending}
                onClick={() => {
                  if (window.confirm(`Delete holiday "${holiday.name}"?`)) deleteMutation.mutate(holiday.id);
                }}
                className="h-8 shrink-0 rounded-full border-black/20 px-2.5 text-xs hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime"
              >
                <Trash2 className="size-3.5" /> Delete
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

// --- Page ------------------------------------------------------------------------------

export function OfficeSettingsPage() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col">
      <div>
        <span aria-hidden="true" className="mb-3 block h-[3px] w-[42px] bg-sls-lime" />
        <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">Office settings</h1>
        <p className="mt-[7px] text-[14.5px] text-muted-foreground">
          Working hours, reminder thresholds, the office announcement and holidays. My Day and reminders read these.
        </p>
      </div>

      <div className="mt-6 flex flex-col gap-4">
        <SettingCard
          icon={Clock}
          defaultOpen={false}
          title="Working hours"
          description="The office-hours window shown on the My Day calendar, in IST."
        >
          <WorkingHoursSetting />
        </SettingCard>

        <SettingCard
          icon={Bell}
          defaultOpen={false}
          title="Reminder thresholds"
          description="When reminders fire: so many days before a due date, and when an overdue item escalates."
        >
          <ThresholdsSetting />
        </SettingCard>

        <SettingCard
          icon={Megaphone}
          defaultOpen={false}
          title="Announcement"
          description="Shown to the whole office until the end date, or always when no dates are set."
        >
          <AnnouncementSetting />
        </SettingCard>

        <SettingCard icon={CalendarOff} defaultOpen={false} title="Holidays" description="Non-working days, marked on the My Day calendar.">
          <HolidaysSection />
        </SettingCard>
      </div>
    </div>
  );
}