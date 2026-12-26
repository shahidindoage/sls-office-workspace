import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, CalendarOff, Clock, Megaphone, Plus, Trash2, type LucideIcon } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorText } from "@/lib/api";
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
    <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
      {apiErrorText(error)}
    </p>
  );
}

function SaveButton({ saving, dirty, saved }: { saving: boolean; dirty: boolean; saved: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="submit" disabled={saving || (saved && !dirty)}>
        {saving ? "Saving…" : "Save"}
      </Button>
      {saved && !dirty ? <span className="text-sm text-green-700">Saved.</span> : null}
    </div>
  );
}

function SettingCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="size-4" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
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
    <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
      <div className="grid grid-cols-2 gap-3">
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
  if (query.isPending) return <LoadingState label="Loading…" />;
  if (query.isError) return <FormError error={query.error} />;
  if (!query.data) return <p className="text-sm text-muted-foreground">Not set yet.</p>;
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
    <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
  if (query.isPending) return <LoadingState label="Loading…" />;
  if (query.isError) return <FormError error={query.error} />;
  if (!query.data) return <p className="text-sm text-muted-foreground">Not set yet.</p>;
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
    <form className="flex flex-col gap-3" onSubmit={handleSubmit}>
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
        />
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Show from" htmlFor="announcementFrom" hint="Optional. Leave empty to always show.">
          <Input
            id="announcementFrom"
            type="date"
            value={from}
            onChange={(event) => {
              setFrom(event.target.value);
              setDirty(true);
            }}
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
  if (query.isPending) return <LoadingState label="Loading…" />;
  if (query.isError) return <FormError error={query.error} />;
  if (!query.data) return <p className="text-sm text-muted-foreground">Not set yet.</p>;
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
    <form className="flex flex-col gap-3" onSubmit={handleAdd}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end">
        <Field label="Date" htmlFor="holidayDate">
          <Input
            id="holidayDate"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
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
          />
        </Field>
        <Button type="submit" disabled={addMutation.isPending} className="sm:mb-0.5">
          <Plus className="size-4" />
          Add
        </Button>
      </div>

      <FormError error={error} />
      {holidaysQuery.isPending ? <LoadingState label="Loading holidays…" /> : null}
      {holidaysQuery.isError ? (
        <EmptyState title="Could not load holidays" description={apiErrorText(holidaysQuery.error)} />
      ) : null}
      {holidaysQuery.isSuccess && holidays.length === 0 ? (
        <p className="text-sm text-muted-foreground">No holidays yet.</p>
      ) : null}

      {holidays.length > 0 ? (
        <ul className="divide-y rounded-md border">
          {holidays.map((holiday) => (
            <li key={holiday.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span>
                <span className="font-medium">{formatHolidayDate(holiday.date)}</span> · {holiday.name}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Delete ${holiday.name}`}
                disabled={deleteMutation.isPending}
                onClick={() => {
                  if (window.confirm(`Delete holiday "${holiday.name}"?`)) deleteMutation.mutate(holiday.id);
                }}
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </form>
  );
}

// --- Page ------------------------------------------------------------------------------

export function OfficeSettingsPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold sm:text-2xl">Office settings</h1>
        <p className="text-sm text-muted-foreground">
          Working hours, reminder thresholds, the office announcement and holidays. My Day and reminders read these.
        </p>
      </div>

      <SettingCard
        icon={Clock}
        title="Working hours"
        description="The office-hours window shown on the My Day calendar, in IST."
      >
        <WorkingHoursSetting />
      </SettingCard>

      <SettingCard
        icon={Bell}
        title="Reminder thresholds"
        description="When reminders fire: so many days before a due date, and when an overdue item escalates."
      >
        <ThresholdsSetting />
      </SettingCard>

      <SettingCard
        icon={Megaphone}
        title="Announcement"
        description="Shown to the whole office until the end date, or always when no dates are set."
      >
        <AnnouncementSetting />
      </SettingCard>

      <SettingCard icon={CalendarOff} title="Holidays" description="Non-working days, marked on the My Day calendar.">
        <HolidaysSection />
      </SettingCard>
    </div>
  );
}
