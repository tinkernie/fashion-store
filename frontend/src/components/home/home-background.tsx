"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export type HomeBackgroundProps = {
  opacity?: number;
  speed?: number;
  className?: string;
};

export function HomeBackground({ opacity = 0.14, speed = 1, className }: HomeBackgroundProps) {
  const layerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer || typeof window === "undefined") return;
    let ctx: { revert: () => void } | null = null;
    let disposed = false;
    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    const startAnimation = async () => {
      if (ctx) {
        ctx.revert();
        ctx = null;
      }
      if (reducedMotionQuery.matches) return;
      const { default: gsap } = await import("gsap");
      if (disposed || !layerRef.current) return;

      const speedFactor = Math.max(0.2, speed);
      ctx = gsap.context(() => {
        // Overscan is 6% each side, so +/-5% of the layer width never exposes an edge.
        gsap.fromTo(
          layerRef.current,
          { xPercent: -5 },
          { xPercent: 5, duration: 30 / speedFactor, ease: "sine.inOut", yoyo: true, repeat: -1 },
        );
      }, layerRef.current);
    };

    const onChange = () => {
      void startAnimation();
    };

    reducedMotionQuery.addEventListener("change", onChange);
    void startAnimation();

    return () => {
      disposed = true;
      reducedMotionQuery.removeEventListener("change", onChange);
      if (ctx) {
        ctx.revert();
        ctx = null;
      }
    };
  }, [speed]);

  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none fixed inset-0 -z-10 select-none overflow-hidden", className)}
      style={{ opacity }}
    >
      <div
        ref={layerRef}
        className="absolute top-0 -left-[6%] h-full w-[112%] bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/bg.webp')" }}
      />
    </div>
  );
}

export default HomeBackground;
