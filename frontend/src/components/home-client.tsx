"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  Truck,
  ShieldCheck,
  RefreshCw,
  Headphones,
  Clock,
  Percent,
  Shirt,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/banner";
import { cn } from "@/lib/utils";
import ProductRail, { type RailProduct } from "@/components/home/product-rail";
import { getDiscountInfo, toPersianDigits } from "@/lib/price-utils";
import { api } from "@/lib/api";
import { getCategoriesWithImages, CategoryItem } from "@/lib/categories";
import { normalizeSuggestedSets } from "@/lib/suggested-sets";
import { Reveal } from "@/components/gsap/reveal";
import HomeBackground from "@/components/home/home-background";

const CollectionsSection = dynamic(
  () => import("@/components/collections-section").then((mod) => mod.CollectionsSection),
  {
    ssr: true,
    loading: () => (
      <div aria-hidden="true" className="py-12 px-4 md:px-12 max-w-7xl mx-auto">
        <div className="h-6 w-36 bg-sky-100 rounded-xl mb-6" />
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-6">
          <div className="aspect-[4/3] bg-sky-50 rounded-2xl sm:rounded-3xl" />
          <div className="aspect-[4/3] bg-sky-50 rounded-2xl sm:rounded-3xl" />
          <div className="aspect-[4/3] bg-sky-50 rounded-2xl sm:rounded-3xl" />
        </div>
      </div>
    ),
  }
);

const HomeBlogSection = dynamic(
  () => import("@/components/home-blog-section"),
  { ssr: true }
);

const SuggestedSetsSection = dynamic(
  () => import("@/components/suggested-sets-section").then((mod) => mod.SuggestedSetsSection),
  { ssr: true }
);

interface HeroSlide {
  id: string | number;
  title: string;
  subtitle: string;
  badge?: string;
  cta_label?: string;
  cta_link?: string;
  image_url: string;
}

// Neutral placeholder shown only until CMS hero content exists. No promo copy, no stock photo.
const PLACEHOLDER_HERO_SLIDE: HeroSlide = {
  id: "placeholder-slide",
  title: "فروشگاه تخصصی مد و پوشاک ماوی",
  subtitle: "",
  cta_label: "مشاهده محصولات",
  cta_link: "/products",
  image_url: "",
};

interface HomeClientProps {
  initialHero?: any;
  initialAnnouncement?: any;
  initialDiscountSection?: any;
  initialHomepage?: Record<string, unknown> | null;
  initialCategories?: any[];
  initialPopular?: any[];
  initialDiscounted?: any[];
  initialProducts?: any[];
  initialCollections?: any[];
}

export default function HomeClient({
  initialHero,
  initialAnnouncement,
  initialDiscountSection,
  initialHomepage,
  initialCategories,
  initialProducts,
  initialDiscounted,
  initialCollections,
}: HomeClientProps) {
  // Discount Campaign State
  const [discountSection, setDiscountSection] = useState<any>(() => {
    return initialDiscountSection?.discount_section || initialDiscountSection || null;
  });

  // Homepage CMS key (suggested sets section lives under homepage.suggested_sets)
  const [homepageContent, setHomepageContent] = useState<Record<string, unknown> | null>(() => {
    if (!initialHomepage) return null;
    const inner = initialHomepage.homepage;
    return (inner && typeof inner === "object" ? (inner as Record<string, unknown>) : null) || initialHomepage;
  });
  const suggestedSets = useMemo(
    () => normalizeSuggestedSets(homepageContent?.suggested_sets),
    [homepageContent]
  );

  // 1. Hero Content & Slides State (pure DB data + full 3-slide rotation)
  const [heroSlides, setHeroSlides] = useState<HeroSlide[]>(() => {
    const unwrapped = initialHero?.hero || initialHero;
    let list: HeroSlide[] = [];
    const sanitizeTitle = (t?: string) => {
      if (!t || t.includes("ممد قلی")) return "فروشگاه تخصصی مد و پوشاک ماوی";
      return t;
    };

    if (unwrapped?.slides && Array.isArray(unwrapped.slides) && unwrapped.slides.length > 0) {
      list = unwrapped.slides.map((s: any) => ({
        ...s,
        title: sanitizeTitle(s.title),
      }));
    } else if (unwrapped?.image_url) {
      list = [
        {
          id: "hero-db-1",
          title: sanitizeTitle(unwrapped.headline || unwrapped.title),
          subtitle: unwrapped.subtitle || "",
          badge: unwrapped.badge,
          cta_label: unwrapped.cta_label || "مشاهده محصولات",
          cta_link: unwrapped.cta_link || "/products",
          image_url: unwrapped.image_url,
        },
      ];
    }
    return list.length > 0 ? list : [PLACEHOLDER_HERO_SLIDE];
  });

  const reduceMotion = useReducedMotion();
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [touchStart, setTouchStart] = useState<number | null>(null);

  // 2. Announcement State (pure DB data, null if not enabled)
  const [announcement, setAnnouncement] = useState<any>(() => {
    const unwrapped = initialAnnouncement?.announcement || initialAnnouncement;
    if (unwrapped && unwrapped.text && unwrapped.enabled !== false) {
      return unwrapped;
    }
    return null;
  });
  const [isBannerDismissed, setIsBannerDismissed] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("nd-banner-top-mavi-announcement");
      } catch {
        // no-op
      }
    }
  }, []);

  const isBannerVisible = !isBannerDismissed && announcement && announcement.enabled !== false;

  // 3. Categories State (pure DB data)
  const [categories, setCategories] = useState<CategoryItem[]>(() => {
    if (initialCategories && initialCategories.length > 0) {
      return initialCategories
        .filter((c: any) => !c.name?.toLowerCase().includes("test") && c.name?.length > 1 && !c.parent_id)
        .map((c: any) => ({
          id: String(c.id),
          name: c.name || c.title,
          slug: c.slug || String(c.id),
          image: c.image || null,
        }));
    }
    return [];
  });

  const categoriesRef = useRef<HTMLDivElement>(null);
  const [canScrollCategoriesPrev, setCanScrollCategoriesPrev] = useState(false);
  const [canScrollCategoriesNext, setCanScrollCategoriesNext] = useState(true);

  const checkCategoriesScroll = useCallback(() => {
    const el = categoriesRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    const maxScroll = scrollWidth - clientWidth;
    if (maxScroll <= 5) {
      setCanScrollCategoriesPrev(false);
      setCanScrollCategoriesNext(false);
      return;
    }
    const currentAbs = Math.abs(scrollLeft);
    setCanScrollCategoriesPrev(currentAbs > 10);
    setCanScrollCategoriesNext(currentAbs < maxScroll - 10);
  }, []);

  useEffect(() => {
    checkCategoriesScroll();
    window.addEventListener("resize", checkCategoriesScroll);
    return () => window.removeEventListener("resize", checkCategoriesScroll);
  }, [checkCategoriesScroll, categories]);

  const handleCategoriesScroll = (direction: "prev" | "next") => {
    const el = categoriesRef.current;
    if (!el) return;
    const scrollAmount = el.clientWidth * 0.65;
    // In RTL, "next" moves leftwards (-), "prev" moves rightwards (+)
    const delta = direction === "next" ? -scrollAmount : scrollAmount;
    el.scrollBy({ left: delta, behavior: "smooth" });
    setTimeout(checkCategoriesScroll, 350);
  };

  // 4. Catalog Products from Database (no mock fallback)
  const [catalogProducts, setCatalogProducts] = useState<any[]>(() => {
    const list = Array.isArray(initialProducts)
      ? initialProducts
      : (initialProducts as any)?.results || [];
    return list;
  });

  // Discounted products for the deals rail. The public list endpoint caps page_size at 20,
  // so this pool is the 20 newest discounted products, not the whole catalogue.
  const [discountedProducts, setDiscountedProducts] = useState<RailProduct[]>(() => {
    if (Array.isArray(initialDiscounted)) return initialDiscounted as RailProduct[];
    const results = (initialDiscounted as { results?: RailProduct[] } | undefined)?.results;
    return results || [];
  });

  // Newest Products from DB
  const newestProducts = useMemo(() => {
    return catalogProducts
      .filter((p) => {
        const name = (p.name || p.title || "").toLowerCase();
        return !name.includes("test");
      })
      .sort((a, b) => {
        const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
        if (timeA && timeB && timeA !== timeB) return timeB - timeA;
        const numA = Number(a.id);
        const numB = Number(b.id);
        if (!isNaN(numA) && !isNaN(numB)) return numB - numA;
        return String(b.id || "").localeCompare(String(a.id || ""));
      })
      .slice(0, 6);
  }, [catalogProducts]);

  // Top six by computed discount percentage; the backend has no discount ordering.
  const dealProducts = useMemo(() => {
    return [...discountedProducts]
      .filter((p) => !(p.name || p.title || "").toLowerCase().includes("test"))
      .map((p) => ({ p, info: getDiscountInfo(p) }))
      .filter(({ info }) => info.hasDiscount)
      .sort((a, b) => {
        if (b.info.discountPercent !== a.info.discountPercent) {
          return b.info.discountPercent - a.info.discountPercent;
        }
        if (b.info.savings !== a.info.savings) return b.info.savings - a.info.savings;
        const ta = a.p.created_at ? new Date(a.p.created_at).getTime() : 0;
        const tb = b.p.created_at ? new Date(b.p.created_at).getTime() : 0;
        return tb - ta;
      })
      .slice(0, 6)
      .map(({ p }) => p);
  }, [discountedProducts]);

  // Client-side background sync for fresh data from backend
  useEffect(() => {
    const syncData = async () => {
      try {
        const [cats, heroRes, announceRes, homepageRes, catRes, dealRes] = await Promise.allSettled([
          getCategoriesWithImages(),
          api.get("/api/site-content/hero/"),
          api.get("/api/site-content/announcement/"),
          api.get("/api/site-content/homepage/"),
          api.get("/api/products/?ordering=newest&page_size=6"),
          api.get("/api/products/?has_discount=true&ordering=newest&page_size=20"),
        ]);

        if (cats.status === "fulfilled" && cats.value?.length > 0) {
          const clean = cats.value
            .filter((c: any) => !c.name?.toLowerCase().includes("test") && c.name?.length > 1 && !c.parent_id)
            .map((c: any) => ({
              id: String(c.id),
              name: c.name || c.title,
              slug: c.slug || String(c.id),
              image: c.image || null,
            }));
          if (clean.length > 0) {
            setCategories(clean);
          }
        }

        if (heroRes.status === "fulfilled" && heroRes.value?.data) {
          const heroData = heroRes.value.data.hero || heroRes.value.data;
          let list: HeroSlide[] = [];
          const sanitizeTitle = (t?: string) => {
            if (!t || t.includes("ممد قلی")) return "فروشگاه تخصصی مد و پوشاک ماوی";
            return t;
          };

          if (heroData?.slides && Array.isArray(heroData.slides) && heroData.slides.length > 0) {
            list = heroData.slides.map((s: any) => ({
              ...s,
              title: sanitizeTitle(s.title),
            }));
          } else if (heroData?.image_url) {
            list = [
              {
                id: "hero-db-1",
                title: sanitizeTitle(heroData.headline || heroData.title),
                subtitle: heroData.subtitle || "",
                badge: heroData.badge,
                cta_label: heroData.cta_label || "مشاهده محصولات",
                cta_link: heroData.cta_link || "/products",
                image_url: heroData.image_url,
              },
            ];
          }
          if (list.length > 0) {
            setHeroSlides(list);
          }
        }

        if (announceRes.status === "fulfilled" && announceRes.value?.data) {
          const annData = announceRes.value.data.announcement || announceRes.value.data;
          if (annData && annData.enabled !== false && annData.text) {
            setAnnouncement(annData);
          } else {
            setAnnouncement(null);
          }
        }

        if (homepageRes.status === "fulfilled" && homepageRes.value?.data) {
          const hpData = homepageRes.value.data.homepage || homepageRes.value.data;
          if (hpData && typeof hpData === "object") {
            setHomepageContent(hpData);
          }
        }

        if (catRes.status === "fulfilled" && catRes.value?.data) {
          const res = Array.isArray(catRes.value.data) ? catRes.value.data : catRes.value.data.results || [];
          if (res.length > 0) setCatalogProducts(res);
        }

        if (dealRes.status === "fulfilled" && dealRes.value?.data) {
          const res = Array.isArray(dealRes.value.data) ? dealRes.value.data : dealRes.value.data.results || [];
          setDiscountedProducts(res);
        }
      } catch (err) {
        console.warn("Background data sync notice:", err);
      }
    };

    syncData();
  }, []);

  // Hero Banner 5-second Auto Rotation Timer
  const nextSlide = useCallback(() => {
    setActiveSlide((prev) => (prev + 1) % heroSlides.length);
  }, [heroSlides.length]);

  const prevSlide = useCallback(() => {
    setActiveSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  }, [heroSlides.length]);

  useEffect(() => {
    if (reduceMotion || isPaused || heroSlides.length <= 1) return;
    const interval = setInterval(() => {
      nextSlide();
    }, 5000);
    return () => clearInterval(interval);
  }, [reduceMotion, isPaused, nextSlide, heroSlides.length]);

  // Fallback image healer for missing/broken product images
  useEffect(() => {
    const handleBrokenImages = () => {
      const images = document.querySelectorAll<HTMLImageElement>("img[data-product-img]");
      images.forEach((img) => {
        if (img.complete && (img.naturalWidth === 0 || img.naturalHeight === 0)) {
          img.src = "/placeholder.webp";
        }
      });
    };
    handleBrokenImages();
    const timer = setTimeout(handleBrokenImages, 800);
    return () => clearTimeout(timer);
  }, [newestProducts]);

  // Safe bounded slide reference
  const currentSlideIndex = ((activeSlide % (heroSlides.length || 1)) + (heroSlides.length || 1)) % (heroSlides.length || 1);
  const currentSlide = heroSlides[currentSlideIndex] || heroSlides[0] || PLACEHOLDER_HERO_SLIDE;

  // Touch handlers for mobile swipe
  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStart(e.targetTouches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStart === null) return;
    const touchEnd = e.changedTouches[0].clientX;
    const diff = touchStart - touchEnd;
    if (diff > 50) {
      nextSlide();
    } else if (diff < -50) {
      prevSlide();
    }
    setTouchStart(null);
  };

  return (
    <main className="min-h-screen pb-4 sm:pb-6 overflow-x-clip" dir="rtl">
      <HomeBackground />
      {/* ----------------------------------------------------------------- */}
      {/* STICKY ANNOUNCEMENT RIBBON (Pinned below Navbar with Animation)   */}
      {/* ----------------------------------------------------------------- */}
      <AnimatePresence>
        {isBannerVisible && (
          <motion.div
            key="top-announcement-sticky"
            initial={reduceMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="fixed top-[5.375rem] md:top-24 left-0 right-0 z-40 flex justify-center px-2 sm:px-4 pointer-events-none"
          >
            <div className="w-full max-w-5xl pointer-events-auto">
              <Banner
                id="top-mavi-announcement"
                variant="normal"
                persistDismiss={false}
                onClose={() => setIsBannerDismissed(true)}
                xColor="text-slate-600 hover:text-primary hover:bg-sky-100/60 min-h-11 min-w-11"
                className="rounded-2xl sm:rounded-full border border-sky-200 bg-white text-[#0B192C] w-full py-2 sm:py-2.5 px-12"
              >
                <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 text-center max-w-full">
                  <span className="bg-primary/10 text-primary font-bold text-[11px] sm:text-xs px-2.5 py-0.5 rounded-full shrink-0">
                    {announcement.badge || "اطلاعیه ماوی"}
                  </span>
                  {announcement.link ? (
                    <Link
                      href={announcement.link}
                      className="text-xs sm:text-sm font-black text-[#0B192C] hover:text-primary transition-colors leading-relaxed sm:leading-normal break-words text-balance max-w-full sm:max-w-xl underline-offset-4 hover:underline"
                    >
                      {announcement.text}
                    </Link>
                  ) : (
                    <span className="text-xs sm:text-sm font-black text-[#0B192C] leading-relaxed sm:leading-normal break-words text-balance max-w-full sm:max-w-xl">
                      {announcement.text}
                    </span>
                  )}
                </div>
              </Banner>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ----------------------------------------------------------------- */}
      {/* 1. MAIN HERO BANNER / SLIDER (Extended Luxury Showcase)          */}
      {/* ----------------------------------------------------------------- */}
      <section
        className={cn(
          "w-full max-w-[1440px] 2xl:max-w-[1536px] mx-auto px-4 sm:px-6 md:px-8 pb-6 sm:pb-8 transition-all duration-300 ease-out",
          isBannerVisible ? "pt-36 sm:pt-40 md:pt-44" : "pt-24 sm:pt-28 md:pt-30"
        )}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocus={() => setIsPaused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsPaused(false);
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="relative w-full h-[min(320px,60svh)] sm:h-[min(400px,65svh)] md:h-[min(500px,70svh)] lg:h-[min(560px,75svh)] xl:h-[min(600px,78svh)] rounded-2xl md:rounded-3xl overflow-hidden border border-sky-100/90 bg-[#0B192C]">
          <AnimatePresence initial={false}>
            <motion.div
              key={currentSlide.id || currentSlideIndex}
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.3, ease: [0.23, 1, 0.32, 1] }}
              className="absolute inset-0 w-full h-full"
            >
              <Link
                href={currentSlide.cta_link || "/products"}
                className="block relative w-full h-full group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
              >
                {currentSlide.image_url && (
                  <>
                    <img
                      src={currentSlide.image_url}
                      alt=""
                      width={1600}
                      height={900}
                      className="w-full h-full object-cover object-center"
                      loading="eager"
                      decoding="async"
                      fetchPriority={currentSlideIndex === 0 ? "high" : "auto"}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = "/placeholder.webp";
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B192C]/90 via-[#0B192C]/35 to-transparent md:bg-gradient-to-l md:from-[#0B192C]/95 md:via-[#0B192C]/50 md:to-transparent" />
                  </>
                )}

                {/* Banner Editorial Typography & Actions */}
                <div className="absolute inset-0 flex flex-col justify-end md:justify-center px-6 sm:px-12 md:px-16 lg:px-20 text-right z-10 pointer-events-none">
                  <div className="max-w-2xl lg:max-w-3xl space-y-2.5 md:space-y-4 pointer-events-auto pb-8 sm:pb-0">
                    {currentSlide.badge && (
                      <div className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-white/15 border border-white/25 text-white w-fit">
                        <span className="text-[11px] sm:text-xs font-bold text-white tracking-wide">
                          {currentSlide.badge}
                        </span>
                      </div>
                    )}

                    <h1 className="text-2xl sm:text-4xl md:text-5xl lg:text-6xl font-black text-white leading-tight md:leading-[1.15]">
                      {currentSlide.title}
                    </h1>

                    {currentSlide.subtitle && (
                      <p className="text-xs sm:text-sm md:text-base lg:text-lg text-sky-100/90 font-medium line-clamp-2 md:line-clamp-3 leading-relaxed max-w-xl lg:max-w-2xl">
                        {currentSlide.subtitle}
                      </p>
                    )}

                    <div className="pt-2 md:pt-4 flex justify-end sm:justify-start">
                      <span className="inline-flex items-center gap-1.5 sm:gap-2 min-h-11 px-5 sm:px-8 py-2.5 sm:py-3.5 rounded-full bg-primary text-white text-xs sm:text-sm md:text-base font-bold transition-colors duration-200 group-hover:bg-primary-hover group-active:scale-[0.98]">
                        {currentSlide.cta_label || "مشاهده محصولات"}
                        <ArrowLeft aria-hidden="true" className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            </motion.div>
          </AnimatePresence>

          {/* Navigation Arrows (Glass Pills) */}
          {heroSlides.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  prevSlide();
                }}
                aria-label="اسلاید قبلی"
                className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-20 h-11 w-11 rounded-full bg-[#0B192C]/70 hover:bg-[#0B192C] text-white border border-white/25 flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <ChevronRight aria-hidden="true" className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  nextSlide();
                }}
                aria-label="اسلاید بعدی"
                className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-20 h-11 w-11 rounded-full bg-[#0B192C]/70 hover:bg-[#0B192C] text-white border border-white/25 flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <ChevronLeft aria-hidden="true" className="w-5 h-5" />
              </button>

              {/* Slider Dots / Progress Track */}
              <div className="absolute bottom-1.5 sm:bottom-4 left-0 right-0 z-20 flex items-center justify-center">
                {heroSlides.map((_, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setActiveSlide(index)}
                    aria-label={`نمایش اسلاید ${toPersianDigits(index + 1)}`}
                    aria-current={currentSlideIndex === index ? "true" : undefined}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <span
                      aria-hidden="true"
                      className={`h-2 rounded-full transition-[width,background-color] duration-200 ease-out ${
                        currentSlideIndex === index
                          ? "w-7 bg-primary"
                          : "w-2 bg-white/60 hover:bg-white"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      {/* ----------------------------------------------------------------- */}
      {/* 2. CATEGORIES SECTION (Smooth Horizontal Slider with Navigation)   */}
      {/* ----------------------------------------------------------------- */}
      <section className="w-full max-w-7xl mx-auto px-4 md:px-6 py-6 sm:py-8">
        <Reveal className="flex items-center justify-between mb-4 pb-2 border-b border-sky-100/70">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-primary" />
            <h2 className="text-sm md:text-base font-extrabold text-[#0B192C]">
              دسته‌بندی‌ها
            </h2>
          </div>
        </Reveal>

        {/* Categories Horizontal Slider Track */}
        <div className="relative group/cats px-11 sm:px-14">
          <button
            type="button"
            onClick={() => handleCategoriesScroll("prev")}
            disabled={!canScrollCategoriesPrev}
            aria-label="دسته‌بندی‌های قبلی"
            className={cn(
              "flex absolute right-0 top-[46px] sm:top-[56px] -translate-y-1/2 z-10 h-11 w-11 rounded-full border items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              canScrollCategoriesPrev
                ? "bg-white hover:bg-primary text-slate-700 hover:text-white border-sky-200"
                : "opacity-0 pointer-events-none invisible"
            )}
          >
            <ChevronRight aria-hidden="true" className="w-5 h-5" />
          </button>

          <div
            ref={categoriesRef}
            onScroll={checkCategoriesScroll}
            className="flex items-center gap-2.5 sm:gap-3.5 overflow-x-auto pb-3 pt-1 hide-scrollbar scroll-smooth snap-x snap-mandatory flex-nowrap"
          >
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/products?category=${encodeURIComponent(cat.slug || cat.name)}`}
                aria-label={`دسته‌بندی ${cat.name}`}
                className="group flex flex-col items-center gap-2 shrink-0 snap-start w-[84px] sm:w-[104px] py-1 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <span className="relative block w-[84px] h-[84px] sm:w-[104px] sm:h-[104px] rounded-full overflow-hidden bg-sky-50 border border-sky-100 group-hover:border-primary transition-colors duration-200">
                  <img
                    src={cat.image || "/placeholder.webp"}
                    alt={cat.name}
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = "/placeholder.webp";
                    }}
                  />
                </span>
                <span className="min-h-[2rem] text-[11px] sm:text-xs font-bold text-[#0B192C] group-hover:text-primary transition-colors text-center line-clamp-2 leading-tight">
                  {cat.name}
                </span>
              </Link>
            ))}
          </div>

          <button
            type="button"
            onClick={() => handleCategoriesScroll("next")}
            disabled={!canScrollCategoriesNext}
            aria-label="دسته‌بندی‌های بعدی"
            className={cn(
              "flex absolute left-0 top-[46px] sm:top-[56px] -translate-y-1/2 z-10 h-11 w-11 rounded-full border items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              canScrollCategoriesNext
                ? "bg-white hover:bg-primary text-slate-700 hover:text-white border-sky-200"
                : "opacity-0 pointer-events-none invisible"
            )}
          >
            <ChevronLeft aria-hidden="true" className="w-5 h-5" />
          </button>
        </div>
      </section>

      {/* ----------------------------------------------------------------- */}
      {/* 2.5 NEWEST PRODUCTS RAIL (First section under categories)         */}
      {/* ----------------------------------------------------------------- */}
      <ProductRail
        title="جدیدترین محصولات"
        subtitle="جدیدترین استایل‌ها و کالکشن‌های مد روز اضافه شده به فروشگاه ماوی"
        icon={<Shirt aria-hidden="true" className="w-4 h-4 text-white" />}
        products={newestProducts}
        viewAllHref="/products?sort=newest"
        emptyTitle="هنوز محصولی ثبت نشده است"
        emptyBody="محصولات جدید به‌زودی به کاتالوگ فروشگاه ماوی اضافه خواهند شد."
      />

      {/* ----------------------------------------------------------------- */}
      {/* 2.6 SPECIAL CURATED COLLECTIONS (Dynamic Backend Data)            */}
      {/* ----------------------------------------------------------------- */}
      <CollectionsSection initialCollections={initialCollections} />

      {/* ----------------------------------------------------------------- */}
      {/* 2.7 MAVI SUGGESTED SETS (CMS homepage.suggested_sets)             */}
      {/* ----------------------------------------------------------------- */}
      <SuggestedSetsSection content={suggestedSets} />

      {/* ----------------------------------------------------------------- */}
      {/* 3.5 DISCOUNTED PRODUCTS RAIL                                      */}
      {/* ----------------------------------------------------------------- */}
      {dealProducts.length > 0 && (
        <ProductRail
          title="تخفیفات شگفت‌انگیز"
          subtitle="بیشترین تخفیف‌های این هفته روی استایل‌ها و کالکشن‌های منتخب ماوی"
          icon={<Percent aria-hidden="true" className="w-4 h-4 text-white" />}
          iconTone="rose"
          products={dealProducts}
          viewAllHref="/products?has_discount=true"
          viewAllLabel="مشاهده همه تخفیف‌ها"
          ctaLabel="مشاهده همه تخفیف‌ها"
        />
      )}

      {/* ----------------------------------------------------------------- */}
      {/* 5.5 CMS DISCOUNT CAMPAIGN PROMOTIONAL BANNER (Above Footer)      */}
      {/* ----------------------------------------------------------------- */}
      {discountSection?.enabled && (
        <section className="w-full max-w-7xl mx-auto px-4 md:px-6 py-6 sm:py-10">
          <div className="relative overflow-hidden rounded-2xl md:rounded-3xl bg-[#0B192C] text-white p-6 sm:p-10 md:p-12">
            {/* Optional CMS background photo with a flat scrim */}
            {discountSection.background_image && (
              <div aria-hidden="true" className="absolute inset-0 z-0">
                <img
                  src={discountSection.background_image}
                  alt=""
                  className="w-full h-full object-cover opacity-30"
                  loading="lazy"
                  decoding="async"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
                <div className="absolute inset-0 bg-[#0B192C]/75" />
              </div>
            )}

            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-8">
              {/* Left Column: Campaign Copy */}
              <Reveal className="max-w-2xl space-y-4">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-white text-xs font-bold">
                  <Percent aria-hidden="true" className="w-3.5 h-3.5 text-sky-200" />
                  <span>تخفیف‌های ماوی</span>
                </div>

                <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-white leading-tight">
                  {discountSection.title || "تخفیف‌های این هفته ماوی"}
                </h2>

                {discountSection.subtitle && (
                  <p className="text-sm sm:text-base text-sky-100/90 leading-relaxed font-normal">
                    {discountSection.subtitle}
                  </p>
                )}

                {discountSection.expires_at && (
                  <div className="inline-flex items-center gap-2 text-xs font-medium text-sky-200 pt-1">
                    <Clock aria-hidden="true" className="w-4 h-4 text-sky-300" />
                    <span>مهلت استفاده از این تخفیف‌ها محدود است.</span>
                  </div>
                )}
              </Reveal>

              {/* Right Column: CTA Button */}
              <div className="shrink-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                <Button
                  asChild
                  size="lg"
                  className="rounded-full px-8 sm:px-10 h-12 bg-white text-primary font-black hover:bg-sky-50 active:scale-[0.98] transition-[background-color,transform] duration-150 text-sm cursor-pointer"
                >
                  <Link
                    href={discountSection.cta_link || "/products?has_discount=true"}
                    className="flex items-center justify-center gap-2.5"
                  >
                    <span>{discountSection.cta_text || "مشاهده محصولات تخفیف‌دار"}</span>
                    <ArrowLeft aria-hidden="true" className="w-4 h-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ----------------------------------------------------------------- */}
      {/* 5.5 CMS RECENT BLOG ARTICLES                                      */}
      {/* ----------------------------------------------------------------- */}
      <HomeBlogSection />

      {/* ----------------------------------------------------------------- */}
      {/* 6. TRUST & BRAND VALUES BAR                                       */}
      {/* ----------------------------------------------------------------- */}
      <section className="w-full max-w-7xl mx-auto px-4 md:px-6 pt-4 pb-2 sm:pb-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 text-center">
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-white border border-sky-100">
            <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Truck aria-hidden="true" className="w-5 h-5" />
            </div>
            <div className="text-right">
              <span className="text-xs md:text-sm font-bold text-[#0B192C] block">ارسال اکسپرس</span>
              <span className="text-[11px] md:text-xs text-slate-600 block">ارسال سریع به تمام کشور</span>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-white border border-sky-100">
            <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <ShieldCheck aria-hidden="true" className="w-5 h-5" />
            </div>
            <div className="text-right">
              <span className="text-xs md:text-sm font-bold text-[#0B192C] block">اصالت تضمینی</span>
              <span className="text-[11px] md:text-xs text-slate-600 block">متریال وارداتی درجه یک</span>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-white border border-sky-100">
            <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <RefreshCw aria-hidden="true" className="w-5 h-5" />
            </div>
            <div className="text-right">
              <span className="text-xs md:text-sm font-bold text-[#0B192C] block">ضمانت تعویض</span>
              <span className="text-[11px] md:text-xs text-slate-600 block">۷ روز تعویض سایز آسان</span>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-white border border-sky-100">
            <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Headphones aria-hidden="true" className="w-5 h-5" />
            </div>
            <div className="text-right">
              <span className="text-xs md:text-sm font-bold text-[#0B192C] block">پشتیبانی ماوی</span>
              <span className="text-[11px] md:text-xs text-slate-600 block">پاسخگویی سریع ۲۴ ساعته</span>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
