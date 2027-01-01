"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Heart, Loader2, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { formatPrice, getDiscountInfo, toPersianDigits } from "@/lib/price-utils";
import { useCart } from "@/store/cart";
import { useWishlist } from "@/store/wishlist";
import { getApiErrorMessage } from "@/lib/error-utils";

interface ProductCardProps {
  id: string;
  slug?: string;
  name: string;
  price: string | number;
  category: string;
  imageUrl: string;
  discountPrice?: string | number | null;
  discountPercent?: number | null;
  remainingTime?: string | null;
  metadata?: any;
  insta_id?: number | null;
}

type AddState = "idle" | "pending" | "done";

export default function ProductCard({
  id,
  slug,
  name,
  price,
  category,
  imageUrl,
  discountPrice,
  discountPercent,
  remainingTime,
  metadata,
  insta_id,
}: ProductCardProps) {
  const disc = getDiscountInfo({
    price,
    discount_price: discountPrice,
    discount_percent: discountPercent,
    discount_remaining: remainingTime,
    metadata,
  });

  const addItem = useCart((state) => state.addItem);
  const wishlistItems = useWishlist((state) => state.items);
  const addWishlist = useWishlist((state) => state.addItem);
  const removeWishlist = useWishlist((state) => state.removeItem);
  const inWishlist = wishlistItems.some((item) => item.id === String(id));

  const [addState, setAddState] = useState<AddState>("idle");
  const [wishPending, setWishPending] = useState(false);
  const [wishDone, setWishDone] = useState(false);
  const resetTimers = useRef<number[]>([]);

  useEffect(() => () => resetTimers.current.forEach((t) => window.clearTimeout(t)), []);

  const scheduleReset = (fn: () => void, ms: number) => {
    resetTimers.current.push(window.setTimeout(fn, ms));
  };

  const handleQuickAdd = async () => {
    if (addState === "pending") return;
    setAddState("pending");
    try {
      await addItem({
        id: String(id),
        name,
        price: disc.hasDiscount ? disc.discountPrice : Number(price),
        imageUrl,
        size: "",
        quantity: 1,
      });
      setAddState("done");
      scheduleReset(() => setAddState("idle"), 1500);
    } catch (error) {
      setAddState("idle");
      toast.error(getApiErrorMessage(error, "افزودن به سبد خرید انجام نشد."));
    }
  };

  const handleWishlist = async () => {
    if (wishPending) return;
    setWishPending(true);
    try {
      if (inWishlist) {
        await removeWishlist(String(id));
      } else {
        await addWishlist({
          id: String(id),
          name,
          price: typeof price === "number" ? price : Number(disc.basePrice),
          imageUrl,
          category,
        });
        setWishDone(true);
        scheduleReset(() => setWishDone(false), 1500);
      }
    } finally {
      setWishPending(false);
    }
  };

  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-[3/4] overflow-hidden bg-white rounded-2xl border border-sky-100/70 transition-colors duration-200 group-hover:border-primary">
        <Link
          href={`/products/${slug || id}`}
          prefetch={false}
          aria-label={name}
          className="block h-full w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-2xl"
        >
          <img
            src={imageUrl || "/placeholder.webp"}
            alt=""
            className="h-full w-full object-cover object-center transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            loading="lazy"
            decoding="async"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = "/placeholder.webp";
            }}
          />
        </Link>

        {disc.hasDiscount && (
          <span className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-full bg-primary text-white text-[11px] font-bold">
            {toPersianDigits(disc.discountPercent)}٪ تخفیف
          </span>
        )}

        <button
          type="button"
          onClick={handleWishlist}
          aria-pressed={inWishlist}
          aria-label={inWishlist ? `حذف ${name} از علاقه‌مندی‌ها` : `افزودن ${name} به علاقه‌مندی‌ها`}
          disabled={wishPending}
          className="absolute top-3 left-3 z-20 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-slate-600 transition-colors duration-150 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {wishPending ? (
            <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
          ) : (
            <Heart aria-hidden="true" className={`w-4 h-4 ${inWishlist || wishDone ? "fill-rose-600 text-rose-600" : ""}`} />
          )}
        </button>

        <button
          type="button"
          onClick={handleQuickAdd}
          disabled={addState === "pending"}
          aria-label={`افزودن سریع ${name} به سبد خرید`}
          className="absolute bottom-3 left-3 right-3 z-20 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white transition-[background-color,transform] duration-150 hover:bg-primary-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
        >
          {addState === "pending" ? (
            <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
          ) : addState === "done" ? (
            <Check aria-hidden="true" className="w-4 h-4" />
          ) : (
            <ShoppingBag aria-hidden="true" className="w-4 h-4" />
          )}
          <span>{addState === "pending" ? "در حال افزودن..." : addState === "done" ? "افزوده شد" : "افزودن سریع"}</span>
        </button>
      </div>

      <div className="mt-3 flex flex-col gap-1 px-1">
        <div className="flex items-center justify-between gap-1">
          <span className="inline-block px-2 py-0.5 rounded-md bg-sky-50 text-primary text-[11px] font-bold w-fit truncate">
            {category}
          </span>
          {insta_id !== undefined && insta_id !== null && (
            <span className="text-[11px] font-bold font-mono text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md shrink-0">
              کد: {insta_id}
            </span>
          )}
        </div>
        <h3 className="text-base font-bold tracking-wide text-[#0B192C] group-hover:text-primary transition-colors duration-150 line-clamp-1">
          <Link
            href={`/products/${slug || id}`}
            prefetch={false}
            className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {name}
          </Link>
        </h3>

        {disc.hasDiscount ? (
          <div className="flex items-center gap-2 pt-0.5">
            <span className="text-sm font-black text-primary">{formatPrice(disc.discountPrice)}</span>
            <span className="text-xs text-slate-500 line-through">{formatPrice(disc.basePrice)}</span>
          </div>
        ) : (
          <p className="text-sm font-bold text-[#0B192C]">{formatPrice(price)}</p>
        )}
      </div>
    </article>
  );
}
