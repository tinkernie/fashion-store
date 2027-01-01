"use client";

import { Suspense, useEffect, useState, useCallback } from "react";
import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  ShoppingBag,
  ArrowRight,
  CreditCard,
  Clock,
  PhoneCall,
  Loader2,
  ShieldCheck,
  Package,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { HoneycombLoader } from "@/components/ui/honeycomb-loader";
import { api } from "@/lib/api";
import { getApiErrorMessage } from "@/lib/error-utils";
import { formatPrice } from "@/lib/price-utils";
import { useCart } from "@/store/cart";
import { toast } from "sonner";
import type { AuthoritativeOrder, PaymentInitiateResponse } from "@/lib/payment-types";

const EASE: [number, number, number, number] = [0.23, 1, 0.32, 1];

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

const PRIMARY_BTN = `w-full sm:flex-1 h-12 rounded-xl bg-primary text-white font-black hover:bg-primary-hover transition-colors ${FOCUS_RING}`;
const OUTLINE_BTN = `w-full sm:flex-1 h-12 rounded-xl border-sky-200 bg-white hover:bg-sky-50 text-slate-800 font-bold ${FOCUS_RING}`;

const TONE_TILE = {
  emerald: "bg-emerald-50 border-emerald-200 text-emerald-700",
  amber: "bg-amber-50 border-amber-200 text-amber-800",
  rose: "bg-rose-50 border-rose-200 text-rose-700",
  teal: "bg-teal-50 border-teal-200 text-teal-700",
} as const;

type Tone = keyof typeof TONE_TILE;

function ResultCard({
  tone,
  icon,
  title,
  description,
  children,
}: {
  tone: Tone;
  icon: ReactNode;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <div className="min-h-screen bg-background text-foreground pt-32 pb-24 px-4 sm:px-6 lg:px-8" dir="rtl">
      <div className="max-w-2xl mx-auto">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: reduceMotion ? 0 : 0.25, ease: EASE }}
          className="bg-white border border-sky-100 rounded-2xl p-8 md:p-10 text-center space-y-6"
        >
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: reduceMotion ? 0 : 0.25, delay: reduceMotion ? 0 : 0.08, ease: EASE }}
            className={`w-20 h-20 border rounded-2xl flex items-center justify-center mx-auto ${TONE_TILE[tone]}`}
          >
            {icon}
          </motion.div>

          <div className="space-y-2">
            <h1 className="text-2xl md:text-3xl font-black text-slate-900">{title}</h1>
            {description && (
              <p className="text-xs md:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                {description}
              </p>
            )}
          </div>

          {children}
        </motion.div>
      </div>
    </div>
  );
}

function InfoRows({ children, tone = "sky" }: { children: ReactNode; tone?: "sky" | "amber" | "rose" }) {
  const surface =
    tone === "amber"
      ? "bg-amber-50/50 border-amber-200/70 divide-amber-200/50"
      : tone === "rose"
      ? "bg-rose-50/40 border-rose-200/60 divide-rose-200/50"
      : "bg-sky-50/50 border-sky-100 divide-sky-100";
  return (
    <dl className={`border rounded-2xl p-5 text-start space-y-3.5 text-xs divide-y ${surface}`}>
      {children}
    </dl>
  );
}

function InfoRow({
  label,
  icon,
  children,
}: {
  label: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex justify-between items-center gap-3 pt-3 first:pt-0">
      <dt className="text-slate-600 flex items-center gap-1.5 shrink-0">
        {icon}
        {label}
      </dt>
      <dd className="min-w-0 text-end">{children}</dd>
    </div>
  );
}

function PaymentResultContent() {
  const searchParams = useSearchParams();

  // URL Query Parameters returned by PaymentCallbackResultView
  const orderNumber = searchParams.get("order") || "";
  const refCode = searchParams.get("ref") || "";
  const urlStatus = searchParams.get("status") || "";

  const [isLoadingOrder, setIsLoadingOrder] = useState<boolean>(() => Boolean(orderNumber));
  const [orderData, setOrderData] = useState<AuthoritativeOrder | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState<boolean>(false);

  const clearCart = useCart((state) => state.clearCart);

  // Authoritative Backend Verification: Fetch live order record
  const verifyOrderWithBackend = useCallback(async (orderNum: string) => {
    setIsLoadingOrder(true);
    setFetchError(null);
    try {
      const res = await api.get<AuthoritativeOrder>(`/api/orders/${encodeURIComponent(orderNum)}/`);
      const order = res.data;
      setOrderData(order);

      // Only purge client cart when backend authoritatively confirms payment
      if (
        order.status === "paid" ||
        order.status === "packing" ||
        order.status === "shipping" ||
        order.status === "delivered"
      ) {
        try {
          await clearCart();
        } catch (e) {
          console.error("Error clearing cart on confirmed payment:", e);
        }
      }
    } catch (err: unknown) {
      console.error("Error verifying order with backend:", err);
      setFetchError(getApiErrorMessage(err, "خطا در تایید وضعیت سفارش از سرور"));
    } finally {
      setIsLoadingOrder(false);
    }
  }, [clearCart]);

  useEffect(() => {
    if (!orderNumber) {
      return;
    }

    let ignore = false;
    async function loadOrder() {
      try {
        const res = await api.get<AuthoritativeOrder>(`/api/orders/${encodeURIComponent(orderNumber)}/`);
        if (!ignore) {
          const order = res.data;
          setOrderData(order);

          if (
            order.status === "paid" ||
            order.status === "packing" ||
            order.status === "shipping" ||
            order.status === "delivered"
          ) {
            try {
              await clearCart();
            } catch (e) {
              console.error("Error clearing cart on confirmed payment:", e);
            }
          }
        }
      } catch (err: unknown) {
        if (!ignore) {
          console.error("Error verifying order with backend:", err);
          setFetchError(getApiErrorMessage(err, "خطا در تایید وضعیت سفارش از سرور"));
        }
      } finally {
        if (!ignore) {
          setIsLoadingOrder(false);
        }
      }
    }

    loadOrder();

    return () => {
      ignore = true;
    };
  }, [orderNumber, clearCart]);

  // Re-initiate payment flow on the existing order (only allowed for pending / awaiting_payment)
  const handleRetryPayment = async () => {
    if (!orderData?.id) {
      toast.error("شناسه سفارش جهت پرداخت مجدد یافت نشد.");
      return;
    }
    setIsRetrying(true);
    try {
      toast.loading("در حال آماده‌سازی درگاه پرداخت بانکی...");
      const res = await api.post<PaymentInitiateResponse>("/api/payments/initiate/", {
        order_id: orderData.id,
        gateway: "zarinpal",
      });

      const payData = res.data;
      if (payData.redirect_url) {
        window.location.href = payData.redirect_url;
        return;
      }

      if (payData.status === "succeeded") {
        await clearCart();
        toast.success("سفارش با موفقیت تسویه گردید.");
        verifyOrderWithBackend(orderData.order_number);
        return;
      }

      toast.error("دریافت آدرس درگاه پرداخت با خطا مواجه شد.");
    } catch (err: unknown) {
      console.error("Payment retry failed:", err);
      toast.error(getApiErrorMessage(err, "خطا در ارتباط با درگاه پرداخت"));
    } finally {
      setIsRetrying(false);
    }
  };

  // 1. Loading State
  if (isLoadingOrder) {
    return (
      <div className="min-h-screen bg-background text-foreground pt-36 pb-24 px-4 flex flex-col items-center justify-center" dir="rtl">
        <HoneycombLoader />
        <p role="status" className="mt-6 text-sm font-bold text-slate-600">
          در حال بررسی و تایید نهایی تراکنش از سرور...
        </p>
      </div>
    );
  }

  const orderNumberCell = orderData ? (
    <span className="font-mono font-bold text-slate-900 text-sm break-all" dir="ltr">
      {orderData.order_number}
    </span>
  ) : null;

  // 2. PAYMENT CONFIRMED (paid, packing, shipping, delivered)
  if (
    orderData &&
    (orderData.status === "paid" ||
      orderData.status === "packing" ||
      orderData.status === "shipping" ||
      orderData.status === "delivered")
  ) {
    return (
      <ResultCard
        tone="emerald"
        icon={<CheckCircle2 aria-hidden="true" className="w-10 h-10" />}
        title="پرداخت با موفقیت انجام شد"
        description="سفارش شما با موفقیت ثبت و پرداخت گردید و جهت آماده‌سازی و ارسال به واحد انبارداری تحویل داده شد."
      >
        <InfoRows>
          <InfoRow
            label="شماره پیگیری سفارش:"
            icon={<Package aria-hidden="true" className="w-4 h-4 text-primary" />}
          >
            {orderNumberCell}
          </InfoRow>

          {refCode && (
            <InfoRow
              label="کد رهگیری تراکنش بانکی:"
              icon={<ShieldCheck aria-hidden="true" className="w-4 h-4 text-emerald-700" />}
            >
              <span className="font-mono font-bold text-primary break-all" dir="ltr">
                {refCode}
              </span>
            </InfoRow>
          )}

          <InfoRow
            label="مبلغ پرداخت شده:"
            icon={<CreditCard aria-hidden="true" className="w-4 h-4 text-slate-500" />}
          >
            <span className="font-bold text-slate-900 text-sm">{formatPrice(orderData.total)}</span>
          </InfoRow>

          <InfoRow
            label="وضعیت سفارش:"
            icon={<Clock aria-hidden="true" className="w-4 h-4 text-slate-500" />}
          >
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
              پرداخت تایید شده
            </span>
          </InfoRow>
        </InfoRows>

        <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
          <Link
            href="/profile"
            className={`${PRIMARY_BTN} flex items-center justify-center gap-2 text-sm`}
          >
            <ShoppingBag aria-hidden="true" className="w-4 h-4" />
            مشاهده سفارشات من
          </Link>
          <Link
            href="/"
            className={`${OUTLINE_BTN} flex items-center justify-center gap-2 text-sm`}
          >
            <ArrowRight aria-hidden="true" className="w-4 h-4" />
            ادامه خرید از فروشگاه
          </Link>
        </div>
      </ResultCard>
    );
  }

  // 3. PENDING / AWAITING PAYMENT (Retry payment ONLY shown here)
  if (orderData && (orderData.status === "pending" || orderData.status === "awaiting_payment")) {
    return (
      <ResultCard
        tone="amber"
        icon={<Clock aria-hidden="true" className="w-10 h-10" />}
        title="در انتظار تکمیل پرداخت"
        description="تراکنش توسط درگاه بانکی تایید نشد یا فرآیند پرداخت ناتمام ماند. سفارش شما ثبت شده است و می‌توانید هم‌اکنون هزینه آن را پرداخت نمایید."
      >
        <InfoRows tone="amber">
          <InfoRow label="شماره سفارش:">{orderNumberCell}</InfoRow>
          <InfoRow label="مبلغ قابل پرداخت:">
            <span className="font-bold text-slate-900">{formatPrice(orderData.total)}</span>
          </InfoRow>
          <InfoRow label="وضعیت فعلی:">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
              در انتظار پرداخت
            </span>
          </InfoRow>
        </InfoRows>

        <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
          <Button
            type="button"
            onClick={handleRetryPayment}
            disabled={isRetrying}
            aria-busy={isRetrying}
            className="w-full sm:flex-1 h-12 rounded-xl bg-primary text-white font-black hover:bg-primary-hover transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isRetrying ? (
              <>
                <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                در حال اتصال به درگاه...
              </>
            ) : (
              <>
                <RotateCcw aria-hidden="true" className="w-4 h-4" />
                پرداخت مجدد همین سفارش
              </>
            )}
          </Button>

          <Link
            href="/profile"
            className={`${OUTLINE_BTN} flex items-center justify-center gap-2 text-sm`}
          >
            <ShoppingBag aria-hidden="true" className="w-4 h-4" />
            مشاهده سفارش در پنل
          </Link>
        </div>
      </ResultCard>
    );
  }

  // 4. CANCELLED STATE
  if (orderData && orderData.status === "cancelled") {
    return (
      <ResultCard
        tone="rose"
        icon={<AlertTriangle aria-hidden="true" className="w-10 h-10" />}
        title="این سفارش لغو شده است"
        description={`سفارش شماره ${orderData.order_number} لغو گردیده و امکان پرداخت مجدد آن وجود ندارد.`}
      >
        <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
          <Link href="/profile" className={`${PRIMARY_BTN} flex items-center justify-center text-sm`}>
            مشاهده سفارشات من
          </Link>
          <Link href="/" className={`${OUTLINE_BTN} flex items-center justify-center text-sm`}>
            ادامه خرید از فروشگاه
          </Link>
        </div>
      </ResultCard>
    );
  }

  // 5. RETURNED STATE
  if (orderData && orderData.status === "returned") {
    return (
      <ResultCard
        tone="amber"
        icon={<RotateCcw aria-hidden="true" className="w-10 h-10" />}
        title="سفارش مرجوع شده است"
        description={`سفارش شماره ${orderData.order_number} مرجوع گردیده است.`}
      >
        <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
          <Link href="/profile" className={`${PRIMARY_BTN} flex items-center justify-center text-sm`}>
            مشاهده سفارشات من
          </Link>
          <Link href="/" className={`${OUTLINE_BTN} flex items-center justify-center text-sm`}>
            ادامه خرید از فروشگاه
          </Link>
        </div>
      </ResultCard>
    );
  }

  // 6. REFUNDED STATE
  if (orderData && orderData.status === "refunded") {
    return (
      <ResultCard
        tone="teal"
        icon={<RotateCcw aria-hidden="true" className="w-10 h-10" />}
        title="مبلغ سفارش مسترد گردیده است"
        description={`مبلغ سفارش شماره ${orderData.order_number} به حساب شما عودت داده شد.`}
      >
        <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
          <Link href="/profile" className={`${PRIMARY_BTN} flex items-center justify-center text-sm`}>
            مشاهده سفارشات من
          </Link>
          <Link href="/" className={`${OUTLINE_BTN} flex items-center justify-center text-sm`}>
            ادامه خرید از فروشگاه
          </Link>
        </div>
      </ResultCard>
    );
  }

  // 7. ERROR / INVALID GATEWAY / UNRESOLVED ORDER STATE
  const errorTitle =
    urlStatus === "invalid_gateway"
      ? "درگاه پرداخت نامعتبر"
      : urlStatus === "error"
      ? "خطا در پردازش اطلاعات پرداخت"
      : "عدم تایید پرداخت سفارش";

  const errorDescription =
    urlStatus === "invalid_gateway"
      ? "درگاه پرداخت انتخاب‌شده در سیستم معتبر نمی‌باشد. لطفاً با پشتیبانی تماس حاصل نمایید."
      : urlStatus === "error"
      ? "در فرآیند اعتبارسنجی پرداخت بانکی خطایی رخ داده است. در صورت کسر وجه ظرف ۷۲ ساعت توسط بانک عودت می‌گردد."
      : fetchError ||
        "اطلاعات تایید تراکنش دریافت نشد یا ارتباط با سرور برقرار نگردید. لطفاً حساب کاربری خود را بررسی نمایید.";

  return (
    <ResultCard
      tone="rose"
      icon={<AlertTriangle aria-hidden="true" className="w-10 h-10" />}
      title={errorTitle}
      description={errorDescription}
    >
      {orderNumber && (
        <InfoRows tone="rose">
          <InfoRow label="شماره سفارش:">
            <span className="font-mono font-bold text-slate-900 break-all" dir="ltr">
              {orderNumber}
            </span>
          </InfoRow>
        </InfoRows>
      )}

      {/* No retry button here: retry is strictly for pending / awaiting_payment */}
      <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
        <Link
          href="/profile"
          className={`${PRIMARY_BTN} flex items-center justify-center gap-2 text-sm`}
        >
          <ShoppingBag aria-hidden="true" className="w-4 h-4" />
          مشاهده سفارشات من
        </Link>
        <Link
          href="/contact"
          className={`${OUTLINE_BTN} flex items-center justify-center gap-2 text-sm`}
        >
          <PhoneCall aria-hidden="true" className="w-4 h-4" />
          تماس با پشتیبانی
        </Link>
      </div>
    </ResultCard>
  );
}

export default function PaymentResultPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background pt-36 pb-24 px-4 flex items-center justify-center" dir="rtl">
          <HoneycombLoader />
        </div>
      }
    >
      <PaymentResultContent />
    </Suspense>
  );
}
