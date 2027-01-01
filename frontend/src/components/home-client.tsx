"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  TrendingUp,
  Sparkles,
  Truck,
  ShieldCheck,
  RefreshCw,
  Headphones,
  ArrowRight,
  Clock,
  Percent,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/banner";
import { cn } from "@/lib/utils";
import ProductRail, { type RailProduct } from "@/components/home/product-rail";
import { getDiscountInfo } from "@/lib/price-utils";
import { api } from "@/lib/api";
import { getCategoriesWithImages, CategoryItem } from "@/lib/categories";
import { normalizeSuggestedSets } from "@/lib/suggested-sets";
import { Reveal } from "@/components/gsap/reveal";
import AtelierBlueprintBg from "@/components/home/atelier-blueprint-bg";

const CollectionsSection = dynamic(
  () => import("@/components/collections-section").then((mod) => mod.CollectionsSection),
  {
    ssr: true,
    loading: () => (
      <div className="py-12 px-4 md:px-12 max-w-7xl mx-auto animate-pulse">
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

const PLACEHOLDER_HERO_SLIDE: HeroSlide = {
  id: "placeholder-slide",
  title: "فروشگاه تخصصی مد و پوشاک ماوی",
  subtitle: "مجموعه‌ای فاخر از برترین استایل‌ها و پوشاک باکیفیت و بااصالت",
  badge: "ماوی MAVI",
  cta_label: "مشاهده محصولات",
  cta_link: "/products",
  image_url: "/placeholder.webp",
};

const DEFAULT_ADDITIONAL_SLIDES: HeroSlide[] = [
  {
    id: "hero-slide-2",
    title: "کالکشن شیک و بهاره ماوی",
    subtitle: "ترکیب اصالت و مینیمالیسم مدرن با پارچه‌های فوق‌العاده باکیفیت و تن‌خور عالی",
    badge: "استایل برتر فصل",
    cta_label: "مشاهده کالکشن بهاره",
    cta_link: "/collections/spring-2026",
    image_url: "https://images.unsplash.com/photo-1445205170230-053b83016050?q=80&w=1600&auto=format&fit=crop",
  },
  {
    id: "hero-slide-3",
    title: "استایل مینیمال و پرفروش",
    subtitle: "ظرافت در جزئیات، راحتی در هر حرکت و طراحی بدون تاریخ انقضا برای خاص‌پسندان",
    badge: "منتخب استایلیست‌ها",
    cta_label: "خرید پرفروش‌ترین‌ها",
    cta_link: "/collections/best-sellers",
    image_url: "https://images.unsplash.com/photo-1469334031218-e382a71b716b?q=80&w=1600&auto=format&fit=crop",
  },
];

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
          subtitle: unwrapped.subtitle || "طراحی‌های اختصاصی و دوخت باکیفیت برای درخشش شما در هر موقعیت",
          badge: unwrapped.badge || "کالکشن جدید ۲۰۲۶",
          cta_label: unwrapped.cta_label || "مشاهده جدیدترین‌ها",
          cta_link: unwrapped.cta_link || "/products",
          image_url: unwrapped.image_url,
        },
      ];
      if (list.length === 1) {
        list = [...list, ...DEFAULT_ADDITIONAL_SLIDES];
      }
    }
    if (list.length === 0) {
      return [PLACEHOLDER_HERO_SLIDE, ...DEFAULT_ADDITIONAL_SLIDES];
    }
    return list;
  });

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
                subtitle: heroData.subtitle || "طراحی‌های اختصاصی و دوخت باکیفیت برای درخشش شما در هر موقعیت",
                badge: heroData.badge || "کالکشن جدید ۲۰۲۶",
                cta_label: heroData.cta_label || "مشاهده جدیدترین‌ها",
                cta_link: heroData.cta_link || "/products",
                image_url: heroData.image_url,
              },
            ];
            if (list.length === 1) {
              list = [...list, ...DEFAULT_ADDITIONAL_SLIDES];
            }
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
    if (isPaused || heroSlides.length <= 1) return;
    const interval = setInterval(() => {
      nextSlide();
    }, 5000);
    return () => clearInterval(interval);
  }, [isPaused, nextSlide, heroSlides.length]);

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
      <AtelierBlueprintBg />
      {/* ----------------------------------------------------------------- */}
      {/* STICKY ANNOUNCEMENT RIBBON (Pinned below Navbar with Animation)   */}
      {/* ----------------------------------------------------------------- */}
      <AnimatePresence>
        {isBannerVisible && (
          <motion.div
            key="top-announcement-sticky"
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96, height: 0, transition: { duration: 0.35, ease: "easeInOut" } }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="fixed top-[5.375rem] md:top-24 left-0 right-0 z-40 flex justify-center px-2 sm:px-4 pointer-events-none"
          >
            <div className="w-full max-w-5xl pointer-events-auto">
              <Banner
                id="top-mavi-announcement"
                variant="rainbow"
                persistDismiss={false}
                onClose={() => setIsBannerDismissed(true)}
                xColor="text-slate-500 hover:text-[#0082CA] hover:bg-sky-100/60"
                className="rounded-2xl sm:rounded-full border border-sky-300/80 bg-gradient-to-l from-sky-50/95 via-white to-sky-50/95 shadow-md shadow-[#0082CA]/10 ring-1 ring-sky-200/50 backdrop-blur-xl w-full py-2 sm:py-2.5 px-8 sm:px-6"
              >
                <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 text-center max-w-full">
                  <span className="bg-amber-400 text-[#0B192C] font-black text-[10px] sm:text-xs px-2.5 py-0.5 rounded-full uppercase tracking-wider shrink-0 shadow-sm shadow-amber-400/30 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-[#0082CA] fill-[#0082CA]/20 shrink-0" />
                    {announcement.badge || "پیشنهاد ماوی"}
                  </span>
                  {announcement.link ? (
                    <Link
                      href={announcement.link}
                      className="text-xs sm:text-sm font-black text-[#0B192C] hover:text-[#0082CA] transition-colors leading-relaxed sm:leading-normal break-words text-balance max-w-full sm:max-w-xl underline-offset-4 hover:underline"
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
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="relative w-full h-[320px] sm:h-[400px] md:h-[500px] lg:h-[560px] xl:h-[600px] rounded-3xl md:rounded-[2.5rem] overflow-hidden shadow-2xl shadow-sky-950/15 border border-sky-100/90 bg-[#0B192C]">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentSlide.id || currentSlideIndex}
              initial={{ opacity: 0, scale: 1.02 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.65, ease: "easeInOut" }}
              className="absolute inset-0 w-full h-full"
            >
              <Link
                href={currentSlide.cta_link || "/products"}
                className="block relative w-full h-full group cursor-pointer"
              >
                {/* Background Photography with Rich Gradient Scrim */}
                <img
                  src={currentSlide.image_url || "/placeholder.webp"}
                  alt={currentSlide.title}
                  className="w-full h-full object-cover object-center transition-transform duration-1000 group-hover:scale-105"
                  loading="eager"
                  decoding="async"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = "/placeholder.webp";
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B192C]/90 via-[#0B192C]/35 to-transparent md:bg-gradient-to-l md:from-[#0B192C]/95 md:via-[#0B192C]/50 md:to-transparent" />

                {/* Banner Editorial Typography & Actions */}
                <div className="absolute inset-0 flex flex-col justify-end md:justify-center px-6 sm:px-12 md:px-16 lg:px-20 text-right z-10 pointer-events-none">
                  <div className="max-w-2xl lg:max-w-3xl space-y-2.5 md:space-y-4 pointer-events-auto pb-8 sm:pb-0">
                    {currentSlide.badge && (
                      <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/20 border border-white/30 text-white backdrop-blur-md w-fit shadow-sm">
                        <Sparkles className="w-3.5 h-3.5 text-sky-300" />
                        <span className="text-[11px] sm:text-xs font-bold text-white tracking-wide">
                          {currentSlide.badge}
                        </span>
                      </div>
                    )}

                    <h1 className="text-2xl sm:text-4xl md:text-5xl lg:text-6xl font-black text-white leading-tight md:leading-[1.15] drop-shadow-md">
                      {currentSlide.title}
                    </h1>

                    <p className="text-xs sm:text-sm md:text-base lg:text-lg text-sky-100/90 font-medium line-clamp-2 md:line-clamp-3 leading-relaxed max-w-xl lg:max-w-2xl drop-shadow">
                      {currentSlide.subtitle}
                    </p>

                    <div className="pt-2 md:pt-4 flex justify-end sm:justify-start">
                      <span className="inline-flex items-center gap-1.5 sm:gap-2 px-4 py-2 sm:px-8 sm:py-3.5 rounded-full bg-[#0082CA] text-white text-[11px] sm:text-sm md:text-base font-bold shadow-lg shadow-[#0082CA]/30 group-hover:bg-[#006CA8] transition-all transform group-hover:scale-105 active:scale-[0.98]">
                        {currentSlide.cta_label || "مشاهده و خرید"}
                        <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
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
                onClick={(e) => {
                  e.preventDefault();
                  prevSlide();
                }}
                aria-label="اسلاید قبلی"
                className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-black/35 hover:bg-black/60 text-white border border-white/20 backdrop-blur-md flex items-center justify-center transition-all hover:scale-110 active:scale-95 cursor-pointer shadow-lg"
              >
                <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
              </button>
              <button
                onClick={(e) => {
                  e.preventDefault();
                  nextSlide();
                }}
                aria-label="اسلاید بعدی"
                className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-black/35 hover:bg-black/60 text-white border border-white/20 backdrop-blur-md flex items-center justify-center transition-all hover:scale-110 active:scale-95 cursor-pointer shadow-lg"
              >
                <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
              </button>

              {/* Slider Dots / Progress Track */}
              <div className="absolute bottom-3 sm:bottom-6 left-0 right-0 z-20 flex items-center justify-center gap-2">
                {heroSlides.map((_, index) => (
                  <button
                    key={index}
                    onClick={() => setActiveSlide(index)}
                    aria-label={`انتقال به اسلاید ${index + 1}`}
                    className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                      currentSlideIndex === index
                        ? "w-7 sm:w-8 bg-[#0082CA] shadow-md shadow-[#0082CA]/50"
                        : "w-2 bg-white/40 hover:bg-white/70"
                    }`}
                  />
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
            <span className="w-2.5 h-2.5 rounded-full bg-[#0082CA]" />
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
              "flex absolute right-0 top-[46px] sm:top-[56px] -translate-y-1/2 z-10 w-9 h-9 sm:w-10 sm:h-10 rounded-full border shadow-sm backdrop-blur-sm items-center justify-center transition-all duration-200 cursor-pointer",
              canScrollCategoriesPrev
                ? "bg-white/95 hover:bg-[#0082CA] text-slate-700 hover:text-white border-sky-200 shadow-md hover:shadow-lg active:scale-95 opacity-100 scale-100 pointer-events-auto"
                : "opacity-0 scale-75 pointer-events-none invisible"
            )}
          >
            <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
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
                className="group flex flex-col items-center gap-2 shrink-0 snap-start w-[84px] sm:w-[104px] py-1 focus-visible:outline-none"
              >
                <span className="relative block w-[84px] h-[84px] sm:w-[104px] sm:h-[104px] rounded-full overflow-hidden bg-sky-50 border border-sky-100 group-hover:border-[#0082CA] group-focus-visible:ring-2 group-focus-visible:ring-[#0082CA] group-focus-visible:ring-offset-2 transition-[border-color,box-shadow] duration-200 shadow-sm group-hover:shadow-md">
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
                <span className="min-h-[2rem] text-[11px] sm:text-xs font-bold text-[#0B192C] group-hover:text-[#0082CA] transition-colors text-center line-clamp-2 leading-tight">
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
              "flex absolute left-0 top-[46px] sm:top-[56px] -translate-y-1/2 z-10 w-9 h-9 sm:w-10 sm:h-10 rounded-full border shadow-sm backdrop-blur-sm items-center justify-center transition-all duration-200 cursor-pointer",
              canScrollCategoriesNext
                ? "bg-white/95 hover:bg-[#0082CA] text-slate-700 hover:text-white border-sky-200 shadow-md hover:shadow-lg active:scale-95 opacity-100 scale-100 pointer-events-auto"
                : "opacity-0 scale-75 pointer-events-none invisible"
            )}
          >
            <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>
      </section>

      {/* ----------------------------------------------------------------- */}
      {/* 2.5 NEWEST PRODUCTS RAIL (First section under categories)         */}
      {/* ----------------------------------------------------------------- */}
      <ProductRail
        title="جدیدترین محصولات"
        subtitle="جدیدترین استایل‌ها و کالکشن‌های مد روز اضافه شده به فروشگاه ماوی"
        icon={<Sparkles className="w-4 h-4 text-white" />}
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
          icon={<Percent className="w-4 h-4 text-white" />}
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
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B192C] via-[#004870] to-[#0082CA] text-white p-6 sm:p-10 md:p-12 shadow-2xl border border-sky-400/20">
            {/* Background image overlay if provided */}
            {discountSection.background_image && (
              <div className="absolute inset-0 z-0">
                <img
                  src={discountSection.background_image}
                  alt={discountSection.title || "کمپین تخفیفات ماوی"}
                  className="w-full h-full object-cover opacity-25 mix-blend-overlay"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = "/placeholder.webp";
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#0B192C]/90 via-[#0B192C]/70 to-[#0082CA]/80" />
              </div>
            )}

            {/* Glowing Accent Orbs */}
            <div className="absolute -top-24 -left-24 w-80 h-80 bg-[#0091DF]/20 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -right-24 w-80 h-80 bg-white/10 rounded-full blur-3xl pointer-events-none" />

            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-8">
              {/* Left Column: Campaign Copy */}
              <Reveal className="max-w-2xl space-y-4">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-white text-xs font-bold shadow-sm">
                  <Percent className="w-3.5 h-3.5 text-sky-200" />
                  <span>فروش فوق‌العاده و محدود</span>
                </div>

                <h2 className="text-2xl sm:text-3xl md:text-4xl font-black text-white tracking-tight leading-tight">
                  {discountSection.title || "جشنواره تخفیفات استثنایی ماوی"}
                </h2>

                <p className="text-sm sm:text-base text-sky-100/90 leading-relaxed font-normal">
                  {discountSection.subtitle ||
                    "فرصت ویژه خرید شیک‌ترین استایل‌ها و کالکشن‌های مد و پوشاک با تخفیف‌های شگفت‌انگیز"}
                </p>

                {/* Expiration Note / Badge if deadline is present */}
                {discountSection.expires_at && (
                  <div className="inline-flex items-center gap-2 text-xs font-medium text-sky-200/90 pt-1">
                    <Clock className="w-4 h-4 text-sky-300" />
                    <span>مهلت استفاده از تخفیف‌های این کمپین محدود است.</span>
                  </div>
                )}
              </Reveal>

              {/* Right Column: CTA Button */}
              <div className="shrink-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                <Button
                  asChild
                  size="lg"
                  className="rounded-full px-8 sm:px-10 py-4 bg-white text-[#0082CA] font-black hover:bg-sky-50 shadow-xl shadow-black/20 hover:shadow-2xl active:scale-[0.98] transition-all text-sm cursor-pointer"
                >
                  <Link
                    href={discountSection.cta_link || "/products?has_discount=true"}
                    className="flex items-center justify-center gap-2.5"
                  >
                    <span>{discountSection.cta_text || "مشاهده محصولات جشنواره"}</span>
                    <ArrowLeft className="w-4 h-4 rtl:-scale-x-100" />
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
          <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-white border border-sky-100 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-sky-100 text-[#0082CA] flex items-center justify-center shrink-0 shadow-sm">
              <Truck className="w-5 h-5 text-[#0082CA]" />
            </div>
            <div className="text-right">
              <span className="text-xs md:text-sm font-bold text-[#0B192C] block">ارسال اکسپرس</span>
              <span className="text-[10px] md:text-xs text-slate-500 block">ارسال سریع به تمام کشور</span>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-white border border-sky-100 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-sky-100 text-[#0082CA] flex items-center justify-center shrink-0 shadow-sm">
              <ShieldCheck className="w-5 h-5 text-[#0082CA]" />
            </div>
            <div className="text-right">
              <span className="text-xs md:text-sm font-bold text-[#0B192C] block">اصالت تضمینی</span>
              <span className="text-[10px] md:text-xs text-slate-500 block">متریال وارداتی درجه یک</span>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-white border border-sky-100 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-sky-100 text-[#0082CA] flex items-center justify-center shrink-0 shadow-sm">
              <RefreshCw className="w-5 h-5 text-[#0082CA]" />
            </div>
            <div className="text-right">
              <span className="text-xs md:text-sm font-bold text-[#0B192C] block">ضمانت تعویض</span>
              <span className="text-[10px] md:text-xs text-slate-500 block">۷ روز تعویض سایز آسان</span>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-white border border-sky-100 shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-sky-100 text-[#0082CA] flex items-center justify-center shrink-0 shadow-sm">
              <Headphones className="w-5 h-5 text-[#0082CA]" />
            </div>
            <div className="text-right">
              <span className="text-xs md:text-sm font-bold text-[#0B192C] block">پشتیبانی ماوی</span>
              <span className="text-[10px] md:text-xs text-slate-500 block">پاسخگویی سریع ۲۴ ساعته</span>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
