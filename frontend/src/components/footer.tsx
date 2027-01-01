"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { MapPin, Phone, Mail } from "lucide-react";
import { MaviWordmark } from "@/components/ui/mavi-wordmark";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B192C] rounded-md";

const QUICK_LINKS = [
  { href: "/women", label: "فروش ویژه" },
  { href: "/women", label: "جدیدترین محصولات" },
  { href: "/women", label: "پرفروش‌ترین‌ها" },
  { href: "/blog", label: "وبلاگ و مجله مد" },
  { href: "/about", label: "درباره ما" },
  { href: "/contact", label: "تماس با ما" },
  { href: "/pages/terms", label: "قوانین و مقررات" },
];

export default function Footer() {
  const [hasEnamadError, setHasEnamadError] = useState(false);
  const isProduction = useSyncExternalStore(
    () => () => {},
    () => window.location.hostname === "maviposh.com" || window.location.hostname === "www.maviposh.com",
    () => false
  );

  const enamadSrc = isProduction && !hasEnamadError
    ? "https://trustseal.enamad.ir/logo.aspx?id=8347882&Code=1Yev5tmcIPdMjoXc7qvOUYCpFiei0NRw"
    : "/images/enamad.png";

  return (
    <footer className="bg-[#0B192C] text-white border-t border-sky-900/50 pt-16 sm:pt-20 pb-28 md:pb-12 px-4 sm:px-6 mt-6 sm:mt-10">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-8 mb-16">

          {/* Column 1: Brand & Contact */}
          <div className="md:col-span-6 lg:col-span-6 flex flex-col space-y-6">
            <Link href="/" className={`flex items-center gap-3 text-white hover:text-sky-200 transition-colors w-fit ${FOCUS_RING}`}>
              <MaviWordmark className="h-7 sm:h-8 w-auto text-white" aria-hidden="true" />
              <span className="text-sm font-bold text-sky-300">ماوی</span>
            </Link>
            <p className="text-sky-100/85 text-sm leading-relaxed max-w-lg">
              فروشگاه تخصصی مد و پوشاک فاخر ماوی (MAVI)؛ پیشرو در ارائه جدیدترین طراحی‌های مدرن و متریال‌های باکیفیت جهانی.
            </p>

            <div className="flex flex-col space-y-4 pt-2">
              <div className="flex items-start gap-3 text-sky-100/90">
                <div className="w-8 h-8 rounded-lg bg-white/10 text-[#5CAFE7] flex items-center justify-center shrink-0 mt-0.5">
                  <MapPin aria-hidden="true" className="w-4 h-4" />
                </div>
                <span className="text-sm leading-relaxed font-medium">
                  زنجان - قیدار - خیابان امام - روبروی تالار صدف - پوشاک ماوی
                </span>
              </div>
              <div className="flex items-center gap-3 text-sky-100/90">
                <div className="w-8 h-8 rounded-lg bg-white/10 text-[#5CAFE7] flex items-center justify-center shrink-0">
                  <Phone aria-hidden="true" className="w-4 h-4" />
                </div>
                <a
                  href="tel:09355880027"
                  className={`text-sm font-sans hover:text-white transition-colors inline-flex items-center min-h-11 ${FOCUS_RING}`}
                  dir="ltr"
                >
                  ۰۹۳۵ ۵۸۸ ۰۰۲۷
                </a>
              </div>
              <div className="flex items-center gap-3 text-sky-100/90">
                <div className="w-8 h-8 rounded-lg bg-white/10 text-[#5CAFE7] flex items-center justify-center shrink-0">
                  <Mail aria-hidden="true" className="w-4 h-4" />
                </div>
                <a
                  href="mailto:support@mavi.ir"
                  className={`text-sm font-sans hover:text-white transition-colors inline-flex items-center min-h-11 ${FOCUS_RING}`}
                  dir="ltr"
                >
                  support@mavi.ir
                </a>
              </div>
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div className="md:col-span-3 lg:col-span-3 flex flex-col space-y-6">
            <h3 className="text-lg font-bold text-white border-b border-sky-800/60 pb-2 inline-block w-fit">دسترسی سریع</h3>
            <nav aria-label="دسترسی سریع" className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-y-1 text-sm text-sky-100/85">
              {QUICK_LINKS.map((link) => (
                <Link
                  key={link.label}
                  href={link.href}
                  className={`inline-flex items-center min-h-11 hover:text-white underline-offset-4 hover:underline transition-colors w-fit ${FOCUS_RING}`}
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>

          {/* Column 3: Trust Badges */}
          <div className="md:col-span-3 lg:col-span-3 flex flex-col space-y-6">
            <h3 className="text-lg font-bold text-white border-b border-sky-800/60 pb-2 inline-block w-fit">نماد اعتماد</h3>
            <p className="text-xs text-sky-100/80 leading-relaxed">
              خرید امن و تضمین‌شده با نماد رسمی اعتماد الکترونیکی کسب‌وکارهای اینترنتی.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <div className="bg-white rounded-2xl p-3 border border-sky-100/30 flex items-center justify-center">
                <a
                  referrerPolicy="origin"
                  target="_blank"
                  rel="noopener noreferrer"
                  href="https://trustseal.enamad.ir/?id=8347882&Code=1Yev5tmcIPdMjoXc7qvOUYCpFiei0NRw"
                  title="نماد اعتماد الکترونیکی ماوی"
                  className="block cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    referrerPolicy="origin"
                    src={enamadSrc}
                    onError={() => setHasEnamadError(true)}
                    alt="نماد اعتماد الکترونیکی ماوی"
                    width={96}
                    height={96}
                    className="w-20 h-20 sm:w-24 sm:h-24 object-contain"
                  />
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="flex flex-col md:flex-row items-center justify-between pt-8 border-t border-sky-900/60 gap-4 text-sky-100/75">
          <p className="text-xs font-sans">
            © 2026 MAVI (ماوی). All rights reserved.
          </p>
          <div className="text-xs text-sky-100/75 font-medium">
            <span>ساخته شده توسط </span>
            <span className="text-sky-100 font-bold">besporman</span>
          </div>
          <div className="flex items-center gap-1 text-sky-100/80">
            <a
              href="https://instagram.com/Mavi_posh"
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex h-11 w-11 items-center justify-center hover:text-white transition-colors ${FOCUS_RING}`}
              aria-label="صفحه اینستاگرام ماوی"
            >
              <svg
                aria-hidden="true"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-5 h-5"
              >
                <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
              </svg>
            </a>
            <a
              href="mailto:support@mavi.ir"
              className={`inline-flex h-11 w-11 items-center justify-center hover:text-white transition-colors ${FOCUS_RING}`}
              aria-label="ارسال ایمیل به پشتیبانی ماوی"
            >
              <Mail aria-hidden="true" className="w-5 h-5" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}