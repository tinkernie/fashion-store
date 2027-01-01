"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  Package,
  MapPin,
  User,
  LogOut,
  ChevronLeft,
  Heart,
  Trash2,
  Eye,
  EyeOff,
  Plus,
  Pencil,
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Truck,
  XCircle,
  Copy,
  Check,
  ShieldCheck,
  Tag,
  ShoppingBag,
  ArrowRight,
  Loader2,
  CreditCard,
  Calendar,
  Store,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { useWishlist } from "@/store/wishlist";
import GradientMenu from "@/components/ui/gradient-menu";
import { HoneycombLoader } from "@/components/ui/honeycomb-loader";
import Link from "next/link";
import { api } from "@/lib/api";
import { getApiErrorMessage } from "@/lib/error-utils";
import { formatShamsiDate } from "@/lib/jalali";
import { ShamsiDatePicker } from "@/components/ui/shamsi-date-picker";
import { cn } from "@/lib/utils";
import { isTokenExpired, clearAuthSession, parseJwtPayload } from "@/lib/auth";
import { formatPrice, parsePrice, getDiscountInfo, toPersianDigits } from "@/lib/price-utils";
import { LogoutConfirmationDialog } from "@/components/ui/logout-confirmation-dialog";
import {
  UserAddress,
  Province,
  City,
  fetchUserAddresses,
  createUserAddress,
  updateUserAddress,
  deleteUserAddress,
  setDefaultUserAddress,
} from "@/lib/address-shipping-api";
import { PaymentInitiateResponse } from "@/lib/payment-types";
import { IranGeoSelect } from "@/components/ui/iran-geo-select";
import {
  StockAlert,
  fetchUserStockAlerts,
  deleteStockAlert,
} from "@/lib/stock-alerts-api";

const ORDERS_PAGE_SIZE = 20;
const EASE: [number, number, number, number] = [0.23, 1, 0.32, 1];
const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

type OrderFilter = "all" | "active" | "delivered" | "cancelled";

const ORDER_FILTER_STATUSES: Record<OrderFilter, string | null> = {
  all: null,
  active: "pending,awaiting_payment,paid,packing,shipping",
  delivered: "delivered",
  cancelled: "cancelled,returned,refunded",
};

const TERMINAL_ORDER_NOTICE: Record<string, { text: string; className: string }> = {
  cancelled: {
    text: "این سفارش لغو شده است. در صورت نیاز با پشتیبانی تماس بگیرید.",
    className: "bg-rose-50 border-rose-200 text-rose-700",
  },
  returned: {
    text: "این سفارش مرجوع شده است. برای پیگیری بازگشت مبلغ با پشتیبانی تماس بگیرید.",
    className: "bg-amber-50 border-amber-200 text-amber-800",
  },
  refunded: {
    text: "مبلغ این سفارش به حساب شما بازگردانده شده است.",
    className: "bg-teal-50 border-teal-200 text-teal-800",
  },
};

const getUserIdFromToken = () => {
  if (typeof window === "undefined") return null;
  const token = localStorage.getItem("access_token");
  const refreshToken = localStorage.getItem("refresh_token");
  if (!token && !refreshToken) return null;

  if (token && !isTokenExpired(token, 0)) {
    const payload = parseJwtPayload(token);
    return payload?.user_id || payload?.id || null;
  }

  if (refreshToken && !isTokenExpired(refreshToken, 0)) {
    const payload = parseJwtPayload(refreshToken);
    return payload?.user_id || payload?.id || null;
  }

  return null;
};

const ORDER_STEPS = [
  { key: "pending", label: "ثبت سفارش", desc: "سفارش شما در سیستم ثبت شد" },
  { key: "paid", label: "تایید پرداخت", desc: "پرداخت تایید و به انبار ارسال شد" },
  { key: "packing", label: "بسته‌بندی", desc: "کالا در حال آماده‌سازی و بسته‌بندی است" },
  { key: "shipping", label: "تحویل به پست", desc: "مرسوله تحویل شرکت پست گردید" },
  { key: "delivered", label: "تحویل به مشتری", desc: "سفارش با موفقیت تحویل داده شد" },
];

const getStepIndex = (status: string) => {
  const s = status?.toLowerCase() || "";
  if (s === "delivered") return 4;
  if (s === "shipping" || s === "shipped") return 3;
  if (s === "packing" || s === "processing") return 2;
  if (s === "paid") return 1;
  return 0;
};

const getProfileStatusBadge = (status: string, shippingMethod?: string) => {
  const s = (status || "").toLowerCase();
  switch (s) {
    case "delivered":
      return { label: "تحویل داده شده", bg: "bg-emerald-50 text-emerald-700 border-emerald-200" };
    case "shipping":
    case "shipped":
      return shippingMethod === "pickup"
        ? { label: "آماده تحویل در فروشگاه", bg: "bg-emerald-50 text-emerald-700 border-emerald-200" }
        : { label: "تحویل به پست", bg: "bg-sky-50 text-sky-700 border-sky-200" };
    case "packing":
    case "processing":
      return { label: "در حال بسته‌بندی", bg: "bg-blue-50 text-primary border-sky-200" };
    case "paid":
      return { label: "پرداخت شده", bg: "bg-sky-50 text-primary border-sky-200" };
    case "cancelled":
      return { label: "لغو شده", bg: "bg-rose-50 text-rose-700 border-rose-200" };
    case "returned":
      return { label: "مرجوع شده", bg: "bg-amber-50 text-amber-700 border-amber-200" };
    case "refunded":
      return { label: "مسترد شده", bg: "bg-teal-50 text-teal-700 border-teal-200" };
    default:
      return { label: "در انتظار پرداخت", bg: "bg-amber-50 text-amber-700 border-amber-200" };
  }
};

export default function ProfilePage() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState("orders");
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isLogoutDialogOpen, setIsLogoutDialogOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [orders, setOrders] = useState<any[]>([]);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [ordersPage, setOrdersPage] = useState(1);
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("all");
  const [userProfile, setUserProfile] = useState<any>(null);
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [stockAlerts, setStockAlerts] = useState<StockAlert[]>([]);
  const [isRemovingAlertId, setIsRemovingAlertId] = useState<string | null>(null);
  const [birthDate, setBirthDate] = useState("");
  const [preferences, setPreferences] = useState<any>({
    sms_order_updates: true,
    sms_promotions: true,
    sms_account: true,
    in_app_order_updates: true,
    in_app_account: true,
  });
  const [isUpdatingPrefs, setIsUpdatingPrefs] = useState(false);

  // Phone Change State
  const [newPhoneInput, setNewPhoneInput] = useState("");
  const [phoneChangePassword, setPhoneChangePassword] = useState("");
  const [phoneChangeCode, setPhoneChangeCode] = useState("");
  const [isPhoneChangeStepTwo, setIsPhoneChangeStepTwo] = useState(false);
  const [isSubmittingPhoneChange, setIsSubmittingPhoneChange] = useState(false);

  // Address Modal and Form State
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<UserAddress | null>(null);
  const [addressRecipientName, setAddressRecipientName] = useState("");
  const [addressRecipientPhone, setAddressRecipientPhone] = useState("");
  const [addressProvince, setAddressProvince] = useState<Province | null>(null);
  const [addressCity, setAddressCity] = useState<City | null>(null);
  const [addressStreet, setAddressStreet] = useState("");
  const [addressBuildingNo, setAddressBuildingNo] = useState("");
  const [addressPostalCode, setAddressPostalCode] = useState("");
  const [addressIsDefault, setAddressIsDefault] = useState(false);
  const [addressFormErrors, setAddressFormErrors] = useState<Record<string, string>>({});
  const [isSubmittingAddress, setIsSubmittingAddress] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [payingOrderId, setPayingOrderId] = useState<string | null>(null);

  const { items: wishlistItems, removeItem: removeWishlistItem } = useWishlist();

  useEffect(() => {
    setMounted(true);

    const userId = getUserIdFromToken();
    if (!userId) {
      setIsLoadingData(false);
      clearAuthSession({ notify: true, redirect: false });
      router.push("/auth?redirect=/profile");
      return;
    }

    const fetchData = async () => {
      try {
        const [ordersRes, profileRes, notifsRes, prefsRes, addressesRes, alertsRes] = await Promise.allSettled([
          api.get(`/api/orders/?page=1&page_size=${ORDERS_PAGE_SIZE}`),
          api.get("/api/users/me/"),
          api.get("/api/notifications/"),
          api.get("/api/notifications/preferences/"),
          fetchUserAddresses(),
          fetchUserStockAlerts(),
        ]);

        const isAuth401 = (res: PromiseSettledResult<any>) =>
          res.status === "rejected" && res.reason?.response?.status === 401;

        if (isAuth401(profileRes) || isAuth401(ordersRes)) {
          clearAuthSession({ notify: true, redirect: false });
          router.push("/auth?redirect=/profile");
          return;
        }

        if (ordersRes.status === "fulfilled") {
          const ordersData = ordersRes.value.data;
          const fetchedOrders = Array.isArray(ordersData)
            ? ordersData
            : ordersData.results || [];
          setOrders(fetchedOrders);
          setOrdersTotal(Array.isArray(ordersData) ? ordersData.length : ordersData.count ?? fetchedOrders.length);
        }

        if (addressesRes.status === "fulfilled") {
          setAddresses(addressesRes.value);
        }

        if (alertsRes.status === "fulfilled") {
          setStockAlerts(alertsRes.value);
        }

        if (profileRes.status === "fulfilled") {
          setUserProfile(profileRes.value.data);
        }

        if (notifsRes.status === "fulfilled") {
          const data = notifsRes.value.data;
          const notifList = Array.isArray(data)
            ? data
            : data.notifications || data.results || [];
          setNotifications(notifList);
        }

        if (prefsRes.status === "fulfilled" && prefsRes.value.data) {
          setPreferences(prefsRes.value.data);
        }
      } catch (error) {
        console.error("Error loading profile data:", error);
      } finally {
        setIsLoadingData(false);
      }
    };
    fetchData();
  }, [router]);

  useEffect(() => {
    if (userProfile?.birth_date) {
      setBirthDate(userProfile.birth_date);
    }
  }, [userProfile?.birth_date]);

  const ordersTotalPages = Math.max(1, Math.ceil(ordersTotal / ORDERS_PAGE_SIZE));

  const loadOrdersPage = async (page: number, filter: OrderFilter = orderFilter) => {
    const params = new URLSearchParams({ page: String(page), page_size: String(ORDERS_PAGE_SIZE) });
    const status = ORDER_FILTER_STATUSES[filter];
    if (status) params.set("status", status);
    try {
      const res = await api.get(`/api/orders/?${params.toString()}`);
      const data = res.data;
      const list = Array.isArray(data) ? data : data.results || [];
      setOrders(list);
      setOrdersTotal(Array.isArray(data) ? data.length : data.count ?? list.length);
      setOrdersPage(page);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "خطا در دریافت لیست سفارش‌ها"));
    }
  };

  const handleOrderFilterChange = (next: OrderFilter) => {
    if (next === orderFilter) return;
    setOrderFilter(next);
    loadOrdersPage(1, next);
  };

  const handleRemoveStockAlert = async (alertId: string) => {
    setIsRemovingAlertId(alertId);
    try {
      await deleteStockAlert(alertId);
      setStockAlerts((prev) => prev.filter((a) => a.id !== alertId));
      toast.success("اطلاع‌رسانی موجودی برای این کالا حذف شد.");
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در حذف اطلاع‌رسانی موجودی"));
    } finally {
      setIsRemovingAlertId(null);
    }
  };

  const handleOpenAddAddress = () => {
    if (addresses.length >= 3) {
      toast.error("حداکثر ۳ آدرس مجاز است. برای ثبت آدرس جدید، یکی از آدرس‌های قبلی را حذف کنید.");
      return;
    }
    setEditingAddress(null);
    setAddressRecipientName(
      userProfile ? `${userProfile.first_name || ""} ${userProfile.last_name || ""}`.trim() : ""
    );
    setAddressRecipientPhone(userProfile?.phone || "");
    setAddressProvince(null);
    setAddressCity(null);
    setAddressStreet("");
    setAddressBuildingNo("");
    setAddressPostalCode("");
    setAddressIsDefault(addresses.length === 0);
    setAddressFormErrors({});
    setIsAddressModalOpen(true);
  };

  const handleOpenEditAddress = (addr: UserAddress) => {
    setEditingAddress(addr);
    setAddressRecipientName(addr.recipient_name);
    setAddressRecipientPhone(addr.recipient_phone);
    setAddressProvince({ id: addr.province_id, name: addr.province_name });
    setAddressCity({ id: addr.city_id, name: addr.city_name });
    setAddressStreet(addr.street);
    setAddressBuildingNo(addr.building_no);
    setAddressPostalCode(addr.postal_code);
    setAddressIsDefault(addr.is_default);
    setAddressFormErrors({});
    setIsAddressModalOpen(true);
  };

  const handleDeleteAddress = async (id: string) => {
    try {
      await deleteUserAddress(id);
      toast.success("آدرس با موفقیت حذف شد");
      const refreshed = await fetchUserAddresses();
      setAddresses(refreshed);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در حذف آدرس"));
    }
  };

  const handleSetDefaultAddress = async (id: string) => {
    try {
      await setDefaultUserAddress(id);
      toast.success("آدرس به عنوان پیش‌فرض تنظیم شد");
      const refreshed = await fetchUserAddresses();
      setAddresses(refreshed);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در تنظیم آدرس پیش‌فرض"));
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (!addressRecipientName.trim()) errors.recipientName = "نام تحویل‌گیرنده الزامی است.";
    const cleanPhone = addressRecipientPhone.replace(/\D/g, "");
    if (!cleanPhone || cleanPhone.length < 8 || cleanPhone.length > 15) {
      errors.recipientPhone = "شماره تماس معتبر نیست (۸ تا ۱۵ رقم).";
    }
    if (!addressProvince) errors.province = "انتخاب استان الزامی است.";
    if (!addressCity) errors.city = "انتخاب شهر الزامی است.";
    if (!addressStreet.trim()) errors.street = "نشانی و خیابان الزامی است.";
    if (!addressBuildingNo.trim()) errors.buildingNo = "پلاک الزامی است.";
    const cleanPostal = addressPostalCode.replace(/\D/g, "");
    if (cleanPostal.length !== 10) errors.postalCode = "کد پستی باید ۱۰ رقم باشد.";

    if (Object.keys(errors).length > 0) {
      setAddressFormErrors(errors);
      return;
    }

    if (!editingAddress && addresses.length >= 3) {
      toast.error("حداکثر ۳ آدرس مجاز است. برای ثبت آدرس جدید، ابتدا یکی از آدرس‌ها را حذف کنید.");
      return;
    }

    setIsSubmittingAddress(true);
    try {
      const payload = {
        recipient_name: addressRecipientName.trim(),
        recipient_phone: addressRecipientPhone.trim(),
        province_id: addressProvince!.id,
        city_id: addressCity!.id,
        street: addressStreet.trim(),
        building_no: addressBuildingNo.trim(),
        postal_code: addressPostalCode.trim(),
        is_default: addressIsDefault,
      };

      if (editingAddress) {
        await updateUserAddress(editingAddress.id, payload);
        toast.success("آدرس با موفقیت ویرایش شد");
      } else {
        await createUserAddress(payload);
        toast.success("آدرس جدید با موفقیت افزوده شد");
      }

      const refreshed = await fetchUserAddresses();
      setAddresses(refreshed);
      setIsAddressModalOpen(false);
      setEditingAddress(null);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در ذخیره آدرس"));
    } finally {
      setIsSubmittingAddress(false);
    }
  };

  const handleLogout = async () => {
    try {
      const refreshToken = localStorage.getItem("refresh_token");
      if (refreshToken) {
        await api.post("/api/auth/logout/", { refresh: refreshToken });
      }
    } catch (e) {
      console.error("Logout error:", e);
    }
    clearAuthSession({ notify: false, redirect: false });
    toast.success("با موفقیت از حساب کاربری خارج شدید");
    router.push("/");
  };

  const handleSaveSettings = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);

    const userId = getUserIdFromToken();
    if (!userId) {
      setIsLoading(false);
      return;
    }

    const formData = new FormData(e.currentTarget);
    const fullName = ((formData.get("fullName") as string) || "").trim();
    const normalizedBirthDate = (birthDate || "").trim().replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));

    if (normalizedBirthDate) {
      const jalaliPattern = /^1[34]\d{2}[/\-.](0[1-9]|1[0-2])[/\-.](0[1-9]|[12]\d|3[01])$/;
      if (!jalaliPattern.test(normalizedBirthDate)) {
        toast.error("فرمت تاریخ تولد معتبر نیست");
        setIsLoading(false);
        return;
      }
    }

    if (!fullName) {
      toast.error("نام و نام خانوادگی نمی‌تواند خالی باشد");
      setIsLoading(false);
      return;
    }

    // Name characters regex check (Persian, Arabic, Latin, hyphens, spaces)
    const nameRegex = /^[\w\s\-\'\u0600-\u06FF]+$/;
    if (!nameRegex.test(fullName) || fullName.includes("<") || fullName.includes(">")) {
      toast.error("نام وارد شده شامل کاراکترهای غیرمجاز است");
      setIsLoading(false);
      return;
    }

    const [firstName, ...lastNames] = fullName.split(" ");
    const fName = (firstName || "").trim();
    const lName = (lastNames.join(" ") || "").trim() || fName;

    try {
      const res = await api.patch("/api/users/me/", {
        first_name: fName,
        last_name: lName,
        birth_date: normalizedBirthDate || "",
      });

      const updatedProfile = res.data || {
        ...userProfile,
        first_name: fName,
        last_name: lName,
        birth_date: normalizedBirthDate || null,
      };

      setUserProfile(updatedProfile);

      // Sync updated user in localStorage and trigger auth-change event
      if (typeof window !== "undefined") {
        const storedUser = localStorage.getItem("user");
        const parsed = storedUser ? JSON.parse(storedUser) : {};
        localStorage.setItem("user", JSON.stringify({ ...parsed, ...updatedProfile }));
        window.dispatchEvent(new Event("auth-change"));
      }

      toast.success("اطلاعات کاربری با موفقیت بروزرسانی شد");
    } catch (error: any) {
      toast.error(getApiErrorMessage(error, "خطا در بروزرسانی اطلاعات"));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab");
      const orderParam = params.get("order");
      if (tabParam) {
        setActiveTab(tabParam);
      }
      if (orderParam) {
        fetchOrderDetails(orderParam);
      }
    }
  }, []);

  const fetchOrderDetails = async (orderIdentifier: string) => {
    try {
      const res = await api.get(`/api/orders/${orderIdentifier}/`);
      setSelectedOrder(res.data);
      setIsOrderModalOpen(true);
    } catch (error) {
      toast.error("دریافت جزئیات سفارش ناموفق بود");
    }
  };

  const handlePayOrder = async (order: { id?: string; order_number?: string }) => {
    const targetId = order?.id || order?.order_number;
    if (!targetId) {
      toast.error("شناسه سفارش جهت پرداخت یافت نشد.");
      return;
    }
    setPayingOrderId(targetId);
    try {
      toast.loading("در حال انتقال به درگاه پرداخت بانکی...");
      const res = await api.post<PaymentInitiateResponse>("/api/payments/initiate/", {
        order_id: targetId,
        gateway: "zarinpal",
      });

      const payData = res.data;
      if (payData?.redirect_url) {
        window.location.href = payData.redirect_url;
        return;
      }

      if (payData?.status === "succeeded") {
        toast.success("سفارش با موفقیت تسویه گردید.");
        router.push(`/payment-result?order=${encodeURIComponent(order.order_number || targetId)}&status=succeeded`);
        return;
      }

      toast.error("آدرس درگاه پرداخت دریافت نشد. لطفاً دوباره تلاش کنید.");
    } catch (err: unknown) {
      console.error("Payment initiation failed:", err);
      toast.error(getApiErrorMessage(err, "خطا در اتصال به درگاه پرداخت"));
    } finally {
      setPayingOrderId(null);
    }
  };

  const handleTogglePreference = async (key: string, value: boolean) => {
    setIsUpdatingPrefs(true);
    try {
      const updated = { ...preferences, [key]: value };
      setPreferences(updated);
      await api.patch("/api/notifications/preferences/", { [key]: value });
      toast.success("تنظیمات اعلان بروزرسانی شد");
    } catch {
      toast.error("خطا در بروزرسانی تنظیمات اعلان");
    } finally {
      setIsUpdatingPrefs(false);
    }
  };

  const handleChangePhoneRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedPhone = newPhoneInput.trim().replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
    if (!/^09\d{9}$/.test(normalizedPhone)) {
      toast.error("شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد (مثال: 09123456789)");
      return;
    }
    setIsSubmittingPhoneChange(true);
    try {
      await api.post("/api/users/me/change_phone/", {
        new_phone: normalizedPhone,
        password: phoneChangePassword || undefined,
      });
      toast.success("کد تایید پیامکی به شماره جدید ارسال شد. لطفاً کد را در کادر زیر وارد کنید.");
      setIsPhoneChangeStepTwo(true);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در ثبت درخواست تغییر شماره موبایل"));
    } finally {
      setIsSubmittingPhoneChange(false);
    }
  };

  const handleConfirmPhoneChange = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedPhone = newPhoneInput.trim().replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
    const code = phoneChangeCode.trim().replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
    if (!code) {
      toast.error("کد تایید را وارد کنید");
      return;
    }
    setIsSubmittingPhoneChange(true);
    try {
      await api.post("/api/users/me/confirm_phone/", {
        new_phone: normalizedPhone,
        code: code,
      });
      toast.success("شماره موبایل حساب شما با موفقیت تغییر یافت.");
      setUserProfile((prev: any) => ({ ...prev, phone_number: normalizedPhone }));
      if (typeof window !== "undefined") {
        const stored = localStorage.getItem("user");
        const parsed = stored ? JSON.parse(stored) : {};
        localStorage.setItem("user", JSON.stringify({ ...parsed, phone_number: normalizedPhone }));
        window.dispatchEvent(new Event("auth-change"));
      }
      setIsPhoneChangeStepTwo(false);
      setNewPhoneInput("");
      setPhoneChangeCode("");
      setPhoneChangePassword("");
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "کد تایید اشتباه یا منقضی شده است"));
    } finally {
      setIsSubmittingPhoneChange(false);
    }
  };



  const handleChangePassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    const formData = new FormData(e.currentTarget);
    const oldPassword = (formData.get("oldPassword") as string || "").trim();
    const newPassword = (formData.get("newPassword") as string || "").trim();
    const confirmPassword = (formData.get("confirmPassword") as string || "").trim();

    if (!newPassword) {
      toast.error("لطفاً رمز عبور جدید را وارد کنید");
      setIsLoading(false);
      return;
    }

    if (newPassword.length < 8) {
      toast.error("رمز عبور جدید باید حداقل ۸ کاراکتر باشد");
      setIsLoading(false);
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error("تکرار رمز عبور با رمز عبور جدید مطابقت ندارد");
      setIsLoading(false);
      return;
    }

    try {
      await api.post("/api/auth/change-password/", {
        old_password: oldPassword || "",
        new_password: newPassword,
        new_password_confirm: confirmPassword,
      });
      toast.success("رمز عبور جدید با موفقیت ثبت و ذخیره شد", {
        description: "اکنون می‌توانید در مراجعات بعدی با شماره موبایل و این رمز عبور وارد شوید.",
      });
      (e.target as HTMLFormElement).reset();
    } catch (error: any) {
      toast.error(getApiErrorMessage(error, "تنظیم رمز عبور ناموفق بود. در صورت داشتن رمز قبلی، آن را بررسی نمایید."));
    } finally {
      setIsLoading(false);
    }
  };

  const filteredOrders = orders.filter((ord) => {
    const s = ord.status?.toLowerCase() || "";
    if (orderFilter === "delivered") return s === "delivered";
    if (orderFilter === "cancelled") return s === "cancelled" || s === "returned" || s === "refunded";
    if (orderFilter === "active") return s !== "delivered" && s !== "cancelled" && s !== "returned" && s !== "refunded";
    return true;
  });

  const profileFullName = userProfile
    ? `${userProfile.first_name || ""} ${userProfile.last_name || ""}`.trim()
    : "";
  const displayName =
    profileFullName ||
    userProfile?.phone_number ||
    "کاربر گرامی";

  if (!mounted) return null;

  return (
    <main className="min-h-screen pt-28 pb-32 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto text-slate-800 bg-background" dir="rtl">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        
        {/* Left Column: User Summary Card */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.3, ease: EASE }}
          className="lg:col-span-4 space-y-6"
        >
          <div className="bg-white border border-sky-100 rounded-2xl p-6 md:p-8 text-center relative overflow-hidden">
            <div className="w-24 h-24 bg-sky-50 rounded-full mx-auto mb-4 border-2 border-sky-200 flex items-center justify-center">
              <User className="w-10 h-10 text-primary" aria-hidden="true" />
            </div>

            <h2 className="text-xl font-black text-slate-900 mb-1">
              {displayName}
            </h2>
            <p className="text-xs text-slate-500 font-sans mb-6" dir="ltr">
              {userProfile?.phone_number || ""}
            </p>

            {/* Quick Stats Grid */}
            {isLoadingData && (
              <span role="status" className="sr-only">
                در حال دریافت اطلاعات حساب کاربری…
              </span>
            )}
            <div className="grid grid-cols-3 gap-2 py-4 border-y border-sky-100 mb-6 text-center">
              {[
                { label: "سفارش‌ها", value: ordersTotal },
                { label: "علاقه‌مندی", value: wishlistItems.length },
                { label: "آدرس‌ها", value: addresses.length },
              ].map((stat) => (
                <div key={stat.label}>
                  {isLoadingData ? (
                    <span className="inline-block h-6 w-8 rounded-md bg-sky-100 align-middle" aria-hidden="true" />
                  ) : (
                    <span className="text-base font-black text-slate-900">{stat.value.toLocaleString("fa-IR")}</span>
                  )}
                  <span className="text-[11px] text-slate-600 block">{stat.label}</span>
                </div>
              ))}
            </div>

            {/* Superuser Admin Panel Button */}
            {(userProfile?.is_superuser || userProfile?.is_staff) && (
              <div className="mb-3">
                <Link
                  href="/admin"
                  className={`w-full min-h-11 rounded-xl bg-amber-700 hover:bg-amber-800 text-white flex items-center justify-center gap-2 text-xs font-bold transition-colors ${FOCUS_RING}`}
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>ورود به پنل مدیریت فروشگاه</span>
                </Link>
              </div>
            )}

            <Button
              onClick={() => setIsLogoutDialogOpen(true)}
              variant="outline"
              className={`w-full text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 bg-white h-11 rounded-xl flex items-center justify-center gap-2 text-xs font-bold transition-colors ${FOCUS_RING}`}
            >
              <LogOut className="w-4 h-4 rtl:rotate-180" aria-hidden="true" />
              خروج از حساب کاربری
            </Button>
          </div>
        </motion.div>

        {/* Right Column: Interactive Tabs */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.3, delay: reduceMotion ? 0 : 0.06, ease: EASE }}
          className="lg:col-span-8"
        >
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full" dir="rtl">
            <div className="mb-8">
              <GradientMenu
                items={[
                  {
                    id: "orders",
                    title: "سفارش‌های من",
                    icon: <Package className="w-4 h-4" />,
                    badge: `(${ordersTotal.toLocaleString("fa-IR")})`,
                  },
                  {
                    id: "wishlist",
                    title: "علاقه‌مندی‌ها",
                    icon: <Heart className="w-4 h-4" />,
                    badge: `(${wishlistItems.length.toLocaleString("fa-IR")})`,
                  },
                  {
                    id: "stock_alerts",
                    title: "اطلاع‌رسانی موجودی",
                    icon: <Bell className="w-4 h-4" />,
                    badge: `(${stockAlerts.length.toLocaleString("fa-IR")})`,
                  },
                  {
                    id: "addresses",
                    title: "آدرس‌ها",
                    icon: <MapPin className="w-4 h-4" />,
                    badge: `(${addresses.length.toLocaleString("fa-IR")})`,
                  },
                  {
                    id: "settings",
                    title: "تنظیمات حساب",
                    icon: <User className="w-4 h-4" />,
                  },
                ]}
                activeId={activeTab}
                onChange={setActiveTab}
              />
            </div>

            {/* --- 1. Orders Tab with Visual Timeline --- */}
            <TabsContent value="orders" className="space-y-6 outline-none mt-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-black text-slate-900">پیگیری و تاریخچه سفارشات</h3>
                  <p className="text-xs text-slate-500 mt-0.5">وضعیت آماده‌سازی، کد رهگیری پستی و جزئیات سفارش‌ها</p>
                </div>

                {/* Sub-filters */}
                <div
                  role="group"
                  aria-label="فیلتر وضعیت سفارش‌ها"
                  className="flex items-center gap-1.5 bg-sky-50 p-1 rounded-xl border border-sky-100"
                >
                  {(
                    [
                      { key: "all", label: "همه" },
                      { key: "active", label: "جاری" },
                      { key: "delivered", label: "تحویل شده" },
                    ] as const
                  ).map((filter) => (
                    <button
                      key={filter.key}
                      type="button"
                      aria-pressed={orderFilter === filter.key}
                      onClick={() => handleOrderFilterChange(filter.key)}
                      className={cn(
                        "min-h-11 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer",
                        FOCUS_RING,
                        orderFilter === filter.key
                          ? "bg-primary text-white"
                          : "text-slate-600 hover:text-slate-900 hover:bg-white"
                      )}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
              </div>

              {isLoadingData ? (
                <div
                  role="status"
                  className="flex flex-col items-center justify-center gap-3 py-16 bg-white border border-sky-100 rounded-2xl"
                >
                  <HoneycombLoader size="sm" />
                  <span className="text-xs font-medium text-slate-600">در حال دریافت سفارش‌های شما…</span>
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="text-center py-16 bg-white border border-sky-100 rounded-2xl space-y-4">
                  <Package className="w-12 h-12 text-slate-300 mx-auto" aria-hidden="true" />
                  <p className="text-sm text-slate-600">سفارشی در این بخش یافت نشد.</p>
                  <Button asChild className="h-11 px-6 rounded-xl bg-primary text-white hover:bg-primary-hover font-bold text-xs">
                    <Link href="/products">مشاهده و خرید محصولات</Link>
                  </Button>
                </div>
              ) : (
                <div className="space-y-6">
                  {filteredOrders.map((order) => {
                    const orderId = order.order_number || order.id;
                    const orderDate = order.placed_at || order.created_at || "اخیراً";
                    const orderTotal = parsePrice(order.total || order.total_amount || 0);
                    const currentStep = getStepIndex(order.status);
                    const statusKey = order.status?.toLowerCase() || "";
                    const pendingPay = statusKey === "pending" || statusKey === "awaiting_payment";
                    const terminalNotice = TERMINAL_ORDER_NOTICE[statusKey];
                    const isPaying = payingOrderId === (order.id || order.order_number);

                    return (
                      <div
                        key={orderId}
                        className="bg-white border border-sky-100 hover:border-sky-300 rounded-2xl p-6 space-y-6 transition-colors"
                      >
                        {/* Order Header */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-sky-100">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-3 flex-wrap">
                              <span className="text-sm font-black text-slate-900 font-mono break-all" dir="ltr">
                                {orderId}
                              </span>
                              <span className="text-xs text-slate-500 font-sans">
                                {formatShamsiDate(order.placed_at || order.created_at, { mode: "full", withTime: true })}
                              </span>
                            </div>
                            <span className="text-xs text-slate-500">
                              مبلغ کل: <strong className="text-slate-900">{formatPrice(orderTotal)}</strong>
                            </span>
                          </div>

                          <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
                            {pendingPay ? (
                              <>
                                <span className="px-3 py-1 rounded-full text-xs font-bold border bg-amber-50 text-amber-800 border-amber-200">
                                  در انتظار پرداخت
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handlePayOrder(order);
                                  }}
                                  disabled={isPaying}
                                  aria-busy={isPaying}
                                  aria-label={`پرداخت سفارش ${orderId} و انتقال به درگاه بانکی`}
                                  className={`inline-flex min-h-11 items-center gap-1.5 px-4 rounded-xl text-xs font-bold border bg-amber-700 text-white border-amber-700 hover:bg-amber-800 hover:border-amber-800 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait ${FOCUS_RING}`}
                                >
                                  {isPaying ? (
                                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <CreditCard className="w-4 h-4" aria-hidden="true" />
                                  )}
                                  <span>{isPaying ? "در حال انتقال به درگاه" : "پرداخت سفارش"}</span>
                                </button>
                              </>
                            ) : (
                              <span
                                className={`px-3 py-1 rounded-full text-xs font-black border ${
                                  getProfileStatusBadge(order.status, order.shipping_method).bg
                                }`}
                              >
                                {getProfileStatusBadge(order.status, order.shipping_method).label}
                              </span>
                            )}
                            <Button
                              type="button"
                              onClick={() => fetchOrderDetails(orderId)}
                              variant="outline"
                              className="h-11 px-4 rounded-xl border-sky-200 bg-white text-slate-700 hover:bg-sky-50 font-bold text-xs"
                            >
                              جزئیات سفارش
                              <ChevronLeft className="w-3.5 h-3.5 ms-1" aria-hidden="true" />
                            </Button>
                          </div>
                        </div>

                        {/* Visual Progress Stepper for active orders; terminal statuses get a plain notice */}
                        {!terminalNotice ? (
                          <div className="py-2">
                            <div className="grid grid-cols-5 gap-2 relative">
                              {ORDER_STEPS.map((step, idx) => {
                                const isPassed = idx <= currentStep;
                                const isCurrent = idx === currentStep;
                                const label =
                                  (order.shipping_method === "pickup" ||
                                    order.shipping_address?.type === "pickup") &&
                                  step.key === "shipping"
                                    ? "آماده تحویل"
                                    : step.label;

                                return (
                                  <div key={step.key} className="flex flex-col items-center text-center space-y-2">
                                    <div
                                      className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-colors ${
                                        isPassed
                                          ? "bg-primary border-primary text-white"
                                          : "bg-sky-50 border-sky-200 text-slate-500"
                                      }`}
                                    >
                                      {isPassed ? (
                                        <Check className="w-4 h-4 stroke-[3]" aria-hidden="true" />
                                      ) : (
                                        <span className="text-xs font-bold">{toPersianDigits(idx + 1)}</span>
                                      )}
                                    </div>
                                    <span
                                      className={`text-[11px] leading-4 font-bold ${
                                        isCurrent ? "text-primary font-black" : isPassed ? "text-slate-800" : "text-slate-600"
                                      }`}
                                    >
                                      {label}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <div className={`p-3 rounded-2xl border text-xs flex items-center gap-2 ${terminalNotice.className}`}>
                            {statusKey === "cancelled" ? (
                              <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                            ) : statusKey === "refunded" ? (
                              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                            ) : (
                              <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                            )}
                            <span>{terminalNotice.text}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {ordersTotalPages > 1 && (
                <div className="flex items-center justify-between gap-3 pt-2 text-xs text-slate-500">
                  <span>
                    صفحه {ordersPage.toLocaleString("fa-IR")} از {ordersTotalPages.toLocaleString("fa-IR")}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={ordersPage <= 1}
                      onClick={() => loadOrdersPage(ordersPage - 1)}
                      className="h-11 px-4 rounded-xl border-sky-200 text-slate-700 hover:bg-sky-50 font-bold text-xs disabled:opacity-40"
                    >
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      قبلی
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={ordersPage >= ordersTotalPages}
                      onClick={() => loadOrdersPage(ordersPage + 1)}
                      className="h-11 px-4 rounded-xl border-sky-200 text-slate-700 hover:bg-sky-50 font-bold text-xs disabled:opacity-40"
                    >
                      بعدی
                      <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              )}
            </TabsContent>

            {/* --- 2. Wishlist Tab --- */}
            <TabsContent value="wishlist" className="space-y-6 outline-none mt-0">
              <h3 className="text-lg font-black text-slate-900">لیست کالاهای مورد علاقه</h3>
              {wishlistItems.length === 0 ? (
                <div className="text-center py-16 bg-white border border-sky-100 rounded-2xl space-y-4">
                  <Heart className="w-12 h-12 text-slate-300 mx-auto" aria-hidden="true" />
                  <p className="text-sm text-slate-600">هیچ محصولی در لیست علاقه‌مندی‌های شما قرار ندارد.</p>
                  <Button asChild className="h-11 px-6 rounded-xl bg-primary text-white hover:bg-primary-hover font-bold text-xs">
                    <Link href="/products">دیدن محصولات فروشگاه</Link>
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {wishlistItems.map((item) => {
                    const disc = getDiscountInfo(item);
                    return (
                      <div
                        key={item.id}
                        className="bg-white border border-sky-100 hover:border-sky-300 rounded-2xl p-4 flex items-center gap-4 transition-colors relative overflow-hidden"
                      >
                        <div className="relative shrink-0">
                          <img
                            src={item.imageUrl || "/placeholder.webp"}
                            alt={item.name}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = "/placeholder.webp";
                            }}
                            className="w-20 h-24 object-cover rounded-2xl border border-sky-100 bg-sky-50"
                          />
                          {disc.hasDiscount && (
                            <span className="absolute top-1.5 end-1.5 px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[11px] font-bold">
                              ٪{toPersianDigits(disc.discountPercent)}
                            </span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0 space-y-1">
                          <Link href={`/products/${item.id}`} className="block">
                            <h4 className="text-sm font-bold text-slate-900 hover:text-primary transition-colors truncate">
                              {item.name}
                            </h4>
                          </Link>
                          <span className="text-xs text-slate-600 block">{item.category || "پوشاک"}</span>
                          {disc.hasDiscount ? (
                            <div className="flex flex-col pt-1">
                              <span className="text-[11px] text-slate-600 line-through">
                                {formatPrice(disc.basePrice)}
                              </span>
                              <span className="text-xs font-black text-primary">
                                {formatPrice(disc.discountPrice)}
                              </span>
                            </div>
                          ) : (
                            <p className="text-xs font-black text-primary pt-1">
                              {formatPrice(item.price)}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            removeWishlistItem(item.id);
                            toast.info("از علاقه‌مندی‌ها حذف شد");
                          }}
                          aria-label={`حذف ${item.name} از علاقه‌مندی‌ها`}
                          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center text-slate-600 hover:text-rose-700 transition-colors rounded-xl hover:bg-rose-50 cursor-pointer ${FOCUS_RING}`}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </TabsContent>

            {/* --- 2.5 Stock Alerts Tab --- */}
            <TabsContent value="stock_alerts" className="space-y-6 outline-none mt-0">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-black text-slate-900">اطلاع‌رسانی موجودی کالا</h3>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-sky-50 text-primary border border-sky-200 font-bold">
                      {stockAlerts.length.toLocaleString("fa-IR")} از ۵ مورد مجاز
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    به محض شارژ مجدد کالاهای ناموجود در انبار، برای شماره موبایل شما پیامک اطلاع‌رسانی ارسال می‌شود.
                  </p>
                </div>
              </div>

              {stockAlerts.length === 0 ? (
                <div className="bg-white border border-sky-100 rounded-2xl p-12 text-center space-y-4">
                  <div className="w-16 h-16 rounded-full bg-sky-50 text-primary border border-sky-200 flex items-center justify-center mx-auto">
                    <Bell className="w-8 h-8 stroke-[1.5]" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-base font-bold text-slate-800">هیچ کالایی در لیست اطلاع‌رسانی شما نیست</h4>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                      اگر کالایی ناموجود بود، با کلیک روی «موجود شد به من اطلاع بده» در صفحه محصول، آن را ثبت کنید تا با پیامک از شارژ مجدد آن باخبر شوید.
                    </p>
                  </div>
                  <Button
                    asChild
                    className="h-11 px-6 rounded-xl bg-primary text-white font-bold text-xs hover:bg-primary-hover"
                  >
                    <Link href="/products">مشاهده کاتالوگ فروشگاه</Link>
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {stockAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="bg-white border border-sky-100/90 rounded-2xl p-5 sm:p-6 hover:border-sky-300 transition-colors flex flex-col justify-between space-y-4 group"
                    >
                      <div className="space-y-3.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          {alert.in_stock_now ? (
                            <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                              هم‌اکنون موجود است ({alert.current_sellable.toLocaleString("fa-IR")} عدد)
                            </span>
                          ) : (
                            <span className="bg-amber-50/80 text-amber-800 border border-amber-200/90 text-[11px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                              در انتظار شارژ مجدد در انبار
                            </span>
                          )}
                          <span className="text-[11px] text-slate-600 font-mono tracking-wider bg-slate-50 px-2 py-0.5 rounded border border-slate-100" dir="ltr">
                            {alert.sku}
                          </span>
                        </div>

                        <div className="flex items-start gap-3.5 pt-1">
                          <div className="w-12 h-12 rounded-2xl bg-sky-50/80 border border-sky-100 flex items-center justify-center shrink-0 text-primary group-hover:bg-sky-100/80 transition-colors">
                            {alert.in_stock_now ? (
                              <CheckCircle2 className="w-6 h-6 text-emerald-600" aria-hidden="true" />
                            ) : (
                              <BellRing className="w-5 h-5 text-primary" aria-hidden="true" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <Link
                              href={`/products/${alert.product_slug || alert.product_id}`}
                              className="text-sm font-bold text-slate-900 group-hover:text-primary transition-colors line-clamp-2 leading-relaxed"
                            >
                              {alert.product_title}
                            </Link>
                            {alert.options && alert.options.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mt-2">
                                {alert.options.map((opt, i) => (
                                  <span
                                    key={i}
                                    className="bg-sky-50 text-primary border border-sky-100/90 px-2 py-0.5 rounded-md text-[11px] font-medium"
                                  >
                                    {opt.option_name}: {opt.value}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="pt-3.5 border-t border-sky-100/80 flex items-center justify-between gap-2 text-xs">
                        <span className="text-[11px] text-slate-600 flex items-center gap-1">
                          <span>ثبت اشتراک:</span>
                          <span className="font-medium text-slate-700">{formatShamsiDate(alert.created_at)}</span>
                        </span>

                        <div className="flex items-center gap-2">
                          {alert.in_stock_now && (
                            <Button
                              asChild
                              size="sm"
                              className="h-11 px-4 rounded-xl bg-primary text-white hover:bg-primary-hover text-xs font-bold"
                            >
                              <Link href={`/products/${alert.product_slug || alert.product_id}`}>
                                خرید سریع
                              </Link>
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleRemoveStockAlert(alert.id)}
                            disabled={isRemovingAlertId === alert.id}
                            className="h-11 px-3 rounded-xl border-sky-200 text-slate-600 hover:text-rose-700 hover:bg-rose-50 hover:border-rose-200 text-xs gap-1 cursor-pointer transition-colors disabled:opacity-50"
                          >
                            {isRemovingAlertId === alert.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            لغو
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            {/* --- 3. Addresses Tab --- */}
            <TabsContent value="addresses" className="space-y-6 outline-none mt-0">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-black text-slate-900">دفترچه آدرس‌ها</h3>
                    <span className="text-xs px-2.5 py-0.5 rounded-full bg-sky-50 text-primary border border-sky-200 font-bold">
                      {addresses.length.toLocaleString("fa-IR")} از ۳ آدرس مجاز
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">آدرس‌های ارسال سفارش‌های خود را مدیریت کنید</p>
                </div>
                <Button
                  onClick={handleOpenAddAddress}
                  disabled={addresses.length >= 3}
                  className={`h-11 px-4 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors ${FOCUS_RING} ${
                    addresses.length >= 3
                      ? "bg-slate-100 text-slate-500 cursor-not-allowed border border-slate-200"
                      : "bg-primary text-white hover:bg-primary-hover"
                  }`}
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  افزودن آدرس جدید
                </Button>
              </div>

              {addresses.length === 0 ? (
                <div className="text-center py-16 bg-white border border-sky-100 rounded-2xl space-y-4">
                  <MapPin className="w-12 h-12 text-slate-300 mx-auto" aria-hidden="true" />
                  <p className="text-sm text-slate-600">هنوز آدرسی در حساب کاربری شما ثبت نشده است.</p>
                  <Button onClick={handleOpenAddAddress} className="h-11 px-6 rounded-xl bg-primary text-white hover:bg-primary-hover font-bold text-xs">
                    ثبت اولین آدرس
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {addresses.map((addr) => (
                    <div
                      key={addr.id}
                      className="bg-white border border-sky-100 hover:border-sky-300 rounded-2xl p-6 flex flex-col justify-between space-y-4 transition-colors"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                              <MapPin className="w-4 h-4 text-primary" aria-hidden="true" />
                              {addr.recipient_name}
                            </span>
                            {addr.is_default && (
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                                پیش‌فرض
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEditAddress(addr)}
                              aria-label={`ویرایش آدرس ${addr.recipient_name}`}
                              className={`inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-sky-50 transition-colors cursor-pointer ${FOCUS_RING}`}
                            >
                              <Pencil className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAddress(addr.id)}
                              aria-label={`حذف آدرس ${addr.recipient_name}`}
                              className={`inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer ${FOCUS_RING}`}
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <p className="text-xs text-slate-700 leading-relaxed">
                          استان {addr.province_name}، شهر {addr.city_name}، {addr.street}، پلاک {addr.building_no}
                        </p>

                        <p className="text-xs text-slate-500">
                          شماره تماس:{" "}
                          <span className="font-mono text-slate-800 font-medium" dir="ltr">
                            {addr.recipient_phone}
                          </span>
                        </p>
                      </div>

                      <div className="pt-3 border-t border-sky-100 flex items-center justify-between gap-2">
                        <div className="text-[11px] text-slate-600 flex items-center gap-1">
                          <span>کد پستی:</span>
                          <span className="font-mono text-slate-700 font-semibold" dir="ltr">
                            {addr.postal_code}
                          </span>
                        </div>

                        {!addr.is_default && (
                          <button
                            type="button"
                            onClick={() => handleSetDefaultAddress(addr.id)}
                            className={`inline-flex min-h-11 items-center rounded-lg px-2 text-xs font-bold text-primary hover:underline cursor-pointer ${FOCUS_RING}`}
                          >
                            تنظیم به عنوان پیش‌فرض
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            {/* --- 4. Security & Settings Tab --- */}
            <TabsContent value="settings" className="space-y-8 outline-none mt-0">
              {/* Basic Profile Name */}
              <div>
                <h3 className="text-lg font-black text-slate-900 mb-4">ویرایش مشخصات حساب</h3>
                <form onSubmit={handleSaveSettings} className="bg-white border border-sky-100 rounded-2xl p-6 space-y-4 max-w-xl">
                  <div className="space-y-2">
                    <label htmlFor="profile-full-name" className="text-xs font-bold text-slate-700">نام و نام خانوادگی</label>
                    <Input
                      id="profile-full-name"
                      key={`profile-name-${userProfile?.id || "guest"}`}
                      name="fullName"
                      defaultValue={profileFullName}
                      placeholder="مثال: علی رضایی"
                      className="bg-sky-50/50 border-sky-200 h-12 text-slate-900 text-sm rounded-xl focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                      <span>تاریخ تولد</span>
                      <span className="text-[11px] text-slate-600 font-normal">اختیاری</span>
                    </label>
                    <ShamsiDatePicker
                      value={birthDate}
                      onChange={setBirthDate}
                      outputFormat="jalali"
                      minYear={1320}
                      maxYear={1405}
                      placeholder="انتخاب تاریخ تولد..."
                    />
                    <p className="text-[11px] text-slate-500">
                      برای دریافت هدایا و تخفیف‌های ویژه سالروز تولد.
                    </p>
                  </div>

                  <Button disabled={isLoading} aria-busy={isLoading} type="submit" className="w-full h-12 rounded-xl bg-primary text-white font-bold text-xs hover:bg-primary-hover disabled:opacity-50">
                    {isLoading ? "در حال ذخیره..." : "ذخیره تغییرات مشخصات"}
                  </Button>
                </form>
              </div>

              {/* Change Phone Number */}
              <div>
                <h3 className="text-lg font-black text-slate-900 mb-4">تغییر شماره موبایل</h3>
                <div className="bg-white border border-sky-100 rounded-2xl p-6 max-w-xl space-y-4">
                  {!isPhoneChangeStepTwo ? (
                    <form onSubmit={handleChangePhoneRequest} className="space-y-4">
                      <p className="text-xs text-slate-500">
                        شماره موبایل فعلی شما: <strong className="text-slate-900 font-mono" dir="ltr">{userProfile?.phone_number || "ثبت نشده"}</strong>
                      </p>
                      <div className="space-y-2">
                        <label htmlFor="phone-new" className="text-xs font-bold text-slate-700">شماره موبایل جدید</label>
                        <Input
                          id="phone-new"
                          required
                          value={newPhoneInput}
                          onChange={(e) => setNewPhoneInput(e.target.value)}
                          placeholder="09123456789"
                          className="bg-sky-50/50 border-sky-200 h-12 text-slate-900 text-sm rounded-xl focus-visible:ring-2 focus-visible:ring-ring font-mono"
                          dir="ltr"
                        />
                      </div>
                      <div className="space-y-2">
                        <label htmlFor="phone-current-password" className="text-xs font-bold text-slate-700">رمز عبور فعلی (اختیاری)</label>
                        <Input
                          id="phone-current-password"
                          type="password"
                          value={phoneChangePassword}
                          onChange={(e) => setPhoneChangePassword(e.target.value)}
                          placeholder="••••••••"
                          className="bg-sky-50/50 border-sky-200 h-12 text-slate-900 text-sm rounded-xl focus-visible:ring-2 focus-visible:ring-ring"
                          dir="ltr"
                        />
                      </div>
                      <Button
                        type="submit"
                        disabled={isSubmittingPhoneChange}
                        aria-busy={isSubmittingPhoneChange}
                        className="w-full h-12 rounded-xl bg-primary text-white font-bold text-xs hover:bg-primary-hover disabled:opacity-50"
                      >
                        {isSubmittingPhoneChange ? "در حال ارسال کد..." : "ارسال کد تایید پیامکی به شماره جدید"}
                      </Button>
                    </form>
                  ) : (
                    <form onSubmit={handleConfirmPhoneChange} className="space-y-4">
                      <p className="text-xs text-primary font-bold">
                        کد تایید ۵ رقمی پیامک‌شده به شماره جدید «{newPhoneInput}» را وارد کنید:
                      </p>
                      <div className="space-y-2">
                        <label htmlFor="phone-otp-code" className="text-xs font-bold text-slate-700">کد تایید پیامکی</label>
                        <Input
                          id="phone-otp-code"
                          required
                          value={phoneChangeCode}
                          onChange={(e) => setPhoneChangeCode(e.target.value)}
                          placeholder="کد ۵ رقمی"
                          maxLength={8}
                          className="bg-sky-50/50 border-sky-200 h-12 text-slate-900 text-sm rounded-xl font-mono text-center tracking-widest font-black focus-visible:ring-2 focus-visible:ring-ring"
                          dir="ltr"
                        />
                      </div>
                      <div className="flex gap-2">
                        <Button
                          type="submit"
                          disabled={isSubmittingPhoneChange}
                          aria-busy={isSubmittingPhoneChange}
                          className="flex-1 h-12 rounded-xl bg-primary text-white font-bold text-xs hover:bg-primary-hover disabled:opacity-50"
                        >
                          {isSubmittingPhoneChange ? "در حال تایید..." : "تایید نهایی و ثبت شماره جدید"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => setIsPhoneChangeStepTwo(false)}
                          className="h-12 text-xs text-slate-600 hover:text-slate-900"
                        >
                          انصراف
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              </div>

              {/* Set / Change Password */}
              <div>
                <h3 className="text-lg font-black text-slate-900 mb-1">تعیین یا تغییر رمز عبور</h3>
                <p className="text-xs text-slate-500 mb-4">
                  با تنظیم رمز عبور، می‌توانید در مراجعات بعدی با شماره موبایل و این رمز عبور وارد شوید.
                </p>
                <form onSubmit={handleChangePassword} noValidate className="bg-white border border-sky-100 rounded-2xl p-6 space-y-4 max-w-xl">
                  <div className="space-y-2">
                    <label htmlFor="password-current" className="text-xs font-bold text-slate-700">
                      رمز عبور فعلی (در صورت ثبت‌نام با پیامک و نداشتن رمز، خالی بگذارید)
                    </label>
                    <div className="relative">
                      <Input
                        id="password-current"
                        name="oldPassword"
                        type={showOldPassword ? "text" : "password"}
                        placeholder="••••••••"
                        className="bg-sky-50/50 border-sky-200 h-12 text-slate-900 text-sm rounded-xl pr-4 pl-12 focus-visible:ring-2 focus-visible:ring-ring"
                        dir="ltr"
                      />
                      <button
                        type="button"
                        onClick={() => setShowOldPassword(!showOldPassword)}
                        aria-label={showOldPassword ? "پنهان کردن رمز عبور فعلی" : "نمایش رمز عبور فعلی"}
                        aria-pressed={showOldPassword}
                        className={`absolute left-1 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 ${FOCUS_RING}`}
                      >
                        {showOldPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="password-new" className="text-xs font-bold text-slate-700">رمز عبور جدید (حداقل ۸ کاراکتر)</label>
                    <div className="relative">
                      <Input
                        id="password-new"
                        name="newPassword"
                        type={showNewPassword ? "text" : "password"}
                        placeholder="••••••••"
                        className="bg-sky-50/50 border-sky-200 h-12 text-slate-900 text-sm rounded-xl pr-4 pl-12 focus-visible:ring-2 focus-visible:ring-ring"
                        dir="ltr"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        aria-label={showNewPassword ? "پنهان کردن رمز عبور جدید" : "نمایش رمز عبور جدید"}
                        aria-pressed={showNewPassword}
                        className={`absolute left-1 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 ${FOCUS_RING}`}
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="password-confirm" className="text-xs font-bold text-slate-700">تکرار رمز عبور جدید</label>
                    <div className="relative">
                      <Input
                        id="password-confirm"
                        name="confirmPassword"
                        type={showConfirmPassword ? "text" : "password"}
                        placeholder="••••••••"
                        className="bg-sky-50/50 border-sky-200 h-12 text-slate-900 text-sm rounded-xl pr-4 pl-12 focus-visible:ring-2 focus-visible:ring-ring"
                        dir="ltr"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        aria-label={showConfirmPassword ? "پنهان کردن تکرار رمز عبور" : "نمایش تکرار رمز عبور"}
                        aria-pressed={showConfirmPassword}
                        className={`absolute left-1 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 ${FOCUS_RING}`}
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                      </button>
                    </div>
                  </div>

                  <Button disabled={isLoading} aria-busy={isLoading} type="submit" className="w-full h-12 rounded-xl bg-primary text-white font-bold text-xs hover:bg-primary-hover disabled:opacity-50">
                    {isLoading ? "در حال ذخیره..." : "ثبت و فعال‌سازی رمز عبور"}
                  </Button>
                </form>
              </div>

              {/* Notification Preferences Sub-Panel */}
              <div className="bg-white border border-sky-100 rounded-2xl p-6 space-y-4 max-w-xl">
                <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-primary" aria-hidden="true" />
                  تنظیمات دریافت اعلان‌ها و پیامک‌ها
                </h4>
                <p className="text-xs text-slate-500">کانال‌های اطلاع‌رسانی دلخواه خود را فعال یا غیرفعال کنید</p>

                <div className="space-y-3 pt-2">
                  <label className="flex items-center justify-between gap-3 min-h-11 p-3 bg-sky-50/60 rounded-2xl cursor-pointer">
                    <span className="text-xs font-bold text-slate-800">پیامک اطلاع‌رسانی وضعیت سفارش‌ها</span>
                    <input
                      type="checkbox"
                      checked={!!preferences.sms_order_updates}
                      onChange={(e) => handleTogglePreference("sms_order_updates", e.target.checked)}
                      className="w-5 h-5 accent-primary cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 min-h-11 p-3 bg-sky-50/60 rounded-2xl cursor-pointer">
                    <span className="text-xs font-bold text-slate-800">پیامک تخفیف‌ها و حراج‌های فصلی ماوی</span>
                    <input
                      type="checkbox"
                      checked={!!preferences.sms_promotions}
                      onChange={(e) => handleTogglePreference("sms_promotions", e.target.checked)}
                      className="w-5 h-5 accent-primary cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 min-h-11 p-3 bg-sky-50/60 rounded-2xl cursor-pointer">
                    <span className="text-xs font-bold text-slate-800">پیامک‌های امنیتی ورود به حساب</span>
                    <input
                      type="checkbox"
                      checked={!!preferences.sms_account}
                      onChange={(e) => handleTogglePreference("sms_account", e.target.checked)}
                      className="w-5 h-5 accent-primary cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 min-h-11 p-3 bg-sky-50/60 rounded-2xl cursor-pointer">
                    <span className="text-xs font-bold text-slate-800">اعلان‌های درون‌برنامه‌ای سفارش‌ها</span>
                    <input
                      type="checkbox"
                      checked={!!preferences.in_app_order_updates}
                      onChange={(e) => handleTogglePreference("in_app_order_updates", e.target.checked)}
                      className="w-5 h-5 accent-primary cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            </TabsContent>

          </Tabs>
        </motion.div>
      </div>

      {/* --- Detailed Order Modal --- */}
      <Dialog open={isOrderModalOpen} onOpenChange={setIsOrderModalOpen}>
        <DialogContent
          data-lenis-prevent
          className="bg-white border border-sky-100 text-slate-900 w-[95vw] sm:max-w-2xl md:max-w-3xl p-6 rounded-2xl max-h-[90vh] overflow-y-auto"
          dir="rtl"
        >
          <DialogHeader>
            <DialogTitle className="text-xl font-black flex items-center gap-2">
              <Package className="w-5 h-5 text-primary" aria-hidden="true" />
              جزئیات کامل سفارش
            </DialogTitle>
          </DialogHeader>

          {selectedOrder ? (
            <div className="space-y-6 mt-4">
              {/* Reference Banner */}
              <div className="bg-sky-50/60 border border-sky-100 rounded-2xl p-4 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0 flex-1">
                  <span className="text-slate-600 block">شماره سفارش:</span>
                  <span className="font-mono font-bold text-slate-900 text-sm break-all" dir="ltr">
                    {selectedOrder.order_number || selectedOrder.id}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(selectedOrder.order_number || selectedOrder.id);
                    setCopiedCode(true);
                    toast.success("شماره سفارش کپی شد");
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  aria-label="کپی شماره سفارش"
                  className={`inline-flex min-h-11 shrink-0 items-center gap-1 px-3 bg-white hover:bg-sky-50 border border-sky-200 rounded-xl text-slate-700 transition-colors ${FOCUS_RING}`}
                >
                  {copiedCode ? <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
                  <span>{copiedCode ? "کپی شد" : "کپی"}</span>
                </button>
              </div>

              {/* Items List */}
              <div className="space-y-3">
                <h4 className="text-xs font-black text-slate-600">اقلام سفارش</h4>
                <div data-lenis-prevent className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {selectedOrder.items?.map((it: any) => {
                    const snap = it.product_snapshot || {};
                    const itemTitle = snap.title || it.product_title || it.name || "کالای سفارش";
                    const itemOptions = snap.options || (it.size ? `سایز: ${it.size}` : "");
                    
                    let rawImage = snap.image?.url || (typeof snap.image === "string" ? snap.image : "") || it.image?.url || (typeof it.image === "string" ? it.image : "") || it.product_image || "";
                    let finalImage = rawImage;
                    if (finalImage && !finalImage.startsWith("http") && !finalImage.startsWith("data:")) {
                      const backendBase = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
                      finalImage = `${backendBase}${finalImage.startsWith("/") ? "" : "/"}${finalImage}`;
                    }
                    if (!finalImage) {
                      finalImage = "/placeholder.webp";
                    }

                    return (
                      <div key={it.id} className="flex gap-3 bg-sky-50/50 p-3 rounded-2xl border border-sky-100 items-center">
                        <img
                          src={finalImage}
                          alt={itemTitle}
                          loading="lazy"
                          decoding="async"
                          className="w-16 h-18 object-cover rounded-xl shrink-0 border border-sky-200 bg-white"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = "/placeholder.webp";
                          }}
                        />
                        <div className="flex-1 min-w-0">
                          <h5 className="text-xs font-bold text-slate-900 truncate">{itemTitle}</h5>
                          {itemOptions && (
                            <span className="text-[11px] text-primary block mt-0.5 truncate font-medium">
                              {itemOptions}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500 block mt-0.5">
                            تعداد: {toPersianDigits(it.quantity)}، قیمت واحد: {formatPrice(it.price)}
                          </span>
                          <p className="text-xs font-black text-primary mt-1">
                            {formatPrice(parsePrice(it.price) * (it.quantity || 1))}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Shipping / Pickup Box */}
              {selectedOrder.shipping_method === "pickup" || selectedOrder.shipping_address?.type === "pickup" ? (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                    <Store className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                    <span>شیوه تحویل: تحویل به صورت حضوری در فروشگاه ماوی</span>
                  </div>
                  <p className="text-slate-700 leading-relaxed font-medium">
                    نشانی فروشگاه: زنجان - قیدار - خیابان امام - روبروی تالار صدف - پوشاک ماوی
                  </p>
                  <p className="text-slate-500 text-[11px]">
                    ساعات کاری جهت تحویل: ۱۰:۰۰ الی ۲۱:۰۰ (بدون نیاز به کد رهگیری پستی)
                  </p>
                </div>
              ) : selectedOrder.shipping_address ? (
                <div className="bg-sky-50/60 border border-sky-100 rounded-2xl p-4 space-y-2 text-xs">
                  <span className="font-bold text-slate-700 block">نشانی تحویل گیرنده:</span>
                  <p className="text-slate-600 leading-relaxed">
                    {selectedOrder.shipping_address.province ? `${selectedOrder.shipping_address.province} - ` : ""}
                    {selectedOrder.shipping_address.city ? `${selectedOrder.shipping_address.city}، ` : ""}
                    {selectedOrder.shipping_address.address}
                  </p>
                  {selectedOrder.shipping_address.full_name && (
                    <p className="text-slate-500">
                      تحویل‌گیرنده: {selectedOrder.shipping_address.full_name}{" "}
                      {selectedOrder.shipping_address.phone ? `(${selectedOrder.shipping_address.phone})` : ""}
                    </p>
                  )}
                </div>
              ) : null}

                            {/* Payment Information Box */}
              {selectedOrder.payment_info || selectedOrder.payments?.length ? (
                (() => {
                  const pInfo = selectedOrder.payment_info || selectedOrder.payments?.[0];
                  const isPaid = selectedOrder.status === "paid" || selectedOrder.status === "packing" || selectedOrder.status === "shipping" || selectedOrder.status === "delivered" || pInfo?.status === "succeeded";
                  return (
                    <div className="bg-sky-50/60 border border-sky-100 rounded-2xl p-4 space-y-3 text-xs">
                      <div className="flex items-center justify-between pb-2.5 border-b border-sky-100/80">
                        <span className="font-bold text-slate-800 flex items-center gap-1.5">
                          <CreditCard className="w-4 h-4 text-primary" aria-hidden="true" />
                          اطلاعات و تراکنش پرداخت
                        </span>
                        {isPaid ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-emerald-50 text-emerald-700 border-emerald-200">
                            پرداخت موفق
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-amber-50 text-amber-800 border-amber-200">
                            در انتظار پرداخت
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-slate-600">
                        <div>
                          <span className="text-slate-600 block text-[11px]">درگاه پرداخت:</span>
                          <span className="font-medium text-slate-900">{pInfo?.gateway_name || (pInfo?.gateway === "zarinpal" ? "زرین‌پال" : pInfo?.gateway) || "زرین‌پال"}</span>
                        </div>

                        <div>
                          <span className="text-slate-600 block text-[11px]">مبلغ پرداخت شده:</span>
                          <span className="font-bold text-slate-900 font-mono">
                            {formatPrice(pInfo?.amount || selectedOrder.total || selectedOrder.total_amount)}
                          </span>
                        </div>

                        {pInfo?.tracking_code ? (
                          <div className="sm:col-span-2 flex items-center justify-between gap-3 bg-white border border-sky-200/70 rounded-xl p-2.5 mt-1">
                            <div className="min-w-0 flex-1">
                              <span className="text-slate-600 block text-[11px]">کد رهگیری بانکی (Ref ID):</span>
                              <span className="font-mono font-bold text-primary text-xs tracking-wider break-all" dir="ltr">
                                {pInfo.tracking_code}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(pInfo.tracking_code);
                                setCopiedRef(true);
                                toast.success("کد رهگیری کپی شد");
                                setTimeout(() => setCopiedRef(false), 2000);
                              }}
                              aria-label="کپی کد رهگیری بانکی"
                              className={`inline-flex min-h-11 shrink-0 items-center gap-1 px-3 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-xl text-slate-700 transition-colors text-[11px] ${FOCUS_RING}`}
                            >
                              {copiedRef ? <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                              <span>{copiedRef ? "کپی شد" : "کپی"}</span>
                            </button>
                          </div>
                        ) : null}

                        {pInfo?.paid_at || selectedOrder.paid_at ? (
                          <div className="sm:col-span-2 text-slate-500 text-[11px] pt-1">
                            <span>زمان ثبت تراکنش: </span>
                            <span dir="ltr" className="font-mono text-slate-700">
                              {formatShamsiDate(pInfo?.paid_at || selectedOrder.paid_at)}
                            </span>
                          </div>
                        ) : null}
                      </div>

                      {!isPaid && (
                        <p className="text-[11px] text-amber-800 bg-amber-50/80 border border-amber-200/70 rounded-xl p-2.5 leading-relaxed">
                          این سفارش در انتظار پرداخت است. جهت تکمیل خرید و ثبت نهایی، می‌توانید هم‌اکنون از طریق درگاه پرداخت بانکی اقدام فرمایید.
                        </p>
                      )}
                    </div>
                  );
                })()
              ) : selectedOrder.status === "paid" ? (
                <div className="bg-sky-50/60 border border-sky-100 rounded-2xl p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-sky-100">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <CreditCard className="w-4 h-4 text-primary" aria-hidden="true" />
                      اطلاعات پرداخت
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      پرداخت شده
                    </span>
                  </div>
                  <p className="text-slate-600 text-[11px]">این سفارش از طریق درگاه پرداخت الکترونیک تسویه گردیده است.</p>
                </div>
              ) : (selectedOrder.status === "pending" || selectedOrder.status === "awaiting_payment") ? (
                <div className="bg-amber-50/60 border border-amber-200 rounded-2xl p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between pb-2 border-b border-amber-200/80">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <CreditCard className="w-4 h-4 text-amber-600" aria-hidden="true" />
                      وضعیت پرداخت سفارش
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-amber-50 text-amber-800 border-amber-200">
                      در انتظار پرداخت
                    </span>
                  </div>
                  <p className="text-amber-800 text-[11px] leading-relaxed">
                    این سفارش ثبت شده و منتظر پرداخت است. می‌توانید با کلیک روی دکمه پرداخت، مستقیماً به درگاه متصل شده و سفارش خود را تکمیل کنید.
                  </p>
                </div>
              ) : null}

              {/* Financial Totals */}
              <div className="border-t border-sky-100 pt-4 space-y-3 text-xs">
                <div className="flex justify-between items-center text-slate-500">
                  <span>وضعیت سفارش:</span>
                  {selectedOrder.status === "pending" || selectedOrder.status === "awaiting_payment" ? (
                    <span className="px-3 py-1 rounded-full text-xs font-bold border bg-amber-50 text-amber-800 border-amber-200">
                      در انتظار پرداخت
                    </span>
                  ) : (
                    <span
                      className={cn(
                        "px-3 py-1 rounded-full text-xs font-bold border",
                        getProfileStatusBadge(selectedOrder.status, selectedOrder.shipping_method).bg
                      )}
                    >
                      {getProfileStatusBadge(selectedOrder.status, selectedOrder.shipping_method).label}
                    </span>
                  )}
                </div>
                <div className="flex justify-between items-center text-base font-black text-slate-900 pt-2 border-t border-sky-100">
                  <span>مبلغ کل پرداختی:</span>
                  <span className="text-primary font-mono font-black">
                    {formatPrice(selectedOrder.total || selectedOrder.total_amount)}
                  </span>
                </div>

                {(selectedOrder.status === "pending" || selectedOrder.status === "awaiting_payment") && (
                  <div className="pt-2">
                    <Button
                      type="button"
                      onClick={() => handlePayOrder(selectedOrder)}
                      disabled={payingOrderId === (selectedOrder.id || selectedOrder.order_number)}
                      aria-busy={payingOrderId === (selectedOrder.id || selectedOrder.order_number)}
                      className="w-full h-12 rounded-xl bg-primary text-white font-black hover:bg-primary-hover transition-colors flex items-center justify-center gap-2 text-sm cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                    >
                      {payingOrderId === (selectedOrder.id || selectedOrder.order_number) ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-white" aria-hidden="true" />
                          <span>در حال انتقال به درگاه بانکی...</span>
                        </>
                      ) : (
                        <>
                          <CreditCard className="w-4 h-4" aria-hidden="true" />
                          <span>پرداخت سفارش و انتقال به درگاه بانکی</span>
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div role="status" className="text-center py-8 text-slate-600 text-xs">در حال دریافت اطلاعات...</div>
          )}
        </DialogContent>
      </Dialog>

      {/* --- Address Edit/Create Modal --- */}
      <Dialog open={isAddressModalOpen} onOpenChange={setIsAddressModalOpen}>
        <DialogContent
          data-lenis-prevent
          className="bg-white border border-sky-100 text-slate-900 w-[95vw] sm:max-w-2xl md:max-w-3xl p-6 rounded-2xl max-h-[90vh] overflow-y-auto"
          dir="rtl"
        >
          <DialogHeader>
            <DialogTitle className="text-xl font-black">
              {editingAddress ? "ویرایش آدرس" : "افزودن آدرس جدید"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveAddress} className="space-y-4 mt-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="address-recipient-name" className="text-xs font-bold text-slate-700">نام و نام خانوادگی تحویل‌گیرنده</label>
                <Input
                  id="address-recipient-name"
                  aria-invalid={!!addressFormErrors.recipientName}
                  aria-describedby={addressFormErrors.recipientName ? "address-recipient-name-error" : undefined}
                  value={addressRecipientName}
                  onChange={(e) => setAddressRecipientName(e.target.value)}
                  placeholder="مثال: علی رضایی"
                  className="bg-sky-50/50 border-sky-200 h-11 text-slate-900 text-sm rounded-xl focus-visible:ring-2 focus-visible:ring-ring"
                />
                {addressFormErrors.recipientName && (
                  <p id="address-recipient-name-error" role="alert" className="text-rose-600 text-xs">{addressFormErrors.recipientName}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="address-recipient-phone" className="text-xs font-bold text-slate-700">شماره موبایل / تماس</label>
                <Input
                  id="address-recipient-phone"
                  aria-invalid={!!addressFormErrors.recipientPhone}
                  aria-describedby={addressFormErrors.recipientPhone ? "address-recipient-phone-error" : undefined}
                  value={addressRecipientPhone}
                  onChange={(e) => setAddressRecipientPhone(e.target.value)}
                  placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                  className="bg-sky-50/50 border-sky-200 h-11 text-slate-900 text-sm rounded-xl font-sans text-left focus-visible:ring-2 focus-visible:ring-ring"
                  dir="ltr"
                />
                {addressFormErrors.recipientPhone && (
                  <p id="address-recipient-phone-error" role="alert" className="text-rose-600 text-xs">{addressFormErrors.recipientPhone}</p>
                )}
              </div>
            </div>

            {/* Cascading Iran Geo Select */}
            <IranGeoSelect
              provinceId={addressProvince?.id}
              cityId={addressCity?.id}
              onProvinceChange={(p) => setAddressProvince(p)}
              onCityChange={(c) => setAddressCity(c)}
              provinceError={addressFormErrors.province}
              cityError={addressFormErrors.city}
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 space-y-1.5">
                <label htmlFor="address-street" className="text-xs font-bold text-slate-700">خیابان، کوچه و نشانی دقیق</label>
                <Input
                  id="address-street"
                  aria-invalid={!!addressFormErrors.street}
                  aria-describedby={addressFormErrors.street ? "address-street-error" : undefined}
                  value={addressStreet}
                  onChange={(e) => setAddressStreet(e.target.value)}
                  placeholder="خیابان اصلی، کوچه فرعی، طبقه..."
                  className="bg-sky-50/50 border-sky-200 h-11 text-slate-900 text-sm rounded-xl focus-visible:ring-2 focus-visible:ring-ring"
                />
                {addressFormErrors.street && (
                  <p id="address-street-error" role="alert" className="text-rose-600 text-xs">{addressFormErrors.street}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="address-building-no" className="text-xs font-bold text-slate-700">پلاک</label>
                <Input
                  id="address-building-no"
                  aria-invalid={!!addressFormErrors.buildingNo}
                  aria-describedby={addressFormErrors.buildingNo ? "address-building-no-error" : undefined}
                  value={addressBuildingNo}
                  onChange={(e) => setAddressBuildingNo(e.target.value)}
                  placeholder="۱۲"
                  className="bg-sky-50/50 border-sky-200 h-11 text-slate-900 text-sm rounded-xl focus-visible:ring-2 focus-visible:ring-ring"
                />
                {addressFormErrors.buildingNo && (
                  <p id="address-building-no-error" role="alert" className="text-rose-600 text-xs">{addressFormErrors.buildingNo}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              <div className="space-y-1.5">
                <label htmlFor="address-postal-code" className="text-xs font-bold text-slate-700">کد پستی (۱۰ رقمی)</label>
                <Input
                  id="address-postal-code"
                  aria-invalid={!!addressFormErrors.postalCode}
                  aria-describedby={addressFormErrors.postalCode ? "address-postal-code-error" : undefined}
                  value={addressPostalCode}
                  onChange={(e) => setAddressPostalCode(e.target.value)}
                  placeholder="1234567890"
                  maxLength={10}
                  className="bg-sky-50/50 border-sky-200 h-11 text-slate-900 text-sm rounded-xl font-sans text-left focus-visible:ring-2 focus-visible:ring-ring"
                  dir="ltr"
                />
                {addressFormErrors.postalCode && (
                  <p id="address-postal-code-error" role="alert" className="text-rose-600 text-xs">{addressFormErrors.postalCode}</p>
                )}
              </div>

              <div className="pt-4 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="profile-default-address-chk"
                  checked={addressIsDefault}
                  onChange={(e) => setAddressIsDefault(e.target.checked)}
                  className="w-5 h-5 rounded accent-primary cursor-pointer"
                />
                <label
                  htmlFor="profile-default-address-chk"
                  className="text-xs font-bold text-slate-700 cursor-pointer select-none"
                >
                  تنظیم به عنوان آدرس پیش‌فرض
                </label>
              </div>
            </div>

            <div className="flex gap-3 pt-4">
              <Button
                type="submit"
                disabled={isSubmittingAddress}
                aria-busy={isSubmittingAddress}
                className="flex-1 h-12 rounded-xl bg-primary text-white hover:bg-primary-hover font-bold text-xs disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                {isSubmittingAddress ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin ms-1.5" aria-hidden="true" />
                    در حال ذخیره اطلاعات...
                  </>
                ) : editingAddress ? (
                  "ذخیره تغییرات آدرس"
                ) : (
                  "ثبت آدرس جدید"
                )}
              </Button>
              <Button
                type="button"
                onClick={() => setIsAddressModalOpen(false)}
                variant="ghost"
                className="h-12 rounded-xl text-slate-600 hover:text-slate-900 text-xs"
              >
                انصراف
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <LogoutConfirmationDialog
        open={isLogoutDialogOpen}
        onOpenChange={setIsLogoutDialogOpen}
        onConfirm={handleLogout}
      />
    </main>
  );
}