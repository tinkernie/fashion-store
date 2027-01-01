"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, Sparkles, Maximize2, Layers } from "lucide-react";

interface GalleryImageRecord {
  url?: string;
  image_url?: string;
  image?: string;
  src?: string;
  file?: string;
  path?: string;
}

type GalleryImageInput = string | GalleryImageRecord | null | undefined;

interface GalleryVariantData {
  image?: string | null;
  image_url?: string | null;
  metadata?: {
    image?: string | null;
    images?: GalleryImageInput[];
  } | null;
}

interface GalleryProductData {
  id?: string;
  name?: string;
  title?: string;
  imageUrl?: string | null;
  image_url?: string | null;
  image?: string | null;
  images?: GalleryImageInput[];
  metadata?: {
    images?: GalleryImageInput[];
  } | null;
  variants?: GalleryVariantData[];
}

interface ProductGalleryProps {
  product: GalleryProductData | null | undefined;
  discountInfo?: {
    hasDiscount: boolean;
    discountPercent?: number | null;
    remainingTime?: string | null;
  };
  matchedVariant?: GalleryVariantData | null;
}

// PhotoSwipe needs real dimensions per slide; the browser already caches the gallery images.
function loadSlideSize(src: string): Promise<{ src: string; width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () =>
      resolve({ src, width: img.naturalWidth || 1200, height: img.naturalHeight || 1600 });
    img.onerror = () => resolve({ src: "/placeholder.webp", width: 1200, height: 1600 });
    img.src = src;
  });
}

export default function ProductGallery({
  product,
  discountInfo,
  matchedVariant,
}: ProductGalleryProps) {
  const prefersReducedMotion = useReducedMotion();

  // Extract all available images in deterministic display order
  const images = useMemo(() => {
    const list: string[] = [];

    const addImg = (item: GalleryImageInput) => {
      if (!item) return;
      if (typeof item === "string" && item.trim()) {
        list.push(item.trim());
      } else if (typeof item === "object") {
        const u =
          item.url ||
          item.image_url ||
          item.image ||
          item.src ||
          item.file ||
          item.path;
        if (typeof u === "string" && u.trim()) {
          list.push(u.trim());
        }
      }
    };

    if (matchedVariant) {
      addImg(matchedVariant.image);
      addImg(matchedVariant.image_url);
      addImg(matchedVariant.metadata?.image);
      if (Array.isArray(matchedVariant.metadata?.images)) {
        matchedVariant.metadata.images.forEach(addImg);
      }
    }

    if (Array.isArray(product?.images)) {
      product.images.forEach(addImg);
    }

    if (Array.isArray(product?.metadata?.images)) {
      product.metadata.images.forEach(addImg);
    }

    if (Array.isArray(product?.variants)) {
      product.variants.forEach((v) => {
        addImg(v?.image);
        addImg(v?.image_url);
        addImg(v?.metadata?.image);
        if (Array.isArray(v?.metadata?.images)) {
          v.metadata.images.forEach(addImg);
        }
      });
    }

    addImg(product?.imageUrl);
    addImg(product?.image_url);
    addImg(product?.image);

    const unique = Array.from(new Set(list));
    if (unique.length === 0) {
      unique.push("/placeholder.webp");
    }

    return unique;
  }, [product, matchedVariant]);

  const [emblaRef, emblaApi] = useEmblaCarousel({
    loop: images.length > 1,
    direction: "rtl",
  });
  const [selected, setSelected] = useState(0);

  const thumbStripRef = useRef<HTMLDivElement>(null);
  const activeThumbRef = useRef<HTMLButtonElement>(null);
  const lightboxOpenRef = useRef(false);
  const prevProductIdRef = useRef(product?.id);

  const safeIndex = selected < images.length ? selected : 0;

  useEffect(() => {
    if (!emblaApi) return;
    const onSelect = () => setSelected(emblaApi.selectedScrollSnap());
    onSelect();
    emblaApi.on("select", onSelect);
    emblaApi.on("reInit", onSelect);
    return () => {
      emblaApi.off("select", onSelect);
      emblaApi.off("reInit", onSelect);
    };
  }, [emblaApi]);

  // Slides change when the variant or product changes; reset to the first image on product switch.
  useEffect(() => {
    if (!emblaApi) return;
    const productChanged = prevProductIdRef.current !== product?.id;
    prevProductIdRef.current = product?.id;
    emblaApi.reInit();
    if (productChanged) emblaApi.scrollTo(0, true);
  }, [emblaApi, images, product?.id]);

  // Keep the active thumbnail centered in its strip without touching page scroll.
  useEffect(() => {
    if (images.length <= 1) return;
    const container = thumbStripRef.current;
    const thumb = activeThumbRef.current;
    if (!container || !thumb) return;
    const containerRect = container.getBoundingClientRect();
    const thumbRect = thumb.getBoundingClientRect();
    container.scrollBy({
      left: thumbRect.left + thumbRect.width / 2 - (containerRect.left + containerRect.width / 2),
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  }, [safeIndex, images.length, prefersReducedMotion]);

  // In RTL (1 on right -> N on left), ArrowLeft advances to the next image.
  useEffect(() => {
    if (!emblaApi) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lightboxOpenRef.current) return;
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;

      if (e.key === "ArrowLeft") {
        emblaApi.scrollNext();
      } else if (e.key === "ArrowRight") {
        emblaApi.scrollPrev();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [emblaApi]);

  const productTitle = product?.name || product?.title || "محصول";

  const openLightbox = useCallback(
    async (index: number = emblaApi?.selectedScrollSnap() ?? 0) => {
      if (lightboxOpenRef.current) return;
      lightboxOpenRef.current = true;
      try {
        const [{ default: PhotoSwipe }] = await Promise.all([
          import("photoswipe"),
          import("photoswipe/style.css"),
        ]);
        const dataSource = await Promise.all(images.map(loadSlideSize));
        const lightbox = new PhotoSwipe({
          dataSource: dataSource.map((item, idx) => ({
            ...item,
            alt: `${productTitle} - تصویر ${idx + 1}`,
          })),
          index,
          bgOpacity: 0.95,
        });
        lightbox.on("close", () => {
          lightboxOpenRef.current = false;
        });
        lightbox.init();
      } catch (error) {
        lightboxOpenRef.current = false;
        console.error("Failed to open gallery lightbox:", error);
      }
    },
    [emblaApi, images, productTitle]
  );

  return (
    <div className="space-y-4 select-none" dir="rtl">
      {/* Main Slide Viewer Container */}
      <div className="relative w-full aspect-[3/4] max-h-[46vh] sm:max-h-[500px] md:max-h-[540px] lg:max-h-[580px] max-w-full mx-auto bg-sky-50/40 rounded-2xl sm:rounded-3xl overflow-hidden border border-sky-100 shadow-xl shadow-sky-950/5 group">
        {/* Discount Badge (Top Right) */}
        {discountInfo?.hasDiscount && (
          <div className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 z-20 flex flex-col items-end gap-1.5 pointer-events-none">
            <span className="px-3.5 py-1.5 rounded-full bg-rose-500 text-white text-xs font-black shadow-md flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              ٪{discountInfo.discountPercent} تخفیف
            </span>
            {discountInfo.remainingTime && (
              <span className="px-2.5 py-0.5 rounded-full bg-white/95 backdrop-blur-md text-rose-600 text-[10px] font-bold border border-rose-200 shadow-sm">
                مهلت: {discountInfo.remainingTime}
              </span>
            )}
          </div>
        )}

        {/* Top-Left Cluster: Counter + Visible Mobile/Desktop Fullscreen Trigger */}
        <div
          className="absolute top-3.5 left-3.5 sm:top-4 sm:left-4 z-20 flex items-center gap-2"
          dir="ltr"
        >
          {images.length > 1 && (
            <span className="px-3 py-1.5 rounded-full bg-[#0082CA] text-white text-xs font-mono font-bold flex items-center gap-1.5 shadow-md shadow-[#0082CA]/25 pointer-events-none">
              <Layers className="w-3.5 h-3.5 text-white" aria-hidden="true" />
              <span>
                {safeIndex + 1} / {images.length}
              </span>
            </span>
          )}

          <button
            type="button"
            onClick={() => void openLightbox()}
            className="w-11 h-11 rounded-full bg-white/95 hover:bg-[#0082CA] text-slate-700 hover:text-white backdrop-blur-md border border-sky-100 transition-all flex items-center justify-center shadow-md cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0082CA] focus-visible:ring-offset-2 opacity-100 sm:[@media(hover:hover)]:opacity-85 sm:[@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100"
            title="مشاهده تمام صفحه تصویر"
            aria-label="مشاهده تمام صفحه تصویر"
          >
            <Maximize2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Embla Carousel (RTL) */}
        <div ref={emblaRef} className="w-full h-full overflow-hidden touch-pan-y">
          <div className="flex h-full">
            {images.map((url, idx) => (
              <div key={`${url}-${idx}`} className="relative min-w-0 flex-[0_0_100%] h-full">
                <button
                  type="button"
                  onClick={() => void openLightbox(idx)}
                  aria-label={`بزرگ‌نمایی ${productTitle} - تصویر ${idx + 1}`}
                  className="w-full h-full block p-0 border-0 bg-transparent cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0082CA] focus-visible:ring-inset"
                >
                  <img
                    src={url}
                    alt={`${productTitle} - تصویر ${idx + 1}`}
                    className="w-full h-full object-cover object-top pointer-events-none"
                    loading={idx === 0 ? "eager" : "lazy"}
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = "/placeholder.webp";
                    }}
                    draggable={false}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Desktop RTL Navigation Buttons (Right = Previous, Left = Next) */}
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => emblaApi?.scrollPrev()}
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-[#0082CA] hover:bg-[#006CA8] text-white border border-sky-300/30 backdrop-blur-md transition-all items-center justify-center shadow-xl shadow-[#0082CA]/30 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:scale-110 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200"
              aria-label="تصویر قبلی"
              title="تصویر قبلی (کلید راست)"
            >
              <ChevronRight className="w-6 h-6 text-white" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => emblaApi?.scrollNext()}
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-[#0082CA] hover:bg-[#006CA8] text-white border border-sky-300/30 backdrop-blur-md transition-all items-center justify-center shadow-xl shadow-[#0082CA]/30 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:scale-110 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200"
              aria-label="تصویر بعدی"
              title="تصویر بعدی (کلید چپ)"
            >
              <ChevronLeft className="w-6 h-6 text-white" aria-hidden="true" />
            </button>
          </>
        )}

        {/* RTL Pagination Dots (1 on right -> N on left) */}
        {images.length > 1 && (
          <div className="absolute bottom-4 inset-x-0 z-20 flex flex-col items-center gap-1.5 pointer-events-none">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-md border border-sky-100 shadow-md pointer-events-auto">
              {images.map((_, idx) => (
                <button
                  key={`dot-${idx}`}
                  type="button"
                  onClick={() => emblaApi?.scrollTo(idx)}
                  className={`transition-all duration-300 rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0082CA] ${
                    idx === safeIndex
                      ? "w-6 h-1.5 bg-[#0082CA] shadow-sm"
                      : "w-1.5 h-1.5 bg-sky-200 hover:bg-sky-400"
                  }`}
                  aria-label={`رفتن به تصویر ${idx + 1}`}
                  aria-current={idx === safeIndex ? "true" : undefined}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* RTL Thumbnail Strip (1 on right -> N on left; unclipped scroll when overflowing) */}
      {images.length > 1 && (
        <div className="relative w-full">
          <div
            ref={thumbStripRef}
            className="flex items-center justify-start gap-2.5 sm:gap-3 w-fit max-w-full mx-auto overflow-x-auto pb-2 pt-1 px-1 no-scrollbar scroll-smooth snap-x snap-mandatory touch-pan-x"
            tabIndex={0}
            role="region"
            aria-label="گالری پیش‌نمایش بندانگشتی تصاویر کالا"
          >
            {images.map((url, idx) => {
              const isActive = idx === safeIndex;

              return (
                <button
                  key={`thumb-${url}-${idx}`}
                  ref={(el) => {
                    if (isActive) activeThumbRef.current = el;
                  }}
                  type="button"
                  onClick={() => emblaApi?.scrollTo(idx)}
                  className={`relative shrink-0 w-14 sm:w-18 aspect-[3/4] rounded-xl sm:rounded-2xl overflow-hidden border-2 transition-all duration-200 snap-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0082CA] ${
                    isActive
                      ? "border-[#0082CA] ring-2 ring-[#0082CA]/30 shadow-md scale-105 opacity-100"
                      : "border-sky-100 opacity-70 hover:opacity-100 hover:border-sky-300"
                  }`}
                  aria-label={`انتخاب تصویر ${idx + 1}`}
                  aria-current={isActive ? "true" : undefined}
                >
                  <img
                    src={url}
                    alt={`تصویر بندانگشتی ${idx + 1}`}
                    className="w-full h-full object-cover object-top"
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = "/placeholder.webp";
                    }}
                  />
                  {isActive && (
                    <div className="absolute inset-0 bg-[#0082CA]/10 pointer-events-none" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
