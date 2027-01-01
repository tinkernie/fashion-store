"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { COLOR_MAP } from "@/lib/color-utils";

export interface ProductColor {
  name: string;
  hex: string;
}

interface ColorPickerFieldProps {
  value: ProductColor[];
  onChange: (next: ProductColor[]) => void;
  label?: string;
  required?: boolean;
  error?: boolean;
  /** Receives the colour the admin asked to remove, so the caller can confirm in-use ones. */
  onRemoveRequest?: (color: ProductColor) => void;
}

const HEX_RE = /^#[0-9a-f]{6}$/i;

function rgbOf(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

/** Nearest name in the existing Persian colour map, by RGB distance. */
function nearestColorName(hex: string): string {
  const [r, g, b] = rgbOf(hex);
  let best = "";
  let bestDistance = Infinity;
  Object.entries(COLOR_MAP).forEach(([name, value]) => {
    if (!HEX_RE.test(value)) return;
    const [cr, cg, cb] = rgbOf(value);
    const distance = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = name;
    }
  });
  return best;
}

/** Text on the swatch flips to black on light colours. */
function isLightHex(hex: string): boolean {
  if (!HEX_RE.test(hex)) return false;
  const [r, g, b] = rgbOf(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

export default function ColorPickerField({
  value,
  onChange,
  label = "رنگ‌ها",
  required,
  error,
  onRemoveRequest,
}: ColorPickerFieldProps) {
  const [hex, setHex] = useState("#111111");
  const [name, setName] = useState("");

  const addColor = () => {
    const cleanName = name.trim();
    const cleanHex = (hex.startsWith("#") ? hex : `#${hex}`).toLowerCase();

    if (!cleanName) {
      toast.error("نام رنگ را وارد کنید.");
      return;
    }
    if (!HEX_RE.test(cleanHex)) {
      toast.error("کد رنگ باید به شکل #RRGGBB باشد.");
      return;
    }
    if (value.some((c) => c.name.trim().toLowerCase() === cleanName.toLowerCase())) {
      toast.error(`رنگ «${cleanName}» قبلاً اضافه شده است.`);
      return;
    }
    if (value.some((c) => c.hex.toLowerCase() === cleanHex)) {
      toast.error("این کد رنگ قبلاً برای رنگ دیگری ثبت شده است.");
      return;
    }

    onChange([...value, { name: cleanName, hex: cleanHex }]);
    setName("");
  };

  const handleHexChange = (next: string) => {
    const normalized = next.startsWith("#") ? next : `#${next}`;
    setHex(normalized);
    // Suggest a name only while the field is empty; never overwrite a typed one.
    if (!name.trim() && HEX_RE.test(normalized)) {
      setName(nearestColorName(normalized));
    }
  };

  const updateHex = (name: string, next: string) => {
    const cleanHex = next.toLowerCase();
    if (value.some((c) => c.name !== name && c.hex.toLowerCase() === cleanHex)) {
      toast.error("این کد رنگ قبلاً برای رنگ دیگری ثبت شده است.");
      return;
    }
    onChange(value.map((c) => (c.name === name ? { ...c, hex: cleanHex } : c)));
  };

  return (
    <div className="space-y-2">
      <label className="text-[11px] font-bold text-foreground flex items-center gap-1">
        <span>{label}</span>
        {required && <span className="text-destructive">*</span>}
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="color"
          value={HEX_RE.test(hex) ? hex : "#111111"}
          onChange={(e) => handleHexChange(e.target.value)}
          aria-label="انتخاب رنگ"
          className={`w-11 h-11 rounded-xl border bg-transparent cursor-pointer ${
            error ? "border-rose-500/70" : "border-border"
          }`}
        />
        <Input
          value={hex}
          onChange={(e) => handleHexChange(e.target.value)}
          placeholder="#8B1A2B"
          dir="ltr"
          aria-label="کد هگز رنگ"
          className="w-28 bg-card border-border h-11 text-xs text-foreground rounded-xl font-mono text-start"
        />
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addColor();
            }
          }}
          placeholder="مشکی"
          aria-label="نام رنگ"
          className="flex-1 min-w-[120px] bg-card border-border h-11 text-xs text-foreground rounded-xl"
        />
        <button
          type="button"
          onClick={addColor}
          className="h-11 px-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus aria-hidden="true" className="w-3.5 h-3.5" />
          افزودن
        </button>
      </div>

      {value.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {value.map((color) => (
            <span
              key={color.name}
              className="inline-flex items-center gap-2 ps-1 pe-2 h-9 rounded-full bg-card border border-border"
            >
              <span className="relative w-5 h-5 shrink-0">
                <span
                  className="w-5 h-5 rounded-full border border-border flex items-center justify-center text-[11px] font-bold"
                  style={{ backgroundColor: HEX_RE.test(color.hex) ? color.hex : "transparent" }}
                  aria-hidden="true"
                >
                  <span style={{ color: isLightHex(color.hex) ? "#000" : "#fff" }}>
                    {color.name.slice(0, 1)}
                  </span>
                </span>
                <input
                  type="color"
                  value={HEX_RE.test(color.hex) ? color.hex : "#111111"}
                  onChange={(e) => updateHex(color.name, e.target.value)}
                  aria-label={`تغییر کد رنگ ${color.name}`}
                  title="تغییر کد رنگ"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </span>
              <span className="text-[11px] font-bold text-foreground">{color.name}</span>
              {HEX_RE.test(color.hex) ? (
                <span className="text-[11px] font-mono text-muted-foreground" dir="ltr">
                  {color.hex}
                </span>
              ) : (
                <span className="text-[11px] text-amber-700">بدون کد رنگ</span>
              )}
              <button
                type="button"
                onClick={() =>
                  onRemoveRequest
                    ? onRemoveRequest(color)
                    : onChange(value.filter((c) => c.name !== color.name))
                }
                aria-label={`حذف رنگ ${color.name}`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:text-destructive hover:bg-accent transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X aria-hidden="true" className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
