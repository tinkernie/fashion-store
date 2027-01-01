"use client";

import React, { useState } from "react";
import {
  Truck,
  Store,
  Info,
  ChevronDown,
  ChevronUp,
  Check,
  Loader2,
  ShieldCheck,
  Clock,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import { ShippingQuoteResponse, ShippingBreakdownOption } from "@/lib/address-shipping-api";
import { formatPrice } from "@/lib/price-utils";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

interface ShippingMethodSelectorProps {
  shippingQuote: ShippingQuoteResponse | null;
  selectedMethod: string;
  onSelectMethod: (method: string) => void;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export function ShippingMethodSelector({
  shippingQuote,
  selectedMethod,
  onSelectMethod,
  isLoading = false,
  error = null,
  onRetry,
}: ShippingMethodSelectorProps) {
  const [showBreakdown, setShowBreakdown] = useState(false);

  if (isLoading) {
    return (
      <div
        role="status"
        className="bg-white border border-sky-100 rounded-2xl p-6 md:p-8 space-y-4"
      >
        <div className="flex items-center gap-3 border-b border-sky-100 pb-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <Truck aria-hidden="true" className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-xl md:text-2xl font-black text-[#0B192C]">روش و هزینه ارسال</h2>
            <p className="text-xs text-slate-600 mt-0.5">در حال استعلام تعرفه رسمی پست جمهوری اسلامی ایران...</p>
          </div>
        </div>
        <div className="py-8 flex flex-col items-center justify-center gap-3 text-slate-600 text-xs">
          <Loader2 aria-hidden="true" className="w-6 h-6 animate-spin text-primary" />
          <span>محاسبه هزینه ارسال بر اساس وزن اقلام سبد و مقصد سفارش...</span>
        </div>
      </div>
    );
  }

  // Quote failure: no rates yet, so avoid showing fake zero-cost options.
  if (error && !shippingQuote) {
    return (
      <div className="bg-white border border-sky-100 rounded-2xl p-6 md:p-8 space-y-5">
        <div className="flex items-center gap-3 border-b border-sky-100 pb-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <Truck aria-hidden="true" className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-xl md:text-2xl font-black text-[#0B192C]">روش و هزینه ارسال</h2>
            <p className="text-xs text-slate-600 mt-0.5">شیوه دریافت سفارش خود را انتخاب نمایید</p>
          </div>
        </div>

        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-rose-200 bg-rose-50/60 p-5"
        >
          <div className="flex items-start gap-3 flex-1">
            <AlertTriangle aria-hidden="true" className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-rose-800">استعلام هزینه ارسال انجام نشد</p>
              <p className="text-xs text-rose-700 leading-relaxed">{error}</p>
            </div>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className={`inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-rose-300 bg-white px-4 text-xs font-bold text-rose-700 hover:bg-rose-50 transition-colors ${FOCUS_RING}`}
            >
              <RotateCcw aria-hidden="true" className="w-4 h-4" />
              تلاش دوباره
            </button>
          )}
        </div>
      </div>
    );
  }

  // Filter out 'vizheh' if present, and ensure 'pickup' is available
  const rawOptions = shippingQuote?.options || [];
  const pishtazOption = rawOptions.find((o) => o.method === "pishtaz");
  const pickupOption = rawOptions.find((o) => o.method === "pickup") || {
    method: "pickup",
    name: "تحویل به صورت حضوری",
    name_en: "Store Pickup",
    eta_days: 0,
    zone: "store",
    base_fare: 0,
    surcharge: 0,
    surcharge_percent: 0,
    insurance: 0,
    total: 0,
    currency: "Toman",
  };

  const optionsToRender: ShippingBreakdownOption[] = [
    pishtazOption || {
      method: "pishtaz",
      name: "پیشتاز",
      name_en: "Pishtaz Express",
      eta_days: 3,
      zone: "intra",
      base_fare: 0,
      surcharge: 0,
      surcharge_percent: 0,
      insurance: 0,
      total: 0,
      currency: "Toman",
    },
    pickupOption,
  ];

  const selectedOption: ShippingBreakdownOption | undefined =
    optionsToRender.find((o) => o.method === selectedMethod) || optionsToRender[0];

  const getCleanMethodName = (opt?: { name?: string; method?: string }) => {
    if (!opt) return "";
    if (opt.method === "pickup") return "تحویل به صورت حضوری";
    return (opt.name || "").replace("بین‌شهری", "").replace("بین شهری", "").trim() || (opt.name || "");
  };

  return (
    <div className="bg-white border border-sky-100 rounded-2xl p-6 md:p-8 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-sky-100 pb-4 flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
            <Truck aria-hidden="true" className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-xl md:text-2xl font-black text-[#0B192C]">روش و هزینه ارسال</h2>
            <p className="text-xs text-slate-600 mt-0.5">شیوه دریافت سفارش خود را انتخاب نمایید</p>
          </div>
        </div>
      </div>

      {/* Methods Cards */}
      <div role="radiogroup" aria-label="روش ارسال" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {optionsToRender.map((option) => {
          const isSelected = option.method === selectedMethod;
          const isPickup = option.method === "pickup";
          const displayName = getCleanMethodName(option);

          return (
            <label
              key={option.method}
              className={`block p-5 rounded-2xl border cursor-pointer flex flex-col justify-between space-y-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 ${
                isSelected
                  ? "bg-sky-50/80 border-primary ring-2 ring-primary/30"
                  : "bg-white border-sky-200 hover:border-primary/50"
              }`}
            >
              <input
                type="radio"
                name="shipping-method"
                value={option.method}
                checked={isSelected}
                onChange={() => onSelectMethod(option.method)}
                className="sr-only"
              />

              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    {isPickup ? (
                      <Store aria-hidden="true" className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Truck aria-hidden="true" className="w-4 h-4 text-primary shrink-0" />
                    )}
                    <span className="text-sm font-black text-[#0B192C]">
                      {displayName}
                    </span>
                    {isPickup ? (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                        دریافت در فروشگاه
                      </span>
                    ) : (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-sky-100 text-primary font-bold">
                        ارسال پستی
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">
                    {isPickup
                      ? "تحویل حضوری در شعبه ماوی، بدون نیاز به آدرس پستی"
                      : `مدت زمان تقریبی تحویل: ${option.eta_days.toLocaleString("fa-IR")} روز کاری`}
                  </p>
                </div>

                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 items-center justify-center rounded-full border-2 shrink-0 transition-colors ${
                    isSelected
                      ? "border-primary bg-primary text-white"
                      : "border-sky-300 bg-white"
                  }`}
                >
                  {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
              </div>

              <div className="pt-3 border-t border-sky-100 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-600">هزینه نهایی ارسال:</span>
                <span
                  className={`text-base font-black ${
                    isPickup ? "text-emerald-700" : "text-primary"
                  }`}
                >
                  {isPickup
                    ? "رایگان (۰ تومان)"
                    : option.total > 0
                    ? formatPrice(option.total)
                    : "وابسته به آدرس"}
                </span>
              </div>
            </label>
          );
        })}
      </div>

      {/* Itemized Tariff Breakdown (Postal Pishtaz only) */}
      {selectedMethod === "pishtaz" && selectedOption && selectedOption.total > 0 && (
        <div className="border border-sky-100 rounded-2xl bg-sky-50/40 p-2 space-y-2">
          <button
            type="button"
            aria-expanded={showBreakdown}
            aria-controls="shipping-breakdown-panel"
            onClick={() => setShowBreakdown(!showBreakdown)}
            className={`w-full min-h-11 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-xs font-bold text-slate-700 hover:text-primary transition-colors ${FOCUS_RING}`}
          >
            <span className="flex items-center gap-1.5">
              <Info aria-hidden="true" className="w-3.5 h-3.5 text-primary" />
              مشاهده ریز محاسبات تعرفه پستی ({getCleanMethodName(selectedOption)})
            </span>
            {showBreakdown ? (
              <ChevronUp aria-hidden="true" className="w-4 h-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown aria-hidden="true" className="w-4 h-4 text-slate-500 shrink-0" />
            )}
          </button>

          {showBreakdown && (
            <div
              id="shipping-breakdown-panel"
              className="px-3 pb-3 pt-3 border-t border-sky-200/60 space-y-2 text-xs text-slate-600"
            >
              <div className="flex justify-between items-center">
                <span>کرایه پایه مرسوله (وزن و مسافت):</span>
                <span className="font-bold text-slate-800">
                  {formatPrice(selectedOption.base_fare)}
                </span>
              </div>

              {selectedOption.surcharge > 0 && (
                <div className="flex justify-between items-center">
                  <span>
                    اضافه بهای مقصد ({selectedOption.surcharge_percent.toLocaleString("fa-IR")}٪
                    سرفصل ۶):
                  </span>
                  <span className="font-bold text-slate-800">
                    {formatPrice(selectedOption.surcharge)}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center">
                <span className="flex items-center gap-1">
                  <ShieldCheck aria-hidden="true" className="w-3.5 h-3.5 text-emerald-700" />
                  بیمه تعهد و غرامت کالا (سرفصل ۷):
                </span>
                <span className="font-bold text-slate-800">
                  {formatPrice(selectedOption.insurance)}
                </span>
              </div>

              <div className="pt-2 border-t border-sky-200 flex justify-between items-center text-slate-900 font-black">
                <span>جمع کل هزینه ارسال مرسوله:</span>
                <span className="text-sm text-primary">
                  {formatPrice(selectedOption.total)}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* In-Person Pickup Info Note */}
      {selectedMethod === "pickup" && (
        <div className="border border-emerald-100 rounded-2xl bg-emerald-50/50 p-4 flex items-start gap-3 text-xs text-slate-700">
          <Store aria-hidden="true" className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-bold text-slate-900 block">شرایط تحویل حضوری در فروشگاه ماوی:</span>
            <p className="text-slate-700 leading-relaxed font-medium">
              نشانی فروشگاه: زنجان، قیدار، خیابان امام، روبروی تالار صدف، پوشاک ماوی
            </p>
            <div className="flex items-center gap-2 text-[11px] text-slate-600 pt-1">
              <Clock aria-hidden="true" className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>ساعات کاری: همه روزه از ساعت ۱۰:۰۰ الی ۲۱:۰۰. نیازی به ثبت آدرس پستی وجود ندارد.</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
