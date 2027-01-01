"use client";

import { useEffect, useRef } from "react";
import type { gsap as GsapType } from "gsap";
import { cn } from "@/lib/utils";

export type AtelierBlueprintBgProps = {
  opacity?: number;
  speed?: number;
  className?: string;
};

type Point = { x: number; y: number };

const LINE = "#0082CA";
const ACCENT = "#0091DF";
const SURFACE = "#FAFCFE";

// 72 ticks, every fifth one longer: the centimetre marks of a coiled tape.
// Rounded because server and browser trig differ in the last float digit, which breaks hydration.
const round = (n: number) => Math.round(n * 100) / 100;
const TAPE_TICKS = Array.from({ length: 72 }, (_, i) => {
  const angle = (i * 5 * Math.PI) / 180;
  const outer = i % 5 === 0 ? 224 : 216;
  return {
    x1: round(208 * Math.cos(angle)),
    y1: round(208 * Math.sin(angle)),
    x2: round(outer * Math.cos(angle)),
    y2: round(outer * Math.sin(angle)),
  };
});

function buildTraceTimeline(
  gsap: typeof GsapType,
  selector: string,
  points: Point[],
  segmentDuration: number,
  delay: number,
  speedFactor: number,
) {
  const [start, ...rest] = points;
  if (!start) return;

  const tl = gsap.timeline({
    repeat: -1,
    repeatDelay: 1.8 / speedFactor,
    delay,
  });

  tl.set(selector, { x: start.x, y: start.y, opacity: 0 });
  tl.to(selector, { opacity: 1, duration: 0.35 / speedFactor, ease: "power2.out" });
  for (const pt of rest) {
    tl.to(selector, { x: pt.x, y: pt.y, duration: segmentDuration / speedFactor, ease: "none" });
  }
  tl.to(selector, { opacity: 0, duration: 0.4 / speedFactor, ease: "power2.in" });
}

/** Four-hole button; the pulsing ones mark where thread starts on a seam. */
function Button({ cx, cy, anchor = false }: { cx: number; cy: number; anchor?: boolean }) {
  const r = 7;
  const h = r * 0.28;
  return (
    <g data-node={anchor ? "anchor" : undefined} transform={`translate(${cx} ${cy})`}>
      <circle r={r} fill={SURFACE} stroke={LINE} strokeWidth="1" />
      <circle cx={-h} cy={-h} r="1.1" fill={LINE} />
      <circle cx={h} cy={-h} r="1.1" fill={LINE} />
      <circle cx={-h} cy={h} r="1.1" fill={LINE} />
      <circle cx={h} cy={h} r="1.1" fill={LINE} />
      <path d={`M ${-h} ${-h} L ${h} ${h} M ${h} ${-h} L ${-h} ${h}`} stroke={ACCENT} strokeWidth="1" fill="none" />
    </g>
  );
}

/** Three concentric, counter-rotating rings: measuring tape coil, basting stitch ring, thread spool. */
function RingAssembly({ side, cx }: { side: "left" | "right"; cx: number }) {
  const cy = 405;
  const inwardX = side === "left" ? 270 : 1170;
  const innerX = side === "left" ? 205 : 1235;

  return (
    <>
      <g stroke={LINE} strokeWidth="1" strokeDasharray="4 6" fill="none" opacity="0.35">
        <line x1={cx} y1={cy} x2={inwardX} y2={cy} />
        <line x1={cx} y1={cy} x2={innerX} y2={200} />
        <line x1={cx} y1={cy} x2={innerX} y2={610} />
      </g>

      <g data-ring={`${side}-outer`} fill="none">
        <circle cx={cx} cy={cy} r="238" stroke={LINE} strokeWidth="1" strokeDasharray="7 7" opacity="0.35" />
        <circle cx={cx} cy={cy} r="208" stroke={LINE} strokeWidth="1" opacity="0.55" />
        <g stroke={LINE} strokeWidth="1" opacity="0.55">
          {TAPE_TICKS.map(({ x1, y1, x2, y2 }, i) => (
            <line key={i} x1={cx + x1} y1={cy + y1} x2={cx + x2} y2={cy + y2} />
          ))}
        </g>
      </g>

      <g data-ring={`${side}-mid`} fill="none">
        <circle cx={cx} cy={cy} r="168" stroke={LINE} strokeWidth="1" opacity="0.9" />
        <circle cx={cx} cy={cy} r="154" stroke={ACCENT} strokeWidth="1" strokeDasharray="10 6" opacity="0.55" />
        {[
          [114, 291],
          [114, 519],
          [-114, 291],
          [-114, 519],
        ].map(([dx, dy], i) => (
          <g key={i} transform={`translate(${cx + dx} ${cy + dy})`}>
            <circle r="5" fill={SURFACE} stroke={LINE} strokeWidth="1" />
            <circle cx="-1.6" r="0.9" fill={LINE} />
            <circle cx="1.6" r="0.9" fill={LINE} />
          </g>
        ))}
        <circle cx={cx + 161} cy={cy} r="2.75" fill={ACCENT} />
        <circle cx={cx - 161} cy={cy} r="2.75" fill={ACCENT} />
      </g>

      <g data-ring={`${side}-inner`} fill="none">
        <circle cx={cx} cy={cy} r="102" stroke={LINE} strokeWidth="1" opacity="0.55" />
        <circle cx={cx} cy={cy} r="72" stroke={ACCENT} strokeWidth="1" strokeDasharray="5 7" opacity="0.6" />
        <circle cx={cx} cy={cy} r="12" stroke={LINE} strokeWidth="1" opacity="0.55" />
        <circle cx={cx + 102} cy={cy} r="2.5" fill={ACCENT} />
        <circle cx={cx} cy={cy - 102} r="2.5" fill={ACCENT} />
      </g>
    </>
  );
}

export function AtelierBlueprintBg({
  opacity = 0.32,
  speed = 1,
  className,
}: AtelierBlueprintBgProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || typeof window === "undefined") return;
    let ctx: { revert: () => void } | null = null;
    let disposed = false;
    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    const startAnimations = async () => {
      if (ctx) {
        ctx.revert();
        ctx = null;
      }
      const { default: gsap } = await import("gsap");
      if (disposed || !svgRef.current) return;

      const speedFactor = Math.max(0.2, speed);
      ctx = gsap.context(() => {
        if (reducedMotionQuery.matches) {
          gsap.set('[data-pulse="tl"]', { x: 270, y: 315, opacity: 0.85 });
          gsap.set('[data-pulse="br"]', { x: 1170, y: 495, opacity: 0.85 });
          gsap.set('[data-pulse="tr-edge"]', { x: 1310, y: 224, opacity: 0.7 });
          gsap.set('[data-pulse="bl-edge"]', { x: 130, y: 586, opacity: 0.7 });
          return;
        }

        gsap.to('[data-ring="left-outer"]', {
          rotation: 360,
          svgOrigin: "0 405",
          duration: 120 / speedFactor,
          ease: "none",
          repeat: -1,
        });
        gsap.to('[data-ring="left-mid"]', {
          rotation: -360,
          svgOrigin: "0 405",
          duration: 84 / speedFactor,
          ease: "none",
          repeat: -1,
        });
        gsap.to('[data-ring="left-inner"]', {
          rotation: 360,
          svgOrigin: "0 405",
          duration: 58 / speedFactor,
          ease: "none",
          repeat: -1,
        });

        gsap.to('[data-ring="right-outer"]', {
          rotation: -360,
          svgOrigin: "1440 405",
          duration: 120 / speedFactor,
          ease: "none",
          repeat: -1,
        });
        gsap.to('[data-ring="right-mid"]', {
          rotation: 360,
          svgOrigin: "1440 405",
          duration: 84 / speedFactor,
          ease: "none",
          repeat: -1,
        });
        gsap.to('[data-ring="right-inner"]', {
          rotation: -360,
          svgOrigin: "1440 405",
          duration: 58 / speedFactor,
          ease: "none",
          repeat: -1,
        });

        gsap.to('[data-node="anchor"]', {
          opacity: 0.3,
          duration: 2.8 / speedFactor,
          ease: "power1.inOut",
          stagger: 0.7,
          repeat: -1,
          yoyo: true,
        });

        buildTraceTimeline(
          gsap,
          '[data-pulse="tl"]',
          [
            { x: 0, y: 144 },
            { x: 180, y: 144 },
            { x: 180, y: 270 },
            { x: 270, y: 270 },
            { x: 270, y: 315 },
          ],
          1.6,
          0.2,
          speedFactor,
        );

        buildTraceTimeline(
          gsap,
          '[data-pulse="br"]',
          [
            { x: 1440, y: 666 },
            { x: 1260, y: 666 },
            { x: 1260, y: 540 },
            { x: 1170, y: 540 },
            { x: 1170, y: 495 },
          ],
          1.6,
          1.4,
          speedFactor,
        );

        buildTraceTimeline(
          gsap,
          '[data-pulse="tr-edge"]',
          [
            { x: 1440, y: 144 },
            { x: 1310, y: 144 },
            { x: 1310, y: 224 },
          ],
          1.9,
          2.6,
          speedFactor,
        );

        buildTraceTimeline(
          gsap,
          '[data-pulse="bl-edge"]',
          [
            { x: 0, y: 666 },
            { x: 130, y: 666 },
            { x: 130, y: 586 },
          ],
          1.9,
          3.5,
          speedFactor,
        );
      }, svgRef.current);
    };

    const onChange = () => {
      void startAnimations();
    };

    reducedMotionQuery.addEventListener("change", onChange);
    void startAnimations();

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
      className={cn(
        "pointer-events-none fixed inset-0 -z-10 select-none overflow-hidden",
        className,
      )}
      style={{ opacity }}
    >
      <svg
        ref={svgRef}
        viewBox="0 0 1440 810"
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
        className="h-full w-full"
      >
        <defs>
          {/* Tailor's cutting-mat grid: the blueprint paper every pattern is drafted on. */}
          <pattern id="atelier-grid" width="90" height="90" patternUnits="userSpaceOnUse">
            <path d="M 90 0 L 0 0 0 90" fill="none" stroke={LINE} strokeWidth="1" />
          </pattern>
        </defs>

        <rect width="1440" height="810" fill="url(#atelier-grid)" opacity="0.32" />

        {/* Pattern registration crosses */}
        <g stroke={LINE} strokeWidth="1" fill="none" opacity="0.6">
          <path d="M 353 270 H 367 M 360 263 V 277" />
          <path d="M 353 540 H 367 M 360 533 V 547" />
          <path d="M 1073 270 H 1087 M 1080 263 V 277" />
          <path d="M 1073 540 H 1087 M 1080 533 V 547" />
          <path d="M 360 102 V 90 H 372" />
          <path d="M 1080 102 V 90 H 1068" />
          <path d="M 360 708 V 720 H 372" />
          <path d="M 1080 708 V 720 H 1068" />
        </g>

        {/* Left: bodice seam with seam allowance, dart, notches and grainline arrow */}
        <g fill="none" strokeWidth="1">
          <path d="M 0 144 L 180 144 L 180 270 L 270 270 L 270 315" stroke={LINE} opacity="0.55" />
          <path d="M 0 156 L 168 156 L 168 282 L 258 282" stroke={ACCENT} strokeDasharray="6 5" opacity="0.5" />
          <path d="M 120 144 L 138 218 L 156 144" stroke={LINE} opacity="0.55" />
          <path d="M 46 168 V 302 M 40 176 L 46 166 L 52 176 M 40 294 L 46 304 L 52 294" stroke={LINE} opacity="0.55" />
          <path d="M 90 138 V 150 M 174 210 H 186 M 264 292 H 276" stroke={LINE} opacity="0.9" />
        </g>

        <RingAssembly side="left" cx={0} />

        {/* Left: hang tag with eyelet, thread and size strip */}
        <g>
          <path d="M 148 600 L 180 576 L 288 576 L 288 810 L 148 810 Z" fill={SURFACE} stroke={LINE} strokeWidth="1" opacity="0.9" />
          <rect x="160" y="612" width="116" height="182" rx="4" fill="none" stroke={LINE} strokeWidth="1" strokeDasharray="6 5" opacity="0.45" />
          <rect x="178" y="640" width="80" height="14" rx="2" fill={ACCENT} fillOpacity="0.12" stroke={ACCENT} strokeWidth="1" opacity="0.6" />
          <path d="M 204 640 V 654 M 231 640 V 654" stroke={ACCENT} strokeWidth="1" opacity="0.6" />
          <circle cx="172" cy="598" r="6" fill={SURFACE} stroke={LINE} strokeWidth="1" />
          <circle cx="172" cy="598" r="2" fill={LINE} />
          <path d="M 0 666 L 130 666 L 130 586" fill="none" stroke={LINE} strokeWidth="1" opacity="0.55" />
          <path d="M 0 654 L 142 654 L 142 596" fill="none" stroke={ACCENT} strokeWidth="1" strokeDasharray="6 5" opacity="0.5" />
        </g>
        <path d="M 137 580 Q 150 602 166 600" fill="none" stroke={ACCENT} strokeWidth="1" opacity="0.55" />
        <Button cx={130} cy={572} anchor />

        <RingAssembly side="right" cx={1440} />

        {/* Right: pocket pattern piece, hem stitch and label tab */}
        <g>
          <path d="M 1152 0 L 1292 0 L 1292 192 L 1250 234 L 1152 234 Z" fill={SURFACE} stroke={LINE} strokeWidth="1" opacity="0.9" />
          <path d="M 1164 18 L 1280 18 L 1280 184 L 1244 216 L 1164 216 Z" fill="none" stroke={LINE} strokeWidth="1" strokeDasharray="6 5" opacity="0.45" />
          <path d="M 1164 30 H 1280 M 1164 36 H 1280" fill="none" stroke={ACCENT} strokeWidth="1" opacity="0.5" />
          <rect x="1198" y="150" width="48" height="12" rx="2" fill={ACCENT} fillOpacity="0.12" stroke={ACCENT} strokeWidth="1" opacity="0.6" />
          <path d="M 1440 144 L 1310 144 L 1310 224" fill="none" stroke={LINE} strokeWidth="1" opacity="0.55" />
          <path d="M 1440 156 L 1322 156 L 1322 232" fill="none" stroke={ACCENT} strokeWidth="1" strokeDasharray="6 5" opacity="0.5" />
          <path d="M 1372 138 V 150 M 1304 180 H 1316" fill="none" stroke={LINE} strokeWidth="1" opacity="0.9" />
        </g>
        <Button cx={1272} cy={234} anchor />

        {/* Right: trouser seam with seam allowance and notches */}
        <g fill="none" strokeWidth="1">
          <path d="M 1440 666 L 1260 666 L 1260 540 L 1170 540 L 1170 495" stroke={LINE} opacity="0.55" />
          <path d="M 1440 654 L 1272 654 L 1272 528 L 1182 528" stroke={ACCENT} strokeDasharray="6 5" opacity="0.5" />
          <path d="M 1350 660 V 672 M 1254 600 H 1266 M 1164 520 H 1176" stroke={LINE} opacity="0.9" />
        </g>

        {/* The moving needle: one dot per seam */}
        <g fill={ACCENT}>
          <circle data-pulse="tl" r="3" opacity="0" />
          <circle data-pulse="br" r="3" opacity="0" />
          <circle data-pulse="tr-edge" r="2.5" opacity="0" />
          <circle data-pulse="bl-edge" r="2.5" opacity="0" />
        </g>
      </svg>
    </div>
  );
}

export default AtelierBlueprintBg;