"use client";

import React from "react";
import { cn } from "@/lib/utils";

export interface MenuItem {
  id: string;
  title: string;
  icon: React.ReactNode;
  badge?: string | number | React.ReactNode;
}

export interface GradientMenuProps {
  items: MenuItem[];
  activeId?: string;
  onChange?: (id: string) => void;
  className?: string;
}

export default function GradientMenu({
  items,
  activeId,
  onChange,
  className,
}: GradientMenuProps) {
  return (
    <div className={cn("flex items-center w-full overflow-x-auto hide-scrollbar py-2", className)} dir="rtl">
      <ul className="flex items-center gap-1.5 sm:gap-2.5 p-1.5 bg-card border border-border rounded-full">
        {items.map(({ id, title, icon, badge }) => {
          const isActive = activeId === id;
          return (
            <li key={id} className="shrink-0">
              <button
                type="button"
                onClick={() => onChange?.(id)}
                aria-pressed={isActive}
                className={cn(
                  "relative min-h-11 rounded-full flex items-center justify-center px-3 sm:px-3.5 gap-1.5 border text-xs transition-colors duration-150 cursor-pointer select-none whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  isActive
                    ? "bg-primary text-white border-primary font-bold"
                    : "bg-muted hover:bg-accent text-muted-foreground hover:text-foreground border-border font-medium"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex items-center justify-center shrink-0 text-sm",
                    isActive ? "text-white" : "text-muted-foreground"
                  )}
                >
                  {icon}
                </span>

                <span className="flex items-center gap-1">
                  <span>{title}</span>
                  {badge !== undefined && (
                    <span
                      className={cn(
                        "text-[11px] px-1.5 py-0.5 rounded-full font-bold",
                        isActive ? "bg-white/20 text-white" : "bg-primary/10 text-primary"
                      )}
                    >
                      {badge}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export { GradientMenu };
