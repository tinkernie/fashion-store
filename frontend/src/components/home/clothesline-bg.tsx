"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export type ClotheslineBgProps = {
  opacity?: number;
  speed?: number;
  className?: string;
};

const LINE = "#0082CA";
const ACCENT = "#0091DF";
const SURFACE = "#FAFCFE";

// Pegs sit on the rope y = 150 + 200 * t * (1 - t), t = x / 1440.
// Each garment swings about its own peg: amplitude in degrees, duration and delay in seconds.
const SWAY = [
  { id: "tee", x: 140, y: 167.6, amp: 2.6, duration: 5.6, delay: 0 },
  { id: "dress", x: 400, y: 190.1, amp: 2, duration: 7.4, delay: 0.5 },
  { id: "trousers", x: 720, y: 200, amp: 2.2, duration: 6.2, delay: 1 },
  { id: "shirt", x: 1040, y: 190.1, amp: 2.8, duration: 4.9, delay: 0.3 },
  { id: "sock-left", x: 1230, y: 174.9, amp: 4.2, duration: 3.7, delay: 0.8 },
  { id: "sock-right", x: 1285, y: 169.2, amp: 3.6, duration: 4.3, delay: 1.4 },
] as const;

function Peg() {
  return (
    <g>
      <rect x="-4.5" y="-11" width="9" height="24" rx="2" fill={SURFACE} stroke={LINE} strokeWidth="1.4" />
      <path d="M -4.5 -3 H 4.5" fill="none" stroke={ACCENT} strokeWidth="1.1" />
      <circle cy="-3" r="1.3" fill={ACCENT} />
    </g>
  );
}

function Tee() {
  return (
    <>
      <path
        d="M -38 8 L -14 8 Q 0 24 14 8 L 38 8 L 66 30 L 58 58 L 34 44 L 38 130 L -38 130 L -34 44 L -58 58 L -66 30 Z"
        fill={SURFACE}
        stroke={LINE}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M -17 9 Q 0 21 17 9" fill="none" stroke={LINE} strokeWidth="1.2" />
      <path d="M 8 58 H 28 V 82 L 18 88 L 8 82 Z" fill="none" stroke={LINE} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M 62 52 L 37 40 M -62 52 L -37 40" fill="none" stroke={ACCENT} strokeWidth="1.1" strokeDasharray="4 4" opacity="0.85" />
      <path d="M -35 122 H 35" fill="none" stroke={ACCENT} strokeWidth="1.2" strokeDasharray="5 4" />
    </>
  );
}

function Dress() {
  return (
    <>
      <path
        d="M -30 8 L 0 46 L 30 8 L 44 74 L 40 100 L 88 214 Q 0 232 -88 214 L -40 100 L -44 74 Z"
        fill={SURFACE}
        stroke={LINE}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M -2 2 L -30 8 M 2 2 L 30 8" fill="none" stroke={LINE} strokeWidth="1.4" />
      <path d="M -14 20 L 0 40 L 14 20" fill="none" stroke={ACCENT} strokeWidth="1.1" opacity="0.85" />
      <path d="M -40 100 H 40" fill="none" stroke={LINE} strokeWidth="1.2" />
      <path d="M -18 100 L -44 214 M 0 100 L 0 226 M 18 100 L 44 214" fill="none" stroke={ACCENT} strokeWidth="1.1" strokeDasharray="5 5" opacity="0.8" />
      <path d="M -80 206 Q 0 224 80 206" fill="none" stroke={ACCENT} strokeWidth="1.2" strokeDasharray="5 4" />
    </>
  );
}

function Trousers() {
  return (
    <>
      <path
        d="M -44 8 L 44 8 L 52 64 L 46 170 L 14 170 L 0 80 L -14 170 L -46 170 L -52 64 Z"
        fill={SURFACE}
        stroke={LINE}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M -43 22 H 43" fill="none" stroke={LINE} strokeWidth="1.2" />
      <path d="M -24 6 V 24 M 0 6 V 24 M 24 6 V 24" fill="none" stroke={LINE} strokeWidth="1.1" />
      <circle cy="15" r="1.8" fill={ACCENT} />
      <path d="M 0 22 V 56 Q 0 66 -10 64" fill="none" stroke={LINE} strokeWidth="1.2" />
      <path d="M -41 22 Q -32 46 -12 50 M 41 22 Q 32 46 12 50" fill="none" stroke={LINE} strokeWidth="1.2" />
      <path d="M 32 84 V 162 M -32 84 V 162" fill="none" stroke={ACCENT} strokeWidth="1.1" strokeDasharray="6 5" opacity="0.8" />
      <path d="M 15 162 H 45 M -45 162 H -15" fill="none" stroke={ACCENT} strokeWidth="1.2" strokeDasharray="4 4" />
    </>
  );
}

function Shirt() {
  return (
    <>
      <path
        d="M -34 8 L -8 8 L 0 24 L 8 8 L 34 8 L 62 42 L 60 124 L 42 124 L 36 64 L 42 152 L -42 152 L -36 64 L -42 124 L -60 124 L -62 42 Z"
        fill={SURFACE}
        stroke={LINE}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M -14 8 L -4 28 L 0 24 M 14 8 L 4 28 L 0 24" fill="none" stroke={LINE} strokeWidth="1.2" />
      <path d="M 0 24 V 152" fill="none" stroke={LINE} strokeWidth="1.2" />
      {[40, 66, 92, 118, 142].map((cy) => (
        <circle key={cy} cy={cy} r="1.7" fill={LINE} />
      ))}
      <path d="M 12 54 H 30 V 76 L 21 82 L 12 76 Z" fill="none" stroke={LINE} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M 44 114 H 59 M -59 114 H -44" fill="none" stroke={ACCENT} strokeWidth="1.2" strokeDasharray="4 4" />
      <path d="M -40 144 H 40" fill="none" stroke={ACCENT} strokeWidth="1.2" strokeDasharray="5 4" />
    </>
  );
}

function Sock() {
  return (
    <>
      <path
        d="M -13 8 L 13 8 L 13 86 Q 13 97 25 100 L 58 110 Q 70 114 70 124 Q 70 135 58 135 L -1 135 Q -13 135 -13 123 Z"
        fill={SURFACE}
        stroke={LINE}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M -12 24 H 12" fill="none" stroke={ACCENT} strokeWidth="1.1" strokeDasharray="4 4" />
      <path d="M -13 116 Q -2 114 8 122" fill="none" stroke={LINE} strokeWidth="1.1" opacity="0.8" />
      <path d="M 52 112 Q 58 123 53 134" fill="none" stroke={ACCENT} strokeWidth="1.1" strokeDasharray="4 3" />
    </>
  );
}

export function ClotheslineBg({ opacity = 0.45, speed = 1, className }: ClotheslineBgProps) {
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
      if (reducedMotionQuery.matches) return;
      const { default: gsap } = await import("gsap");
      if (disposed || !svgRef.current) return;

      const speedFactor = Math.max(0.2, speed);
      ctx = gsap.context(() => {
        for (const item of SWAY) {
          const origin = `${item.x} ${item.y}`;
          gsap.fromTo(
            `[data-sway="${item.id}"]`,
            { rotation: -item.amp, svgOrigin: origin },
            {
              rotation: item.amp,
              svgOrigin: origin,
              duration: item.duration / speedFactor,
              delay: item.delay / speedFactor,
              ease: "sine.inOut",
              yoyo: true,
              repeat: -1,
            },
          );
        }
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
      className={cn("pointer-events-none fixed inset-0 -z-10 select-none overflow-hidden", className)}
      style={{ opacity }}
    >
      <svg
        ref={svgRef}
        viewBox="0 0 1440 810"
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
        className="h-full w-full"
      >
        <path d="M 0 150 Q 720 250 1440 150" fill="none" stroke={LINE} strokeWidth="1.6" />

        <g data-sway="tee" transform="translate(140 167.6)">
          <Tee />
          <Peg />
        </g>
        <g data-sway="dress" transform="translate(400 190.1)">
          <Dress />
          <Peg />
        </g>
        <g data-sway="trousers" transform="translate(720 200)">
          <Trousers />
          <Peg />
        </g>
        <g data-sway="shirt" transform="translate(1040 190.1)">
          <Shirt />
          <Peg />
        </g>
        <g data-sway="sock-left" transform="translate(1230 174.9)">
          <g transform="scale(-1 1)">
            <Sock />
          </g>
          <Peg />
        </g>
        <g data-sway="sock-right" transform="translate(1285 169.2)">
          <Sock />
          <Peg />
        </g>
      </svg>
    </div>
  );
}

export default ClotheslineBg;
