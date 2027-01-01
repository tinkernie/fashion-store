"use client";

import { Suspense, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  RotateCcw,
  Loader2,
  CreditCard,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { getApiErrorMessage } from "@/lib/error-utils";
import { HoneycombLoader } from "@/components/ui/honeycomb-loader";
import { PaymentInitiateResponse } from "@/lib/payment-types";
import { toPersianDigits } from "@/lib/price-utils";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

function FailedContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reduceMotion = useReducedMotion();
  const orderId = searchParams.get("order_id")?.trim() || "";
  const hasOrderId = Boolean(orderId);
  const rawError = searchParams.get("error");
  const errorMessage = rawError
    ? getApiErrorMessage(rawError)
    : "تراکنش توسط کاربر لغو شد یا خطایی در ارتباط با درگاه بانکی رخ داد.";

  const [isRetrying, setIsRetrying] = useState(false);

  const handleRetryPayment = async () => {
    if (!hasOrderId) {
      router.push("/checkout");
      return;
    }
    setIsRetrying(true);
    try {
      const res = await api.post<PaymentInitiateResponse>("/api/payments/initiate/", {
        order_id: orderId,
        gateway: "zarinpal",
      });

      const payData = res.data;
      if (payData?.redirect_url) {
        window.location.href = payData.redirect_url;
        return;
      }

      if (payData?.status === "succeeded") {
        toast.success("سفارش با موفقیت تسویه گردید.");
        router.push(`/payment-result?order=${encodeURIComponent(orderId)}&status=succeeded`);
        return;
      }

      toast.error("آدرس درگاه پرداخت دریافت نشد.");
    } catch (err: unknown) {
      console.error("Payment retry failed:", err);
      toast.error(getApiErrorMessage(err, "خطا در اتصال به درگاه پرداخت"));
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground pt-32 pb-24 px-4 sm:px-6 lg:px-8" dir="rtl">
      <div className="max-w-2xl mx-auto">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: reduceMotion ? 0 : 0.25, ease: [0.23, 1, 0.32, 1] }}
          className="bg-white border border-sky-100 rounded-2xl p-8 md:p-10 text-center space-y-6"
        >
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: reduceMotion ? 0 : 0.25, delay: reduceMotion ? 0 : 0.08, ease: [0.23, 1, 0.32, 1] }}
            className="w-20 h-20 bg-rose-50 border border-rose-200 rounded-2xl flex items-center justify-center mx-auto text-rose-600"
          >
            <AlertTriangle aria-hidden="true" className="w-10 h-10" />
          </motion.div>

          <div className="space-y-2">
            <h1 className="text-2xl md:text-3xl font-black text-[#0B192C]">پرداخت ناموفق بود</h1>
            <p className="text-xs md:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              پرداخت شما تکمیل نشد. اگر مبلغی از حساب شما کسر شده است، ظرف ۷۲ ساعت آینده توسط بانک عودت داده خواهد شد.
            </p>
          </div>

          <dl className="bg-rose-50/40 border border-rose-100 rounded-2xl p-5 divide-y divide-rose-100/60 text-xs text-start">
            <div className="flex justify-between items-center gap-3 pb-3">
              <dt className="text-slate-600 shrink-0">شماره سفارش:</dt>
              <dd className="flex items-center gap-2 min-w-0">
                <span className="font-mono font-bold text-[#0B192C] break-all">
                  {hasOrderId ? orderId : "ثبت نشده"}
                </span>
                {hasOrderId && (
                  <span className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border bg-white text-slate-700 border-slate-200">
                    در انتظار پرداخت
                  </span>
                )}
              </dd>
            </div>

            <div className="flex justify-between items-center gap-3 pt-3">
              <dt className="text-slate-600 shrink-0">علت خطا:</dt>
              <dd className="text-rose-700 font-bold text-end">{errorMessage}</dd>
            </div>
          </dl>

          <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
            {hasOrderId ? (
              <Button
                type="button"
                onClick={handleRetryPayment}
                disabled={isRetrying}
                aria-busy={isRetrying}
                className={`w-full sm:flex-1 h-12 rounded-xl bg-primary text-white font-bold hover:bg-primary-hover transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${FOCUS_RING}`}
              >
                {isRetrying ? (
                  <>
                    <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                    <span>در حال اتصال به درگاه...</span>
                  </>
                ) : (
                  <>
                    <CreditCard aria-hidden="true" className="w-4 h-4" />
                    <span>پرداخت همین سفارش</span>
                  </>
                )}
              </Button>
            ) : (
              <Button
                asChild
                className={`w-full sm:flex-1 h-12 rounded-xl bg-primary text-white font-bold hover:bg-primary-hover ${FOCUS_RING}`}
              >
                <Link href="/checkout" className="flex items-center justify-center gap-2">
                  <RotateCcw aria-hidden="true" className="w-4 h-4" />
                  <span>تلاش مجدد جهت پرداخت</span>
                </Link>
              </Button>
            )}

            <Button
              asChild
              variant="outline"
              className={`w-full sm:flex-1 h-12 rounded-xl border-sky-200 bg-white hover:bg-sky-50 text-slate-800 font-bold ${FOCUS_RING}`}
            >
              <Link href="/profile" className="flex items-center justify-center gap-2">
                <User aria-hidden="true" className="w-4 h-4" />
                <span>پیگیری در پنل کاربری</span>
              </Link>
            </Button>
          </div>

          {hasOrderId && (
            <p className="text-[11px] text-slate-600">
              شماره سفارش{" "}
              <span className="font-mono font-bold text-slate-700" dir="ltr">
                {toPersianDigits(orderId)}
              </span>{" "}
              را برای پیگیری نزد خود نگه دارید.
            </p>
          )}
        </motion.div>
      </div>
    </div>
  );
}

export default function CheckoutFailedPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center text-foreground" dir="rtl">
          <HoneycombLoader size="default" text="در حال بررسی وضعیت تراکنش..." />
        </div>
      }
    >
      <FailedContent />
    </Suspense>
  );
}
