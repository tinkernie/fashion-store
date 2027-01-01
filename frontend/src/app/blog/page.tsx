"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  Search,
  Clock,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Tag as TagIcon,
  X,
  Compass,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  getBlogPosts,
  getBlogTags,
  BlogPostCard,
  BlogTag,
  BlogLanguage,
} from "@/lib/blog-api";
import { formatShamsiDate } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/price-utils";
import { cn } from "@/lib/utils";
import { HoneycombLoader } from "@/components/ui/honeycomb-loader";

const EASE: [number, number, number, number] = [0.23, 1, 0.32, 1];
const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

function BlogListingContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const reduceMotion = useReducedMotion();

  const initialLang = (searchParams.get("lang") as BlogLanguage) || "fa";
  const initialTag = searchParams.get("tag") || "";
  const initialSearch = searchParams.get("search") || "";
  const initialPage = Number(searchParams.get("page")) || 1;

  const [language, setLanguage] = useState<BlogLanguage>(initialLang);
  const [activeTag, setActiveTag] = useState<string>(initialTag);
  const [searchQuery, setSearchQuery] = useState<string>(initialSearch);
  const [currentPage, setCurrentPage] = useState<number>(initialPage);

  const [posts, setPosts] = useState<BlogPostCard[]>([]);
  const [tags, setTags] = useState<BlogTag[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<boolean>(false);
  const [tagsError, setTagsError] = useState<boolean>(false);
  const [retryTick, setRetryTick] = useState<number>(0);

  const pageSize = 9;

  // Sync state to URL search parameters
  const updateUrl = useCallback(
    (newLang: BlogLanguage, newTag: string, newSearch: string, newPage: number) => {
      const params = new URLSearchParams();
      if (newLang !== "fa") params.set("lang", newLang);
      if (newTag) params.set("tag", newTag);
      if (newSearch) params.set("search", newSearch);
      if (newPage > 1) params.set("page", String(newPage));

      const qs = params.toString();
      router.replace(`/blog${qs ? `?${qs}` : ""}`, { scroll: false });
    },
    [router]
  );

  // Load tags once, and again when the user retries a failed load
  useEffect(() => {
    let cancelled = false;
    getBlogTags()
      .then((tagsData) => {
        if (!cancelled) {
          setTags(tagsData);
          setTagsError(false);
        }
      })
      .catch((e) => {
        console.error("Failed to fetch tags:", e);
        if (!cancelled) setTagsError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [retryTick]);

  useEffect(() => {
    let cancelled = false;
    getBlogPosts({
      lang: language,
      tag: activeTag || undefined,
      search: searchQuery.trim() || undefined,
      page: currentPage,
      page_size: pageSize,
    })
      .then((res) => {
        if (!cancelled) {
          setPosts(res.results || []);
          setTotalCount(res.count || 0);
          setLoadError(false);
        }
      })
      .catch((e) => {
        console.error("Failed to fetch blog posts:", e);
        if (!cancelled) {
          setPosts([]);
          setTotalCount(0);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    updateUrl(language, activeTag, searchQuery, currentPage);

    return () => {
      cancelled = true;
    };
  }, [language, activeTag, searchQuery, currentPage, pageSize, updateUrl, retryTick]);

  const handleLanguageChange = (lang: BlogLanguage) => {
    setIsLoading(true);
    setLanguage(lang);
    setCurrentPage(1);
  };

  const handleTagClick = (slug: string) => {
    setIsLoading(true);
    setActiveTag((prev) => (prev === slug ? "" : slug));
    setCurrentPage(1);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setCurrentPage(1);
  };

  const handleClearFilters = () => {
    setIsLoading(true);
    setActiveTag("");
    setSearchQuery("");
    setCurrentPage(1);
  };

  const handleRetry = () => {
    setIsLoading(true);
    setLoadError(false);
    setRetryTick((n) => n + 1);
  };

  const isRtl = language === "fa" || language === "ar";
  const totalPages = Math.ceil(totalCount / pageSize);

  // Localization labels
  const labels = {
    fa: {
      badge: "مجله تخصصی مد و سبک زندگی",
      title: "وبلاگ و دانستنی‌های ماوی",
      subtitle: "جدیدترین ترندهای پوشاک، راهنمای استایل، جنس پارچه‌ها و پشت‌صحنه دنیای مد",
      searchPlaceholder: "جستجو در مقالات و ترندها...",
      allTags: "همه موضوعات",
      minRead: "دقیقه مطالعه",
      readMore: "مطالعه مقاله",
      noResults: "هیچ مقاله‌ای یافت نشد",
      noResultsDesc: "عبارت دیگری را جستجو کنید یا فیلترهای اعمال‌شده را پاک نمایید.",
      clearFilters: "پاک کردن فیلترها",
      clearSearch: "پاک کردن جستجو",
      searchLabel: "جستجو در مقالات",
      loadErrorTitle: "دریافت مقالات انجام نشد",
      loadErrorDesc: "ارتباط با سرور برقرار نشد. اتصال اینترنت خود را بررسی کنید و دوباره تلاش کنید.",
      retry: "تلاش دوباره",
      tagsError: "فهرست موضوعات در حال حاضر در دسترس نیست.",
      pagination: "صفحه‌بندی مقالات",
      prevPage: "صفحه قبلی",
      nextPage: "صفحه بعدی",
    },
    en: {
      badge: "Fashion & Lifestyle Journal",
      title: "The MAVI Journal",
      subtitle: "Latest trends, styling guides, fabrics, and a look behind the scenes at MAVI.",
      searchPlaceholder: "Search journal articles...",
      allTags: "All Topics",
      minRead: "min read",
      readMore: "Read Article",
      noResults: "No articles found",
      noResultsDesc: "Try adjusting your search terms or clearing active filters.",
      clearFilters: "Clear Filters",
      clearSearch: "Clear search",
      searchLabel: "Search articles",
      loadErrorTitle: "Couldn't load articles",
      loadErrorDesc: "The server didn't respond. Check your connection and try again.",
      retry: "Try again",
      tagsError: "Topics are unavailable right now.",
      pagination: "Article pagination",
      prevPage: "Previous page",
      nextPage: "Next page",
    },
    ar: {
      badge: "مجلة الموضة ونمط الحياة",
      title: "مدونة ماوی ومجلة الأزياء",
      subtitle: "أحدث صيحات الموضة، إرشادات الأناقة، أنواع الأقمشة، وكواليس عالم الأزياء.",
      searchPlaceholder: "ابحث في المقالات والمواضيع...",
      allTags: "جميع المواضيع",
      minRead: "دقائق للقراءة",
      readMore: "قراءة المقال",
      noResults: "لم يتم العثور على مقالات",
      noResultsDesc: "يرجى تجربة كلمات بحث أخرى أو مسح الفلاتر النشطة.",
      clearFilters: "مسح الفلاتر",
      clearSearch: "مسح البحث",
      searchLabel: "البحث في المقالات",
      loadErrorTitle: "تعذر تحميل المقالات",
      loadErrorDesc: "تعذر الاتصال بالخادم. تحقق من اتصالك وحاول مرة أخرى.",
      retry: "حاول مرة أخرى",
      tagsError: "المواضيع غير متاحة حالياً.",
      pagination: "صفحات المقالات",
      prevPage: "الصفحة السابقة",
      nextPage: "الصفحة التالية",
    },
  }[language];

  return (
    <div
      className="min-h-screen bg-background pt-24 md:pt-32 pb-20 font-sans"
      dir={isRtl ? "rtl" : "ltr"}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Header Hero Banner */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white border border-sky-100 text-xs font-bold text-primary">
            <span>{labels.badge}</span>
          </div>

          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-slate-900 tracking-tight leading-tight">
            {labels.title}
          </h1>

          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl mx-auto">
            {labels.subtitle}
          </p>
        </div>

        {/* Filter and Search Controls */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            {/* Search Input */}
            <form role="search" onSubmit={handleSearchSubmit} className="relative w-full sm:w-96">
              <Input
                type="text"
                aria-label={labels.searchLabel}
                placeholder={labels.searchPlaceholder}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="rounded-xl border-sky-200 bg-white h-12 text-sm ps-12 pe-12 focus-visible:ring-2 focus-visible:ring-ring"
              />
              <button
                type="submit"
                aria-label={labels.searchLabel}
                className={`absolute top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:text-primary transition-colors cursor-pointer ${FOCUS_RING} ${
                  isRtl ? "right-0.5" : "left-0.5"
                }`}
              >
                <Search className="w-4 h-4" aria-hidden="true" />
              </button>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setIsLoading(true);
                    setSearchQuery("");
                    setCurrentPage(1);
                  }}
                  aria-label={labels.clearSearch}
                  className={`absolute top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 transition-colors cursor-pointer ${FOCUS_RING} ${
                    isRtl ? "left-0.5" : "right-0.5"
                  }`}
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </form>

            {/* Total Results Count */}
            <div className="text-xs text-slate-600 font-medium" aria-live="polite">
              <span>{isRtl ? toPersianDigits(totalCount) : totalCount}</span>{" "}
              {isRtl ? "مقاله یافت شد" : "articles published"}
            </div>
          </div>

          {/* Tag Pills */}
          {tags.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
              <button
                type="button"
                onClick={() => handleTagClick("")}
                aria-pressed={activeTag === ""}
                className={cn(
                  "inline-flex min-h-11 items-center px-4 rounded-full text-xs font-semibold whitespace-nowrap transition-colors border shrink-0 cursor-pointer",
                  FOCUS_RING,
                  activeTag === ""
                    ? "bg-primary text-white border-primary"
                    : "bg-white text-slate-700 border-sky-100 hover:border-sky-300 hover:bg-sky-50"
                )}
              >
                {labels.allTags}
              </button>
              {tags.map((tag) => {
                const isSelected = activeTag === tag.slug;
                const tagName =
                  language === "en" && tag.name_en
                    ? tag.name_en
                    : language === "ar" && tag.name_ar
                    ? tag.name_ar
                    : tag.name;

                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => handleTagClick(tag.slug)}
                    aria-pressed={isSelected}
                    className={cn(
                      "inline-flex min-h-11 items-center gap-1.5 px-4 rounded-full text-xs font-semibold whitespace-nowrap transition-colors border shrink-0 cursor-pointer",
                      FOCUS_RING,
                      isSelected
                        ? "bg-primary text-white border-primary"
                        : "bg-white text-slate-700 border-sky-100 hover:border-sky-300 hover:bg-sky-50"
                    )}
                  >
                    <TagIcon className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                    <span>{tagName}</span>
                  </button>
                );
              })}
            </div>
          )}
          {tagsError && tags.length === 0 && (
            <p className="text-xs text-slate-600">{labels.tagsError}</p>
          )}
        </div>

        {/* Articles Grid */}
        {isLoading ? (
          <div role="status" className="py-20 flex flex-col items-center justify-center space-y-4">
            <HoneycombLoader size="default" color="text-primary" />
            <p className="text-xs text-slate-600">
              {isRtl ? "در حال دریافت مقالات..." : "Loading articles..."}
            </p>
          </div>
        ) : loadError ? (
          <div role="alert" className="py-16 text-center bg-white rounded-2xl border border-rose-200 p-8 space-y-4 max-w-md mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-8 h-8" aria-hidden="true" />
            </div>
            <h3 className="text-base font-bold text-slate-900">{labels.loadErrorTitle}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{labels.loadErrorDesc}</p>
            <Button
              type="button"
              onClick={handleRetry}
              className="h-11 px-5 rounded-xl bg-primary text-white hover:bg-primary-hover text-xs font-bold gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              {labels.retry}
            </Button>
          </div>
        ) : posts.length === 0 ? (
          <div className="py-20 text-center bg-white rounded-2xl border border-sky-100 p-8 space-y-4 max-w-md mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-sky-50 text-primary flex items-center justify-center mx-auto">
              <Compass className="w-8 h-8" aria-hidden="true" />
            </div>
            <h3 className="text-base font-bold text-slate-900">{labels.noResults}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{labels.noResultsDesc}</p>
            <Button
              type="button"
              onClick={handleClearFilters}
              variant="outline"
              className="h-11 px-5 rounded-xl border-sky-200 text-primary hover:bg-sky-50 hover:text-primary-hover text-xs font-bold"
            >
              {labels.clearFilters}
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {posts.map((post, idx) => {
              const formattedDate = post.published_at
                ? language === "fa"
                  ? formatShamsiDate(post.published_at, { mode: "full" })
                  : new Date(post.published_at).toLocaleDateString(
                      language === "ar" ? "ar-EG" : "en-US",
                      { year: "numeric", month: "short", day: "numeric" }
                    )
                : null;

              const postHref = `/blog/${post.slug}${language !== "fa" ? `?lang=${language}` : ""}`;

              return (
                <motion.article
                  key={post.id}
                  initial={reduceMotion ? false : { opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: reduceMotion ? 0 : Math.min(idx, 6) * 0.04,
                    duration: reduceMotion ? 0 : 0.3,
                    ease: EASE,
                  }}
                  className="group bg-white rounded-2xl border border-sky-100 hover:border-sky-300 transition-colors flex flex-col overflow-hidden"
                >
                  {/* Card Cover Image */}
                  <Link href={postHref} className="relative aspect-[16/10] overflow-hidden bg-slate-100 block">
                    {post.cover_image ? (
                      <img
                        src={post.cover_image}
                        alt={post.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ease-out motion-reduce:transition-none"
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-sky-50 text-primary font-bold text-lg">
                        MAVI JOURNAL
                      </div>
                    )}

                    {/* Reading time badge */}
                    <div className="absolute bottom-3 end-3 bg-slate-900 text-white text-[11px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1">
                      <Clock className="w-3 h-3 text-sky-300" aria-hidden="true" />
                      <span>
                        {isRtl ? toPersianDigits(post.reading_minutes) : post.reading_minutes}{" "}
                        {labels.minRead}
                      </span>
                    </div>
                  </Link>

                  {/* Card Body */}
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2.5">
                      {/* Tags & Date row */}
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {post.tags && post.tags.slice(0, 2).map((t) => (
                            <span
                              key={t.id}
                              className="px-2 py-0.5 rounded-full bg-sky-50 text-primary font-medium"
                            >
                              {language === "en" && t.name_en
                                ? t.name_en
                                : language === "ar" && t.name_ar
                                ? t.name_ar
                                : t.name}
                            </span>
                          ))}
                        </div>

                        {formattedDate && (
                          <div className="flex items-center gap-1 text-slate-600">
                            <Calendar className="w-3 h-3" aria-hidden="true" />
                            <span>{formattedDate}</span>
                          </div>
                        )}
                      </div>

                      {/* Title */}
                      <h2 className="text-base sm:text-lg font-black text-slate-900 group-hover:text-primary transition-colors line-clamp-2 leading-snug">
                        <Link href={postHref}>{post.title}</Link>
                      </h2>

                      {/* Excerpt */}
                      {post.excerpt && (
                        <p className="text-xs text-slate-500 line-clamp-3 leading-relaxed">
                          {post.excerpt}
                        </p>
                      )}
                    </div>

                    {/* Bottom CTA Link */}
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                      <Link
                        href={postHref}
                        className={`inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-primary hover:text-primary-hover transition-colors group/cta ${FOCUS_RING}`}
                      >
                        <span>{labels.readMore}</span>
                        <ChevronLeft
                          aria-hidden="true"
                          className={`w-4 h-4 transition-transform duration-200 motion-reduce:transition-none group-hover/cta:-translate-x-1 ${
                            !isRtl ? "rotate-180 group-hover/cta:translate-x-1" : ""
                          }`}
                        />
                      </Link>

                      {post.author_name && (
                        <span className="text-[11px] text-slate-600 font-medium">
                          {post.author_name}
                        </span>
                      )}
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && !isLoading && !loadError && (
          <nav aria-label={labels.pagination} className="flex items-center justify-center gap-2 pt-6">
            <Button
              type="button"
              variant="outline"
              disabled={currentPage <= 1}
              aria-label={labels.prevPage}
              onClick={() => {
                setIsLoading(true);
                setCurrentPage((p) => Math.max(1, p - 1));
              }}
              className="h-11 w-11 p-0 rounded-xl border-sky-200 text-slate-700 hover:bg-sky-50 disabled:opacity-40"
            >
              <ChevronRight className={`w-4 h-4 ${!isRtl ? "rotate-180" : ""}`} aria-hidden="true" />
            </Button>

            <span className="text-xs font-bold text-slate-700 px-3" aria-current="page">
              {isRtl ? toPersianDigits(currentPage) : currentPage} / {isRtl ? toPersianDigits(totalPages) : totalPages}
            </span>

            <Button
              type="button"
              variant="outline"
              disabled={currentPage >= totalPages}
              aria-label={labels.nextPage}
              onClick={() => {
                setIsLoading(true);
                setCurrentPage((p) => Math.min(totalPages, p + 1));
              }}
              className="h-11 w-11 p-0 rounded-xl border-sky-200 text-slate-700 hover:bg-sky-50 disabled:opacity-40"
            >
              <ChevronLeft className={`w-4 h-4 ${!isRtl ? "rotate-180" : ""}`} aria-hidden="true" />
            </Button>
          </nav>
        )}
      </div>
    </div>
  );
}

export default function BlogListingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen pt-32 pb-20 flex items-center justify-center">
          <HoneycombLoader size="lg" color="text-primary" />
        </div>
      }
    >
      <BlogListingContent />
    </Suspense>
  );
}
