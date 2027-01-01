"use client";

import { useState, useEffect } from "react";
import {
  Bell,
  Search,
  RefreshCw,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Tag,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { adminApi } from "@/lib/admin-api";
import { getApiErrorMessage } from "@/lib/error-utils";
import { formatShamsiDate } from "@/lib/jalali";
import { localizeNotification } from "@/lib/notification-utils";

export default function AdminNotificationsPage() {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [totalNotifications, setTotalNotifications] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    loadNotifications();
  }, []);

  const loadNotifications = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await adminApi.getAdminNotifications();
      setNotifications(data.items);
      setTotalNotifications(data.count);
    } catch (e) {
      setLoadError(getApiErrorMessage(e, "دریافت فهرست اعلان‌ها ناموفق بود."));
    } finally {
      setIsLoading(false);
    }
  };

  const renderNotificationIcon = (type?: string) => {
    const common = "w-4 h-4";
    const t = type?.toLowerCase() || "";
    if (t.includes("order") || t.includes("سفارش")) {
      return <CheckCircle2 className={`${common} text-emerald-700`} aria-hidden="true" />;
    }
    if (t.includes("security") || t.includes("auth") || t.includes("امنیت")) {
      return <ShieldAlert className={`${common} text-destructive`} aria-hidden="true" />;
    }
    if (t.includes("coupon") || t.includes("discount") || t.includes("تخفیف")) {
      return <Tag className={`${common} text-amber-700`} aria-hidden="true" />;
    }
    return <Bell className={`${common} text-primary`} aria-hidden="true" />;
  };

  const filteredNotifications = notifications.map(localizeNotification).filter((n) => {
    const subject = (n.title || n.subject || "").toLowerCase();
    const body = (n.body || "").toLowerCase();
    const recipient = String(n.user_email || n.user_phone || "").toLowerCase();
    const query = searchQuery.toLowerCase().trim();
    return (
      !query ||
      subject.includes(query) ||
      body.includes(query) ||
      recipient.includes(query)
    );
  });

  return (
    <div className="space-y-8 text-end" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground flex items-center gap-3">
            <Bell className="w-8 h-8 text-primary" aria-hidden="true" />
            مرکز اعلان‌ها و پیام‌های ارسالی سیستم
          </h1>
          <p className="text-xs md:text-sm text-muted-foreground mt-1">
            مشاهده سابقه اعلان‌های سیستمی ارسال شده به کاربران، رویدادهای ورود، وضعیت سفارش‌ها و هشدارها
          </p>
        </div>

        <Button
          type="button"
          onClick={loadNotifications}
          disabled={isLoading}
          variant="outline"
          className="h-11 px-4 rounded-xl border-border bg-muted text-foreground hover:bg-accent font-bold text-xs flex items-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
          بروزرسانی
        </Button>
      </div>

      {/* Control Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3 bg-card border border-input rounded-2xl px-4 min-h-11 w-full sm:max-w-md focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
          <Search className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="جستجو در اعلان‌ها"
            placeholder="جستجو در موضوع اعلان یا شماره کاربر..."
            className="flex-1 h-11 bg-transparent border-none outline-none text-foreground text-xs placeholder:text-muted-foreground"
          />
        </div>

        <div className="text-xs text-muted-foreground">
          مجموع اعلان‌های ثبت شده:{" "}
          <span className="tabular-nums font-bold text-foreground">
            {totalNotifications.toLocaleString("fa-IR")}
          </span>
        </div>
      </div>

      {/* Notifications Table */}
 <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-end text-xs">
            <thead className="bg-card text-muted-foreground border-b border-border">
              <tr>
                <th scope="col" className="p-4 md:p-5 font-bold">نوع و موضوع پیام</th>
                <th scope="col" className="p-4 md:p-5 font-bold">گیرنده</th>
                <th scope="col" className="p-4 md:p-5 font-bold">وضعیت مشاهده</th>
                <th scope="col" className="p-4 md:p-5 font-bold text-start">زمان ارسال</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, rowIdx) => (
                  <tr key={`skeleton-${rowIdx}`} aria-hidden="true">
                    {Array.from({ length: 4 }).map((__, cellIdx) => (
                      <td key={`skeleton-${rowIdx}-${cellIdx}`} className="p-4 md:p-5">
                        <div className={`h-4 rounded-lg bg-muted ${cellIdx === 0 ? "w-40" : "w-24"}`} />
                      </td>
                    ))}
                  </tr>
                ))
              ) : loadError ? (
                <tr>
                  <td colSpan={4} className="py-12">
                    <div role="alert" className="flex flex-col items-center gap-3 text-xs text-destructive">
                      <span className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4" aria-hidden="true" />
                        {loadError}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={loadNotifications}
                        className="h-10 px-4 rounded-xl text-xs font-bold gap-2"
                      >
                        <RefreshCw className="w-4 h-4" aria-hidden="true" />
                        تلاش دوباره
                      </Button>
                    </div>
                  </td>
                </tr>
              ) : filteredNotifications.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-center py-16 text-muted-foreground">
                    {searchQuery.trim() ? "اعلانی با این عبارت پیدا نشد." : "هیچ اعلانی ثبت نشده است."}
                  </td>
                </tr>
              ) : (
                filteredNotifications.map((notif) => (
                  <tr key={notif.id} className="hover:bg-accent/60 transition-colors">
                    <td className="p-4 md:p-5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-muted border border-border flex items-center justify-center shrink-0">
                          {renderNotificationIcon(notif.type)}
                        </div>
                        <div className="space-y-0.5">
                          <span className="font-bold text-foreground text-xs block">
                            {notif.title || notif.subject || "پیام سیستمی"}
                          </span>
                          <span className="text-[11px] text-muted-foreground block">
                            نوع: {notif.typeLabel || "عمومی"}
                            {notif.statusLabel && ` • وضعیت: ${notif.statusLabel}`}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="p-4 md:p-5 font-mono text-foreground" dir="ltr">
                      {notif.user_email || notif.user_phone || "کاربر عمومی"}
                    </td>

                    <td className="p-4 md:p-5">
                      {notif.is_read ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          خوانده شده
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          خوانده نشده
                        </span>
                      )}
                    </td>

                    <td className="p-4 md:p-5 text-start text-muted-foreground font-sans">
                      {notif.created_at
                        ? formatShamsiDate(notif.created_at, { mode: "full", withTime: true })
                        : "اخیراً"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}