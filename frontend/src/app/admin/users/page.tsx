"use client";

import { useState, useEffect, useMemo } from "react";
import {
  Users,
  UserPlus,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  Calendar,
  Mail,
  Shield,
  Eye,
  Package,
  ShoppingBag,
  CreditCard,
  Check,
  Copy,
  XCircle,
  Clock,
  Truck,
  ChevronDown,
  ChevronUp,
  MapPin,
  Phone,
  ArrowRight,
  ExternalLink,
  FileSpreadsheet,
  Download,
  Loader2,
  Crown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";

import { adminApi } from "@/lib/admin-api";
import { getApiErrorMessage } from "@/lib/error-utils";
import { formatShamsiDate } from "@/lib/jalali";
import { ShamsiDatePicker } from "@/components/ui/shamsi-date-picker";
import { cn } from "@/lib/utils";
import { formatPrice, formatPriceNumber, parsePrice } from "@/lib/price-utils";

const ORDER_STEPS = [
  { key: "pending", label: "ثبت سفارش" },
  { key: "paid", label: "تایید پرداخت" },
  { key: "packing", label: "بسته‌بندی" },
  { key: "shipping", label: "تحویل به پست" },
  { key: "delivered", label: "تحویل به مشتری" },
];

const getStepIndex = (status: string) => {
  const s = status?.toLowerCase() || "";
  if (s === "delivered") return 4;
  if (s === "shipping" || s === "shipped") return 3;
  if (s === "packing" || s === "processing") return 2;
  if (s === "paid") return 1;
  return 0;
};

const getStatusBadge = (status: string) => {
  const s = (status || "").toLowerCase();
  switch (s) {
    case "delivered":
      return {
        bg: "bg-emerald-50 text-emerald-700 border-emerald-200",
        label: "تحویل داده شده",
      };
    case "shipping":
    case "shipped":
      return {
        bg: "bg-primary/10 text-primary border-primary/20",
        label: "ارسال شده به پست",
      };
    case "packing":
    case "processing":
      return {
        bg: "bg-primary/10 text-primary border-primary/20",
        label: "در حال بسته‌بندی",
      };
    case "paid":
      return {
        bg: "bg-amber-50 text-amber-700 border-amber-200",
        label: "پرداخت شده",
      };
    case "cancelled":
      return {
        bg: "bg-destructive/10 text-destructive border-destructive/30",
        label: "لغو شده",
      };
    case "returned":
      return {
        bg: "bg-primary/10 text-primary border-primary/20",
        label: "مرجوع شده",
      };
    case "refunded":
      return {
        bg: "bg-muted text-muted-foreground border-border",
        label: "استرداد وجه",
      };
    default:
      return {
        bg: "bg-amber-50 text-amber-700 border-amber-200",
        label: "در انتظار پرداخت",
      };
  }
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [quickErrors, setQuickErrors] = useState<{ phone?: string; birthDate?: string }>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [isExporting, setIsExporting] = useState<"xlsx" | "csv" | null>(null);

  // Quick Create Customer Dialog State
  const [isQuickCreateOpen, setIsQuickCreateOpen] = useState(false);
  const [quickPhone, setQuickPhone] = useState("");
  const [quickBirthDate, setQuickBirthDate] = useState("");
  const [isSubmittingQuickCreate, setIsSubmittingQuickCreate] = useState(false);

  // User Details & Orders Modal State
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [userOrders, setUserOrders] = useState<any[]>([]);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [copiedOrderNumber, setCopiedOrderNumber] = useState<string | null>(null);

  useEffect(() => {
    loadUsers();
  }, []);

  const handleQuickCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const phone = quickPhone.trim().replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
    const birthDate = quickBirthDate.trim().replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

    const errors: { phone?: string; birthDate?: string } = {};
    if (!phone) errors.phone = "شماره موبایل را وارد کنید.";
    else if (!/^09\d{9}$/.test(phone)) errors.phone = "شماره موبایل باید ۱۱ رقم و با 09 شروع شود.";
    if (!birthDate) errors.birthDate = "تاریخ تولد را انتخاب کنید.";
    setQuickErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmittingQuickCreate(true);
    try {
      await adminApi.quickCreateUser({
        phone_number: phone,
        birth_date: birthDate,
      });
      toast.success("مشتری با موفقیت ایجاد شد", {
        description: `رمز اولیه: 12345 | شماره: ${phone}`,
      });
      setIsQuickCreateOpen(false);
      setQuickPhone("");
      setQuickBirthDate("");
      loadUsers();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در ایجاد سریع کاربر"));
    } finally {
      setIsSubmittingQuickCreate(false);
    }
  };

  const loadUsers = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await adminApi.getUsers();
      setUsers(data.items);
      setTotalUsers(data.count);
    } catch (e) {
      console.error("Error loading users:", e);
      setLoadError(getApiErrorMessage(e, "خطا در دریافت لیست کاربران"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleExport = async (format: "xlsx" | "csv") => {
    setIsExporting(format);
    try {
      const { blob, filename } = await adminApi.exportUsers(format, {
        search: searchQuery.trim() || undefined,
      });

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(link);

      toast.success(
        format === "xlsx"
          ? "فایل اکسل مشخصات و شماره موبایل کاربران با موفقیت دانلود شد."
          : "فایل CSV مشخصات و شماره موبایل کاربران با موفقیت دانلود شد."
      );
    } catch (err: any) {
      console.error("Export error:", err);
      toast.error(getApiErrorMessage(err, "خطا در دریافت فایل خروجی کاربران"));
    } finally {
      setIsExporting(null);
    }
  };

  const handleToggleStatus = async (userId: string, currentActive: boolean) => {
    try {
      await adminApi.toggleUserActive(userId, !currentActive);
      toast.success(currentActive ? "کاربر غیرفعال شد" : "کاربر مجدداً فعال شد");
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, is_active: !currentActive } : u))
      );
      if (selectedUser && selectedUser.id === userId) {
        setSelectedUser((prev: any) => ({ ...prev, is_active: !currentActive }));
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در تغییر وضعیت حساب کاربری"));
    }
  };

  const handleOpenUserDetails = async (user: any) => {
    setSelectedUser(user);
    setIsModalOpen(true);
    setIsLoadingOrders(true);
    setOrdersError(null);
    setExpandedOrderId(null);
    try {
      const orders = await adminApi.getUserOrders(user.id, user.email);
      setUserOrders(orders);
    } catch (err) {
      console.error("Error loading user orders:", err);
      setOrdersError(getApiErrorMessage(err, "خطا در دریافت سوابق سفارشات کاربر"));
      setUserOrders([]);
    } finally {
      setIsLoadingOrders(false);
    }
  };

  const handleCopyOrderNumber = async (orderNum: string) => {
    try {
      await navigator.clipboard.writeText(orderNum);
      setCopiedOrderNumber(orderNum);
      toast.success("شماره سفارش کپی شد");
      setTimeout(() => setCopiedOrderNumber((current) => (current === orderNum ? null : current)), 2000);
    } catch {
      toast.error("کپی در مرورگر ممکن نشد. شماره را دستی انتخاب و کپی کنید.");
    }
  };

  // Calculate sum of money spent on non-cancelled orders
  const totalSpent = useMemo(() => {
    if (!userOrders || userOrders.length === 0) return 0;
    return userOrders
      .filter((o) => o.status !== "cancelled" && o.status !== "refunded")
      .reduce((sum, o) => {
        const raw = o.total ?? o.total_amount ?? 0;
        return sum + parsePrice(raw);
      }, 0);
  }, [userOrders]);

  const filteredUsers = users.filter((u) => {
    const phone = (u.phone_number || u.phone || "").toLowerCase();
    const email = (u.email || "").toLowerCase();
    const name = `${u.first_name || ""} ${u.last_name || ""}`.toLowerCase();
    return (
      phone.includes(searchQuery.toLowerCase()) ||
      name.includes(searchQuery.toLowerCase()) ||
      email.includes(searchQuery.toLowerCase())
    );
  });

  const userStats = useMemo(() => {
    const total = Math.max(totalUsers, users.length);
    const staff = users.filter((u) => u.is_staff || u.is_superuser).length;
    const active = users.filter((u) => u.is_active !== false).length;
    return { total, staff, active };
  }, [users, totalUsers]);

  return (
    <div className="space-y-8" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground flex items-center gap-3">
            <Users className="w-8 h-8 text-primary" aria-hidden="true" />
            مشتریان و حساب‌های کاربری
          </h1>
          <p className="text-xs md:text-sm text-muted-foreground mt-1">
            برای مشاهده سوابق خرید، مجموع مبالغ پرداختی و وضعیت مراحل سفارشات، روی هر کاربر کلیک کنید.
          </p>
        </div>

        {/* Action & Export Buttons */}
        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <Button
            type="button"
            onClick={() => {
              setQuickErrors({});
              setIsQuickCreateOpen(true);
            }}
            className="h-11 px-4 rounded-xl font-bold text-xs gap-2"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            <span>افزودن سریع مشتری</span>
          </Button>
          <Button
            type="button"
            onClick={() => handleExport("xlsx")}
            disabled={isExporting !== null || users.length === 0}
            className="h-11 px-4 rounded-xl font-bold text-xs gap-2"
            title="دانلود فایل اکسل شماره موبایل و اطلاعات کاربران"
          >
            {isExporting === "xlsx" ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            )}
            <span>خروجی اکسل (XLSX)</span>
          </Button>

          <Button
            type="button"
            onClick={() => handleExport("csv")}
            disabled={isExporting !== null || users.length === 0}
            variant="outline"
            className="h-11 px-4 rounded-xl font-bold text-xs gap-2 disabled:opacity-50"
            title="دانلود فایل متنی CSV با کدگذاری UTF-8"
          >
            {isExporting === "csv" ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4" aria-hidden="true" />
            )}
            <span>خروجی متنی (CSV)</span>
          </Button>
        </div>
      </div>

      {/* Overview Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-2xl p-4 flex items-center justify-between">
          <div>
            <span className="text-xs text-muted-foreground font-medium block">کل مشتریان و حساب‌ها</span>
            <span className="text-xl md:text-2xl font-bold text-foreground mt-1 block font-mono tabular-nums">
              {isLoading ? "…" : userStats.total.toLocaleString("fa-IR")}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center" aria-hidden="true">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-4 flex items-center justify-between">
          <div>
            <span className="text-xs text-muted-foreground font-medium block">مدیران و پرسنل سیستم</span>
            <span className="text-xl md:text-2xl font-bold text-foreground mt-1 block font-mono tabular-nums">
              {isLoading ? "…" : userStats.staff.toLocaleString("fa-IR")}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center" aria-hidden="true">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-4 flex items-center justify-between">
          <div>
            <span className="text-xs text-muted-foreground font-medium block">حساب‌های فعال</span>
            <span className="text-xl md:text-2xl font-bold text-foreground mt-1 block font-mono tabular-nums">
              {isLoading ? "…" : userStats.active.toLocaleString("fa-IR")}
            </span>
          </div>
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center" aria-hidden="true">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex items-center gap-3 bg-background border border-input rounded-xl px-4 min-h-11 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 transition-colors">
        <Search className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          aria-label="جستجوی کاربر"
          placeholder="جستجو بر اساس نام، شماره موبایل یا مشخصات..."
          className="flex-1 bg-transparent border-none outline-none text-foreground text-xs placeholder:text-muted-foreground h-11"
        />
      </div>

      {/* Users Table */}
 <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-end text-xs">
            <thead className="bg-card text-muted-foreground border-b border-border">
              <tr>
                <th scope="col" className="p-4 md:p-5 font-bold">نام و مشخصات کاربر</th>
                <th scope="col" className="p-4 md:p-5 font-bold">شماره موبایل</th>
                <th scope="col" className="p-4 md:p-5 font-bold">تاریخ تولد</th>
                <th scope="col" className="p-4 md:p-5 font-bold">نقش کاربری</th>
                <th scope="col" className="p-4 md:p-5 font-bold">تاریخ عضویت</th>
                <th scope="col" className="p-4 md:p-5 font-bold">وضعیت حساب</th>
                <th scope="col" className="p-4 md:p-5 font-bold text-start">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                [0, 1, 2, 3, 4].map((row) => (
                  <tr key={`skeleton-${row}`} aria-hidden="true">
                    {[0, 1, 2, 3, 4, 5, 6].map((cell) => (
                      <td key={cell} className="p-4 md:p-5">
                        <div className="h-5 rounded-md bg-muted animate-pulse motion-reduce:animate-none" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : loadError ? (
                <tr>
                  <td colSpan={7} className="text-center py-12">
                    <p className="text-destructive font-bold mb-3">{loadError}</p>
                    <Button type="button" variant="outline" onClick={loadUsers} className="h-11 px-4 rounded-xl text-xs font-bold">
                      تلاش دوباره
                    </Button>
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-muted-foreground">
                    هیچ کاربری با این مشخصات یافت نشد.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const fullName =
                    `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
                    "کاربر بدون نام";
                  const isStaff = user.is_staff || user.is_superuser;
                  const isActive = user.is_active !== false;

                  return (
                    <tr
                      key={user.id}
                      tabIndex={0}
                      onClick={() => handleOpenUserDetails(user)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleOpenUserDetails(user);
                        }
                      }}
                      className="hover:bg-accent transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <td className="p-4 md:p-5 font-bold text-foreground">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-muted border border-border flex items-center justify-center text-foreground text-xs font-bold shrink-0 group-hover:border-primary/40 transition-colors">
                            {fullName[0] || "U"}
                          </div>
                          <div>
                            <span className="block group-hover:text-primary transition-colors">
                              {fullName}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="p-4 md:p-5 text-foreground font-mono" dir="ltr">
                        {user.phone_number || user.phone || user.email || "ثبت نشده"}
                      </td>

                      <td className="p-4 md:p-5 text-foreground font-mono text-[11px]" dir="ltr">
                        {user.birth_date ? (
                          <span className="inline-flex items-center gap-1.5 text-primary bg-primary/10 px-2 py-0.5 rounded-md border border-primary/20">
                            <Calendar className="w-3 h-3 text-primary" aria-hidden="true" />
                            {user.birth_date}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">ثبت نشده</span>
                        )}
                      </td>

                      <td className="p-4 md:p-5">
                        {user.is_superuser ? (
 <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <Crown className="w-3 h-3 text-amber-700" aria-hidden="true" />
                            مدیر ارشد
                          </span>
                        ) : user.is_staff ? (
 <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-primary/10 text-primary border border-primary/20">
                            <Shield className="w-3 h-3 text-primary" aria-hidden="true" />
                            مدیر سیستم
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-muted text-muted-foreground border border-border">
                            مشتری
                          </span>
                        )}
                      </td>

                      <td className="p-4 md:p-5 text-foreground font-sans">
                        {user.date_joined
                          ? formatShamsiDate(user.date_joined, { mode: "full" })
                          : "ثبت نشده"}
                      </td>

                      <td className="p-4 md:p-5">
                        <span
                          className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold border ${
                            isActive
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-destructive/10 text-destructive border-destructive/30"
                          }`}
                        >
                          {isActive ? "فعال" : "مسدود شده"}
                        </span>
                      </td>

                      <td className="p-4 md:p-5 text-start">
                        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                          <Button
                            onClick={() => handleOpenUserDetails(user)}
                            variant="outline"
                            size="sm"
                            className="h-10 px-3 rounded-lg text-xs font-bold gap-1.5"
                          >
                            <Eye className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                            <span>سوابق خرید</span>
                          </Button>

                          <Button
                            onClick={() => handleToggleStatus(user.id, isActive)}
                            variant="ghost"
                            size="sm"
                            className={`h-10 px-3 rounded-lg text-xs font-bold gap-1.5 ${
                              isActive
                                ? "text-destructive hover:bg-destructive/10 hover:text-destructive"
                                : "text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                            }`}
                          >
                            {isActive ? (
                              <>
                                <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                                مسدودسازی
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                فعال‌سازی
                              </>
                            )}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* User Orders & Profile Detailed Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent
          className="w-[95vw] sm:max-w-4xl md:max-w-5xl max-h-[90vh] overflow-y-auto"
          dir="rtl"
        >
          <DialogHeader>
            <DialogTitle className="text-lg md:text-xl font-bold flex items-center gap-2 border-b border-border pb-4">
              <Package className="w-5 h-5 text-primary" aria-hidden="true" />
              پرونده مشتری و سوابق سفارشات
            </DialogTitle>
          </DialogHeader>

          {selectedUser && (
            <div className="space-y-6 mt-2">
              {/* User Overview Profile Card */}
              <div className="bg-card border border-border rounded-2xl p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary text-base font-bold shrink-0">
                    {(selectedUser.first_name || selectedUser.email || "U")[0]}
                  </div>
                  <div>
                    <h3 className="text-sm md:text-base font-bold text-foreground">
                      {`${selectedUser.first_name || ""} ${selectedUser.last_name || ""}`.trim() || "کاربر مهمان"}
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground mt-1">
                      <span className="font-mono text-foreground" dir="ltr">
                        {selectedUser.email || "بدون ایمیل"}
                      </span>
                      {(selectedUser.phone_number || selectedUser.phone) && (
                        <span className="font-mono text-muted-foreground" dir="ltr">
                          {selectedUser.phone_number || selectedUser.phone}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] px-3 py-1 rounded-full font-bold border ${
                      selectedUser.is_active !== false
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-destructive/10 text-destructive border-destructive/30"
                    }`}
                  >
                    {selectedUser.is_active !== false ? "حساب فعال" : "حساب مسدود"}
                  </span>
                  {selectedUser.is_superuser ? (
                    <span className="text-[11px] px-3 py-1 rounded-full font-bold bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
                      <Crown className="w-3.5 h-3.5 text-amber-700" />
                      مدیر ارشد
                    </span>
                  ) : selectedUser.is_staff ? (
                    <span className="text-[11px] px-3 py-1 rounded-full font-bold bg-primary/10 text-primary border border-primary/20 flex items-center gap-1">
                      <Shield className="w-3.5 h-3.5 text-primary" />
                      مدیر سیستم
                    </span>
                  ) : (
                    <span className="text-[11px] px-3 py-1 rounded-full font-medium bg-muted text-muted-foreground border border-border">
                      مشتری
                    </span>
                  )}
                </div>
              </div>

              {/* Financial & Order Statistics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-card border border-emerald-200 rounded-2xl p-4 relative overflow-hidden">
                  <div className="flex items-center justify-between text-muted-foreground mb-2">
                    <span className="text-xs font-bold">مجموع کل خریدها</span>
                    <CreditCard className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  </div>
                  <div className="text-base md:text-lg font-bold text-emerald-700 font-mono tabular-nums">
                    {formatPriceNumber(totalSpent)} <span className="tabular-nums text-xs font-sans text-muted-foreground">تومان</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground block mt-1">
                    محاسبه شده بر مبنای سفارشات قطعی و پرداخت‌شده
                  </span>
                </div>

                <div className="bg-card border border-border rounded-2xl p-4">
                  <div className="flex items-center justify-between text-muted-foreground mb-2">
                    <span className="text-xs font-bold">تعداد کل سفارش‌ها</span>
                    <ShoppingBag className="w-4 h-4 text-primary" aria-hidden="true" />
                  </div>
                  <div className="text-base md:text-lg font-bold text-foreground tabular-nums">
                    {userOrders.length.toLocaleString("fa-IR")} <span className="tabular-nums text-xs font-normal text-muted-foreground">سفارش</span>
                  </div>
                  <span className="text-[11px] text-muted-foreground block mt-1">
                    شامل تمامی سوابق خرید در سیستم
                  </span>
                </div>

                <div className="bg-card border border-border rounded-2xl p-4">
                  <div className="flex items-center justify-between text-muted-foreground mb-2">
                    <span className="text-xs font-bold">تاریخ عضویت</span>
                    <Calendar className="w-4 h-4 text-primary" aria-hidden="true" />
                  </div>
                  <div className="text-xs md:text-sm font-bold text-foreground mt-1">
                    {selectedUser.date_joined
                      ? formatShamsiDate(selectedUser.date_joined, { mode: "full" })
                      : "ثبت نشده"}
                  </div>
                  <span className="text-[11px] text-muted-foreground block mt-1">
                    زمان اولین ثبت‌نام در فروشگاه
                  </span>
                </div>

                <div className="bg-card border border-border rounded-2xl p-4">
                  <div className="flex items-center justify-between text-muted-foreground mb-2">
                    <span className="text-xs font-bold">تاریخ تولد</span>
                    <Calendar className="w-4 h-4 text-primary" aria-hidden="true" />
                  </div>
                  <div className="text-xs md:text-sm font-bold text-primary font-mono mt-1" dir="ltr">
                    {selectedUser.birth_date || "ثبت نشده"}
                  </div>
                </div>
              </div>

              {/* Order History Section */}
              <div className="space-y-4 pt-2">
                <h4 className="text-sm font-bold text-foreground flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Package className="w-4 h-4 text-amber-700" aria-hidden="true" />
                    تاریخچه سفارش‌ها ({userOrders.length.toLocaleString("fa-IR")})
                  </span>
                  {userOrders.length > 0 && (
                    <span className="text-xs font-normal text-muted-foreground">
                      مرتب‌سازی از جدیدترین به قدیمی‌ترین
                    </span>
                  )}
                </h4>

                {isLoadingOrders ? (
                  <div className="text-center py-12 text-muted-foreground text-xs bg-card rounded-2xl border border-border" role="status">
                    در حال دریافت سوابق سفارشات...
                  </div>
                ) : ordersError ? (
                  <div className="text-center py-12 bg-card border border-destructive/30 rounded-2xl space-y-3">
                    <p className="text-xs font-bold text-destructive">{ordersError}</p>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => selectedUser && handleOpenUserDetails(selectedUser)}
                      className="h-11 px-4 rounded-xl text-xs font-bold"
                    >
                      تلاش دوباره
                    </Button>
                  </div>
                ) : userOrders.length === 0 ? (
                  <div className="text-center py-12 bg-card border border-border rounded-2xl space-y-2">
                    <Package className="w-8 h-8 text-muted-foreground mx-auto" />
                    <p className="text-xs md:text-sm font-bold text-foreground">
                      هیچ سفارشی توسط این کاربر ثبت نشده است.
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      به محض ثبت اولین خرید، سوابق و وضعیت گام‌به‌گام در این بخش نمایش داده می‌شود.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {userOrders.map((ord: any) => {
                      const orderNum = ord.order_number || ord.id || "سفارش";
                      const currentStep = getStepIndex(ord.status);
                      const isCancelled = ord.status === "cancelled";
                      const statusInfo = getStatusBadge(ord.status);
                      const isExpanded = expandedOrderId === ord.id;
                      const rawTotal = ord.total ?? ord.total_amount ?? 0;
                      const numericTotal = parsePrice(rawTotal);

                      return (
                        <div
                          key={ord.id}
                          className="bg-card border border-border rounded-2xl p-5 space-y-5 transition-colors hover:border-primary/30"
                        >
                          {/* Order Top Bar */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-sm text-foreground" dir="ltr">
                                  {orderNum}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyOrderNumber(orderNum)}
                                  aria-label={`کپی شماره سفارش ${orderNum}`}
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                  {copiedOrderNumber === orderNum ? (
                                    <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                                  ) : (
                                    <Copy className="w-4 h-4" aria-hidden="true" />
                                  )}
                                </button>
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {ord.placed_at ? formatShamsiDate(ord.placed_at, { mode: "full" }) : "ثبت نشده"}
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <span
                                className={cn(
                                  "px-3 py-1 rounded-full text-[11px] font-bold border",
                                  statusInfo.bg
                                )}
                              >
                                {statusInfo.label}
                              </span>

                              <div className="text-start">
                                <span className="text-xs font-bold text-foreground font-mono block tabular-nums">
                                  {formatPrice(numericTotal)}
                                </span>
                                <span className="text-[11px] text-muted-foreground block tabular-nums">
                                  {ord.items_count !== undefined
                                    ? `${Number(ord.items_count).toLocaleString("fa-IR")} قلم کالا`
                                    : ord.items?.length
                                    ? `${ord.items.length.toLocaleString("fa-IR")} قلم کالا`
                                    : "مبلغ نهایی"}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Step-by-step progress line and circles */}
                          {!isCancelled ? (
                            <div className="py-3 px-2">
                              <div className="relative">
                                {/* Connecting horizontal timeline line behind circles */}
                                <div className="absolute top-4 start-[10%] end-[10%] h-0.5 bg-muted -z-0" />

                                <div className="grid grid-cols-5 gap-2 relative z-10">
                                  {ORDER_STEPS.map((step, idx) => {
                                    const isPassed = idx <= currentStep;
                                    const isCurrent = idx === currentStep;

                                    return (
                                      <div
                                        key={step.key}
                                        className="flex flex-col items-center text-center space-y-2"
                                      >
                                        <div
                                          className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-colors ${
                                            isPassed
                                              ? "bg-emerald-700 border-emerald-200 text-white "
                                              : "bg-card border-border text-muted-foreground"
                                          }`}
                                        >
                                          {isPassed ? (
                                            <Check className="w-4 h-4 stroke-[3]" aria-hidden="true" />
                                          ) : (
                                            <span className="text-xs font-bold tabular-nums">{(idx + 1).toLocaleString("fa-IR")}</span>
                                          )}
                                        </div>
                                        <span
                                          className={`text-[11px] md:text-[11px] font-bold ${
                                            isCurrent
                                              ? "text-primary"
                                              : isPassed
                                              ? "text-foreground"
                                              : "text-muted-foreground"
                                          }`}
                                        >
                                          {step.label}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="p-3.5 rounded-2xl bg-destructive/10 border border-destructive/30 text-destructive text-xs flex items-center gap-2">
                              <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>این سفارش لغو گردیده است.</span>
                            </div>
                          )}

                          {/* Order Details Accordion Button */}
                          <div className="pt-1 flex items-center justify-between border-t border-border">
                            <Button
                              type="button"
                              onClick={() =>
                                setExpandedOrderId(isExpanded ? null : ord.id)
                              }
                              variant="ghost"
                              size="sm"
                              aria-expanded={isExpanded}
                              className="h-10 px-3 text-muted-foreground hover:text-foreground text-xs font-bold gap-1.5"
                            >
                              <span>جزئیات اقلام و نشانی</span>
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </Button>

                            <span className="text-[11px] text-muted-foreground font-mono">
                              شناسه سیستمی: {ord.id?.substring(0, 8)}...
                            </span>
                          </div>

                          {/* Expanded Order Items & Shipping Address */}
                          {isExpanded && (
                            <div className="space-y-4 pt-2 border-t border-border animate-in fade-in-50 duration-200">
                              {/* Shipping Address Box if available */}
                              {ord.shipping_address && typeof ord.shipping_address === "object" && (
                                <div className="bg-card border border-border rounded-xl p-3.5 space-y-1 text-xs text-foreground">
                                  <div className="flex items-center gap-2 font-bold text-foreground mb-1">
                                    <MapPin className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                                    <span>نشانی تحویل سفارش:</span>
                                  </div>
                                  <p className="text-muted-foreground leading-relaxed text-[11px]">
                                    {[
                                      ord.shipping_address.province,
                                      ord.shipping_address.city,
                                      ord.shipping_address.address,
                                    ]
                                      .filter(Boolean)
                                      .join(" - ")}
                                  </p>
                                  {(ord.shipping_address.recipient_name ||
                                    ord.shipping_address.full_name ||
                                    ord.shipping_address.phone) && (
                                    <p className="text-muted-foreground text-[11px]">
                                      گیرنده:{" "}
                                      {ord.shipping_address.recipient_name ||
                                        ord.shipping_address.full_name ||
                                        "ثبت نشده"}{" "}
                                      {ord.shipping_address.phone && `(${ord.shipping_address.phone})`}
                                    </p>
                                  )}
                                </div>
                              )}

                              {/* Order Items */}
                              {ord.items && ord.items.length > 0 ? (
                                <div className="space-y-2">
                                  <span className="text-xs font-bold text-muted-foreground block">
                                    اقلام ثبت‌شده در سفارش:
                                  </span>
                                  <div className="space-y-2">
                                    {ord.items.map((item: any, itemIdx: number) => {
                                      const snap = item.product_snapshot || {};
                                      const title = snap.title || item.product_title || item.name || "کالای سفارش";
                                      const img = snap.image || item.image || item.imageUrl || "/placeholder.webp";

                                      return (
                                        <div
                                          key={item.id || itemIdx}
                                          className="flex items-center justify-between p-2.5 rounded-xl bg-muted/50 border border-border text-xs"
                                        >
                                          <div className="flex items-center gap-2.5 min-w-0">
                                            <img
                                              src={typeof img === "string" ? img : img.url || "/placeholder.webp"}
                                              alt={title}
                                              className="w-10 h-10 object-cover rounded-lg bg-muted border border-border shrink-0"
                                              onError={(e) => {
                                                (e.currentTarget as HTMLImageElement).src = "/placeholder.webp";
                                              }}
                                            />
                                            <div className="min-w-0">
                                              <span className="font-bold text-foreground block truncate">{title}</span>
                                              <span className="text-[11px] text-muted-foreground block tabular-nums">
                                                تعداد: {Number(item.quantity ?? 0).toLocaleString("fa-IR")} عدد
                                              </span>
                                            </div>
                                          </div>
                                          <div className="text-start font-mono font-bold text-foreground tabular-nums">
                                            {item.price ? formatPrice(item.price) : "ثبت نشده"}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              ) : (
                                <div className="text-xs text-muted-foreground py-2">
                                  جزئیات کامل ریزاقلام در بخش مدیریت سفارشات قابل بررسی است.
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {/* Quick Create Customer Modal */}
      <Dialog open={isQuickCreateOpen} onOpenChange={setIsQuickCreateOpen}>
        <DialogContent className="w-[95vw] sm:max-w-lg md:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold flex items-center gap-2.5 text-foreground">
              <UserPlus className="w-5 h-5 text-primary" aria-hidden="true" />
              افزودن سریع مشتری جدید
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleQuickCreateUser} noValidate className="space-y-4 mt-3">
            <div className="p-3 bg-muted border border-border rounded-xl text-xs text-muted-foreground leading-relaxed">
              این فرم برای ثبت سریع مشتریان حضوری طراحی شده است. مشتری با رمز عبور اولیه <strong className="text-foreground font-mono" dir="ltr">12345</strong> ایجاد می‌شود و در آینده می‌تواند از طریق فراموشی رمز عبور آن را تغییر دهد.
            </div>

            <div className="space-y-1.5">
              <label htmlFor="quick-user-phone" className="text-xs font-bold text-foreground">شماره موبایل مشتری</label>
              <input
                id="quick-user-phone"
                type="tel"
                inputMode="numeric"
                value={quickPhone}
                onChange={(e) => {
                  setQuickPhone(e.target.value);
                  if (quickErrors.phone) setQuickErrors((prev) => ({ ...prev, phone: undefined }));
                }}
                placeholder="09123456789"
                maxLength={11}
                dir="ltr"
                aria-invalid={!!quickErrors.phone}
                aria-describedby={quickErrors.phone ? "quick-user-phone-error" : undefined}
                className={`w-full bg-card border rounded-xl h-11 px-3 text-foreground font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-ring ${quickErrors.phone ? "border-destructive" : "border-input"}`}
              />
              {quickErrors.phone && (
                <p id="quick-user-phone-error" className="text-[11px] text-destructive font-medium">{quickErrors.phone}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-foreground">تاریخ تولد</span>
              <ShamsiDatePicker
                value={quickBirthDate}
                onChange={(value) => {
                  setQuickBirthDate(value);
                  if (quickErrors.birthDate) setQuickErrors((prev) => ({ ...prev, birthDate: undefined }));
                }}
                outputFormat="jalali"
                minYear={1320}
                maxYear={1405}
                placeholder="انتخاب تاریخ تولد..."
              />
              {quickErrors.birthDate && (
                <p className="text-[11px] text-destructive font-medium">{quickErrors.birthDate}</p>
              )}
            </div>

            <div className="flex items-center gap-3 pt-2">
              <Button
                type="submit"
                disabled={isSubmittingQuickCreate}
                className="flex-1 h-11 rounded-xl font-bold text-xs gap-2"
              >
                {isSubmittingQuickCreate ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                )}
                <span>ثبت مشتری</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsQuickCreateOpen(false)}
                className="h-11 px-4 rounded-xl text-xs font-bold"
              >
                انصراف
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
