"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Mail, MapPin, Phone } from "lucide-react";
import { toPersianDigits } from "@/lib/price-utils";

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

const EASE: [number, number, number, number] = [0.23, 1, 0.32, 1];

export default function ContactPage() {
  const reduceMotion = useReducedMotion();

  const channels = [
    {
      icon: Phone,
      title: "تلفن فروشگاه",
      body: (
        <a
          href="tel:09355880027"
          className={`inline-flex min-h-11 items-center font-bold text-slate-800 hover:text-primary transition-colors ${FOCUS_RING} rounded-lg`}
          dir="ltr"
        >
          {toPersianDigits("0935 588 0027")}
        </a>
      ),
      meta: "پاسخگویی شنبه تا چهارشنبه، ۹ صبح تا ۱۷ عصر",
    },
    {
      icon: InstagramIcon,
      title: "اینستاگرام",
      body: (
        <a
          href="https://instagram.com/Mavi_posh"
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex min-h-11 items-center font-bold text-slate-800 hover:text-primary transition-colors ${FOCUS_RING} rounded-lg`}
          dir="ltr"
        >
          @Mavi_posh
        </a>
      ),
      meta: "جدیدترین کالکشن‌ها و پشت‌صحنه فروشگاه",
    },
    {
      icon: Mail,
      title: "پست الکترونیک",
      body: (
        <a
          href="mailto:support@mavi.ir"
          className={`inline-flex min-h-11 items-center font-bold text-slate-800 hover:text-primary transition-colors ${FOCUS_RING} rounded-lg`}
          dir="ltr"
        >
          support@mavi.ir
        </a>
      ),
      meta: "پاسخ در اولین فرصت کاری",
    },
    {
      icon: MapPin,
      title: "نشانی فروشگاه",
      body: (
        <p className="text-sm font-bold text-slate-800 leading-relaxed">
          زنجان، قیدار، خیابان امام، روبروی تالار صدف، پوشاک ماوی
        </p>
      ),
      meta: "خرید حضوری همه روزه از ساعت ۱۰:۰۰ تا ۲۱:۰۰",
    },
  ];

  return (
    <main
      className="min-h-screen bg-background text-foreground pt-24 md:pt-32 pb-24 px-4 md:px-6 max-w-5xl mx-auto"
      dir="rtl"
    >
      <div className="text-center mb-10 md:mb-14">
        <motion.h1
          initial={reduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.3, ease: EASE }}
          className="text-3xl md:text-4xl font-black text-[#0B192C] mb-3"
        >
          تماس با ما
        </motion.h1>
        <motion.p
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: reduceMotion ? 0 : 0.3, delay: reduceMotion ? 0 : 0.06, ease: EASE }}
          className="text-slate-600 text-sm md:text-base"
        >
          برای پیگیری سفارش، مشاوره سایز یا پیشنهاد همکاری از راه‌های زیر با ما در ارتباط باشید.
        </motion.p>
      </div>

      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.3, delay: reduceMotion ? 0 : 0.1, ease: EASE }}
        className="grid grid-cols-1 sm:grid-cols-2 gap-4"
      >
        {channels.map((channel) => (
          <div
            key={channel.title}
            className="flex items-start gap-4 rounded-2xl border border-sky-100 bg-white p-5"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <channel.icon className="h-5 w-5" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2 className="text-sm font-black text-[#0B192C]">{channel.title}</h2>
              {channel.body}
              <p className="text-xs text-slate-600">{channel.meta}</p>
            </div>
          </div>
        ))}
      </motion.div>
    </main>
  );
}
