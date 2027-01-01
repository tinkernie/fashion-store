"use client";

import { ReactNode } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatPrice, getDiscountInfo, toPersianDigits } from "@/lib/price-utils";
import { Reveal } from "@/components/gsap/reveal";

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
  created_at?: string;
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
      <Reveal className="flex items-end justify-between gap-4 mb-8 border-b border-sky-100 pb-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1.5">
            <div
              aria-hidden="true"
              className={cn(
                "w-8 h-8 rounded-xl text-white flex items-center justify-center",
                iconTone === "rose" ? "bg-rose-600" : "bg-primary",
              )}
            >
              {icon}
            </div>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-[#0B192C]">{title}</h2>
          </div>
          {subtitle && <p className="text-xs sm:text-sm text-slate-600">{subtitle}</p>}
        </div>

        <Link
          href={viewAllHref}
          className="hidden sm:inline-flex items-center min-h-11 gap-1 text-xs md:text-sm font-bold text-primary hover:text-primary-hover transition-colors rounded-lg px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {viewAllLabel}
          <ArrowLeft aria-hidden="true" className="w-4 h-4" />
        </Link>
      </Reveal>

      {products.length === 0 && emptyTitle ? (
        <div className="py-16 px-4 text-center rounded-2xl bg-white border border-sky-100 max-w-xl mx-auto my-8">
          <div aria-hidden="true" className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4 border border-primary/20">
            <ShoppingBag className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-[#0B192C] mb-2">{emptyTitle}</h3>
          <p className="text-sm text-slate-600 mb-6">{emptyBody}</p>
          <Button
            asChild
            className="rounded-full px-6 min-h-11 bg-primary hover:bg-primary-hover text-white text-xs font-bold"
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
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-30px" }}
                transition={{ duration: 0.3, delay: (index % 6) * 0.04, ease: [0.23, 1, 0.32, 1] }}
                className="group flex flex-col bg-white rounded-2xl border border-sky-100/80 p-2 sm:p-2.5 transition-colors duration-200 hover:border-primary/50"
              >
                <Link
                  href={`/products/${product.slug || product.id}`}
                  prefetch={false}
                  aria-label={product.name || product.title}
                  className="block relative aspect-[3/4] overflow-hidden rounded-xl bg-slate-50 mb-2 sm:mb-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  {disc.hasDiscount && (
                    <span className="absolute top-2 right-2 z-20 px-2 py-0.5 rounded-full bg-primary text-white text-[11px] font-bold">
                      {toPersianDigits(disc.discountPercent)}٪ تخفیف
                    </span>
                  )}

                  <img
                    src={productImg}
                    alt=""
                    className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                    loading="lazy"
                    decoding="async"
                    data-product-img="true"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = "/placeholder.webp";
                    }}
                  />
                </Link>

                <div className="flex flex-col px-1 pb-1 flex-1 justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span className="text-[11px] font-semibold text-primary truncate">
                        {(product.category || "").split("-")[1]?.trim() ||
                          product.category ||
                          "ماوی"}
                      </span>
                      {product.insta_id !== undefined && product.insta_id !== null && (
                        <span className="text-[11px] font-bold font-mono text-slate-600 bg-slate-100 border border-slate-200 px-1.5 rounded shrink-0">
                          کد: {product.insta_id}
                        </span>
                      )}
                    </div>
                    <h3 className="text-xs sm:text-sm font-bold text-[#0B192C] line-clamp-1 mb-1.5">
                      <Link
                        href={`/products/${product.slug || product.id}`}
                        prefetch={false}
                        className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {product.name || product.title}
                      </Link>
                    </h3>
                  </div>

                  <div className="pt-1 border-t border-sky-50">
                    {disc.hasDiscount ? (
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-primary font-black text-xs sm:text-sm">
                          {formatPrice(disc.discountPrice)}
                        </span>
                        <span className="text-[11px] text-slate-500 line-through">
                          {formatPrice(disc.basePrice)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[#0B192C] font-black text-xs sm:text-sm block text-start">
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
          className="rounded-full px-8 sm:px-12 min-h-12 bg-primary hover:bg-primary-hover active:scale-[0.98] transition-[background-color,transform] duration-150 text-white font-bold text-xs sm:text-sm cursor-pointer"
        >
          <Link href={viewAllHref} className="flex items-center gap-2">
            <span>{ctaLabel}</span>
            <ArrowLeft aria-hidden="true" className="w-4 h-4" />
          </Link>
        </Button>
      </div>
    </section>
  );
}
