"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  FileText,
  ShoppingBag,
  Package,
  Layers,
  Percent,
  Users,
  MessageSquare,
  Store,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  ChevronLeft,
  Tags,
  Bell,
  Lock,
  ArrowRight,
  Phone,
  BookOpen,
  Barcode
} from "lucide-react";
import { MaviWordmark } from "@/components/ui/mavi-wordmark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { getApiErrorMessage } from "@/lib/error-utils";
import { HoneycombLoader } from "@/components/ui/honeycomb-loader";
import { isTokenExpired, clearAuthSession, getStoredAuth, setAuthSession } from "@/lib/auth";
import { normalizePersianDigits } from "@/lib/utils";
import { LogoutConfirmationDialog } from "@/components/ui/logout-confirmation-dialog";

const NAV_ITEMS = [
  { title: "داشبورد و آمار", href: "/admin", icon: LayoutDashboard },
  { title: "مدیریت محتوا", href: "/admin/cms", icon: FileText },
  { title: "وبلاگ و مقالات", href: "/admin/blog", icon: BookOpen },
  { title: "محصولات و کاتالوگ", href: "/admin/products", icon: ShoppingBag },
  { title: "کالکشن‌ها و مناسبت‌ها", href: "/admin/collections", icon: Tags },
  { title: "نظرات کاربران", href: "/admin/reviews", icon: MessageSquare },
  { title: "سفارشات و ارسال", href: "/admin/orders", icon: Package },
  { title: "صندوق فروش حضوری", href: "/admin/pos", icon: Barcode },
  { title: "موجودی و انبار", href: "/admin/inventory", icon: Layers },
  { title: "کدهای تخفیف", href: "/admin/coupons", icon: Percent },
  { title: "اعلان‌ها و پیام‌ها", href: "/admin/notifications", icon: Bell },
  { title: "مشتریان و کاربران", href: "/admin/users", icon: Users },
];


export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isLogoutDialogOpen, setIsLogoutDialogOpen] = useState(false);

  // Admin Auth States - password login (phone_number + password)
  const [loginPhone, setLoginPhone] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  useEffect(() => {
    checkAdminAuth();
  }, []);

  const checkAdminAuth = async () => {
    if (typeof window === "undefined") return;
    const { accessToken, refreshToken } = getStoredAuth();
    if (!accessToken && !refreshToken) {
      setIsAuthenticated(false);
      setCurrentUser(null);
      return;
    }

    if (accessToken && isTokenExpired(accessToken, 0) && (!refreshToken || isTokenExpired(refreshToken, 0))) {
      clearAuthSession({ notify: false, redirect: false });
      setIsAuthenticated(false);
      setCurrentUser(null);
      return;
    }

    try {
      // Verify with backend user profile
      const res = await api.get(`/api/users/me/`);
      const profile = res.data;

      const isSuperUser = Boolean(profile?.is_superuser);
      const isStaffUser = Boolean(profile?.is_staff);

      if (!isSuperUser && !isStaffUser) {
        // Logged in as regular customer - block access to admin panel
        setIsAuthenticated(false);
        setCurrentUser(profile || { is_staff: false, is_superuser: false });
        return;
      }

      setCurrentUser(profile);
      setIsAuthenticated(true);
    } catch {
      setIsAuthenticated(false);
      setCurrentUser(null);
    }
  };

  const processAuthSuccess = (data: any) => {
    const user = data?.user;
    const token = data?.access;
    const refresh = data?.refresh;

    let isSuperUser = Boolean(user?.is_superuser);
    let isStaff = Boolean(user?.is_staff);

    if (!isSuperUser && !isStaff && token) {
      try {
        const payload = JSON.parse(atob(token.split(".")[1]));
        isSuperUser = Boolean(payload?.is_superuser);
        isStaff = Boolean(payload?.is_staff);
      } catch {
        // ignore
      }
    }

    if (!isSuperUser && !isStaff) {
      toast.error("دسترسی غیرمجاز: این حساب کاربری دسترسی مدیریت (Staff / Superuser) ندارد.");
      return;
    }

    setAuthSession({
      access: token,
      refresh: refresh,
      user: user,
    });

    setCurrentUser(user);
    setIsAuthenticated(true);
    toast.success("ورود به پنل مدیریت با موفقیت انجام شد");
  };

  // 1. Password Login: POST /api/auth/login/ { phone_number, password }
  const handleAdminPasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const phone = normalizePersianDigits(loginPhone);
    if (!/^09\d{9}$/.test(phone)) {
      toast.error("شماره موبایل باید ۱۱ رقم بوده و با 09 شروع شود (مثال: 09123456789).");
      return;
    }
    if (!loginPassword) {
      toast.error("لطفاً رمز عبور مدیر را وارد کنید.");
      return;
    }
    setIsLoggingIn(true);
    try {
      const response = await api.post("/api/auth/login/", {
        phone_number: phone,
        password: loginPassword,
      });
      processAuthSuccess(response.data);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "شماره موبایل یا رمز عبور اشتباه است، یا دسترسی مدیریت ندارید."));
    } finally {
      setIsLoggingIn(false);
    }
  };


  const handleLogout = async () => {
    try {
      const refresh = localStorage.getItem("refresh_token");
      if (refresh) {
        await api.post("/api/auth/logout/", { refresh });
      }
    } catch {
      // ignore
    }
    clearAuthSession({ notify: false, redirect: false });
    setIsAuthenticated(false);
    setCurrentUser(null);
    toast.success("از پنل مدیریت خارج شدید");
    router.push("/");
  };

  if (isAuthenticated === null) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center text-foreground" dir="rtl">
        <HoneycombLoader 
          size="default" 
          text="در حال اعتبارسنجی دسترسی مدیریت..." 
        />
      </div>
    );
  }

  // If not logged in or not staff, show sleek Admin Login Gate
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4" dir="rtl">
        <div className="w-full max-w-md">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-card border border-border rounded-2xl p-8 relative overflow-hidden"
          >
            <div className="text-center mb-6">
              <div className="w-16 h-16 rounded-full mx-auto mb-4 p-0.5 border border-primary/40 flex items-center justify-center overflow-hidden bg-background">
                <img
                  src="/images/mavi-logo-circle.png"
                  alt="لوگوی ماوی MAVI"
                  className="w-full h-full object-contain"
                />
              </div>
              <h1 className="text-2xl font-bold text-foreground mb-2">ورود به پنل مدیریت ماوی</h1>
              <p className="text-muted-foreground text-xs leading-relaxed">
                دسترسی به کنترل پنل محصولات، سفارشات، کاربران و CMS
              </p>
            </div>

            {currentUser && currentUser.is_staff === false && (
              <div className="mb-6 p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-700 leading-relaxed text-center space-y-2">
                <div>
                  شما با شماره موبایل عادی (<span dir="ltr" className="font-mono text-amber-700">{currentUser.phone_number || "کاربر عادی"}</span>) وارد شده‌اید و دسترسی مدیریت سیستم ندارید.
                </div>
                <button
                  type="button"
                  onClick={() => setIsLogoutDialogOpen(true)}
                  className="text-[11px] underline text-amber-700 hover:text-foreground transition-colors cursor-pointer"
                >
                  خروج و ورود با حساب مدیر
                </button>
              </div>
            )}

            {/* Admin Password Login Form */}
            <form onSubmit={handleAdminPasswordLogin} noValidate className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="admin-login-phone" className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                  <span>شماره موبایل مدیر</span>
                </label>
                <Input
                  id="admin-login-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="username"
                  required
                  placeholder="09123456789"
                  value={loginPhone}
                  onChange={(e) => setLoginPhone(e.target.value)}
                  className="bg-background border-border h-12 text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring text-sm"
                  dir="ltr"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="admin-login-password" className="text-xs font-medium text-foreground flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                  <span>رمز عبور</span>
                </label>
                <Input
                  id="admin-login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  placeholder="••••••••"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="bg-background border-border h-12 text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring text-sm"
                  dir="ltr"
                />
              </div>

              <Button
                type="submit"
                disabled={isLoggingIn}
                className="w-full h-12 rounded-xl text-sm font-bold mt-4"
              >
                {isLoggingIn ? "در حال اعتبارسنجی..." : "ورود به کنترل پنل"}
              </Button>
            </form>

            <div className="mt-6 pt-6 border-t border-border text-center">
              <Link
                href="/"
                className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center justify-center gap-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>بازگشت به فروشگاه</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }


  return (
    <div className="min-h-screen bg-background text-foreground flex" dir="rtl">
      {/* Sidebar Overlay for Mobile */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar Navigation */}
      <aside
        id="admin-sidebar"
        aria-label="منوی مدیریت"
        className={`fixed top-0 bottom-0 end-0 z-50 w-72 bg-card border-s border-border flex flex-col transition-transform duration-300 ease-drawer lg:translate-x-0 ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Sidebar Brand Header */}
        <div className="h-20 px-6 border-b border-border flex items-center justify-between">
          <Link href="/admin" className="flex items-center gap-3">
            <img
              src="/images/mavi-logo-circle.png"
              alt="لوگوی ماوی MAVI"
              className="w-10 h-10 rounded-full object-contain shrink-0"
            />
            <div>
              <span className="font-bold text-base text-foreground tracking-wider block">پنل مدیریت ماوی</span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <MaviWordmark className="h-2.5 w-auto text-primary" />
                <span className="text-[11px] text-primary font-bold">CMS</span>
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setIsSidebarOpen(false)}
            aria-label="بستن منو"
            className="lg:hidden inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Manager Quick Profile */}
        <div className="p-4 mx-4 mt-4 mb-2 bg-card border border-border rounded-2xl flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-muted border border-border flex items-center justify-center text-foreground shrink-0">
            <ShieldCheck className="w-5 h-5 text-primary" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-foreground truncate">
              {currentUser?.first_name ? `${currentUser.first_name} ${currentUser.last_name || ""}` : "مدیر ارشد"}
            </div>
            <div className="text-[11px] text-muted-foreground truncate" dir="ltr">
              {currentUser?.email || "admin"}
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-1.5 hide-scrollbar">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setIsSidebarOpen(false)}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  isActive
                    ? "bg-secondary text-primary font-bold"
                    : "text-muted-foreground font-medium hover:text-foreground hover:bg-accent"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? "text-primary" : "text-muted-foreground"
                  }`}
                  aria-hidden="true"
                />
                <span>{item.title}</span>
              </Link>
            );
          })}
        </div>

        {/* Sidebar Footer Actions */}
        <div className="p-4 border-t border-border space-y-2">
          <Link
            href="/"
            target="_blank"
            className="w-full flex items-center justify-center gap-2 h-11 rounded-xl border border-border bg-card text-foreground hover:bg-accent text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Store className="w-4 h-4" aria-hidden="true" />
            <span>مشاهده فروشگاه</span>
          </Link>

          <button
            type="button"
            onClick={() => setIsLogoutDialogOpen(true)}
            className="w-full flex items-center justify-center gap-2 h-11 rounded-xl text-destructive hover:bg-destructive/10 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>خروج از پنل</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:me-72 min-w-0">
        {/* Top Navbar */}
        <header className="h-20 bg-background border-b border-border px-4 md:px-8 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="باز کردن منو"
              aria-controls="admin-sidebar"
              aria-expanded={isSidebarOpen}
              className="lg:hidden inline-flex h-11 w-11 items-center justify-center rounded-xl bg-muted text-muted-foreground hover:bg-accent hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2 text-xs md:text-sm text-muted-foreground">
              <Link href="/admin" className="rounded hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                مدیریت
              </Link>
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="text-foreground font-bold">
                {NAV_ITEMS.find((n) =>
                  n.href === "/admin" ? pathname === "/admin" : pathname.startsWith(n.href)
                )?.title || "صفحه"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="hidden sm:flex items-center gap-2 text-xs font-bold bg-primary text-primary-foreground hover:bg-primary-hover px-4 h-10 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <Store className="w-3.5 h-3.5" aria-hidden="true" />
              فروشگاه
            </Link>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 md:p-8 overflow-y-auto max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      <LogoutConfirmationDialog
        open={isLogoutDialogOpen}
        onOpenChange={setIsLogoutDialogOpen}
        onConfirm={handleLogout}
        title="خروج از پنل مدیریت"
        description="آیا برای خروج از پنل مدیریت اطمینان دارید؟ برای دسترسی مجدد نیاز به ورود با شماره موبایل مدیر خواهید داشت."
      />
    </div>
  );
}
