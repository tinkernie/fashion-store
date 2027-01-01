"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, FileText, ArrowRight, Clock, Share2 } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { HoneycombLoader } from "@/components/ui/honeycomb-loader";

const EASE: [number, number, number, number] = [0.23, 1, 0.32, 1];
const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

export default function DynamicCMSPage() {
  const params = useParams();
  const reduceMotion = useReducedMotion();
  const slug = params?.slug as string;

  const [page, setPage] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!slug) return;

    // CMS pages are resolved from the public endpoint first; the admin endpoint
    // is a fallback for pages that are still unpublished.
    const fetchPage = async () => {
      setIsLoading(true);
      try {
        const res = await api.get(`/api/pages/${slug}/`);
        setPage(res.data);
      } catch {
        try {
          const res = await api.get(`/api/admin/cms/pages/${slug}/`);
          setPage(res.data);
        } catch {
          setPage(null);
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchPage();
  }, [slug]);

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      toast.success("لینک این صفحه کپی شد");
    }
  };

  if (isLoading) {
    return (
      <main className="min-h-screen pt-32 pb-24 px-4 flex flex-col items-center justify-center gap-4 bg-background" dir="rtl">
        <div role="status" className="flex flex-col items-center gap-4">
          <HoneycombLoader size="default" />
          <span className="text-xs font-medium text-slate-600">در حال بارگذاری برگه...</span>
        </div>
      </main>
    );
  }

  if (!page) {
    return (
      <main className="min-h-screen pt-32 pb-24 px-4 flex flex-col items-center justify-center text-center space-y-4 bg-background" dir="rtl">
        <h1 className="text-2xl md:text-4xl font-black text-slate-900">برگه مورد نظر یافت نشد</h1>
        <p className="text-slate-600 text-xs md:text-sm max-w-md">
          برگه‌ای با این آدرس وجود ندارد یا توسط مدیر سایت منتشر نشده است.
        </p>
        <Link
          href="/"
          className={`inline-flex min-h-11 items-center gap-2 px-6 rounded-xl bg-primary text-white hover:bg-primary-hover font-bold text-sm transition-colors ${FOCUS_RING}`}
        >
          <span>بازگشت به صفحه اصلی</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background text-foreground pt-32 pb-24 px-4 md:px-12 max-w-4xl mx-auto" dir="rtl">
      {/* Breadcrumb */}
      <nav aria-label="مسیر صفحه" className="flex items-center gap-2 flex-wrap text-xs text-slate-600 mb-6">
        <Link href="/" className={`inline-flex min-h-11 items-center rounded-lg hover:text-primary transition-colors ${FOCUS_RING}`}>
          صفحه نخست
        </Link>
        <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>برگه‌های سایت</span>
        <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="text-slate-900 font-bold" aria-current="page">{page?.title}</span>
      </nav>

      {/* Page Header */}
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.3, ease: EASE }}
        className="space-y-4 border-b border-sky-100 pb-8 mb-10"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-50 text-primary border border-sky-200 text-xs font-bold">
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            اطلاعات و راهنمای فروشگاه
          </div>

          <button
            type="button"
            onClick={handleShare}
            aria-label="کپی لینک برگه"
            className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border border-sky-200 bg-white text-slate-600 hover:text-primary hover:bg-sky-50 transition-colors cursor-pointer ${FOCUS_RING}`}
          >
            <Share2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <h1 className="text-3xl md:text-5xl font-black text-slate-900 leading-tight">
          {page?.title}
        </h1>

        {page?.updated_at && (
          <div className="flex items-center gap-2 text-xs text-slate-600 font-sans">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>آخرین بروزرسانی: {new Date(page.updated_at).toLocaleDateString("fa-IR")}</span>
          </div>
        )}
      </motion.div>

      {/* Content Blocks */}
      <motion.div
        initial={reduceMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.3, delay: reduceMotion ? 0 : 0.1, ease: EASE }}
        className="space-y-8 text-slate-700 leading-relaxed text-sm md:text-base font-sans"
      >
        {page?.content && Array.isArray(page.content) && page.content.length > 0 ? (
          page.content.map((block: any, idx: number) => (
            <div
              key={idx}
              className="bg-white border border-sky-100 rounded-2xl p-6 md:p-8 space-y-4"
            >
              {block.heading && (
                <h2 className="text-xl md:text-2xl font-black text-slate-900 border-s-4 border-primary ps-3">
                  {block.heading}
                </h2>
              )}
              {block.body && (
                <p className="text-slate-600 leading-relaxed whitespace-pre-line text-sm md:text-base">
                  {block.body}
                </p>
              )}
            </div>
          ))
        ) : (
          <div className="bg-white border border-sky-100 rounded-2xl p-8 text-center text-slate-600">
            محتوایی برای این برگه ثبت نشده است.
          </div>
        )}

        {/* Back Link */}
        <div className="pt-8 flex justify-center">
          <Link
            href="/"
            className={`inline-flex min-h-11 items-center gap-2 px-6 rounded-xl bg-primary text-white hover:bg-primary-hover font-bold text-sm transition-colors ${FOCUS_RING}`}
          >
            <span>بازگشت به صفحه اصلی فروشگاه</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </motion.div>
    </main>
  );
}
