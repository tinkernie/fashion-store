"use client";

import { useState, useEffect, use, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Calendar,
  Clock,
  User,
  Share2,
  ChevronLeft,
  ChevronRight,
  Tag as TagIcon,
  Copy,
  Check,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getBlogPostDetail,
  getBlogPostSlugLookup,
  BlogPostDetail,
  BlogLanguage,
} from "@/lib/blog-api";
import { formatShamsiDate } from "@/lib/jalali";
import { toPersianDigits } from "@/lib/price-utils";
import { HoneycombLoader } from "@/components/ui/honeycomb-loader";
import { toast } from "sonner";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

interface BlogPostPageProps {
  params: Promise<{ slug: string }>;
}

function BlogPostContent({ params }: BlogPostPageProps) {
  const resolvedParams = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();

  const langParam = (searchParams.get("lang") as BlogLanguage) || "fa";
  const [currentLang] = useState<BlogLanguage>(langParam);
  const [post, setPost] = useState<BlogPostDetail | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const rawSlug = resolvedParams.slug;
  const decodedSlug = decodeURIComponent(rawSlug);

  useEffect(() => {
    let cancelled = false;
    getBlogPostDetail(decodedSlug, currentLang)
      .then((data) => {
        if (!cancelled) {
          setPost(data);
          setNotFound(false);
        }
      })
      .catch(async (err: unknown) => {
        if (cancelled) return;
        const axiosErr = err as { response?: { status?: number } };
        if (axiosErr?.response?.status === 404) {
          try {
            const lookup = await getBlogPostSlugLookup(decodedSlug, currentLang);
            if (lookup?.redirect_to && lookup.redirect_to !== decodedSlug) {
              router.replace(
                `/blog/${encodeURIComponent(lookup.redirect_to)}${
                  currentLang !== "fa" ? `?lang=${currentLang}` : ""
                }`
              );
              return;
            }
          } catch {
            // Slug lookup is best-effort; fall through to the not-found state.
          }
        }
        if (!cancelled) {
          setNotFound(true);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [decodedSlug, currentLang, router]);

  const handleCopyLink = () => {
    if (typeof window === "undefined") return;
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    toast.success("لینک مقاله کپی شد");
    setTimeout(() => setCopied(false), 2000);
  };

  const isRtl = currentLang === "fa" || currentLang === "ar";

  if (isLoading) {
    return (
      <div
        role="status"
        className="min-h-screen pt-36 pb-24 flex flex-col items-center justify-center space-y-4 bg-background"
      >
        <HoneycombLoader size="lg" color="text-primary" />
        <p className="text-xs text-slate-600">در حال بارگذاری مقاله...</p>
      </div>
    );
  }

  if (notFound || !post) {
    return (
      <div className="min-h-screen pt-36 pb-24 font-sans bg-background" dir="rtl">
        <div className="max-w-md mx-auto text-center bg-white rounded-2xl border border-sky-100 p-8 space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto">
            <BookOpen className="w-8 h-8" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">مقاله مورد نظر یافت نشد</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            ممکن است این مقاله حذف شده باشد یا آدرس آن تغییر یافته باشد.
          </p>
          <Button
            asChild
            className="h-11 px-5 rounded-xl bg-primary text-white hover:bg-primary-hover font-bold text-xs"
          >
            <Link href="/blog">بازگشت به مقالات وبلاگ</Link>
          </Button>
        </div>
      </div>
    );
  }

  const formattedDate = post.published_at
    ? currentLang === "fa"
      ? formatShamsiDate(post.published_at, { mode: "full" })
      : new Date(post.published_at).toLocaleDateString(
          currentLang === "ar" ? "ar-EG" : "en-US",
          { year: "numeric", month: "long", day: "numeric" }
        )
    : null;

  const readingMinutes = isRtl ? toPersianDigits(post.reading_minutes) : post.reading_minutes;

  return (
    <article className="min-h-screen bg-background pt-24 md:pt-32 pb-24 font-sans" dir="rtl">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Top Breadcrumb */}
        <div className="flex items-center justify-between gap-4 border-b border-sky-100 pb-2">
          <nav aria-label="مسیر صفحه" className="flex items-center gap-2 min-w-0 text-xs text-slate-600 font-medium">
            <Link
              href="/"
              className={`inline-flex min-h-11 items-center rounded-lg hover:text-primary transition-colors ${FOCUS_RING}`}
            >
              صفحه اصلی
            </Link>
            <span aria-hidden="true">/</span>
            <Link
              href="/blog"
              className={`inline-flex min-h-11 items-center rounded-lg hover:text-primary transition-colors ${FOCUS_RING}`}
            >
              وبلاگ و مقالات
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-slate-800 font-bold truncate max-w-[200px] sm:max-w-xs" aria-current="page">
              {post.title}
            </span>
          </nav>
        </div>

        {/* Article Header */}
        <header className="space-y-4">
          {/* Tags */}
          {post.tags && post.tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {post.tags.map((tag) => (
                <Link
                  key={tag.id}
                  href={`/blog?tag=${tag.slug}`}
                  className={`inline-flex min-h-11 items-center gap-1.5 px-3 rounded-full bg-sky-50 text-primary hover:bg-sky-100 text-xs font-semibold transition-colors ${FOCUS_RING}`}
                >
                  <TagIcon className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                  <span>
                    {currentLang === "en" && tag.name_en
                      ? tag.name_en
                      : currentLang === "ar" && tag.name_ar
                      ? tag.name_ar
                      : tag.name}
                  </span>
                </Link>
              ))}
            </div>
          )}

          {/* Title */}
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-900 leading-snug">
            {post.title}
          </h1>

          {/* Excerpt */}
          {post.excerpt && (
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed font-medium">
              {post.excerpt}
            </p>
          )}

          {/* Metadata Row */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-sky-100 text-xs text-slate-600">
            <div className="flex items-center gap-4 flex-wrap">
              {post.author_name && (
                <div className="flex items-center gap-1.5 text-slate-800 font-semibold">
                  <User className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                  <span>{post.author_name}</span>
                </div>
              )}

              {formattedDate && (
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                  <span>{formattedDate}</span>
                </div>
              )}

              <div className="flex items-center gap-1.5 text-slate-600">
                <Clock className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                <span>
                  {readingMinutes} {currentLang === "en" ? "min read" : "دقیقه مطالعه"}
                </span>
              </div>
            </div>

            {/* Share / Copy button */}
            <Button
              type="button"
              variant="outline"
              onClick={handleCopyLink}
              aria-label="کپی لینک مقاله"
              className="h-11 px-4 rounded-xl border-sky-200 text-slate-700 hover:bg-sky-50 gap-1.5 text-xs font-bold"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{copied ? "کپی شد" : "اشتراک‌گذاری"}</span>
            </Button>
          </div>
        </header>

        {/* Cover Hero Image */}
        {post.cover_image && (
          <div className="rounded-2xl overflow-hidden aspect-[16/9] bg-slate-100 border border-sky-100">
            <img
              src={post.cover_image}
              alt={post.title}
              decoding="async"
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {/* Article Body Content */}
        <div
          className="prose max-w-none bg-white rounded-2xl border border-sky-100 p-6 sm:p-10 leading-relaxed text-slate-800 font-sans text-sm sm:text-base"
          dir={isRtl ? "rtl" : "ltr"}
          dangerouslySetInnerHTML={{ __html: post.body_html }}
        />

        {/* Footer Navigation */}
        <div className="pt-8 border-t border-sky-100 flex flex-wrap items-center justify-between gap-4">
          <Button
            asChild
            variant="outline"
            className="h-11 px-4 rounded-xl border-sky-200 text-primary hover:bg-sky-50 font-bold text-xs gap-2"
          >
            <Link href="/blog">
              {isRtl ? (
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {currentLang === "en"
                  ? "Back to all articles"
                  : currentLang === "ar"
                  ? "العودة إلى جميع المقالات"
                  : "بازگشت به همه مقالات وبلاگ"}
              </span>
            </Link>
          </Button>

          <Button
            type="button"
            onClick={handleCopyLink}
            className="h-11 px-5 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs gap-1.5"
          >
            <Share2 className="w-4 h-4" aria-hidden="true" />
            <span>
              {currentLang === "en" ? "Share" : currentLang === "ar" ? "مشاركة" : "اشتراک‌گذاری"}
            </span>
          </Button>
        </div>
      </div>
    </article>
  );
}

export default function BlogPostPage({ params }: BlogPostPageProps) {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          className="min-h-screen pt-36 pb-24 flex flex-col items-center justify-center space-y-4 bg-background"
        >
          <HoneycombLoader size="lg" color="text-primary" />
          <p className="text-xs text-slate-600">در حال بارگذاری مقاله...</p>
        </div>
      }
    >
      <BlogPostContent params={params} />
    </Suspense>
  );
}
