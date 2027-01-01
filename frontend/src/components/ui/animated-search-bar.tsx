"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Loader2, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export const defaultFashionSuggestions = [
  "پالتو پشمی کشمیر",
  "پیراهن ماکسی ساتن",
  "کت بلیزر میلان",
  "کیف دستی چرم",
  "بوت چرم نوک‌تیز",
  "شال ابریشم طبیعی",
  "بارانی ضدآب",
  "پیراهن لینن ارگانیک",
  "ست کت و شلوار",
  "اکسسوری چرم دست‌ساز",
];

const useDebounce = <T,>(value: T, delay: number): T => {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
};

export interface AnimatedSearchBarProps {
  suggestions?: string[];
  placeholder?: string;
  buttonLabel?: string;
  initialValue?: string;
  onSearch?: (query: string) => void;
  onSelect?: (item: string) => void;
  autoExpand?: boolean;
  className?: string;
  inputWidth?: number;
  variant?: "default" | "blue";
}

export function GooeySearchBar({
  suggestions = defaultFashionSuggestions,
  placeholder = "جستجوی محصول، برند، استایل...",
  buttonLabel = "جستجو",
  initialValue = "",
  onSearch,
  onSelect,
  autoExpand = false,
  className,
  inputWidth = 280,
  variant = "blue",
}: AnimatedSearchBarProps) {
  const isBlue = variant === "blue";
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const listboxId = useId();

  const [step, setStep] = useState<1 | 2>(autoExpand || initialValue ? 2 : 1);
  const [searchText, setSearchText] = useState(initialValue);
  const [searchData, setSearchData] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const debouncedSearchText = useDebounce(searchText, 300);
  const listOpen = searchData.length > 0;

  const submitSearch = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    onSearch?.(trimmed);
    setSearchData([]);
    setActiveIndex(-1);
  };

  const handleItemClick = (item: string) => {
    setSearchText(item);
    setSearchData([]);
    setActiveIndex(-1);
    if (onSelect) {
      onSelect(item);
    } else if (onSearch) {
      onSearch(item);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && listOpen) {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % searchData.length);
    } else if (e.key === "ArrowUp" && listOpen) {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? searchData.length - 1 : prev - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (listOpen && activeIndex >= 0 && searchData[activeIndex]) {
        handleItemClick(searchData[activeIndex]);
      } else {
        submitSearch(searchText);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (listOpen) {
        setSearchData([]);
        setActiveIndex(-1);
      } else if (!autoExpand) {
        setStep(1);
      }
    }
  };

  // Close suggestions when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setSearchData([]);
        setActiveIndex(-1);
        if (!searchText && !autoExpand) {
          setStep(1);
        }
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [searchText, autoExpand]);

  useEffect(() => {
    if (step === 2) {
      inputRef.current?.focus();
    }
  }, [step]);

  useEffect(() => {
    if (debouncedSearchText.trim()) {
      setIsLoading(true);
      const timer = setTimeout(() => {
        const query = debouncedSearchText.trim().toLowerCase();
        const filtered = suggestions
          .filter((item) => item.toLowerCase().includes(query))
          .slice(0, 4);
        setSearchData(filtered);
        setActiveIndex(-1);
        setIsLoading(false);
      }, 200);
      return () => clearTimeout(timer);
    }
    setSearchData([]);
    setActiveIndex(-1);
    setIsLoading(false);
  }, [debouncedSearchText, suggestions]);

  const containerStyle = useMemo(
    () => ({ width: inputWidth, maxWidth: "100%" }),
    [inputWidth],
  );

  return (
    <div
      ref={containerRef}
      className={cn("relative flex flex-col items-center justify-center", className)}
      dir="rtl"
    >
      <div className="relative z-30 w-full flex justify-center">
        <div style={containerStyle} className="relative">
          {step === 1 ? (
            <button
              type="button"
              onClick={() => setStep(2)}
              aria-label={buttonLabel}
              aria-expanded={false}
              aria-haspopup="listbox"
              className={cn(
                "flex h-12 w-full items-center justify-center gap-2 rounded-full px-4 text-sm font-bold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                isBlue
                  ? "bg-primary text-white hover:bg-primary-hover"
                  : "bg-card text-foreground border border-border hover:bg-accent",
              )}
            >
              <Search aria-hidden="true" className="w-4 h-4" />
              <span>{buttonLabel}</span>
            </button>
          ) : (
            <div
              role="search"
              className={cn(
                "flex h-12 w-full items-center gap-1 rounded-full px-3 transition-colors duration-150 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
                isBlue
                  ? "bg-primary text-white border border-white/20"
                  : "bg-card text-foreground border border-border",
              )}
            >
              <Search aria-hidden="true" className={cn("w-4 h-4 shrink-0", isBlue ? "text-white" : "text-muted-foreground")} />
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-label={placeholder}
                aria-expanded={listOpen}
                aria-controls={listboxId}
                aria-autocomplete="list"
                aria-activedescendant={listOpen && activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined}
                autoComplete="off"
                value={searchText}
                className={cn(
                  "h-11 min-w-0 flex-1 bg-transparent border-none outline-none text-sm font-medium px-1.5",
                  isBlue
                    ? "text-white placeholder:text-white/80 selection:bg-white/30 selection:text-white"
                    : "text-foreground placeholder:text-muted-foreground",
                )}
                placeholder={placeholder}
                onChange={(e) => setSearchText(e.target.value)}
                onKeyDown={handleKeyDown}
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchText("");
                    setSearchData([]);
                    setActiveIndex(-1);
                    inputRef.current?.focus();
                  }}
                  aria-label="پاک کردن متن جستجو"
                  className={cn(
                    "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isBlue
                      ? "text-white hover:bg-white/20"
                      : "text-muted-foreground hover:text-foreground hover:bg-accent",
                  )}
                >
                  <X aria-hidden="true" className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => submitSearch(searchText)}
                aria-label="اجرای جستجو"
                className={cn(
                  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isBlue
                    ? "text-white hover:bg-white/20"
                    : "text-foreground hover:bg-accent",
                )}
              >
                {isLoading ? (
                  <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                ) : (
                  <Search aria-hidden="true" className="w-4 h-4" />
                )}
              </button>
            </div>
          )}

          <AnimatePresence>
            {listOpen && (
              <motion.ul
                key="search-suggestions"
                id={listboxId}
                role="listbox"
                aria-label="پیشنهادهای جستجو"
                initial={reduceMotion ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.23, 1, 0.32, 1] }}
 className="absolute top-full right-0 left-0 z-20 mt-2 rounded-2xl border border-border bg-card p-1.5"
              >
                {searchData.map((item, index) => (
                  <li key={item} role="presentation">
                    <button
                      type="button"
                      id={`${listboxId}-${index}`}
                      role="option"
                      aria-selected={activeIndex === index}
                      tabIndex={-1}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => handleItemClick(item)}
                      className={cn(
                        "flex w-full min-h-11 items-center justify-between gap-2 rounded-xl px-3 text-right text-xs font-bold transition-colors duration-150 cursor-pointer focus-visible:outline-none",
                        activeIndex === index
                          ? isBlue
                            ? "bg-primary text-white"
                            : "bg-accent text-foreground"
                          : isBlue
                            ? "text-foreground hover:bg-primary/10 hover:text-primary"
                            : "text-foreground hover:bg-accent",
                      )}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Search aria-hidden="true" className="w-3.5 h-3.5 shrink-0 opacity-80" />
                        <span className="truncate">{item}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

export default GooeySearchBar;
