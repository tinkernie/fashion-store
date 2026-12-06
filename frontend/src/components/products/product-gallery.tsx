"use client";

import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { motion, AnimatePresence, useReducedMotion, type PanInfo } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Maximize2,
  X,
  Layers,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from "lucide-react";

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

const SWIPE_OFFSET_THRESHOLD = 40;
const SWIPE_VELOCITY_THRESHOLD = 350;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const DOUBLE_TAP_ZOOM = 2.25;

// In RTL (index 0 on right -> N on left), dragging leftward (offsetX < 0) advances next (+1).
// Require displacement and velocity sign agreement on fast flicks so rebounds never invert direction.
function resolveSwipeDirection(offsetX: number, velocityX: number): 1 | -1 | 0 {
  if (
    offsetX < -SWIPE_OFFSET_THRESHOLD ||
    (offsetX < -12 && velocityX < -SWIPE_VELOCITY_THRESHOLD)
  ) {
    return 1;
  }
  if (
    offsetX > SWIPE_OFFSET_THRESHOLD ||
    (offsetX > 12 && velocityX > SWIPE_VELOCITY_THRESHOLD)
  ) {
    return -1;
  }
  return 0;
}

function getTouchDistance(touches: React.TouchList): number {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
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

  const [currentIndex, setCurrentIndex] = useState(0);
  const [prevProductId, setPrevProductId] = useState(product?.id);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Fullscreen zoom & pan state
  const [zoomScale, setZoomScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPinching, setIsPinching] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  // Reset gallery index & zoom when switching to a different product without effect cascades
  if (product?.id !== prevProductId) {
    setPrevProductId(product?.id);
    setCurrentIndex(0);
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
  }

  const safeIndex = currentIndex < images.length ? currentIndex : 0;

  const thumbnailRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const thumbnailContainerRef = useRef<HTMLDivElement>(null);
  const fullscreenThumbRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const fullscreenThumbContainerRef = useRef<HTMLDivElement>(null);
  const fullscreenStageRef = useRef<HTMLDivElement>(null);

  // Guard against firing tap-to-open after a horizontal swipe drag
  const hasDraggedRef = useRef(false);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const dragResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Touch pinch / double-tap / pan tracking inside fullscreen
  const pinchRef = useRef<{ initialDist: number; initialScale: number } | null>(null);
  const panDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const lastTapRef = useRef<number>(0);

  const resetZoom = useCallback(() => {
    setZoomScale(1);
    setPanOffset({ x: 0, y: 0 });
    setIsPanning(false);
  }, []);

  const openFullscreen = useCallback(() => {
    resetZoom();
    setIsFullscreen(true);
  }, [resetZoom]);

  const closeFullscreen = useCallback(() => {
    resetZoom();
    setIsFullscreen(false);
  }, [resetZoom]);

  const clampPan = useCallback(
    (x: number, y: number, scale: number) => {
      if (scale <= 1) return { x: 0, y: 0 };
      const stage = fullscreenStageRef.current;
      const maxX = stage ? ((scale - 1) * stage.clientWidth) / 2 : 300;
      const maxY = stage ? ((scale - 1) * stage.clientHeight) / 2 : 300;
      return {
        x: Math.max(-maxX, Math.min(maxX, x)),
        y: Math.max(-maxY, Math.min(maxY, y)),
      };
    },
    []
  );

  // Lock page scroll while fullscreen lightbox is open
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  useEffect(() => {
    return () => {
      if (dragResetTimerRef.current) clearTimeout(dragResetTimerRef.current);
    };
  }, []);

  const centerThumbnail = useCallback(
    (container: HTMLDivElement | null, thumb: HTMLButtonElement | null) => {
      if (!container || !thumb) return;
      const containerRect = container.getBoundingClientRect();
      const thumbRect = thumb.getBoundingClientRect();
      const scrollOffset =
        thumbRect.left + thumbRect.width / 2 - (containerRect.left + containerRect.width / 2);
      container.scrollBy({
        left: scrollOffset,
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });
    },
    [prefersReducedMotion]
  );

  useEffect(() => {
    centerThumbnail(thumbnailContainerRef.current, thumbnailRefs.current[safeIndex]);
  }, [safeIndex, centerThumbnail]);

  useEffect(() => {
    if (isFullscreen) {
      centerThumbnail(
        fullscreenThumbContainerRef.current,
        fullscreenThumbRefs.current[safeIndex]
      );
    }
  }, [safeIndex, isFullscreen, centerThumbnail]);

  const paginate = useCallback(
    (newDirection: 1 | -1) => {
      if (images.length <= 1) return;
      resetZoom();
      setDirection(newDirection);
      setCurrentIndex((prev) => {
        const base = prev < images.length ? prev : 0;
        let nextIndex = base + newDirection;
        if (nextIndex < 0) {
          nextIndex = images.length - 1;
        } else if (nextIndex >= images.length) {
          nextIndex = 0;
        }
        return nextIndex;
      });
    },
    [images.length, resetZoom]
  );

  const selectIndex = useCallback(
    (idx: number) => {
      if (idx === safeIndex) return;
      resetZoom();
      setDirection(idx > safeIndex ? 1 : -1);
      setCurrentIndex(idx);
    },
    [safeIndex, resetZoom]
  );

  const adjustZoom = useCallback(
    (delta: number) => {
      setZoomScale((prev) => {
        const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((prev + delta).toFixed(2))));
        if (next <= 1.02) {
          setPanOffset({ x: 0, y: 0 });
          return 1;
        }
        setPanOffset((p) => clampPan(p.x, p.y, next));
        return next;
      });
    },
    [clampPan]
  );

  const toggleDoubleTapZoom = useCallback(() => {
    if (zoomScale > 1.05) {
      resetZoom();
    } else {
      setZoomScale(DOUBLE_TAP_ZOOM);
      setPanOffset({ x: 0, y: 0 });
    }
  }, [zoomScale, resetZoom]);

  // Keyboard navigation for gallery and fullscreen lightbox
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") return;

      if (e.key === "ArrowLeft") {
        // In RTL (1 on right -> N on left), ArrowLeft advances to the next image
        paginate(1);
      } else if (e.key === "ArrowRight") {
        paginate(-1);
      } else if (e.key === "Escape" && isFullscreen) {
        closeFullscreen();
      } else if (isFullscreen && (e.key === "+" || e.key === "=")) {
        adjustZoom(0.5);
      } else if (isFullscreen && e.key === "-") {
        adjustZoom(-0.5);
      } else if (isFullscreen && e.key === "0") {
        resetZoom();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [paginate, isFullscreen, closeFullscreen, adjustZoom, resetZoom]);

  const markDragEnded = () => {
    if (dragResetTimerRef.current) clearTimeout(dragResetTimerRef.current);
    dragResetTimerRef.current = setTimeout(() => {
      hasDraggedRef.current = false;
    }, 100);
  };

  const handleMainDragEnd = (
    _: MouseEvent | TouchEvent | PointerEvent,
    { offset, velocity }: PanInfo
  ) => {
    const swipeDir = resolveSwipeDirection(offset.x, velocity.x);
    if (swipeDir !== 0) {
      paginate(swipeDir);
    }
    markDragEnded();
  };

  const handleFullscreenDragEnd = (
    _: MouseEvent | TouchEvent | PointerEvent,
    { offset, velocity }: PanInfo
  ) => {
    if (zoomScale > 1.05 || isPinching) return;
    const swipeDir = resolveSwipeDirection(offset.x, velocity.x);
    if (swipeDir !== 0) {
      paginate(swipeDir);
    }
  };

  const handleFullscreenTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      setIsPinching(true);
      pinchRef.current = {
        initialDist: getTouchDistance(e.touches),
        initialScale: zoomScale,
      };
      return;
    }

    if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        e.preventDefault();
        toggleDoubleTapZoom();
        lastTapRef.current = 0;
      } else {
        lastTapRef.current = now;
      }
    }
  };

  const handleFullscreenTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const dist = getTouchDistance(e.touches);
      const ratio = dist / Math.max(pinchRef.current.initialDist, 1);
      const nextScale = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, Number((pinchRef.current.initialScale * ratio).toFixed(2)))
      );
      setZoomScale(nextScale);
      if (nextScale <= 1.02) {
        setPanOffset({ x: 0, y: 0 });
      } else {
        setPanOffset((p) => clampPan(p.x, p.y, nextScale));
      }
    }
  };

  const handleFullscreenTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchRef.current = null;
      setIsPinching(false);
      if (zoomScale <= 1.05) {
        resetZoom();
      }
    }
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoomScale <= 1.05 || isPinching) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsPanning(true);
    panDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: panOffset.x,
      origY: panOffset.y,
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = panDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || zoomScale <= 1.05) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setPanOffset(clampPan(drag.origX + dx, drag.origY + dy, zoomScale));
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (panDragRef.current?.pointerId === e.pointerId) {
      panDragRef.current = null;
      setIsPanning(false);
    }
  };

  const currentImage = images[safeIndex] || "/placeholder.webp";
  const productTitle = product?.name || product?.title || "محصول";

  const slideVariants = prefersReducedMotion
    ? {
        enter: { opacity: 0 },
        center: { opacity: 1, transition: { duration: 0.15 } },
        exit: { opacity: 0, transition: { duration: 0.1 } },
      }
    : {
        enter: (dir: number) => ({
          x: dir > 0 ? 80 : -80,
          opacity: 0,
          scale: 0.98,
        }),
        center: {
          zIndex: 1,
          x: 0,
          opacity: 1,
          scale: 1,
          transition: {
            x: { type: "spring" as const, stiffness: 320, damping: 32 },
            opacity: { duration: 0.22 },
            scale: { duration: 0.22 },
          },
        },
        exit: (dir: number) => ({
          zIndex: 0,
          x: dir < 0 ? 80 : -80,
          opacity: 0,
          scale: 0.98,
          transition: {
            x: { type: "spring" as const, stiffness: 320, damping: 32 },
            opacity: { duration: 0.18 },
          },
        }),
      };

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
            onClick={openFullscreen}
            className="w-11 h-11 rounded-full bg-white/95 hover:bg-[#0082CA] text-slate-700 hover:text-white backdrop-blur-md border border-sky-100 transition-all flex items-center justify-center shadow-md cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0082CA] focus-visible:ring-offset-2 opacity-100 sm:[@media(hover:hover)]:opacity-85 sm:[@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100"
            title="مشاهده تمام صفحه تصویر"
            aria-label="مشاهده تمام صفحه تصویر"
          >
            <Maximize2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Main Swipeable & Tappable Image */}
        <div className="relative w-full h-full overflow-hidden flex items-center justify-center">
          <AnimatePresence initial={false} custom={direction}>
            <motion.div
              key={safeIndex}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              drag={images.length > 1 ? "x" : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.25}
              onDragStart={() => {
                hasDraggedRef.current = true;
              }}
              onDragEnd={handleMainDragEnd}
              style={{ touchAction: "pan-y" }}
              className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing flex items-center justify-center"
            >
              <button
                type="button"
                onPointerDown={(e) => {
                  pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
                }}
                onClick={(e) => {
                  if (hasDraggedRef.current) return;
                  if (pointerDownPosRef.current) {
                    const dist = Math.hypot(
                      e.clientX - pointerDownPosRef.current.x,
                      e.clientY - pointerDownPosRef.current.y
                    );
                    if (dist > 8) return;
                  }
                  openFullscreen();
                }}
                aria-label={`بزرگ‌نمایی ${productTitle} - تصویر ${safeIndex + 1}`}
                className="w-full h-full block p-0 border-0 bg-transparent cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0082CA] focus-visible:ring-inset"
              >
                <img
                  src={currentImage}
                  alt={`${productTitle} - تصویر ${safeIndex + 1}`}
                  className="w-full h-full object-cover object-top pointer-events-none"
                  loading="eager"
                  decoding="async"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = "/placeholder.webp";
                  }}
                  draggable={false}
                />
              </button>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Desktop RTL Navigation Buttons (Right = Previous, Left = Next) */}
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => paginate(-1)}
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-[#0082CA] hover:bg-[#006CA8] text-white border border-sky-300/30 backdrop-blur-md transition-all items-center justify-center shadow-xl shadow-[#0082CA]/30 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:scale-110 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200"
              aria-label="تصویر قبلی"
              title="تصویر قبلی (کلید راست)"
            >
              <ChevronRight className="w-6 h-6 text-white" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => paginate(1)}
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
                  onClick={() => selectIndex(idx)}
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
            ref={thumbnailContainerRef}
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
                    thumbnailRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => selectIndex(idx)}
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

      {/* Fullscreen Lightbox Modal (RTL, Swipe, Pinch/Double-Tap/Button Zoom & Pan) */}
      <AnimatePresence>
        {isFullscreen && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-label={`نمایش تمام‌صفحه ${productTitle}`}
            className="fixed inset-0 z-50 h-[100dvh] bg-[#060F1E]/95 backdrop-blur-xl flex flex-col justify-between p-3 sm:p-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] overscroll-contain"
            onClick={closeFullscreen}
          >
            {/* Top Controls Bar */}
            <div
              className="flex items-center justify-between gap-2 z-50 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2" dir="ltr">
                <span className="px-3 py-1.5 rounded-full bg-white/10 text-white font-mono text-xs sm:text-sm font-bold border border-white/15">
                  {safeIndex + 1} / {images.length}
                </span>
                {zoomScale > 1.05 && (
                  <span className="px-2.5 py-1 rounded-full bg-[#0082CA] text-white font-mono text-xs font-bold">
                    {zoomScale.toFixed(1)}×
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adjustZoom(-0.5)}
                  disabled={zoomScale <= MIN_ZOOM}
                  aria-label="کوچک‌نمایی"
                  title="کوچک‌نمایی"
                  className="w-11 h-11 rounded-full bg-white/10 hover:bg-[#0082CA] disabled:opacity-35 disabled:pointer-events-none text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                >
                  <ZoomOut className="w-5 h-5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => adjustZoom(0.5)}
                  disabled={zoomScale >= MAX_ZOOM}
                  aria-label="بزرگ‌نمایی"
                  title="بزرگ‌نمایی"
                  className="w-11 h-11 rounded-full bg-white/10 hover:bg-[#0082CA] disabled:opacity-35 disabled:pointer-events-none text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                >
                  <ZoomIn className="w-5 h-5" aria-hidden="true" />
                </button>

                {zoomScale > 1.05 && (
                  <button
                    type="button"
                    onClick={resetZoom}
                    aria-label="بازنشانی بزرگ‌نمایی"
                    title="بازنشانی بزرگ‌نمایی"
                    className="w-11 h-11 rounded-full bg-white/10 hover:bg-[#0082CA] text-white border border-white/15 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={closeFullscreen}
                  aria-label="بستن نمایش تمام‌صفحه"
                  title="بستن (Escape)"
                  className="w-11 h-11 rounded-full bg-white/15 hover:bg-rose-500 text-white border border-white/20 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Center Image Stage (Swipe at 1x, Pinch/Double-Tap/Pan when zoomed) */}
            <div
              ref={fullscreenStageRef}
              className="relative flex-1 min-h-0 w-full max-w-5xl mx-auto my-2 overflow-hidden flex items-center justify-center"
              style={{ touchAction: "none" }}
              onClick={(e) => e.stopPropagation()}
              onTouchStart={handleFullscreenTouchStart}
              onTouchMove={handleFullscreenTouchMove}
              onTouchEnd={handleFullscreenTouchEnd}
              onPointerDown={handleStagePointerDown}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerCancel={handleStagePointerUp}
              onDoubleClick={toggleDoubleTapZoom}
            >
              <AnimatePresence initial={false} custom={direction}>
                <motion.div
                  key={`fs-slide-${safeIndex}`}
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  drag={images.length > 1 && zoomScale <= 1.05 && !isPinching ? "x" : false}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.25}
                  onDragEnd={handleFullscreenDragEnd}
                  className={`absolute inset-0 w-full h-full flex items-center justify-center ${
                    zoomScale > 1.05 ? "cursor-move" : "cursor-grab active:cursor-grabbing"
                  }`}
                >
                  <img
                    src={currentImage}
                    alt={`${productTitle} - تصویر ${safeIndex + 1}`}
                    draggable={false}
                    style={{
                      transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${zoomScale})`,
                      transition: isPinching || isPanning ? "none" : "transform 180ms ease-out",
                    }}
                    className="max-w-full max-h-full object-contain rounded-2xl shadow-2xl border border-white/10 pointer-events-none select-none"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = "/placeholder.webp";
                    }}
                  />
                </motion.div>
              </AnimatePresence>

              {/* RTL Arrow Navigation Inside Fullscreen (Right = Previous, Left = Next) */}
              {images.length > 1 && zoomScale <= 1.05 && (
                <>
                  <button
                    type="button"
                    onClick={() => paginate(-1)}
                    className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-12 h-12 rounded-full bg-black/60 hover:bg-[#0082CA] text-white border border-white/20 shadow-xl transition-all hover:scale-105 cursor-pointer items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                    aria-label="تصویر قبلی"
                    title="تصویر قبلی (کلید راست)"
                  >
                    <ChevronRight className="w-6 h-6" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => paginate(1)}
                    className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-12 h-12 rounded-full bg-black/60 hover:bg-[#0082CA] text-white border border-white/20 shadow-xl transition-all hover:scale-105 cursor-pointer items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                    aria-label="تصویر بعدی"
                    title="تصویر بعدی (کلید چپ)"
                  >
                    <ChevronLeft className="w-6 h-6" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {/* Bottom RTL Thumbnail Strip & Touch Hint */}
            <div
              className="shrink-0 flex flex-col items-center gap-2 z-50"
              onClick={(e) => e.stopPropagation()}
            >
              {images.length > 1 && (
                <div
                  ref={fullscreenThumbContainerRef}
                  className="flex items-center justify-start gap-2 w-fit max-w-full mx-auto overflow-x-auto py-1 px-1 no-scrollbar scroll-smooth"
                >
                  {images.map((url, idx) => {
                    const isActive = idx === safeIndex;
                    return (
                      <button
                        key={`fs-thumb-${idx}`}
                        ref={(el) => {
                          fullscreenThumbRefs.current[idx] = el;
                        }}
                        type="button"
                        onClick={() => selectIndex(idx)}
                        aria-label={`انتخاب تصویر ${idx + 1}`}
                        aria-current={isActive ? "true" : undefined}
                        className={`w-12 h-16 rounded-lg overflow-hidden border-2 transition-all shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 ${
                          isActive
                            ? "border-[#0082CA] ring-2 ring-[#0082CA]/50 scale-105 opacity-100"
                            : "border-white/25 opacity-55 hover:opacity-100"
                        }`}
                      >
                        <img
                          src={url}
                          alt={`بندانگشتی تمام‌صفحه ${idx + 1}`}
                          className="w-full h-full object-cover object-top"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="text-[11px] text-white/60 text-center">
                برای بزرگ‌نمایی دوبار لمس کنید یا با دو انگشت بکشید
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
