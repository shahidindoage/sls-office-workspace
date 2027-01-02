import { Bell } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { apiErrorText } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  CHANNEL_LABELS,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_TYPES,
  TYPE_LABELS,
  useMarkAllRead,
  useMarkRead,
  useNotifications,
  usePrefs,
  useSetPref,
  useUnreadCount,
  type NotificationRecord,
} from "../api";
import { NotificationItem, TypeChip } from "../components/NotificationItem";

const PAGE_SIZE = 25;

const pillClass = (active: boolean) =>
  cn(
    "rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime",
    active ? "bg-black text-sls-lime" : "text-muted-foreground hover:bg-accent hover:text-foreground",
  );

export function NotificationsPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [page, setPage] = useState(1);

  const query = useNotifications({ page, pageSize: PAGE_SIZE, filter });
  const unread = useUnreadCount();
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();
  const prefs = usePrefs();
  const setPref = useSetPref();

  const items = query.data?.data ?? [];
  const meta = query.data?.meta;
  const unreadCount = unread.data?.count ?? meta?.unread ?? 0;

  const openNotification = (notification: NotificationRecord) => {
    if (!notification.read) markRead.mutate(notification.id);
    if (notification.linkUrl) navigate(notification.linkUrl);
  };

  const togglePref = (type: (typeof NOTIFICATION_TYPES)[number], channel: (typeof NOTIFICATION_CHANNELS)[number], enabled: boolean) => {
    setPref.mutate(
      { type, channel, enabled },
      { onError: (error) => showToast(apiErrorText(error, "Could not save the preference.")) },
    );
  };

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5">
      <div>
        <span aria-hidden="true" className="mb-3.5 block h-[3px] w-[42px] bg-sls-lime" />
        <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">Notifications</h1>
        <p className="mt-[7px] text-[14.5px] text-muted-foreground">What needs your attention across your tasks.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex flex-wrap gap-1 rounded-full border border-black/15 bg-white p-1" role="group" aria-label="Filter">
          <button type="button" aria-pressed={filter === "all"} className={pillClass(filter === "all")} onClick={() => { setFilter("all"); setPage(1); }}>
            All
          </button>
          <button type="button" aria-pressed={filter === "unread"} className={pillClass(filter === "unread")} onClick={() => { setFilter("unread"); setPage(1); }}>
            Unread{unreadCount > 0 ? ` (${unreadCount})` : ""}
          </button>
        </div>
        <Button
          variant="outline"
          className="ml-auto rounded-full border-black/20 hover:border-sls-lime hover:bg-sls-lime/10 focus-visible:ring-sls-lime"
          onClick={() => markAllRead.mutate()}
          disabled={unreadCount === 0 || markAllRead.isPending}
        >
          Mark all read
        </Button>
      </div>

      <section className="overflow-hidden rounded-[14px] border border-black/10 bg-card" aria-label="Notification list">
        {query.isPending ? (
          <LoadingState label="Loading notifications…" />
        ) : query.isError ? (
          <p className="m-4 rounded-[12px] border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive" role="alert">
            {apiErrorText(query.error)}
          </p>
        ) : items.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={Bell}
              title={filter === "unread" ? "You're all caught up" : "No notifications yet"}
              description={filter === "unread" ? "Nothing unread. New assignments, review requests and reminders will show here." : "Assignments, review requests and reminders will show here."}
            />
          </div>
        ) : (
          <ul className="divide-y divide-black/5">
            {items.map((notification) => (
              <li key={notification.id} className="flex flex-col gap-0 sm:flex-row sm:items-center sm:gap-4">
                <div className="min-w-0 flex-1">
                  <NotificationItem notification={notification} onOpen={openNotification} />
                </div>
                <div className="hidden pb-2.5 pr-4 sm:block sm:pb-0">
                  <TypeChip type={notification.type} />
                </div>
              </li>
            ))}
          </ul>
        )}
        {meta && meta.totalPages > 1 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/10 px-4 py-2.5 text-[13px]">
            <span className="text-muted-foreground">
              Page {meta.page} of {meta.totalPages} · {meta.total} notification{meta.total === 1 ? "" : "s"}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="rounded-full border-black/20 focus-visible:ring-sls-lime" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
                Previous
              </Button>
              <Button variant="outline" size="sm" className="rounded-full border-black/20 focus-visible:ring-sls-lime" disabled={page >= meta.totalPages} onClick={() => setPage((value) => value + 1)}>
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      <section className="rounded-[14px] border border-black/10 bg-card p-4 sm:p-5" aria-label="Notification preferences">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Notification preferences</h2>
        <p className="mt-1.5 text-[13px] text-muted-foreground">
          In-app notifications appear under the bell. Email is sent only for the types you switch on, and only once the office has configured email.
        </p>
        {prefs.isPending ? (
          <LoadingState label="Loading preferences…" />
        ) : prefs.isError ? (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {apiErrorText(prefs.error)}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[17rem] text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-black/10 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  <th scope="col" className="pb-2 font-semibold">Type</th>
                  {NOTIFICATION_CHANNELS.map((channel) => (
                    <th scope="col" key={channel} className="whitespace-nowrap pb-2 text-center font-semibold">
                      {CHANNEL_LABELS[channel]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {NOTIFICATION_TYPES.map((type) => (
                  <tr key={type} className="border-b border-black/5 last:border-b-0">
                    <th scope="row" className="py-2.5 font-medium">
                      {TYPE_LABELS[type]}
                    </th>
                    {NOTIFICATION_CHANNELS.map((channel) => {
                      const pref = prefs.data?.find((item) => item.type === type && item.channel === channel);
                      return (
                        <td key={channel} className="py-2.5 text-center">
                          <input
                            type="checkbox"
                            aria-label={`${TYPE_LABELS[type]} — ${CHANNEL_LABELS[channel]}`}
                            checked={pref?.enabled ?? channel === "IN_APP"}
                            onChange={(event) => togglePref(type, channel, event.target.checked)}
                            className="size-4 accent-black"
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
