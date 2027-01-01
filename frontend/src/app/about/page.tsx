"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Palette, ShieldCheck, Scissors } from "lucide-react";
import { MaviWordmark } from "@/components/ui/mavi-wordmark";

const VALUES = [
  {
    icon: Scissors,
    title: "دوخت و متریال پریمیوم",
    body: "تمامی محصولات ما با استفاده از بهترین پارچه‌ها و با دقت بالا در جزئیات دوخته می‌شوند تا طول عمر بالایی داشته باشند.",
  },
  {
    icon: Palette,
    title: "طراحی مدرن و مینیمال",
    body: "تمرکز ما بر روی خلق استایل‌های خیابانی و روزمره است که هرگز از مد نمی‌افتند و همیشه متمایز هستند.",
  },
  {
    icon: ShieldCheck,
    title: "تضمین کیفیت و اصالت",
    body: "ما کیفیت تک تک محصولاتی که به دست شما می‌رسد را تضمین می‌کنیم. رضایت شما هدف نهایی ماست.",
  },
];

export default function AboutPage() {
  const reduceMotion = useReducedMotion();

  return (
    <main className="min-h-screen bg-background text-foreground pt-24 md:pt-32 pb-32 md:pb-24 px-4 md:px-6 max-w-7xl mx-auto" dir="rtl">
      <header className="flex flex-col items-center text-center gap-4 md:gap-6 max-w-3xl mx-auto mb-12 md:mb-16">
        <motion.h1
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
          className="text-3xl md:text-5xl font-black text-[#0B192C] flex items-center justify-center gap-3 flex-wrap"
        >
          <span>درباره خانه مد</span>
          <MaviWordmark aria-hidden="true" className="h-8 md:h-11 w-auto text-primary" />
        </motion.h1>
        <p className="text-slate-600 max-w-2xl text-sm md:text-lg leading-relaxed">
          ما معتقدیم استایل شما بازتابی از هویت شماست. ماوی (MAVi) با هدف ارائه پوشاک با کیفیت پریمیوم و طراحی‌های مدرن مدیترانه‌ای برای نسل جدید خلق شده است.
        </p>
        <div className="h-px w-24 bg-primary/30" aria-hidden="true" />
      </header>

      <ul className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
        {VALUES.map(({ icon: Icon, title, body }, index) => (
          <motion.li
            key={title}
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.3, delay: index * 0.06, ease: [0.23, 1, 0.32, 1] }}
            className="bg-white border border-sky-100 p-6 md:p-8 rounded-2xl space-y-3 md:space-y-4"
          >
            <div className="w-11 h-11 bg-primary/10 border border-primary/20 rounded-xl flex items-center justify-center text-primary">
              <Icon aria-hidden="true" className="w-5 h-5" />
            </div>
            <h2 className="text-lg md:text-xl font-bold text-[#0B192C]">{title}</h2>
            <p className="text-slate-600 text-sm leading-relaxed">{body}</p>
          </motion.li>
        ))}
      </ul>
    </main>
  );
}
