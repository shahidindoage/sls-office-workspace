import { Bell } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { LoadingState } from "@/components/LoadingState";
import { apiErrorText } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useMarkAllRead, useMarkRead, useNotifications, useUnreadCount, type NotificationRecord } from "../api";
import { NotificationItem } from "./NotificationItem";

/** Top-bar bell with the unread count and a dropdown of the latest notifications. */
export function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const unread = useUnreadCount();
  const list = useNotifications({ page: 1, pageSize: 8 }, open);
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();

  // Close on outside click or Escape (same behaviour as the profile menu).
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const count = unread.data?.count ?? 0;
  const items = list.data?.data ?? [];

  const openNotification = (notification: NotificationRecord) => {
    setOpen(false);
    if (!notification.read) markRead.mutate(notification.id);
    if (notification.linkUrl) navigate(notification.linkUrl);
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-label={count > 0 ? `Notifications, ${count} unread` : "Notifications"}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Notifications"
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "relative grid size-9 shrink-0 place-items-center rounded-full border border-border bg-card text-secondary-foreground transition-colors hover:border-sls-lime hover:bg-sls-lime/20 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime",
          open && "border-sls-lime bg-sls-lime/20 text-foreground",
        )}
      >
        <Bell className="size-[18px]" aria-hidden="true" />
        {count > 0 ? (
          <span
            aria-hidden="true"
            className="absolute -right-1.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-black px-1 text-[10.5px] font-bold leading-none text-sls-lime"
          >
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Notifications"
          // Phones: a sheet under the header, since anchoring to the bell would run off the left edge.
          className="fixed left-2 right-2 top-[64px] z-50 rounded-xl border border-border bg-card shadow-lg sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[min(24rem,calc(100vw-2rem))]"
        >
          <div className="flex items-center justify-between gap-2 px-4 pb-2.5 pt-3">
            <h2 className="text-sm font-semibold">Notifications</h2>
            <button
              type="button"
              onClick={() => markAllRead.mutate()}
              disabled={count === 0 || markAllRead.isPending}
              className="text-xs font-medium text-foreground underline-offset-2 hover:underline disabled:opacity-50"
            >
              Mark all read
            </button>
          </div>
          <div className="max-h-[60vh] overflow-y-auto border-t border-border">
            {list.isPending ? (
              <LoadingState label="Loading notifications…" />
            ) : list.isError ? (
              <p className="px-4 py-6 text-sm text-destructive" role="alert">
                {apiErrorText(list.error)}
              </p>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">You're all caught up.</p>
            ) : (
              items.map((notification) => (
                <NotificationItem key={notification.id} notification={notification} onOpen={openNotification} compact />
              ))
            )}
          </div>
          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-border px-4 py-2.5 text-center text-[13px] font-semibold text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sls-lime"
          >
            View all notifications
          </Link>
        </div>
      ) : null}
    </div>
  );
}
