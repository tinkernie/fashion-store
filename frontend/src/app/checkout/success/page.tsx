"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, ShoppingBag, User, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HoneycombLoader } from "@/components/ui/honeycomb-loader";
import { formatPrice, toPersianDigits } from "@/lib/price-utils";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

function SuccessContent() {
  const searchParams = useSearchParams();
  const reduceMotion = useReducedMotion();

  const orderId = searchParams.get("order_id")?.trim() || "";
  const refCode = searchParams.get("ref")?.trim() || "";
  const amountParam = searchParams.get("amount");
  const amount = amountParam && Number.isFinite(parseFloat(amountParam)) ? parseFloat(amountParam) : null;

  if (!orderId) {
    return (
      <div className="min-h-screen bg-background text-foreground pt-32 pb-24 px-4 sm:px-6 lg:px-8" dir="rtl">
        <div className="max-w-2xl mx-auto">
          <div className="bg-white border border-sky-100 rounded-2xl p-8 md:p-10 text-center space-y-5">
            <div
              aria-hidden="true"
              className="w-16 h-16 bg-sky-50 text-primary rounded-xl flex items-center justify-center mx-auto border border-sky-100"
            >
              <ReceiptText className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl md:text-2xl font-black text-[#0B192C]">سفارش مشخص نیست</h1>
              <p className="text-xs md:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                شماره سفارش در این نشانی موجود نیست. برای مشاهده وضعیت سفارش‌ها به حساب کاربری خود مراجعه کنید.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Button
                asChild
                className={`w-full sm:w-auto min-h-11 px-6 rounded-xl bg-primary text-white font-bold hover:bg-primary-hover ${FOCUS_RING}`}
              >
                <Link href="/profile" className="flex items-center justify-center gap-2">
                  <User aria-hidden="true" className="w-4 h-4" />
                  سفارش‌های من
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className={`w-full sm:w-auto min-h-11 px-6 rounded-xl border-sky-200 bg-white hover:bg-sky-50 text-slate-800 font-bold ${FOCUS_RING}`}
              >
                <Link href="/products" className="flex items-center justify-center gap-2">
                  <ShoppingBag aria-hidden="true" className="w-4 h-4" />
                  بازگشت به فروشگاه
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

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
            className="w-20 h-20 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-center mx-auto text-emerald-700"
          >
            <CheckCircle2 aria-hidden="true" className="w-10 h-10" />
          </motion.div>

          <div className="space-y-2">
            <h1 className="text-2xl md:text-3xl font-black text-[#0B192C]">پرداخت با موفقیت انجام شد</h1>
            <p className="text-xs md:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              سفارش شما ثبت شد و برای آماده‌سازی و ارسال به واحد انبار تحویل داده شد.
            </p>
          </div>

          <dl className="bg-sky-50/50 border border-sky-100 rounded-2xl p-5 divide-y divide-sky-100 text-xs">
            <div className="flex justify-between items-center gap-3 pb-3">
              <dt className="text-slate-600 shrink-0">شماره پیگیری سفارش:</dt>
              <dd className="font-mono font-bold text-[#0B192C] text-sm break-all text-end">{orderId}</dd>
            </div>

            {refCode && (
              <div className="flex justify-between items-center gap-3 py-3">
                <dt className="text-slate-600 shrink-0">کد رهگیری بانکی / تراکنش:</dt>
                <dd className="font-mono font-bold text-primary break-all text-end">{refCode}</dd>
              </div>
            )}

            {amount !== null && (
              <div className="flex justify-between items-center gap-3 py-3">
                <dt className="text-slate-600 shrink-0">مبلغ پرداخت شده:</dt>
                <dd className="font-bold text-[#0B192C]">{formatPrice(amount)}</dd>
              </div>
            )}

            <div className="flex justify-between items-center gap-3 py-3">
              <dt className="text-slate-600 shrink-0">زمان تحویل تقریبی:</dt>
              <dd className="font-bold text-slate-700">۲ الی ۴ روز کاری (پست پیشتاز)</dd>
            </div>

            <div className="flex justify-between items-center gap-3 pt-3">
              <dt className="text-slate-600 shrink-0">وضعیت سفارش:</dt>
              <dd className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                در انتظار بسته‌بندی و ارسال
              </dd>
            </div>
          </dl>

          <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
            <Button
              asChild
              className={`w-full sm:flex-1 h-12 rounded-xl bg-primary text-white font-bold hover:bg-primary-hover ${FOCUS_RING}`}
            >
              <Link href="/profile" className="flex items-center justify-center gap-2">
                <User aria-hidden="true" className="w-4 h-4" />
                پیگیری سفارش در حساب کاربری
              </Link>
            </Button>

            <Button
              asChild
              variant="outline"
              className={`w-full sm:flex-1 h-12 rounded-xl border-sky-200 bg-white hover:bg-sky-50 text-slate-800 font-bold ${FOCUS_RING}`}
            >
              <Link href="/products" className="flex items-center justify-center gap-2">
                <ShoppingBag aria-hidden="true" className="w-4 h-4" />
                بازگشت به فروشگاه
              </Link>
            </Button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center text-foreground" dir="rtl">
          <HoneycombLoader size="default" text="در حال بررسی وضعیت پرداخت..." />
        </div>
      }
    >
      <SuccessContent />
    </Suspense>
  );
}
