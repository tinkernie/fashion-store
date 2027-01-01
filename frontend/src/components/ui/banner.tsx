"use client";
import { type HTMLAttributes, useEffect, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import * as React from "react";

type BannerVariant = "rainbow" | "normal";

export function Banner({
  id,
  xColor,
  variant = "normal",
  changeLayout = true,
  height = "3rem",
  persistDismiss = false,
  onClose,
  rainbowColors = [
    "rgba(255,255,255,0.12)",
    "rgba(255,255,255,0.35)",
    "transparent",
    "rgba(255,255,255,0.18)",
    "transparent",
    "rgba(255,255,255,0.28)",
  ],
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  height?: string;
  xColor?: string;
  variant?: BannerVariant;
  rainbowColors?: string[];
  changeLayout?: boolean;
  persistDismiss?: boolean;
  onClose?: () => void;
}) {
  const [open, setOpen] = useState(true);
  const globalKey = id && persistDismiss ? `nd-banner-${id}` : null;

  useEffect(() => {
    if (globalKey) {
      const isDismissed = localStorage.getItem(globalKey) === "true";
      if (isDismissed) {
        setOpen(false);
      }
    }
  }, [globalKey]);

  if (!open) return null;

  return (
    <div
      id={id}
      {...props}
      className={cn(
        "relative z-40 flex flex-row items-center justify-center px-3 sm:px-4 text-center text-xs sm:text-sm font-medium overflow-hidden transition-all duration-300 min-h-[2.5rem] sm:min-h-[2.75rem] md:min-h-[3rem] h-auto py-1.5 sm:py-2",
        variant === "normal" && "bg-zinc-900 text-zinc-100 border-b border-white/10",
        variant === "rainbow" && "bg-black/60 text-white backdrop-blur-md border-b border-white/10",
        props.className,
      )}
      style={{
        minHeight: height,
        ...props.style,
      }}
    >
      {variant === "rainbow"
        ? flow({
            colors: rainbowColors,
          })
        : null}
      {props.children}
      {id ? (
        <button
          type="button"
          aria-label="بستن اطلاعیه"
          onClick={() => {
            setOpen(false);
            if (globalKey) {
              localStorage.setItem(globalKey, "true");
              window.dispatchEvent(new Event("banner-status-changed"));
            }
            onClose?.();
          }}
          className={cn(
            "absolute end-3 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            xColor || "text-slate-600 hover:text-slate-900 hover:bg-slate-200/60"
          )}
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}

function flow({
  colors,
}: {
  colors: string[];
}) {
  return (
    <div
      className="absolute inset-0 -z-10 animate-banner-flow pointer-events-none"
      style={{
        backgroundImage: `linear-gradient(90deg, ${colors.join(", ")})`,
        backgroundSize: "200% 100%",
      }}
    />
  );
}

export default Banner;
