import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, apiFetchWithMeta, toQuery, type PageMeta } from "@/lib/api";

export type NotificationType =
  | "DUE_SOON"
  | "OVERDUE"
  | "ESCALATION"
  | "REVIEW_REQUESTED"
  | "APPROVAL_REQUESTED"
  | "ASSIGNED"
  | "TRANSFER"
  | "REMINDER"
  | "MENTION";

export type NotificationChannel = "IN_APP" | "EMAIL";

export interface NotificationRecord {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  /** Path inside the app, e.g. "/tasks/<id>". */
  linkUrl: string | null;
  entityType: string | null;
  entityId: string | null;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationMeta extends PageMeta {
  /** Unread total across all pages. */
  unread: number;
}

export interface NotificationPref {
  type: NotificationType;
  channel: NotificationChannel;
  enabled: boolean;
}

export interface NotificationListParams {
  page?: number;
  pageSize?: number;
  filter?: "all" | "unread";
  type?: NotificationType;
}

export const NOTIFICATION_TYPES: NotificationType[] = [
  "ASSIGNED",
  "REVIEW_REQUESTED",
  "APPROVAL_REQUESTED",
  "TRANSFER",
  "DUE_SOON",
  "OVERDUE",
  "ESCALATION",
  "REMINDER",
  "MENTION",
];

export const NOTIFICATION_CHANNELS: NotificationChannel[] = ["IN_APP", "EMAIL"];

export const TYPE_LABELS: Record<NotificationType, string> = {
  ASSIGNED: "Assigned",
  REVIEW_REQUESTED: "Review requested",
  APPROVAL_REQUESTED: "Approval requested",
  TRANSFER: "Transfer",
  DUE_SOON: "Due soon",
  OVERDUE: "Overdue",
  ESCALATION: "Escalation",
  REMINDER: "Reminder",
  MENTION: "Mention",
};

export const CHANNEL_LABELS: Record<NotificationChannel, string> = { IN_APP: "In-app", EMAIL: "Email" };

export const notificationKeys = {
  all: ["notifications"] as const,
  list: (params: NotificationListParams) => ["notifications", "list", params] as const,
  unread: ["notifications", "unread-count"] as const,
  prefs: ["notifications", "prefs"] as const,
};

/** Unread count for the bell. Polled every 30 seconds while the window is visible (live push arrives in Module 5.5). */
export function useUnreadCount() {
  return useQuery({
    queryKey: notificationKeys.unread,
    queryFn: () => apiFetch<{ count: number }>("/notifications/unread-count"),
    refetchInterval: 30_000,
  });
}

export function useNotifications(params: NotificationListParams = {}, enabled = true) {
  return useQuery({
    queryKey: notificationKeys.list(params),
    queryFn: () =>
      apiFetchWithMeta<NotificationRecord[], NotificationMeta>(
        `/notifications${toQuery(params as Record<string, string | number | boolean | null | undefined>)}`,
      ),
    enabled,
  });
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<{ ok: true }>(`/notifications/${id}/read`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<{ updated: number }>("/notifications/read-all", { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

export function usePrefs() {
  return useQuery({
    queryKey: notificationKeys.prefs,
    queryFn: () => apiFetch<NotificationPref[]>("/notifications/prefs"),
  });
}

/** Toggles one type/channel. The checkbox moves at once and rolls back if the server refuses. */
export function useSetPref() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (pref: NotificationPref) => apiFetch<NotificationPref>("/notifications/prefs", { method: "PUT", body: pref }),
    onMutate: async (pref) => {
      await queryClient.cancelQueries({ queryKey: notificationKeys.prefs });
      const previous = queryClient.getQueryData<NotificationPref[]>(notificationKeys.prefs);
      queryClient.setQueryData<NotificationPref[]>(notificationKeys.prefs, (old) =>
        old?.map((item) => (item.type === pref.type && item.channel === pref.channel ? pref : item)),
      );
      return { previous };
    },
    onError: (_error, _pref, context) => {
      if (context?.previous) queryClient.setQueryData(notificationKeys.prefs, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.prefs }),
  });
}
