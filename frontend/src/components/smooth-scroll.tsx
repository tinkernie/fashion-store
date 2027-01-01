"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import type Lenis from "lenis";

type SmoothScrollValue = {
  isActive: () => boolean;
  scrollTo: (
    target: string | number | HTMLElement,
    options?: { offset?: number; duration?: number }
  ) => void;
};

const SmoothScrollContext = createContext<SmoothScrollValue>({
  isActive: () => false,
  scrollTo: () => {},
});

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  const lenisRef = useRef<Lenis | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;
    let cleanupTicker: (() => void) | undefined;
    let lenis: Lenis | null = null;

    const start = async () => {
      if (disposed || media.matches) return;
      const [{ default: LenisCtor }, { gsap }, { ScrollTrigger }] = await Promise.all([
        import("lenis"),
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (disposed || media.matches) return;
      gsap.registerPlugin(ScrollTrigger);
      lenis = new LenisCtor({
        duration: 1.05,
        smoothWheel: true,
        // PhotoSwipe manages its own gestures and scroll lock.
        prevent: (node) => Boolean(node.closest?.(".pswp")),
      });
      lenisRef.current = lenis;
      const onScroll = () => ScrollTrigger.update();
      const onTick = (time: number) => lenis?.raf(time * 1000);
      lenis.on("scroll", onScroll);
      gsap.ticker.add(onTick);
      gsap.ticker.lagSmoothing(0);

      // Radix dialogs and sheets lock body scroll with overflow:hidden; pause Lenis so it never fights them.
      const isScrollLocked = () =>
        document.body.style.overflow === "hidden" ||
        document.documentElement.style.overflow === "hidden" ||
        document.body.hasAttribute("data-scroll-locked");
      const syncLock = () => {
        if (isScrollLocked()) lenis?.stop();
        else lenis?.start();
      };
      syncLock();
      const lockObserver = new MutationObserver(syncLock);
      lockObserver.observe(document.body, { attributes: true, attributeFilter: ["style", "data-scroll-locked"] });
      lockObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });

      cleanupTicker = () => {
        lockObserver.disconnect();
        lenis?.off("scroll", onScroll);
        gsap.ticker.remove(onTick);
      };
    };

    const stop = () => {
      cleanupTicker?.();
      cleanupTicker = undefined;
      lenis?.destroy();
      lenis = null;
      lenisRef.current = null;
    };

    const onPreferenceChange = () => {
      if (media.matches) stop();
      else void start();
    };

    media.addEventListener("change", onPreferenceChange);
    void start();

    return () => {
      disposed = true;
      media.removeEventListener("change", onPreferenceChange);
      stop();
    };
  }, []);

  useEffect(() => {
    lenisRef.current?.scrollTo(0, { immediate: true });
    if (typeof window === "undefined" || prefersReducedMotion()) return;
    let cancelled = false;
    void (async () => {
      const { ScrollTrigger } = await import("gsap/ScrollTrigger");
      if (!cancelled) ScrollTrigger.refresh();
    })();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const scrollTo = useCallback<SmoothScrollValue["scrollTo"]>((target, options) => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, {
        offset: options?.offset ?? 0,
        duration: options?.duration ?? 0.8,
      });
      return;
    }
    if (typeof target === "number") {
      window.scrollTo({ top: target, behavior: prefersReducedMotion() ? "auto" : "smooth" });
      return;
    }
    const element = typeof target === "string" ? document.querySelector(target) : target;
    element?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, []);

  const isActive = useCallback(() => lenisRef.current !== null, []);

  return (
    <SmoothScrollContext.Provider value={{ isActive, scrollTo }}>
      {children}
    </SmoothScrollContext.Provider>
  );
}

export const useSmoothScroll = () => useContext(SmoothScrollContext);
