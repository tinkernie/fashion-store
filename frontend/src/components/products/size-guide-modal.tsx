"use client";

import React from "react";
import { Ruler, X } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PublicSizeGuide, normalizePublicSizeGuide } from "@/lib/size-guide";

interface SizeGuideTableProps {
  sizeGuide: PublicSizeGuide | null | undefined;
  productTitle?: string;
}

export function SizeGuideTable({ sizeGuide, productTitle }: SizeGuideTableProps) {
  const normalized = normalizePublicSizeGuide(sizeGuide);
  if (!normalized) return null;

  const { sizes, measurements } = normalized;

  if (sizes.length > 0 && measurements.length === 0) {
    return (
      <div className="rounded-2xl border border-sky-100 bg-[#FAFCFE] p-4 space-y-3" dir="rtl">
        <p className="text-xs font-bold text-[#0B192C]">سایزهای تعریف‌شده در راهنما:</p>
        <div className="flex flex-wrap gap-2">
          {sizes.map((size) => (
            <span
              key={size.id}
              className="inline-flex items-center px-3 py-1.5 rounded-xl bg-white border border-sky-200 text-xs font-bold text-[#0082CA]"
            >
              {size.label}
            </span>
          ))}
        </div>
        <p className="text-xs text-[#4B6178]">
          ردیف‌های اندازه‌گیری هنوز برای این محصول تکمیل نشده‌اند.
        </p>
      </div>
    );
  }

  if (sizes.length === 0 && measurements.length > 0) {
    return (
      <div className="rounded-2xl border border-sky-100 bg-[#FAFCFE] p-4 space-y-3" dir="rtl">
        <p className="text-xs font-bold text-[#0B192C]">معیارهای اندازه‌گیری ثبت‌شده:</p>
        <ul className="space-y-1.5 text-xs text-[#0B192C]">
          {measurements.map((item) => (
            <li
              key={item.id}
              className="px-3 py-2 rounded-xl bg-white border border-sky-100 font-medium"
            >
              {item.label}
            </li>
          ))}
        </ul>
        <p className="text-xs text-[#4B6178]">
          ستون‌های سایز هنوز برای این راهنما تعریف نشده‌اند.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5" dir="rtl">
      <div className="overflow-x-auto rounded-2xl border border-sky-100 bg-white shadow-xs">
        <table className="w-full border-collapse text-xs sm:text-sm text-right">
          <caption className="sr-only">
            {productTitle ? `جدول راهنمای سایز ${productTitle}` : "جدول راهنمای سایز محصول"}
          </caption>
          <thead>
            <tr className="bg-sky-50 border-b border-sky-100">
              <th
                scope="col"
                className="sticky right-0 z-10 bg-sky-50 px-4 py-3 font-bold text-[#0B192C] border-l border-sky-100 min-w-[130px] whitespace-nowrap"
              >
                بخش اندازه
              </th>
              {sizes.map((size) => (
                <th
                  key={size.id}
                  scope="col"
                  className="px-4 py-3 text-center font-black text-[#0082CA] min-w-[80px] whitespace-nowrap"
                >
                  {size.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {measurements.map((measurement, rowIndex) => {
              const rowBg = rowIndex % 2 === 0 ? "bg-white" : "bg-[#FAFCFE]";
              return (
                <tr
                  key={measurement.id}
                  className={`${rowBg} border-b border-sky-100/70 last:border-b-0`}
                >
                  <th
                    scope="row"
                    className={`sticky right-0 z-10 ${rowBg} px-4 py-3 font-bold text-[#0B192C] border-l border-sky-100 whitespace-nowrap`}
                  >
                    {measurement.label}
                  </th>
                  {sizes.map((size) => {
                    const value = measurement.values[size.id];
                    return (
                      <td
                        key={`${measurement.id}-${size.id}`}
                        className="px-4 py-3 text-center font-medium text-[#0B192C] whitespace-nowrap"
                      >
                        {value ? (
                          <span>{value}</span>
                        ) : (
                          <span className="text-[#4B6178]" aria-label="ثبت نشده">
                            —
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {sizes.length > 4 && (
        <p className="text-[11px] text-[#4B6178] sm:hidden">
          برای مشاهده همه سایزها جدول را به چپ و راست بکشید.
        </p>
      )}
    </div>
  );
}

interface SizeGuideModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sizeGuide: PublicSizeGuide | null | undefined;
  productTitle?: string;
}

export default function SizeGuideModal({
  open,
  onOpenChange,
  sizeGuide,
  productTitle,
}: SizeGuideModalProps) {
  const normalized = normalizePublicSizeGuide(sizeGuide);
  if (!normalized) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        dir="rtl"
        className="w-[95vw] sm:max-w-2xl bg-white border border-sky-100 text-[#0B192C] p-0 overflow-hidden rounded-3xl shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 sm:px-6 sm:py-5 border-b border-sky-100 bg-[#FAFCFE]">
          <DialogHeader className="text-right space-y-1">
            <DialogTitle className="text-base sm:text-lg font-black text-[#0B192C] flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 text-[#0082CA] flex items-center justify-center shrink-0">
                <Ruler className="w-4 h-4" />
              </span>
              <span>راهنمای سایز</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-[#4B6178]">
              {productTitle
                ? `اندازه‌های دقیق برای «${productTitle}»`
                : "جدول اندازه‌گیری اختصاصی این محصول"}
            </DialogDescription>
          </DialogHeader>

          <DialogClose asChild>
            <button
              type="button"
              aria-label="بستن راهنمای سایز"
              className="w-11 h-11 rounded-xl border border-sky-200 bg-white text-[#0B192C] hover:bg-sky-50 hover:text-[#0082CA] flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0082CA]"
            >
              <X className="w-4 h-4" />
            </button>
          </DialogClose>
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-5 sm:p-6 space-y-4">
          <SizeGuideTable sizeGuide={normalized} productTitle={productTitle} />

          <p className="text-xs text-[#4B6178] leading-relaxed">
            اندازه‌ها به صورت مستقیم روی لباس قرار گرفته روی سطح صاف ثبت شده‌اند؛ ممکن است حدود ۱ تا ۲ سانتی‌متر خطای دوخت وجود داشته باشد.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
