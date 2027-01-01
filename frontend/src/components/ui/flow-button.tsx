"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FlowButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  href?: string;
  arrowDirection?: "left" | "right";
  icon?: React.ReactNode;
  className?: string;
  size?: "sm" | "default" | "lg";
  variant?: "primary" | "secondary" | "outline";
}

export const FlowButton = React.forwardRef<HTMLButtonElement | HTMLAnchorElement, FlowButtonProps>(
  (
    {
      children,
      href,
      arrowDirection = "left",
      icon,
      className,
      size = "default",
      variant = "primary",
      ...props
    },
    ref,
  ) => {
    const sizeClasses = {
      sm: "min-h-11 px-4 text-xs",
      default: "h-12 px-6 text-sm md:text-base",
      lg: "h-14 px-8 text-base md:text-lg",
    };

    const variantClasses = {
      primary:
        "border-primary bg-primary text-white hover:bg-primary-hover hover:border-primary-hover",
      secondary:
        "border-2 border-primary/40 bg-sky-50 text-primary font-bold hover:border-primary hover:bg-primary hover:text-white",
      outline:
        "border-2 border-primary bg-transparent text-primary font-bold hover:bg-primary hover:text-white",
    };

    const ArrowIcon =
      icon ||
      (arrowDirection === "right" ? (
        <ArrowLeft className="w-4 h-4 shrink-0 rotate-180" />
      ) : (
        <ArrowLeft className="w-4 h-4 shrink-0" />
      ));

    const content = (
      <>
        <span aria-hidden="true" className="whitespace-nowrap font-bold">
          {children}
        </span>
        {/* Fixed-width slot: incoming and outgoing arrows crossfade in place, no width animation */}
        <span aria-hidden="true" className="relative inline-flex h-4 w-4 shrink-0 items-center justify-center overflow-hidden">
          <span className="absolute inset-0 inline-flex items-center justify-center opacity-0 translate-x-2 transition-[opacity,transform] duration-200 ease-out group-hover:opacity-100 group-hover:translate-x-0">
            {ArrowIcon}
          </span>
          <span className="absolute inset-0 inline-flex items-center justify-center opacity-100 translate-x-0 transition-[opacity,transform] duration-200 ease-out group-hover:opacity-0 group-hover:-translate-x-2">
            {ArrowIcon}
          </span>
        </span>
      </>
    );

    const baseClasses = cn(
      "group relative inline-flex items-center justify-center gap-2 select-none overflow-hidden border rounded-full transition-[background-color,border-color,color,transform] duration-200 ease-out active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none",
      sizeClasses[size],
      variantClasses[variant],
      className,
    );

    if (href) {
      return (
        <Link
          href={href}
          ref={ref as React.Ref<HTMLAnchorElement>}
          className={baseClasses}
        >
          {content}
        </Link>
      );
    }

    return (
      <button
        ref={ref as React.Ref<HTMLButtonElement>}
        type="button"
        className={baseClasses}
        {...props}
      >
        {content}
      </button>
    );
  },
);

FlowButton.displayName = "FlowButton";

export default FlowButton;
