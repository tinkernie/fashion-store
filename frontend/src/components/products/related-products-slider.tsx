"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useReducedMotion } from "framer-motion";
import {
  ChevronRight,
  ChevronLeft,
  BadgeCheck,
  Star,
  ArrowLeft,
  Layers,
} from "lucide-react";
import { formatPrice, getDiscountInfo, toPersianDigits } from "@/lib/price-utils";

export interface RelatedProductItem {
  id: string;
  title: string;
  slug: string;
  price: number | string;
  discount_price?: number | string | null;
  discount_percent?: number | null;
  discount_expires_at?: string | null;
  is_discount_active?: boolean;
  imageUrl?: string;
  image_url?: string;
  category?: string;
  category_slug?: string;
  average_rating?: number | null;
  reviews_count?: number;
  is_manual_pin?: boolean;
}

interface RelatedProductsSliderProps {
  products: RelatedProductItem[];
  isLoading?: boolean;
  currentProductId?: string;
  className?: string;
  title?: string;
  subtitle?: string;
  badgeLabel?: string;
  icon?: React.ReactNode;
  headingId?: string;
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

export default function RelatedProductsSlider({
  products,
  isLoading = false,
  currentProductId,
  className = "",
  title = "محصولات مرتبط و مشابه",
  subtitle = "پیشنهادات هماهنگ بر اساس سبک، کالکشن و علایق خریداران این محصول",
  badgeLabel = "مدل",
  icon,
  headingId = "related-products-heading",
}: RelatedProductsSliderProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const reduceMotion = useReducedMotion();

  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftRef = useRef(0);
  const dragDistanceRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);

  const validProducts = products.filter(
    (p) => p.id !== currentProductId && p.slug !== currentProductId
  );

  const updateScrollState = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const { scrollLeft, scrollWidth, clientWidth } = container;
    const maxScroll = scrollWidth - clientWidth;

    if (maxScroll <= 5) {
      setCanScrollPrev(false);
      setCanScrollNext(false);
      return;
    }

    const currentAbs = Math.abs(scrollLeft);
    // RTL: scrollLeft starts at 0 (right edge) and goes negative as we scroll forward.
    setCanScrollPrev(currentAbs > 10);
    setCanScrollNext(currentAbs < maxScroll - 10);

    const firstCard = container.querySelector<HTMLElement>("[data-related-card]");
    const cardWidth = firstCard ? firstCard.offsetWidth + 16 : 280;
    const idx = Math.min(
      Math.max(0, Math.round(currentAbs / cardWidth)),
      Math.max(0, validProducts.length - 1)
    );
    setActiveIndex(idx);
  }, [validProducts.length]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    updateScrollState();
    const handleResize = () => updateScrollState();

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [updateScrollState, validProducts.length, isLoading]);

  const handleScroll = (direction: "prev" | "next") => {
    const container = containerRef.current;
    if (!container) return;

    const firstCard = container.querySelector<HTMLElement>("[data-related-card]");
    const cardWidth = firstCard ? firstCard.offsetWidth + 16 : 280;
    const scrollAmount = cardWidth * 1.5;

    const delta = direction === "next" ? -scrollAmount : scrollAmount;
    container.scrollBy({ left: delta, behavior: reduceMotion ? "auto" : "smooth" });
  };

  const scrollToDot = (index: number) => {
    const container = containerRef.current;
    if (!container) return;
    const cards = container.querySelectorAll<HTMLElement>("[data-related-card]");
    if (cards[index]) {
      cards[index].scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        inline: "start",
        block: "nearest",
      });
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    const container = containerRef.current;
    if (!container) return;

    isDraggingRef.current = true;
    setIsDragging(true);
    startXRef.current = e.pageX - container.offsetLeft;
    scrollLeftRef.current = container.scrollLeft;
    dragDistanceRef.current = 0;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current) return;
    const container = containerRef.current;
    if (!container) return;

    const x = e.pageX - container.offsetLeft;
    const walk = x - startXRef.current;
    dragDistanceRef.current = Math.abs(walk);
    container.scrollLeft = scrollLeftRef.current - walk;
  };

  const handleMouseUpOrLeave = () => {
    isDraggingRef.current = false;
    setIsDragging(false);
  };

  const handleCardClick = (e: React.MouseEvent) => {
    if (dragDistanceRef.current > 8) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  if (isLoading) {
    return (
      <section
        className={`border-t border-sky-100 pt-12 pb-6 space-y-6 ${className}`}
        aria-busy="true"
      >
        <span role="status" className="sr-only">
          در حال بارگذاری محصولات مرتبط
        </span>
        <div aria-hidden="true" className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-6 w-48 bg-sky-100 rounded-lg" />
            <div className="h-4 w-72 bg-sky-50 rounded-lg" />
          </div>
          <div className="flex gap-2">
            <div className="w-11 h-11 rounded-xl bg-sky-50" />
            <div className="w-11 h-11 rounded-xl bg-sky-50" />
          </div>
        </div>
        <div aria-hidden="true" className="flex gap-4 overflow-hidden py-2">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="w-[240px] sm:w-[260px] md:w-[280px] shrink-0 bg-white border border-sky-100 rounded-2xl p-3 space-y-3"
            >
              <div className="aspect-[3/4] w-full rounded-xl bg-sky-50" />
              <div className="h-3 w-20 bg-sky-100 rounded" />
              <div className="h-4 w-3/4 bg-sky-100 rounded" />
              <div className="h-4 w-1/2 bg-sky-50 rounded" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (validProducts.length === 0) {
    return null;
  }

  return (
    <section
      className={`border-t border-sky-100 pt-12 pb-4 space-y-6 scroll-mt-24 ${className}`}
      aria-labelledby={headingId}
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center"
            >
              {icon || <Layers className="w-4 h-4 text-white" />}
            </span>
            <h2
              id={headingId}
              className="text-xl md:text-2xl font-black text-slate-900"
            >
              {title}
            </h2>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-primary/10 text-primary">
              {toPersianDigits(validProducts.length)} {badgeLabel}
            </span>
          </div>
          <p className="text-xs md:text-sm text-slate-600">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <button
            type="button"
            onClick={() => handleScroll("prev")}
            disabled={!canScrollPrev}
            aria-label="محصولات قبلی"
            className={`w-11 h-11 rounded-xl bg-primary text-white flex items-center justify-center transition-colors hover:bg-primary-hover active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 ${FOCUS_RING}`}
          >
            <ChevronRight aria-hidden="true" className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => handleScroll("next")}
            disabled={!canScrollNext}
            aria-label="محصولات بعدی"
            className={`w-11 h-11 rounded-xl bg-primary text-white flex items-center justify-center transition-colors hover:bg-primary-hover active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 ${FOCUS_RING}`}
          >
            <ChevronLeft aria-hidden="true" className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="relative -mx-4 px-4 sm:mx-0 sm:px-0">
        <div
          ref={containerRef}
          onScroll={updateScrollState}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUpOrLeave}
          onMouseLeave={handleMouseUpOrLeave}
          className={`flex gap-3 sm:gap-4 md:gap-5 overflow-x-auto pb-4 pt-1 hide-scrollbar snap-x snap-mandatory select-none touch-pan-x ${
            isDragging ? "cursor-grabbing" : "cursor-grab"
          }`}
          style={{ WebkitOverflowScrolling: "touch" }}
        >
          {validProducts.map((item) => {
            const imageSrc = item.imageUrl || item.image_url || "/placeholder.webp";

            const disc = getDiscountInfo({
              price: item.price,
              discount_price: item.discount_price,
              discount_percent: item.discount_percent,
              is_discount_active: item.is_discount_active,
            });

            return (
              <div
                key={item.id}
                data-related-card
                className="w-[240px] sm:w-[260px] md:w-[280px] shrink-0 snap-start group"
              >
                <Link
                  href={`/products/${item.slug || item.id}`}
                  prefetch={false}
                  onClick={handleCardClick}
                  className={`block rounded-2xl ${FOCUS_RING}`}
                >
                  <div className="bg-white border border-sky-100 rounded-2xl p-3 transition-colors duration-200 hover:border-primary/50 flex flex-col h-full">
                    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-sky-50 border border-sky-100">
                      <img
                        src={imageSrc}
                        alt=""
                        width={280}
                        height={373}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = "/placeholder.webp";
                        }}
                        className="w-full h-full object-cover object-center transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                      />

                      <div className="absolute top-2.5 start-2.5 end-2.5 flex items-center justify-between gap-1 z-10">
                        {item.is_manual_pin ? (
                          <span className="px-2 py-0.5 rounded-md bg-white/95 border border-sky-100 text-primary text-[11px] font-semibold flex items-center gap-1">
                            <BadgeCheck aria-hidden="true" className="w-3 h-3" />
                            پیشنهاد استایلیست
                          </span>
                        ) : disc.hasDiscount ? (
                          <span className="px-2 py-0.5 rounded-md bg-primary text-white text-[11px] font-bold">
                            {toPersianDigits(disc.discountPercent)}٪ تخفیف
                          </span>
                        ) : (
                          <span />
                        )}

                        {item.category && (
                          <span className="text-[11px] font-medium text-slate-700 bg-white/95 border border-sky-100 px-2 py-0.5 rounded-md">
                            {item.category}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-col flex-1 justify-between space-y-2 px-1">
                      <div className="space-y-1">
                        <h3 className="text-xs md:text-sm font-bold text-slate-900 line-clamp-1 group-hover:text-primary transition-colors">
                          {item.title}
                        </h3>

                        {item.average_rating != null && (
                          <div className="flex items-center gap-1 text-amber-600 text-[11px]">
                            <Star aria-hidden="true" className="w-3 h-3 fill-current" />
                            <span className="font-bold">
                              {Number(item.average_rating).toLocaleString("fa-IR", {
                                minimumFractionDigits: 1,
                                maximumFractionDigits: 1,
                              })}
                            </span>
                            {Boolean(item.reviews_count) && (
                              <span className="text-slate-500 text-[11px]">
                                ({toPersianDigits(item.reviews_count)})
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="pt-1 border-t border-sky-100 flex items-baseline justify-between gap-2">
                        {disc.hasDiscount ? (
                          <div className="flex flex-col">
                            <span className="text-[11px] text-slate-500 line-through text-start">
                              {formatPrice(disc.basePrice)}
                            </span>
                            <span className="text-xs md:text-sm font-black text-primary text-start">
                              {formatPrice(disc.discountPrice)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs md:text-sm font-black text-primary text-start">
                            {formatPrice(item.price)}
                          </span>
                        )}

                        <span aria-hidden="true" className="text-slate-500 group-hover:text-primary transition-colors">
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              </div>
            );
          })}
        </div>

        <div className="mt-1 flex items-center justify-between gap-2 px-1">
          <span className="text-[11px] text-slate-600 sm:hidden">
            برای مشاهده موارد بیشتر بکشید
          </span>

          {validProducts.length > 1 && (
            <div className="flex items-center ms-auto">
              {validProducts.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => scrollToDot(i)}
                  aria-label={`رفتن به اسلاید ${toPersianDigits(i + 1)}`}
                  aria-current={i === activeIndex ? "true" : undefined}
                  className="inline-flex h-11 w-8 items-center justify-center rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <span
                    aria-hidden="true"
                    className={`block h-2 w-2 rounded-full transition-[opacity,transform,background-color] duration-200 ease-out ${
                      i === activeIndex
                        ? "bg-primary opacity-100 scale-110"
                        : "bg-sky-300 opacity-70 hover:opacity-100"
                    }`}
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
