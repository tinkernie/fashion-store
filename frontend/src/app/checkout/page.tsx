"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Check,
  CreditCard,
  ShieldCheck,
  Tag,
  X,
  Truck,
  Loader2,
  LogIn,
  Store,
  MapPin,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCart } from "@/store/cart";
import { api } from "@/lib/api";
import { getApiErrorMessage } from "@/lib/error-utils";
import { toast } from "sonner";
import Link from "next/link";
import { formatPrice, parsePrice } from "@/lib/price-utils";
import { isTokenExpired } from "@/lib/auth";
import {
  UserAddress,
  ShippingQuoteResponse,
  fetchUserAddresses,
  fetchShippingQuote,
} from "@/lib/address-shipping-api";
import { AddressSelector } from "@/components/checkout/address-selector";
import { ShippingMethodSelector } from "@/components/checkout/shipping-method-selector";

const EASE: [number, number, number, number] = [0.23, 1, 0.32, 1];

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

export default function CheckoutPage() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const {
    items,
    coupon,
    applyCoupon,
    removeCoupon,
    clearCart,
    fetchCart,
    getTotal,
    getTotalWeight,
    getDiscountAmount,
  } = useCart();

  const [mounted, setMounted] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingOrder, setIsLoadingOrder] = useState(false);
  // Reused across retries of the same submit so a timed-out request returns the
  // existing order instead of creating a duplicate.
  const idempotencyKeyRef = useRef<string | null>(null);
  const getCheckoutIdempotencyKey = () => {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    }
    return idempotencyKeyRef.current;
  };
  const [couponCodeInput, setCouponCodeInput] = useState("");
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);

  // Address and Shipping states
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<UserAddress | null>(null);
  const [isLoadingAddresses, setIsLoadingAddresses] = useState(false);

  const [shippingQuote, setShippingQuote] = useState<ShippingQuoteResponse | null>(null);
  const [shippingError, setShippingError] = useState<string | null>(null);
  const [selectedShippingMethod, setSelectedShippingMethod] = useState<string>("pishtaz");
  const [isLoadingShipping, setIsLoadingShipping] = useState(false);
  const [quoteAttempt, setQuoteAttempt] = useState(0);

  // Load addresses on mount
  const loadAddresses = useCallback(async () => {
    setIsLoadingAddresses(true);
    try {
      const list = await fetchUserAddresses();
      setAddresses(list);
      if (list.length > 0) {
        const defaultAddr = list.find((a) => a.is_default) || list[0];
        setSelectedAddress(defaultAddr);
      }
    } catch (e: any) {
      console.error("Error loading addresses:", e);
      toast.error(getApiErrorMessage(e, "خطا در دریافت لیست آدرس‌ها"));
    } finally {
      setIsLoadingAddresses(false);
    }
  }, []);

  // Check auth and initial cart
  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("access_token");
      const expired = isTokenExpired(token, 0);
      if (!token || expired) {
        setIsAuthenticated(false);
      } else {
        setIsAuthenticated(true);
        loadAddresses();
      }
    }
  }, [loadAddresses]);

  // Request shipping quote whenever selected address changes (or the user retries)
  useEffect(() => {
    if (!selectedAddress?.id) {
      setShippingQuote(null);
      setShippingError(null);
      return;
    }

    let isMounted = true;
    async function getQuote() {
      setIsLoadingShipping(true);
      setShippingError(null);
      try {
        const guestKey =
          typeof window !== "undefined"
            ? localStorage.getItem("guest_cart_session_key") || undefined
            : undefined;
        const res = await fetchShippingQuote({
          address_id: selectedAddress!.id,
          session_key: guestKey,
        });
        if (isMounted) {
          setShippingQuote(res);
          setSelectedShippingMethod((current) =>
            res.options.some((o) => o.method === current)
              ? current
              : res.default_method || "pishtaz"
          );
        }
      } catch (err: any) {
        console.error("Failed to fetch shipping quote:", err);
        if (isMounted) {
          setShippingQuote(null);
          setShippingError(
            getApiErrorMessage(err, "استعلام هزینه ارسال برای این آدرس انجام نشد. دوباره تلاش کنید.")
          );
        }
      } finally {
        if (isMounted) {
          setIsLoadingShipping(false);
        }
      }
    }

    getQuote();
    return () => {
      isMounted = false;
    };
  }, [selectedAddress, items, quoteAttempt]);

  const cartTotal = getTotal();
  const totalWeight = getTotalWeight();
  const discountAmount = getDiscountAmount();

  // Selected shipping method price
  const isPickup = selectedShippingMethod === "pickup";
  const activeShippingOption = shippingQuote?.options.find(
    (o) => o.method === selectedShippingMethod
  );
  const shippingCost = isPickup
    ? 0
    : (activeShippingOption?.total ?? (shippingQuote?.selected?.total || 0));
  const finalPayable = Math.max(0, cartTotal - discountAmount) + shippingCost;

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCodeInput.trim()) {
      toast.error("کد تخفیف را وارد کنید");
      return;
    }
    setIsApplyingCoupon(true);
    try {
      await applyCoupon(couponCodeInput.trim());
      toast.success("کد تخفیف با موفقیت اعمال شد");
      setCouponCodeInput("");
    } catch (e: any) {
      toast.error(getApiErrorMessage(e, "کد تخفیف نامعتبر یا منقضی شده است"));
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const handleCheckoutSubmit = async () => {
    if (!isAuthenticated) {
      toast.error("برای ثبت سفارش، لطفاً ابتدا وارد حساب کاربری خود شوید.");
      router.push("/auth?redirect=/checkout");
      return;
    }

    if (!isPickup && !selectedAddress) {
      toast.error("لطفاً آدرس تحویل سفارش را انتخاب یا ثبت نمایید.");
      return;
    }

    if (!isPickup && !shippingQuote) {
      toast.error("در حال محاسبه هزینه ارسال مرسوله پستی، لطفاً شکیبا باشید.");
      return;
    }

    setIsLoadingOrder(true);
    try {
      const guestKey =
        typeof window !== "undefined"
          ? localStorage.getItem("guest_cart_session_key")
          : null;

      // 1. Create order with authoritative address_id and shipping_method
      const orderRes = await api.post(
        "/api/orders/checkout/",
        {
          address_id: isPickup ? undefined : selectedAddress?.id,
          shipping_method: selectedShippingMethod || "pishtaz",
          session_key: guestKey,
        },
        {
          headers: {
            ...(guestKey ? { "X-Cart-Session-Key": guestKey } : {}),
            "Idempotency-Key": getCheckoutIdempotencyKey(),
          },
        }
      );

      const orderData = orderRes.data;
      const orderId = orderData.id || orderData.order_number;

      // 2. Initiate payment session
      const paymentRes = await api.post("/api/payments/initiate/", {
        order_id: orderData.id || orderId,
        gateway: "zarinpal",
      });

      const payData = paymentRes.data;

      // If gateway returns external redirect URL (e.g. Zarinpal / Mellat / Shaparak)
      if (payData?.payment_url || payData?.redirect_url) {
        toast.loading("در حال انتقال به درگاه پرداخت بانکی...");
        window.location.href = payData.payment_url || payData.redirect_url;
        return;
      }

      // If simulated / synchronous payment completed successfully
      if (payData?.status === "succeeded" || payData?.status === "paid") {
        await clearCart();
        // Only pass a reference the gateway actually returned; never invent one.
        const refNumber = payData.gateway_reference || payData.authority || "";
        toast.success("سفارش شما با موفقیت ثبت و پرداخت شد");
        const params = new URLSearchParams({
          order_id: String(orderData.order_number || orderId),
          amount: String(finalPayable),
        });
        if (refNumber) params.set("ref", String(refNumber));
        router.push(`/checkout/success?${params.toString()}`);
        return;
      }

      // If payment status returned failed or unconfirmed
      router.push(
        `/checkout/failed?order_id=${encodeURIComponent(
          orderData.order_number || orderId
        )}&error=${encodeURIComponent(payData?.error || "پرداخت ناموفق بود")}`
      );
    } catch (error: any) {
      console.error("Checkout failed:", error);
      const errCode = error?.response?.data?.code || error?.response?.data?.error?.code;

      if (
        errCode === "reservation_expired" ||
        errCode === "price_changed" ||
        errCode === "insufficient_stock"
      ) {
        await fetchCart();
      }

      toast.error(
        getApiErrorMessage(error, "ثبت سفارش ناموفق بود. لطفاً اطلاعات را بررسی کنید.")
      );
    } finally {
      setIsLoadingOrder(false);
    }
  };

  const entrance = (delay = 0) => ({
    initial: reduceMotion ? false : ({ opacity: 0, y: 12 } as const),
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduceMotion ? 0 : 0.3, delay: reduceMotion ? 0 : delay, ease: EASE },
  });

  if (!mounted) return null;

  if (items.length === 0) {
    return (
      <main
        className="min-h-screen pt-32 pb-24 px-6 flex flex-col items-center justify-center text-center"
        dir="rtl"
      >
        <div aria-hidden="true" className="w-20 h-20 bg-sky-50 border border-sky-100 rounded-2xl flex items-center justify-center mb-6 text-primary">
          <Truck className="w-8 h-8" />
        </div>
        <h1 className="text-2xl md:text-3xl font-black text-[#0B192C] mb-2">
          سبد خرید شما خالی است
        </h1>
        <p className="text-xs md:text-sm text-slate-600 max-w-sm mb-8">
          برای تکمیل فرآیند تسویه حساب، ابتدا باید محصولاتی را به سبد خرید خود اضافه کنید.
        </p>
        <Button
          asChild
          className={`h-12 px-8 rounded-xl bg-primary text-white font-bold hover:bg-primary-hover ${FOCUS_RING}`}
        >
          <Link href="/products">مشاهده کاتالوگ فروشگاه</Link>
        </Button>
      </main>
    );
  }

  return (
    <main
      className="min-h-screen pt-28 pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto text-slate-800"
      dir="rtl"
    >
      {/* Back Link */}
      <Link
        href="/products"
        className={`inline-flex items-center gap-2 min-h-11 text-xs md:text-sm text-slate-600 hover:text-primary transition-colors mb-6 rounded-lg ${FOCUS_RING}`}
      >
        <ArrowRight aria-hidden="true" className="w-4 h-4" />
        ادامه خرید و بازگشت به کاتالوگ
      </Link>

      {/* Guest Warning Banner if not logged in */}
      {!isAuthenticated && (
        <div className="mb-8 p-5 bg-sky-50 border border-sky-200 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-start">
            <div aria-hidden="true" className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center shrink-0">
              <LogIn className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">ورود به حساب کاربری</h3>
              <p className="text-xs text-slate-600 mt-0.5">
                برای تکمیل فرآیند خرید و ثبت سفارش، ابتدا وارد حساب کاربری خود شوید.
              </p>
            </div>
          </div>
          <Button
            asChild
            className={`h-11 px-6 rounded-xl bg-primary text-white hover:bg-primary-hover font-bold text-xs shrink-0 ${FOCUS_RING}`}
          >
            <Link href="/auth?redirect=/checkout">ورود یا ثبت‌نام</Link>
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
        {/* Left Column: Address Selection & Shipping & Payment */}
        <motion.div {...entrance(0)} className="lg:col-span-8 space-y-8">
          {/* Shipping Method & Rate Quote Card */}
          <ShippingMethodSelector
            shippingQuote={shippingQuote}
            selectedMethod={selectedShippingMethod}
            onSelectMethod={(method) => setSelectedShippingMethod(method)}
            isLoading={isLoadingShipping}
            error={shippingError}
            onRetry={() => setQuoteAttempt((n) => n + 1)}
          />

          {/* Conditional Address Selection or Store Pickup Card */}
          {isPickup ? (
            <div className="bg-white border border-emerald-100 rounded-2xl p-6 md:p-8 space-y-4">
              <div className="flex items-center gap-3 border-b border-emerald-100 pb-4">
                <div aria-hidden="true" className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-xl md:text-2xl font-black text-[#0B192C]">
                    تحویل حضوری در فروشگاه ماوی
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    سفارش شما در فروشگاه آماده تحویل می‌شود و نیازی به ثبت آدرس پستی نیست
                  </p>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-3 text-start">
                <div className="flex items-start gap-3">
                  <MapPin aria-hidden="true" className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-xs font-bold text-slate-600 block">نشانی تحویل سفارش:</span>
                    <p className="text-sm font-black text-[#0B192C] mt-1 leading-relaxed">
                      زنجان، قیدار، خیابان امام، روبروی تالار صدف، پوشاک ماوی
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2 border-t border-emerald-200/60 text-xs text-slate-700">
                  <Clock aria-hidden="true" className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>ساعات تحویل سفارش: همه روزه از ساعت ۱۰:۰۰ الی ۲۱:۰۰</span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-sky-50 border border-sky-100 text-xs text-slate-700 flex items-center gap-2">
                <ShieldCheck aria-hidden="true" className="w-4 h-4 text-primary shrink-0" />
                <span>
                  پس از ثبت و نهایی‌سازی سفارش، پیامک آماده‌سازی کالا جهت تحویل حضوری برای شما ارسال خواهد شد.
                </span>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-sky-100 rounded-2xl p-6 md:p-8">
              <AddressSelector
                addresses={addresses}
                selectedAddressId={selectedAddress?.id || null}
                onSelectAddress={(addr) => setSelectedAddress(addr)}
                onAddressCreated={(newAddr) => {
                  setAddresses((prev) => [newAddr, ...prev]);
                  setSelectedAddress(newAddr);
                }}
                onAddressDeleted={(deletedId) => {
                  setAddresses((prev) => {
                    const filtered = prev.filter((a) => a.id !== deletedId);
                    if (selectedAddress?.id === deletedId) {
                      setSelectedAddress(filtered[0] || null);
                    }
                    return filtered;
                  });
                }}
                isLoading={isLoadingAddresses}
              />
            </div>
          )}

          {/* Payment Method Summary (single active gateway, not a choice) */}
          <div className="bg-white border border-sky-100 rounded-2xl p-6 md:p-8">
            <div className="flex items-center gap-3 mb-6 border-b border-sky-100 pb-4">
              <div aria-hidden="true" className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center shrink-0">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl md:text-2xl font-black text-[#0B192C]">
                  روش پرداخت
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  کلیه تراکنش‌ها از طریق بستر رمزنگاری شده شاپرک انجام می‌پذیرد
                </p>
              </div>
            </div>

            <div className="p-5 rounded-2xl border border-primary bg-sky-50 flex items-center justify-between gap-4 text-start">
              <div className="flex items-start gap-3 min-w-0">
                <ShieldCheck aria-hidden="true" className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <span className="text-sm font-bold text-[#0B192C] block">
                    درگاه پرداخت الکترونیک شاپرک (زرین‌پال)
                  </span>
                  <span className="text-xs text-slate-600 block">
                    اتصال امن و مستقیم بانکی، پشتیبانی از تمامی کارت‌های عضو شبکه شتاب
                  </span>
                </div>
              </div>
              <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-white shrink-0"><Check className="w-3.5 h-3.5 stroke-[3]" /></span>
            </div>
          </div>
        </motion.div>

        {/* Right Column: Order Summary & Coupon */}
        <motion.div {...entrance(0.1)} className="lg:col-span-4">
          <div className="bg-white border border-sky-100 rounded-2xl p-6 sticky top-28 space-y-6">
            <h2 className="text-lg md:text-xl font-black text-[#0B192C] border-b border-sky-100 pb-4">
              خلاصه سفارش ({items.length.toLocaleString("fa-IR")} کالا)
            </h2>

            {/* Items Mini List */}
            <div data-lenis-prevent className="space-y-3 max-h-56 overflow-y-auto pe-1">
              {items.map((item) => (
                <div
                  key={`${item.id}-${item.size}`}
                  className="flex gap-3 items-center bg-sky-50/50 p-2.5 rounded-2xl border border-sky-100"
                >
                  <img
                    src={item.imageUrl || "/placeholder.webp"}
                    alt=""
                    width={56}
                    height={64}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = "/placeholder.webp";
                    }}
                    className="w-14 h-16 object-cover rounded-xl shrink-0 border border-sky-100"
                  />
                  <div className="flex-1 min-w-0">
                    <h4 className="text-xs font-bold text-[#0B192C] truncate">
                      {item.name}
                    </h4>
                    <span className="text-[11px] text-slate-600 block mt-0.5">
                      سایز: {item.size || "فری‌سایز"}، تعداد:{" "}
                      {item.quantity.toLocaleString("fa-IR")}، وزن:{" "}
                      {((item.weight || 500) * item.quantity).toLocaleString("fa-IR")} گرم
                    </span>
                    <p className="text-xs font-bold text-slate-800 mt-1">
                      {formatPrice(parsePrice(item.price) * item.quantity)}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Coupon Code Input */}
            <div className="pt-2">
              {coupon ? (
                <div className="flex items-center justify-between gap-2 ps-3 pe-1 py-1 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-700">
                  <div className="flex items-center gap-2 text-xs font-bold min-w-0">
                    <Tag aria-hidden="true" className="w-4 h-4 shrink-0" />
                    <span className="truncate">کد «{coupon.code}» اعمال شد</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCoupon()}
                    aria-label="حذف کد تخفیف"
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 transition-colors shrink-0 ${FOCUS_RING}`}
                  >
                    <X aria-hidden="true" className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <form onSubmit={handleApplyCoupon} noValidate className="flex gap-2">
                  <label htmlFor="checkout-coupon" className="sr-only">
                    کد تخفیف
                  </label>
                  <Input
                    id="checkout-coupon"
                    placeholder="کد تخفیف دارید؟"
                    value={couponCodeInput}
                    onChange={(e) => setCouponCodeInput(e.target.value)}
                    className="bg-sky-50/60 border-sky-200 h-11 text-xs rounded-xl text-slate-800 placeholder:text-slate-500"
                  />
                  <Button
                    type="submit"
                    disabled={isApplyingCoupon}
                    aria-busy={isApplyingCoupon}
                    variant="outline"
                    className={`h-11 px-4 text-xs font-bold border-sky-200 bg-sky-50 hover:bg-sky-100 text-primary rounded-xl shrink-0 ${FOCUS_RING}`}
                  >
                    {isApplyingCoupon ? (
                      <Loader2 aria-hidden="true" className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      "اعمال"
                    )}
                  </Button>
                </form>
              )}
            </div>

            {/* Cost Breakdown */}
            <div className="border-t border-sky-100 pt-4 space-y-3 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>مجموع سبد خرید:</span>
                <span>{formatPrice(cartTotal)}</span>
              </div>

              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>تخفیف کوپن:</span>
                  <span>- {formatPrice(discountAmount)}</span>
                </div>
              )}

              <div className="flex justify-between items-start text-slate-600">
                <div className="flex flex-col">
                  <span className="text-[#0B192C] font-medium">هزینه ارسال:</span>
                  <span className="text-[11px] text-slate-600">
                    {isPickup
                      ? "تحویل حضوری در فروشگاه ماوی"
                      : `${activeShippingOption?.name || "پست پیشتاز"} (${totalWeight.toLocaleString("fa-IR")} گرم)`}
                  </span>
                </div>
                <span className="font-bold text-[#0B192C] text-sm">
                  {isPickup ? (
                    <span className="text-emerald-700 font-bold">رایگان (۰ تومان)</span>
                  ) : shippingCost > 0 ? (
                    formatPrice(shippingCost)
                  ) : (
                    "پس از انتخاب آدرس"
                  )}
                </span>
              </div>

              <div className="flex justify-between text-base font-black text-[#0B192C] pt-3 border-t border-sky-100">
                <span>مبلغ نهایی پرداخت:</span>
                <span className="text-primary">{formatPrice(finalPayable)}</span>
              </div>
            </div>

            {/* Submit Button */}
            <Button
              type="button"
              onClick={handleCheckoutSubmit}
              disabled={isLoadingOrder || (!isPickup && (!selectedAddress || !shippingQuote))}
              aria-busy={isLoadingOrder}
              className={`w-full h-14 rounded-xl bg-primary text-white hover:bg-primary-hover text-sm md:text-base font-black transition-colors flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed ${FOCUS_RING}`}
            >
              {isLoadingOrder ? (
                <>
                  <Loader2 aria-hidden="true" className="w-5 h-5 animate-spin" />
                  در حال ثبت سفارش و اتصال به درگاه...
                </>
              ) : (
                <>
                  <ShieldCheck aria-hidden="true" className="w-5 h-5" />
                  پرداخت و ثبت نهایی سفارش
                </>
              )}
            </Button>
          </div>
        </motion.div>
      </div>
    </main>
  );
}
