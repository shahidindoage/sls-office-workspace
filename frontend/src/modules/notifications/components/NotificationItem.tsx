import { AlertTriangle, ArrowLeftRight, ArrowUp, AtSign, BadgeCheck, Bell, Clock, Eye, Inbox, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatIst } from "@/lib/date";
import { TYPE_LABELS, type NotificationRecord, type NotificationType } from "../api";

interface TypeMeta {
  Icon: LucideIcon;
  chip: string;
}

const TYPE_META: Record<NotificationType, TypeMeta> = {
  ASSIGNED: { Icon: Inbox, chip: "border border-black/15 bg-white text-secondary-foreground" },
  REVIEW_REQUESTED: { Icon: Eye, chip: "bg-black text-sls-lime" },
  APPROVAL_REQUESTED: { Icon: BadgeCheck, chip: "bg-black text-sls-lime" },
  TRANSFER: { Icon: ArrowLeftRight, chip: "bg-sls-lime/30 text-black" },
  DUE_SOON: { Icon: Clock, chip: "bg-secondary text-secondary-foreground" },
  OVERDUE: { Icon: AlertTriangle, chip: "bg-destructive text-destructive-foreground" },
  ESCALATION: { Icon: ArrowUp, chip: "bg-destructive text-destructive-foreground" },
  REMINDER: { Icon: Bell, chip: "bg-secondary text-secondary-foreground" },
  MENTION: { Icon: AtSign, chip: "bg-secondary text-secondary-foreground" },
};

/** Type chip, used by the page's filter row. */
export function TypeChip({ type }: { type: NotificationType }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-[11px] py-1 text-xs font-semibold",
        TYPE_META[type].chip,
      )}
    >
      {TYPE_LABELS[type]}
    </span>
  );
}

interface NotificationItemProps {
  notification: NotificationRecord;
  onOpen: (notification: NotificationRecord) => void;
  /** Dropdown rows show the body on one line; the page shows it in full. */
  compact?: boolean;
}

export function NotificationItem({ notification, onOpen, compact = false }: NotificationItemProps) {
  const meta = TYPE_META[notification.type];

  return (
    <button
      type="button"
      onClick={() => onOpen(notification)}
      aria-label={`${notification.read ? "" : "Unread. "}${notification.title}`}
      className={cn(
        "flex w-full items-start gap-3 px-3 py-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sls-lime",
        !notification.read && "bg-sls-lime/10",
      )}
    >
      <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", meta.chip)}>
        <meta.Icon className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className={cn("min-w-0 truncate text-[13.5px]", notification.read ? "font-medium text-secondary-foreground" : "font-semibold text-foreground")}>
            {notification.title}
          </span>
          {!notification.read ? (
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-black" />
          ) : null}
        </span>
        <span className={cn("mt-0.5 block text-[12.5px] text-muted-foreground", compact && "truncate")}>
          {notification.body}
        </span>
        <span className="mt-1 block text-[11px] text-muted-foreground">{formatIst(notification.createdAt)}</span>
      </span>
    </button>
  );
}
