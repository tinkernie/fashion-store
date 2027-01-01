"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { LogIn, UserPlus } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AuthTabsProps {
  activeTab: "login" | "signup";
  onTabChange: (tab: "login" | "signup") => void;
  className?: string;
}

const TABS = [
  { value: "login", label: "ورود", icon: LogIn },
  { value: "signup", label: "ثبت‌نام", icon: UserPlus },
] as const;

export function AuthTabs({ activeTab, onTabChange, className }: AuthTabsProps) {
  const reduceMotion = useReducedMotion();

  return (
    <div
      role="tablist"
      aria-label="انتخاب نوع ورود یا ثبت‌نام"
      className={cn(
        "relative flex items-center w-full p-1.5 rounded-2xl bg-slate-100 border border-slate-200 select-none",
        className
      )}
    >
      {TABS.map(({ value, label, icon: Icon }) => {
        const isActive = activeTab === value;
        return (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onTabChange(value)}
            className={cn(
              "relative z-10 flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 sm:py-3 min-h-11 text-xs sm:text-sm outline-none cursor-pointer transition-colors duration-150 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring",
              isActive ? "text-primary font-black" : "text-slate-600 hover:text-foreground font-bold"
            )}
          >
            {isActive && (
              <motion.span
                layoutId={reduceMotion ? undefined : "activeAuthIndicator"}
                className="absolute inset-0 rounded-xl border border-slate-200 bg-white"
                transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 450, damping: 35 }}
                aria-hidden="true"
              />
            )}
            <span className="relative z-10 flex items-center gap-2">
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default AuthTabs;