"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Calendar, ChevronRight, ChevronLeft, X } from "lucide-react";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  JALALI_MONTH_NAMES,
  JALALI_WEEK_DAYS_SHORT,
  gregorianToJalali,
  jalaliToGregorian,
  getJalaliMonthDays,
  getJalaliFirstDayOfWeek,
  formatShamsiDate,
} from "@/lib/jalali";
import { cn } from "@/lib/utils";

export interface ShamsiDatePickerProps {
  value?: string; // ISO date string, 'YYYY-MM-DD', or Jalali 'YYYY/MM/DD'
  onChange: (dateStr: string) => void;
  outputFormat?: "iso" | "jalali"; // default: "iso"
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  minYear?: number;
  maxYear?: number;
  yearOrder?: "asc" | "desc";
}

export function ShamsiDatePicker({
  value,
  onChange,
  outputFormat = "iso",
  placeholder = "انتخاب تاریخ...",
  className = "",
  disabled = false,
  minYear,
  maxYear,
  yearOrder,
}: ShamsiDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);

  // Current today in Jalali
  const today = new Date();
  const [todayJy, todayJm, todayJd] = gregorianToJalali(
    today.getFullYear(),
    today.getMonth() + 1,
    today.getDate()
  );

  const [viewYear, setViewYear] = useState<number>(todayJy);
  const [viewMonth, setViewMonth] = useState<number>(todayJm); // 1-12

  // Parse current selected value to Jalali if present
  let selectedJy: number | null = null;
  let selectedJm: number | null = null;
  let selectedJd: number | null = null;

  if (value && typeof value === "string" && value.trim()) {
    const trimmed = value.trim();
    // Check if value is already a Jalali date: YYYY/MM/DD or YYYY-MM-DD with year < 1600
    const jalaliMatch = trimmed.match(/^(1[34]\d{2})[/\-.](0?[1-9]|1[0-2])[/\-.](0?[1-9]|[12]\d|3[01])$/);
    if (jalaliMatch) {
      selectedJy = parseInt(jalaliMatch[1], 10);
      selectedJm = parseInt(jalaliMatch[2], 10);
      selectedJd = parseInt(jalaliMatch[3], 10);
    } else {
      try {
        const d = new Date(trimmed);
        if (!isNaN(d.getTime())) {
          const [jy, jm, jd] = gregorianToJalali(
            d.getFullYear(),
            d.getMonth() + 1,
            d.getDate()
          );
          selectedJy = jy;
          selectedJm = jm;
          selectedJd = jd;
        }
      } catch {
        // ignore invalid input
      }
    }
  }

  // Sync view to selected value when opened
  useEffect(() => {
    if (selectedJy && selectedJm) {
      setViewYear(selectedJy);
      setViewMonth(selectedJm);
    }
  }, [isOpen, selectedJy, selectedJm]);

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((prev) => prev - 1);
    } else {
      setViewMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((prev) => prev + 1);
    } else {
      setViewMonth((prev) => prev + 1);
    }
  };

  const handleSelectDay = (day: number) => {
    if (outputFormat === "jalali") {
      const mm = viewMonth < 10 ? `0${viewMonth}` : `${viewMonth}`;
      const dd = day < 10 ? `0${day}` : `${day}`;
      onChange(`${viewYear}/${mm}/${dd}`);
    } else {
      const [gy, gm, gd] = jalaliToGregorian(viewYear, viewMonth, day);
      const mm = gm < 10 ? `0${gm}` : `${gm}`;
      const dd = gd < 10 ? `0${gd}` : `${gd}`;
      onChange(`${gy}-${mm}-${dd}`);
    }
    setIsOpen(false);
  };

  const handleSelectToday = () => {
    if (outputFormat === "jalali") {
      const mm = todayJm < 10 ? `0${todayJm}` : `${todayJm}`;
      const dd = todayJd < 10 ? `0${todayJd}` : `${todayJd}`;
      onChange(`${todayJy}/${mm}/${dd}`);
    } else {
      const [gy, gm, gd] = jalaliToGregorian(todayJy, todayJm, todayJd);
      const mm = gm < 10 ? `0${gm}` : `${gm}`;
      const dd = gd < 10 ? `0${gd}` : `${gd}`;
      onChange(`${gy}-${mm}-${dd}`);
    }
    setIsOpen(false);
  };

  const handleClear = () => {
    onChange("");
    setIsOpen(false);
  };

  // Calendar calculations
  const daysInMonth = getJalaliMonthDays(viewYear, viewMonth);
  const firstDayOfWeek = getJalaliFirstDayOfWeek(viewYear, viewMonth); // 0 (شنبه) to 6 (جمعه)

  // Generate Year options
  const startYear = minYear ?? (outputFormat === "jalali" ? 1320 : todayJy - 5);
  const endYear = maxYear ?? (outputFormat === "jalali" ? todayJy : todayJy + 15);
  const isDesc = yearOrder ?? (outputFormat === "jalali" ? "desc" : "asc");

  const yearOptions = useMemo(() => {
    const list: number[] = [];
    for (let y = startYear; y <= endYear; y++) {
      list.push(y);
    }
    return isDesc === "desc" ? list.reverse() : list;
  }, [startYear, endYear, isDesc]);

  // Display text in button
  const displayText = useMemo(() => {
    if (!value) return null;
    if (selectedJy && selectedJm && selectedJd) {
      return `${selectedJd.toLocaleString("fa-IR")} ${JALALI_MONTH_NAMES[selectedJm - 1]} ${selectedJy.toLocaleString("fa-IR").replace(/٬|,/g, "")}`;
    }
    return formatShamsiDate(value, { mode: "full" });
  }, [value, selectedJy, selectedJm, selectedJd]);

  const showClear = Boolean(value) && !disabled;

  return (
    <div className={cn("relative w-full text-right", className)} dir="rtl">
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            className={cn(
              "w-full h-11 flex items-center justify-between gap-2 rounded-xl border border-input bg-card px-3 text-right text-sm text-foreground transition-[border-color,box-shadow] duration-150 ease-out outline-none cursor-pointer focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
              showClear && "pe-10"
            )}
          >
            <span className="flex min-w-0 items-center gap-2">
              <Calendar className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              {displayText ? (
                <span className="truncate font-medium">{displayText}</span>
              ) : (
                <span className="truncate text-muted-foreground">{placeholder}</span>
              )}
            </span>
          </button>
        </PopoverTrigger>
        {showClear && (
          <button
            type="button"
            aria-label="پاک کردن تاریخ"
            onClick={handleClear}
            className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}

        <PopoverContent
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          avoidCollisions={true}
          className="w-[min(calc(100vw-32px),320px)] p-4 z-50 rounded-2xl"
          dir="rtl"
        >
          <div className="space-y-4">
            {/* Header Navigation with Selects */}
            <div className="flex items-center justify-between gap-1 border-b border-border pb-3">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="ماه قبل"
                className="rounded-lg bg-muted p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="flex items-center gap-2">
                {/* Month Selector */}
                <Select
                  value={viewMonth.toString()}
                  onValueChange={(val) => setViewMonth(Number(val))}
                >
                  <SelectTrigger
                    aria-label="ماه"
                    className="h-9 w-[105px] text-xs font-bold rounded-lg"
                  >
                    <SelectValue placeholder="ماه" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl max-h-60">
                    {JALALI_MONTH_NAMES.map((name, idx) => (
                      <SelectItem key={name} value={(idx + 1).toString()} className="text-xs">
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Year Selector */}
                <Select
                  value={viewYear.toString()}
                  onValueChange={(val) => setViewYear(Number(val))}
                >
                  <SelectTrigger
                    aria-label="سال"
                    className="h-9 w-[95px] text-xs font-bold rounded-lg tabular-nums"
                  >
                    <SelectValue placeholder="سال" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl max-h-60">
                    {yearOptions.map((y) => (
                      <SelectItem key={y} value={y.toString()} className="text-xs tabular-nums">
                        {y.toLocaleString("fa-IR").replace(/٬|,/g, "")}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="ماه بعد"
                className="rounded-lg bg-muted p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Weekday Labels (ش، ی، د...) */}
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-muted-foreground">
              {JALALI_WEEK_DAYS_SHORT.map((day, idx) => (
                <span key={day} className={idx === 6 ? "text-rose-600" : undefined}>
                  {day}
                </span>
              ))}
            </div>

            {/* Days Matrix */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {/* Empty filler slots for previous month offset */}
              {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                <div key={`empty-${i}`} className="h-10" />
              ))}

              {/* Days of current month */}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const dayNum = i + 1;
                const isSelected =
                  selectedJy === viewYear &&
                  selectedJm === viewMonth &&
                  selectedJd === dayNum;
                const isToday =
                  todayJy === viewYear &&
                  todayJm === viewMonth &&
                  todayJd === dayNum;
                const isFriday = (firstDayOfWeek + i) % 7 === 6;

                return (
                  <button
                    key={dayNum}
                    type="button"
                    onClick={() => handleSelectDay(dayNum)}
                    aria-pressed={isSelected}
                    aria-current={isToday ? "date" : undefined}
                    className={cn(
                      "relative flex h-10 items-center justify-center rounded-lg text-xs font-bold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isSelected
 ?"bg-primary text-primary-foreground"
                        : isToday
                        ? "border border-primary/40 bg-primary/5 text-primary"
                        : isFriday
                        ? "text-rose-600 hover:bg-rose-50"
                        : "text-foreground hover:bg-muted"
                    )}
                  >
                    {dayNum.toLocaleString("fa-IR")}
                    {isToday && !isSelected && (
                      <span className="absolute bottom-1 h-1 w-1 rounded-full bg-primary" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Footer Shortcuts */}
            <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
              <button
                type="button"
                onClick={handleSelectToday}
                className="rounded-lg bg-muted px-2.5 py-2 font-bold text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                امروز ({todayJd.toLocaleString("fa-IR")}{" "}
                {JALALI_MONTH_NAMES[todayJm - 1]})
              </button>

              {value && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="rounded-lg px-2.5 py-2 text-rose-600 transition-colors hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                >
                  پاک کردن
                </button>
              )}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export default ShamsiDatePicker;