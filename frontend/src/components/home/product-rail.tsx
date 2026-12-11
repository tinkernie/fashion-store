"use client";

import { ReactNode } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatPrice, getDiscountInfo } from "@/lib/price-utils";

/** The fields the card reads; API products carry more. */
export interface RailProduct {
  id?: string | number;
  slug?: string;
  name?: string;
  title?: string;
  price?: number | string;
  image?: string;
  imageUrl?: string;
  image_url?: string;
  category?: string;
  insta_id?: number | string | null;
  [key: string]: unknown;
}

interface ProductRailProps {
  title: string;
  subtitle?: string;
  icon: ReactNode;
  /** Rose marks a promotional rail; blue is the default editorial tone. */
  iconTone?: "blue" | "rose";
  products: RailProduct[];
  viewAllHref: string;
  viewAllLabel?: string;
  ctaLabel?: string;
  /** Rendered only when the rail has no products and a title is given. */
  emptyTitle?: string;
  emptyBody?: string;
}

export default function ProductRail({
  title,
  subtitle,
  icon,
  iconTone = "blue",
  products,
  viewAllHref,
  viewAllLabel = "مشاهده همه",
  ctaLabel = "مشاهده همه محصولات",
  emptyTitle,
  emptyBody,
}: ProductRailProps) {
  return (
    <section className="w-full max-w-7xl mx-auto px-4 md:px-6 pt-4 sm:pt-6 pb-12 sm:pb-16">
      {/* Section Header */}
      <div className="flex items-end justify-between mb-8 border-b border-sky-100 pb-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1.5">
            <div
              className={cn(
                "w-8 h-8 rounded-xl text-white flex items-center justify-center shadow-md",
                iconTone === "rose"
                  ? "bg-rose-500 shadow-rose-500/25"
                  : "bg-[#0082CA] shadow-[#0082CA]/25"
              )}
            >
              {icon}
            </div>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-[#0B192C]">{title}</h2>
          </div>
          {subtitle && <p className="text-xs sm:text-sm text-slate-500">{subtitle}</p>}
        </div>

        <Link
          href={viewAllHref}
          className="hidden sm:inline-flex items-center gap-1 text-xs md:text-sm font-bold text-[#0082CA] hover:text-[#006CA8] transition-colors"
        >
          {viewAllLabel}
          <ArrowLeft className="w-4 h-4" />
        </Link>
      </div>

      {products.length === 0 && emptyTitle ? (
        <div className="py-16 px-4 text-center rounded-3xl bg-white border border-sky-100/80 shadow-sm max-w-xl mx-auto my-8">
          <div className="w-16 h-16 rounded-2xl bg-sky-50 text-[#0082CA] flex items-center justify-center mx-auto mb-4 border border-sky-100">
            <ShoppingBag className="w-8 h-8 text-[#0082CA]" />
          </div>
          <h3 className="text-lg font-bold text-[#0B192C] mb-2">{emptyTitle}</h3>
          <p className="text-sm text-slate-500 mb-6">{emptyBody}</p>
          <Button
            asChild
            className="rounded-full px-6 py-2.5 bg-[#0082CA] hover:bg-[#0072B3] text-white text-xs font-bold shadow-md shadow-[#0082CA]/25"
          >
            <Link href="/products">مشاهده دسته‌بندی‌ها</Link>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4 md:gap-4.5">
          {products.map((product, index) => {
            const disc = getDiscountInfo(product);
            const productImg =
              product.imageUrl || product.image_url || product.image || "/placeholder.webp";
            return (
              <motion.div
                key={`rail-${product.id || index}`}
                initial={{ opacity: 0, y: 15 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-30px" }}
                transition={{ duration: 0.35, delay: (index % 6) * 0.04 }}
                className={cn(
                  "group flex flex-col bg-white rounded-2xl md:rounded-3xl border border-sky-100/80 p-2 sm:p-2.5 shadow-sm hover:shadow-xl hover:border-sky-300 hover:-translate-y-1 transition-all duration-300",
                  index >= 12 && "hidden sm:flex"
                )}
              >
                <Link
                  href={`/products/${product.slug || product.id}`}
                  className="block relative aspect-[3/4] overflow-hidden rounded-xl md:rounded-2xl bg-slate-50 mb-2 sm:mb-2.5"
                >
                  {disc.hasDiscount && (
                    <div className="absolute top-2 right-2 z-20">
                      <span className="px-2 py-0.5 rounded-full bg-[#0082CA] text-white text-[10px] font-bold shadow-md shadow-[#0082CA]/30">
                        ٪{disc.discountPercent} تخفیف
                      </span>
                    </div>
                  )}

                  <img
                    src={productImg}
                    alt={product.name || product.title}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-108"
                    loading="lazy"
                    decoding="async"
                    data-product-img="true"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = "/placeholder.webp";
                    }}
                  />

                  <div className="absolute inset-0 bg-[#0B192C]/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                    <span className="bg-white text-[#0082CA] px-3.5 py-1.5 rounded-full font-bold text-xs shadow-lg flex items-center gap-1.5 transform translate-y-3 group-hover:translate-y-0 transition-all duration-300">
                      <ShoppingBag className="w-3.5 h-3.5" />
                      مشاهده جزئیات
                    </span>
                  </div>
                </Link>

                <div className="flex flex-col px-1 pb-1 flex-1 justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span className="text-[10px] sm:text-[11px] font-semibold text-[#0082CA] truncate">
                        {(product.category || "").split("-")[1]?.trim() ||
                          product.category ||
                          "ماوی"}
                      </span>
                      {product.insta_id !== undefined && product.insta_id !== null && (
                        <span className="text-[9px] font-bold font-mono text-slate-500 bg-slate-100 border border-slate-200/80 px-1.5 py-0.2 rounded shrink-0">
                          کد: {product.insta_id}
                        </span>
                      )}
                    </div>
                    <h3 className="text-xs sm:text-sm font-bold text-[#0B192C] line-clamp-1 mb-1.5">
                      {product.name || product.title}
                    </h3>
                  </div>

                  <div className="pt-1 border-t border-sky-50">
                    {disc.hasDiscount ? (
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-[#0082CA] font-black text-xs sm:text-sm">
                          {formatPrice(disc.discountPrice)}
                        </span>
                        <span className="text-[10px] text-slate-400 line-through">
                          {formatPrice(disc.basePrice)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[#0B192C] font-black text-xs sm:text-sm block text-left">
                        {formatPrice(product.price)}
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Prominent Bottom CTA to browse all products */}
      <div className="mt-10 sm:mt-14 flex justify-center">
        <Button
          asChild
          size="lg"
          className="rounded-full px-8 sm:px-12 py-3.5 sm:py-4 bg-[#0082CA] hover:bg-[#0072B3] text-white font-bold shadow-lg shadow-[#0082CA]/25 hover:shadow-xl hover:shadow-[#0082CA]/35 active:scale-[0.98] transition-all text-xs sm:text-sm cursor-pointer"
        >
          <Link href={viewAllHref} className="flex items-center gap-2">
            <span>{ctaLabel}</span>
            <ArrowLeft className="w-4 h-4 rtl:-scale-x-100" />
          </Link>
        </Button>
      </div>
    </section>
  );
}
