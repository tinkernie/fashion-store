import { create } from "zustand";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { getStoredAuth, isTokenExpired } from "@/lib/auth";
import { LocalizedNotification, localizeNotification } from "@/lib/notification-utils";

interface FetchOptions {
  silent?: boolean;
  force?: boolean;
}

interface NotificationStore {
  notifications: LocalizedNotification[];
  unreadCount: number;
  isLoading: boolean;
  fetchNotifications: (options?: FetchOptions) => Promise<void>;
  addNotification: (notification: Record<string, unknown>) => void;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  resetNotifications: () => void;
}

const EXTRA_NOTIFS_KEY = "luxury_extra_notifications";
const TOASTED_NOTIFS_KEY = "mavi_toasted_notification_ids";
const FETCH_COOLDOWN_MS = 15_000;

let inFlightFetch: Promise<void> | null = null;
let lastFetchedAt = 0;

function getStoredExtraNotifications(): LocalizedNotification[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(EXTRA_NOTIFS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveStoredExtraNotifications(list: LocalizedNotification[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(EXTRA_NOTIFS_KEY, JSON.stringify(list));
  } catch {}
}

function getToastedIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = sessionStorage.getItem(TOASTED_NOTIFS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveToastedIds(ids: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    const capped = Array.from(ids).slice(-100);
    sessionStorage.setItem(TOASTED_NOTIFS_KEY, JSON.stringify(capped));
  } catch {}
}

function dispatchNavigationEvent(url: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("mavi:open-notification-target", { detail: { url } }));
}

function surfaceUnreadAlertToast(
  merged: LocalizedNotification[],
  markAsRead: (id: string) => Promise<void>
) {
  if (typeof window === "undefined") return;
  const unread = merged.filter((n) => !n.is_read);
  if (unread.length === 0) return;

  const toasted = getToastedIds();
  const newlyDetected = unread.filter((n) => !toasted.has(n.id));
  if (newlyDetected.length === 0) return;

  // Mark all currently detected unread IDs for this session so we never spam on navigation
  newlyDetected.forEach((n) => toasted.add(n.id));
  saveToastedIds(toasted);

  const priorityRank = (type: string) => {
    if (type === "back_in_stock") return 0;
    if (type === "wishlist_discount") return 1;
    if (type === "order_status_change" || type === "shipping_update") return 2;
    return 3;
  };

  const sorted = [...newlyDetected].sort((a, b) => priorityRank(a.type) - priorityRank(b.type));
  const primary = sorted[0];
  const extraCount = newlyDetected.length - 1;
  const descriptionText =
    extraCount > 0
      ? `${primary.body} (+ ${extraCount.toLocaleString("fa-IR")} اعلان خوانده‌نشده دیگر)`
      : primary.body;

  const targetProductUrl = primary.productUrl || (primary.productId ? `/products/${primary.productId}` : undefined);

  toast.info(primary.title, {
    id: `notif-alert-${primary.id}`,
    description: descriptionText,
    duration: 7500,
    action: targetProductUrl
      ? {
          label: "مشاهده محصول",
          onClick: () => {
            markAsRead(primary.id);
            dispatchNavigationEvent(targetProductUrl);
          },
        }
      : primary.orderNumber
      ? {
          label: "پیگیری سفارش",
          onClick: () => {
            markAsRead(primary.id);
            dispatchNavigationEvent("/profile?tab=orders");
          },
        }
      : {
          label: "مشاهده اعلان‌ها",
          onClick: () => {
            window.dispatchEvent(new CustomEvent("mavi:open-notifications-popover"));
          },
        },
  });
}

const checkHasAuth = (): boolean => {
  if (typeof window === "undefined") return false;
  const { accessToken, refreshToken } = getStoredAuth();
  return Boolean(
    (accessToken && !isTokenExpired(accessToken, 0)) ||
    (refreshToken && !isTokenExpired(refreshToken, 0))
  );
};

export const useNotifications = create<NotificationStore>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  isLoading: false,

  fetchNotifications: async (options?: FetchOptions) => {
    const silent = Boolean(options?.silent);
    const force = Boolean(options?.force);

    if (!checkHasAuth()) {
      set({ notifications: [], unreadCount: 0, isLoading: false });
      return;
    }

    if (inFlightFetch) {
      return inFlightFetch;
    }

    const now = Date.now();
    if (!force && now - lastFetchedAt < FETCH_COOLDOWN_MS) {
      return;
    }

    if (!silent) {
      set({ isLoading: true });
    }

    inFlightFetch = (async () => {
      try {
        const res = await api.get("/api/notifications/");
        const data = res.data;
        const rawList: Record<string, unknown>[] = Array.isArray(data)
          ? data
          : data?.notifications || data?.results || [];

        const localized = rawList.map(localizeNotification);
        const extra = getStoredExtraNotifications();

        const existingIds = new Set(localized.map((n) => n.id));
        const merged = [
          ...extra.filter((n) => !existingIds.has(n.id)),
          ...localized,
        ];

        const unread = merged.filter((n) => !n.is_read).length;
        lastFetchedAt = Date.now();

        set({
          notifications: merged,
          unreadCount: unread,
          isLoading: false,
        });

        surfaceUnreadAlertToast(merged, get().markAsRead);
      } catch (error) {
        console.error("Error fetching notifications:", error);
        const extra = getStoredExtraNotifications();
        const unread = extra.filter((n) => !n.is_read).length;
        set({ notifications: extra, unreadCount: unread, isLoading: false });
      } finally {
        inFlightFetch = null;
      }
    })();

    return inFlightFetch;
  },

  addNotification: (notification: Record<string, unknown>) => {
    const localized = localizeNotification(notification);
    const current = get().notifications;
    const existing = current.filter((n) => n.id !== localized.id);
    const updated = [localized, ...existing];

    const extra = getStoredExtraNotifications();
    const updatedExtra = [localized, ...extra.filter((n) => n.id !== localized.id)];
    saveStoredExtraNotifications(updatedExtra);

    set({
      notifications: updated,
      unreadCount: updated.filter((n) => !n.is_read).length,
    });
  },

  markAsRead: async (id: string) => {
    try {
      await api.post("/api/notifications/mark-read/", { notification_id: id });
    } catch {
      // Optimistically keep client state consistent if request fails silently
    }

    const updated = get().notifications.map((n) =>
      n.id === id ? { ...n, is_read: true } : n
    );

    const extra = getStoredExtraNotifications().map((n) =>
      n.id === id ? { ...n, is_read: true } : n
    );
    saveStoredExtraNotifications(extra);

    set({
      notifications: updated,
      unreadCount: updated.filter((n) => !n.is_read).length,
    });
  },

  markAllAsRead: async () => {
    try {
      await api.post("/api/notifications/mark-all-read/");
    } catch {
      // Optimistically keep client state consistent if request fails silently
    }

    const updated = get().notifications.map((n) => ({ ...n, is_read: true }));
    const extra = getStoredExtraNotifications().map((n) => ({ ...n, is_read: true }));
    saveStoredExtraNotifications(extra);

    set({
      notifications: updated,
      unreadCount: 0,
    });
  },

  resetNotifications: () => {
    lastFetchedAt = 0;
    inFlightFetch = null;
    if (typeof window !== "undefined") {
      try {
        sessionStorage.removeItem(TOASTED_NOTIFS_KEY);
      } catch {}
    }
    set({
      notifications: [],
      unreadCount: 0,
      isLoading: false,
    });
  },
}));
