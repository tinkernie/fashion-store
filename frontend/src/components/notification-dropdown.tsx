"use client";

import { useState, useEffect, useRef } from "react";
import { Bell, CheckCheck, Check, Package, ExternalLink, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useNotifications } from "@/store/notifications";
import { formatShamsiDate } from "@/lib/jalali";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";

const POLL_INTERVAL_MS = 60_000;

export default function NotificationDropdown() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);

  const {
    notifications,
    unreadCount,
    isLoading,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
  } = useNotifications();

  // One-shot bell pulse when the unread count rises; no idle loop.
  const prevUnreadRef = useRef(unreadCount);
  const [bellPulse, setBellPulse] = useState(false);
  useEffect(() => {
    if (unreadCount > prevUnreadRef.current) {
      setBellPulse(true);
      const timer = window.setTimeout(() => setBellPulse(false), 700);
      prevUnreadRef.current = unreadCount;
      return () => window.clearTimeout(timer);
    }
    prevUnreadRef.current = unreadCount;
  }, [unreadCount]);

  // Initial fetch, auth sync, focus/visibility refresh, and active 60s polling
  useEffect(() => {
    fetchNotifications({ force: true });

    const handleAuthOrStorage = () => {
      fetchNotifications({ force: true });
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        fetchNotifications({ silent: true });
      }
    };

    const handleNavigateTarget = (e: Event) => {
      const detail = (e as CustomEvent<{ url?: string }>).detail;
      if (detail?.url) {
        setIsOpen(false);
        router.push(detail.url);
      }
    };

    const handleOpenPopover = () => {
      setIsOpen(true);
      fetchNotifications({ silent: true, force: true });
    };

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchNotifications({ silent: true, force: true });
      }
    }, POLL_INTERVAL_MS);

    window.addEventListener("auth-change", handleAuthOrStorage);
    window.addEventListener("storage", handleAuthOrStorage);
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("mavi:open-notification-target", handleNavigateTarget);
    window.addEventListener("mavi:open-notifications-popover", handleOpenPopover);

    return () => {
      window.clearInterval(pollTimer);
      window.removeEventListener("auth-change", handleAuthOrStorage);
      window.removeEventListener("storage", handleAuthOrStorage);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("mavi:open-notification-target", handleNavigateTarget);
      window.removeEventListener("mavi:open-notifications-popover", handleOpenPopover);
    };
  }, [fetchNotifications, router]);

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (open) {
      fetchNotifications({ silent: true, force: true });
    }
  };

  const handleMarkAllRead = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await markAllAsRead();
    toast.success("تمام اعلان‌ها به عنوان خوانده شده علامت‌گذاری شدند");
  };

  const handleMarkSingleRead = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await markAsRead(id);
  };

  const hasUnread = unreadCount > 0;
  const triggerAriaLabel = hasUnread
    ? `اعلان‌ها و پیام‌ها (${unreadCount.toLocaleString("fa-IR")} پیام خوانده‌نشده)`
    : "اعلان‌ها و پیام‌ها";

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "w-11 h-11 rounded-full transition-all outline-none cursor-pointer flex items-center justify-center relative text-white active:scale-95 focus-visible:ring-2 focus-visible:ring-white/70 shrink-0",
            isOpen ? "bg-white/25 ring-1 ring-white/40" : "hover:bg-white/20"
          )}
          aria-label={triggerAriaLabel}
        >
          <Bell
            className={cn(
              "w-5 h-5",
              bellPulse && "motion-safe:animate-[bell-wiggle_0.7s_ease-in-out_1]"
            )}
            aria-hidden="true"
          />

          {/* High-contrast unread alert badge kept safely inside the 44x44px hit box */}
          {hasUnread && (
            <span aria-hidden="true" className="absolute top-0.5 right-0.5 flex min-w-[18px] h-[18px] items-center justify-center pointer-events-none">
              <span className="inline-flex rounded-full min-w-[18px] h-[18px] px-1 bg-rose-600 text-[11px] font-black text-white items-center justify-center ring-2 ring-primary">
                {unreadCount > 9 ? "+۹" : unreadCount.toLocaleString("fa-IR")}
              </span>
            </span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={14}
        collisionPadding={16}
        className="w-[calc(100vw-2rem)] sm:w-96 max-w-sm bg-popover text-foreground border border-border rounded-2xl p-0 overflow-hidden text-right font-sans z-50 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 duration-150"
        dir="rtl"
      >
        {/* Header */}
        <div className="p-4 border-b border-sky-100 flex items-center justify-between bg-sky-50/70">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
              <Bell className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h4 className="text-xs font-black text-[#0B192C]">اعلان‌ها و پیام‌ها</h4>
              {hasUnread ? (
                <span className="text-[11px] text-rose-600 font-bold">
                  {unreadCount.toLocaleString("fa-IR")} پیام خوانده‌نشده
                </span>
              ) : (
                <span className="text-[11px] text-slate-500">همه خوانده شده‌اند</span>
              )}
            </div>
          </div>

          {hasUnread && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex min-h-11 items-center gap-1 text-[11px] font-bold text-slate-700 hover:text-primary px-3 rounded-xl bg-white hover:bg-sky-50 border border-sky-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <CheckCheck className="w-4 h-4 text-primary" aria-hidden="true" />
              خواندن همه
            </button>
          )}
        </div>

        {/* Notifications Scrollable List */}
        <div data-lenis-prevent className="max-h-88 overflow-y-auto divide-y divide-sky-100 custom-scrollbar">
          {isLoading && notifications.length === 0 ? (
            <div role="status" aria-live="polite" className="py-12 text-center text-xs text-slate-500 space-y-2">
              <div aria-hidden="true" className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
              <p>در حال دریافت اعلان‌ها...</p>
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-2.5">
              <div className="w-10 h-10 rounded-2xl bg-sky-50 border border-sky-100 flex items-center justify-center text-slate-500 mx-auto">
                <Bell className="w-5 h-5 text-primary" aria-hidden="true" />
              </div>
              <p className="text-xs font-bold text-[#0B192C]">هیچ اعلان جدیدی وجود ندارد</p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                پیام‌های تغییر وضعیت سفارش، موجودی مجدد و هشدارهای حساب کاربری در اینجا نمایش داده می‌شوند.
              </p>
            </div>
          ) : (
            notifications.map((notif) => {
              const targetProductUrl =
                notif.productUrl || (notif.productId ? `/products/${notif.productId}` : undefined);

              return (
                <div
                  key={notif.id}
                  className={cn(
                    "p-4 transition-colors flex items-start gap-3 relative",
                    targetProductUrl ? "hover:bg-sky-100/60 group" : "hover:bg-sky-50/50",
                    notif.is_read
                      ? "bg-white opacity-75"
                      : "bg-sky-50 border-r-4 border-r-primary"
                  )}
                >
                  {/* Unread indicator dot */}
                  <div className="pt-1.5 shrink-0">
                    {!notif.is_read ? (
                      <>
                        <span className="sr-only">خوانده نشده</span>
                        <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-rose-600 ring-2 ring-rose-200 block" />
                      </>
                    ) : (
                      <span aria-hidden="true" className="w-2 h-2 rounded-full bg-slate-300 block" />
                    )}
                  </div>

                  {/* Content */}
                  <div className="flex-1 space-y-1.5 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {!notif.is_read && (
                        <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-primary text-white font-black">
                          جدید
                        </span>
                      )}

                      {targetProductUrl ? (
                        <Link
                          href={targetProductUrl}
                          onClick={() => {
                            setIsOpen(false);
                            if (!notif.is_read) markAsRead(notif.id);
                          }}
                          className={cn(
                            "text-xs leading-tight hover:text-primary transition-colors after:absolute after:inset-0",
                            notif.is_read ? "font-bold text-slate-700" : "font-black text-[#0B192C]"
                          )}
                        >
                          {notif.title}
                        </Link>
                      ) : (
                        <span
                          className={cn(
                            "text-xs leading-tight",
                            notif.is_read ? "font-bold text-slate-700" : "font-black text-[#0B192C]"
                          )}
                        >
                          {notif.title}
                        </span>
                      )}

                      {notif.statusLabel && (
                        <span
                          className={cn(
                            "text-[11px] px-2 py-0.5 rounded-full font-bold border",
                            notif.type === "wishlist_discount" || notif.statusLabel.includes("تخفیف")
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : notif.type === "back_in_stock"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-sky-50 text-primary border-sky-200"
                          )}
                        >
                          {notif.statusLabel}
                        </span>
                      )}
                      {notif.typeLabel && !notif.statusLabel && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
                          {notif.typeLabel}
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-3">
                      {notif.body}
                    </p>

                    <div className="flex items-center justify-between pt-1 gap-2 flex-wrap">
                      <span className="text-[11px] text-slate-500 font-sans">
                        {formatShamsiDate(notif.created_at, { mode: "full", withTime: true })}
                      </span>

                      <div className="flex items-center gap-2 relative z-10">
                        {targetProductUrl && (
                          <Link
                            href={targetProductUrl}
                            onClick={() => {
                              setIsOpen(false);
                              if (!notif.is_read) markAsRead(notif.id);
                            }}
                            className="min-h-11 text-[11px] text-primary hover:text-white hover:bg-primary font-bold inline-flex items-center gap-1 bg-white border border-sky-200 px-3 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <ShoppingBag className="w-3 h-3" aria-hidden="true" />
                            مشاهده و خرید محصول
                          </Link>
                        )}

                        {notif.orderNumber && (
                          <Link
                            href="/profile?tab=orders"
                            onClick={() => {
                              setIsOpen(false);
                              if (!notif.is_read) markAsRead(notif.id);
                            }}
                            className="min-h-11 text-[11px] text-sky-800 hover:text-primary font-bold inline-flex items-center gap-1 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg px-1"
                          >
                            <Package className="w-3 h-3" aria-hidden="true" />
                            سفارش {notif.orderNumber}
                          </Link>
                        )}

                        {!notif.is_read && (
                          <button
                            type="button"
                            onClick={(e) => handleMarkSingleRead(e, notif.id)}
                            title="علامت‌گذاری به عنوان خوانده‌شده"
                            aria-label="علامت‌گذاری به عنوان خوانده‌شده"
                            className="w-11 h-11 flex items-center justify-center text-slate-500 hover:text-primary rounded-xl hover:bg-white border border-transparent hover:border-sky-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-sky-100 bg-sky-50/40 text-center">
          <Link
            href="/profile?tab=orders"
            onClick={() => setIsOpen(false)}
            className="text-xs font-bold text-slate-600 hover:text-primary transition-colors inline-flex min-h-11 items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg px-2"
          >
            مشاهده پیگیری و تاریخچه سفارشات
            <ExternalLink className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
