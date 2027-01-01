"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Clock, Calendar, ChevronLeft, BookOpen } from "lucide-react";
import {
  getHomepageBlogSection,
  HomepageBlogSectionData,
} from "@/lib/blog-api";
import { formatShamsiDate } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/price-utils";
import { Reveal } from "@/components/gsap/reveal";
import { Button } from "@/components/ui/button";

export default function HomeBlogSection() {
  const [data, setData] = useState<HomepageBlogSectionData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hasError, setHasError] = useState<boolean>(false);
  const [reloadKey, setReloadKey] = useState(0);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setHasError(false);
    getHomepageBlogSection()
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((e) => {
        console.error("Failed to fetch homepage blog section:", e);
        if (!cancelled) setHasError(true);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  if (isLoading) {
    return (
      <section id="home-blog-section" className="py-12 sm:py-16 md:py-20" dir="rtl" aria-busy="true">
        <div aria-hidden="true" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="space-y-3 border-b border-sky-100 pb-5">
            <div className="h-6 w-40 rounded-lg bg-sky-100" />
            <div className="h-8 w-72 max-w-full rounded-lg bg-sky-100" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {[0, 1, 2].map((i) => (
              <div key={i} className="rounded-2xl border border-sky-100 bg-white overflow-hidden">
                <div className="aspect-[16/10] bg-sky-50" />
                <div className="p-6 space-y-3">
                  <div className="h-4 w-1/3 rounded bg-sky-50" />
                  <div className="h-5 w-4/5 rounded bg-sky-100" />
                  <div className="h-4 w-full rounded bg-sky-50" />
                </div>
              </div>
            ))}
          </div>
        </div>
        <span className="sr-only" role="status">در حال دریافت مقالات</span>
      </section>
    );
  }

  if (hasError) {
    return (
      <section id="home-blog-section" className="py-12 sm:py-16 md:py-20" dir="rtl">
        <div role="alert" className="max-w-xl mx-auto px-4 text-center rounded-2xl border border-sky-100 bg-white py-10 space-y-4">
          <p className="text-sm font-bold text-[#0B192C]">دریافت مقالات مجله ناموفق بود.</p>
          <Button
            type="button"
            onClick={retry}
            variant="outline"
            className="rounded-full min-h-11 px-6 text-xs font-bold"
          >
            تلاش دوباره
          </Button>
        </div>
      </section>
    );
  }

  if (!data || !data.enabled || !data.posts || data.posts.length === 0) {
    return null;
  }

  const posts = data.posts.slice(0, data.max_items || 3);
  const title = data.titles?.fa || "آخرین مقالات و مجله مد";

  return (
    <section id="home-blog-section" className="py-12 sm:py-16 md:py-20" dir="rtl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-12">
        {/* Section Header */}
        <Reveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-sky-100 pb-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-bold">
              <BookOpen aria-hidden="true" className="w-3.5 h-3.5" />
              <span>مجله مد و سبک زندگی ماوی</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
              {title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-xl">
              جدیدترین ترندها، راهنماهای استایلینگ و مقالات تخصصی دنیای مد را بخوانید.
            </p>
          </div>

          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl bg-white border border-sky-100 hover:border-primary/40 hover:bg-sky-50 text-primary text-xs font-bold transition-colors duration-150 self-start sm:self-auto shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>مشاهده همه مقالات</span>
            <ChevronLeft aria-hidden="true" className="w-4 h-4" />
          </Link>
        </Reveal>

        {/* Posts Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
          {posts.map((post, idx) => {
            const formattedDate = post.published_at
              ? formatShamsiDate(post.published_at, { mode: "full" })
              : null;

            return (
              <motion.article
                key={post.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.06, duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
                className="group bg-white rounded-2xl border border-sky-100 hover:border-primary/40 transition-colors duration-200 flex flex-col overflow-hidden"
              >
                {/* Cover Image */}
                <Link
                  href={`/blog/${post.slug}`}
                  tabIndex={-1}
                  aria-hidden="true"
                  className="relative aspect-[16/10] overflow-hidden bg-slate-100 block"
                >
                  {post.cover_image ? (
                    <img
                      src={post.cover_image}
                      alt=""
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300 ease-out"
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-sky-50 text-primary font-bold text-base">
                      MAVI JOURNAL
                    </div>
                  )}

                  {/* Reading time */}
                  <div className="absolute bottom-3 right-3 bg-[#0B192C]/80 text-white text-[11px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1">
                    <Clock aria-hidden="true" className="w-3 h-3 text-sky-200" />
                    <span>{toPersianDigits(Number(post.reading_minutes || 0))} دقیقه مطالعه</span>
                  </div>
                </Link>

                {/* Card Body */}
                <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2.5">
                    {/* Tags & Date */}
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {post.tags && post.tags.slice(0, 2).map((t, tIdx) => (
                          <span
                            key={t.slug || tIdx}
                            className="px-2 py-0.5 rounded-full bg-sky-50 text-primary font-medium"
                          >
                            {t.name}
                          </span>
                        ))}
                      </div>

                      {formattedDate && (
                        <div className="flex items-center gap-1 text-slate-500">
                          <Calendar aria-hidden="true" className="w-3 h-3" />
                          <span>{formattedDate}</span>
                        </div>
                      )}
                    </div>

                    {/* Title */}
                    <h3 className="text-base font-black text-slate-900 group-hover:text-primary transition-colors duration-150 line-clamp-2 leading-snug">
                      <Link
                        href={`/blog/${post.slug}`}
                        className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {post.title}
                      </Link>
                    </h3>

                    {/* Excerpt */}
                    {post.excerpt && (
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {post.excerpt}
                      </p>
                    )}
                  </div>

                  {/* Read More Link */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <Link
                      href={`/blog/${post.slug}`}
                      className="inline-flex items-center min-h-11 gap-1 text-xs font-bold text-primary hover:text-primary-hover transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span>مطالعه مقاله</span>
                      <ChevronLeft aria-hidden="true" className="w-4 h-4" />
                    </Link>

                    {post.author_name && (
                      <span className="text-[11px] text-slate-500 font-medium">
                        {post.author_name}
                      </span>
                    )}
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
