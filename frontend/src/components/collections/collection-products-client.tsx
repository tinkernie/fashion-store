"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  Search,
  X,
  ArrowUpDown,
  Tag,
  CheckCircle2,
  ShoppingBag,
  RotateCcw,
} from "lucide-react";
import { formatPrice, getDiscountInfo, toPersianDigits } from "@/lib/price-utils";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

export interface CollectionProductItem {
  id: string;
  title?: string;
  name?: string;
  slug?: string;
  price?: string | number;
  image_url?: string;
  imageUrl?: string;
  images?: any[];
  position?: number;
  discount_price?: string | number | null;
  discount_percent?: number | null;
  category?: string | { id?: string; name?: string; slug?: string };
  is_in_stock?: boolean;
  stock?: number;
  created_at?: string;
}

interface CollectionProductsClientProps {
  initialProducts: CollectionProductItem[];
  collectionName: string;
}

type SortOption = "featured" | "newest" | "price_asc" | "price_desc";

const SORT_LABELS: Record<SortOption, string> = {
  featured: "پیش‌فرض کالکشن",
  newest: "جدیدترین‌ها",
  price_asc: "ارزان‌ترین",
  price_desc: "گران‌ترین",
};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

const CHIP_BASE = `inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl text-xs font-bold transition-colors cursor-pointer ${FOCUS_RING}`;
const CHIP_ACTIVE = "bg-primary text-white";
const CHIP_IDLE = "bg-sky-50 text-slate-700 hover:bg-sky-100 hover:text-primary";

export default function CollectionProductsClient({
  initialProducts,
  collectionName,
}: CollectionProductsClientProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("featured");
  const [onlyDiscounted, setOnlyDiscounted] = useState(false);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    initialProducts.forEach((p) => {
      if (typeof p.category === "string" && p.category.trim()) {
        cats.add(p.category.trim());
      } else if (p.category && typeof p.category === "object" && p.category.name) {
        cats.add(p.category.name.trim());
      }
    });
    return Array.from(cats);
  }, [initialProducts]);

  const filteredProducts = useMemo(() => {
    let result = [...initialProducts];

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter((p) => {
        const title = (p.title || p.name || "").toLowerCase();
        return title.includes(q);
      });
    }

    if (onlyDiscounted) {
      result = result.filter((p) => getDiscountInfo(p).hasDiscount);
    }

    if (onlyInStock) {
      result = result.filter((p) => {
        if (typeof p.is_in_stock === "boolean") return p.is_in_stock;
        if (typeof p.stock === "number") return p.stock > 0;
        return true;
      });
    }

    if (selectedCategory !== "all") {
      result = result.filter((p) => {
        const catName = typeof p.category === "string" ? p.category : p.category?.name;
        return catName === selectedCategory;
      });
    }

    result.sort((a, b) => {
      const priceA = Number(a.price) || 0;
      const priceB = Number(b.price) || 0;

      switch (sortBy) {
        case "price_asc":
          return priceA - priceB;
        case "price_desc":
          return priceB - priceA;
        case "newest":
          if (a.created_at && b.created_at) {
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
          }
          return (b.position ?? 0) - (a.position ?? 0);
        case "featured":
        default:
          return (a.position ?? 0) - (b.position ?? 0);
      }
    });

    return result;
  }, [initialProducts, searchQuery, sortBy, onlyDiscounted, onlyInStock, selectedCategory]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    onlyDiscounted ||
    onlyInStock ||
    selectedCategory !== "all" ||
    sortBy !== "featured";

  const clearAllFilters = () => {
    setSearchQuery("");
    setSortBy("featured");
    setOnlyDiscounted(false);
    setOnlyInStock(false);
    setSelectedCategory("all");
  };

  if (initialProducts.length === 0) {
    return (
      <div className="text-center bg-white rounded-2xl border border-sky-100 p-8 sm:p-12">
        <div
          aria-hidden="true"
          className="w-12 h-12 mx-auto rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4"
        >
          <ShoppingBag className="w-5 h-5" />
        </div>
        <p className="font-bold text-base text-[#0B192C] mb-1">
          محصولی در این کالکشن قرار ندارد.
        </p>
        <p className="text-xs text-slate-600">
          به زودی جدیدترین آیتم‌های کالکشن «{collectionName}» اضافه خواهند شد.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-sky-100 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-slate-500 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو در بین محصولات این کالکشن..."
              aria-label="جستجو در محصولات کالکشن"
              className={`w-full h-11 ps-10 pe-12 rounded-xl bg-sky-50/60 border border-sky-100 text-xs sm:text-sm text-slate-800 placeholder:text-slate-500 focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 transition-colors`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="پاک کردن جستجو"
                className={`absolute end-0 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:text-primary transition-colors cursor-pointer ${FOCUS_RING}`}
              >
                <X aria-hidden="true" className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span id="collection-sort-label" className="text-xs text-slate-600 hidden sm:inline-block">
              مرتب‌سازی:
            </span>
            <DropdownMenu dir="rtl">
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  aria-labelledby="collection-sort-label"
                  className={`h-11 px-4 rounded-xl border-sky-200 bg-white hover:bg-sky-50 text-slate-700 font-bold text-xs flex items-center gap-2 cursor-pointer w-full sm:w-auto justify-between ${FOCUS_RING}`}
                >
                  <span className="flex items-center gap-2">
                    <ArrowUpDown aria-hidden="true" className="w-3.5 h-3.5 text-primary" />
                    <span>{SORT_LABELS[sortBy]}</span>
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="bg-popover text-foreground border border-border rounded-xl z-50 min-w-[160px] p-1.5">
                {(Object.keys(SORT_LABELS) as SortOption[]).map((key) => (
                  <DropdownMenuItem
                    key={key}
                    onClick={() => setSortBy(key)}
                    className={`min-h-11 cursor-pointer px-3 rounded-xl flex items-center justify-between text-xs ${
                      sortBy === key
                        ? "bg-primary/10 font-bold text-primary"
                        : "text-slate-700 focus:bg-accent focus:text-primary"
                    }`}
                  >
                    <span>{SORT_LABELS[key]}</span>
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full bg-primary ${sortBy === key ? "" : "invisible"}`}
                    />
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-sky-100">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              aria-pressed={!onlyDiscounted && !onlyInStock && selectedCategory === "all"}
              onClick={() => {
                setOnlyDiscounted(false);
                setOnlyInStock(false);
                setSelectedCategory("all");
              }}
              className={`${CHIP_BASE} ${!onlyDiscounted && !onlyInStock && selectedCategory === "all" ? CHIP_ACTIVE : CHIP_IDLE}`}
            >
              همه کالاها
            </button>

            <button
              type="button"
              aria-pressed={onlyDiscounted}
              onClick={() => setOnlyDiscounted(!onlyDiscounted)}
              className={`${CHIP_BASE} ${onlyDiscounted ? CHIP_ACTIVE : CHIP_IDLE}`}
            >
              <Tag aria-hidden="true" className="w-3.5 h-3.5" />
              <span>تخفیف‌دارها</span>
            </button>

            <button
              type="button"
              aria-pressed={onlyInStock}
              onClick={() => setOnlyInStock(!onlyInStock)}
              className={`${CHIP_BASE} ${onlyInStock ? CHIP_ACTIVE : CHIP_IDLE}`}
            >
              <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5" />
              <span>فقط کالاهای موجود</span>
            </button>

            {availableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={selectedCategory === cat}
                onClick={() => setSelectedCategory(selectedCategory === cat ? "all" : cat)}
                className={`${CHIP_BASE} ${selectedCategory === cat ? CHIP_ACTIVE : CHIP_IDLE}`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 ms-auto sm:ms-0">
            <span className="text-xs text-slate-600 font-medium" aria-live="polite">
              نمایش{" "}
              <span className="font-bold text-primary">
                {toPersianDigits(filteredProducts.length)}
              </span>{" "}
              کالا از مجموع{" "}
              <span className="font-bold text-slate-700">
                {toPersianDigits(initialProducts.length)}
              </span>
            </span>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className={`inline-flex items-center gap-1 min-h-11 px-2 rounded-xl text-[11px] font-bold text-rose-600 hover:text-rose-700 transition-colors cursor-pointer ${FOCUS_RING}`}
              >
                <RotateCcw aria-hidden="true" className="w-3 h-3" />
                <span>حذف فیلترها</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {filteredProducts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-sky-100 p-10 sm:p-12 text-center space-y-4">
          <div
            aria-hidden="true"
            className="w-12 h-12 mx-auto rounded-xl bg-primary/10 text-primary flex items-center justify-center"
          >
            <Search className="w-5 h-5" />
          </div>
          <h2 className="text-base font-black text-[#0B192C]">
            محصولی مطابق با فیلترها یا جستجوی شما یافت نشد
          </h2>
          <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
            عبارت دیگری را جستجو کنید یا فیلترهای فعال را بازنشانی کنید.
          </p>
          <Button
            type="button"
            onClick={clearAllFilters}
            className={`inline-flex items-center gap-2 min-h-11 px-5 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold transition-colors cursor-pointer ${FOCUS_RING}`}
          >
            <RotateCcw aria-hidden="true" className="w-3.5 h-3.5" />
            <span>حذف تمام فیلترها و نمایش همه</span>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
          {filteredProducts.map((product) => {
            const disc = getDiscountInfo(product);
            const imgUrl =
              product.imageUrl ||
              product.image_url ||
              (Array.isArray(product.images) && product.images[0]?.url) ||
              (Array.isArray(product.images) && typeof product.images[0] === "string"
                ? product.images[0]
                : null) ||
              "/placeholder.webp";

            const productCategory =
              typeof product.category === "string"
                ? product.category
                : product.category?.name;

            return (
              <Link
                key={product.id || product.slug}
                href={`/products/${product.slug || product.id}`}
                prefetch={false}
                className={`group flex flex-col bg-white rounded-2xl border border-sky-100 hover:border-primary/50 transition-colors duration-200 overflow-hidden ${FOCUS_RING}`}
              >
                <div className="relative aspect-[3/4] bg-sky-50/50 overflow-hidden">
                  <img
                    src={imgUrl}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = "/placeholder.webp";
                    }}
                    className="w-full h-full object-cover object-center transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                  />
                  {disc.hasDiscount && (
                    <span className="absolute top-2.5 start-2.5 z-10 px-2.5 py-0.5 rounded-full bg-primary text-white text-[11px] font-bold">
                      {toPersianDigits(disc.discountPercent)}٪ تخفیف
                    </span>
                  )}
                </div>

                <div className="p-3.5 sm:p-4 flex flex-col flex-1 justify-between space-y-2">
                  <div className="space-y-1">
                    {productCategory && (
                      <span className="inline-block px-2 py-0.5 rounded-md bg-sky-50 text-primary text-[11px] font-semibold">
                        {productCategory}
                      </span>
                    )}
                    <h3 className="text-xs sm:text-sm font-bold text-[#0B192C] group-hover:text-primary transition-colors line-clamp-2">
                      {product.name || product.title}
                    </h3>
                  </div>

                  <div className="flex flex-col pt-1">
                    {disc.hasDiscount ? (
                      <>
                        <span className="text-[11px] text-slate-500 line-through text-start">
                          {formatPrice(product.price)}
                        </span>
                        <span className="text-xs sm:text-sm font-black text-primary text-start">
                          {formatPrice(disc.discountPrice)}
                        </span>
                      </>
                    ) : (
                      <span className="text-xs sm:text-sm font-black text-[#0B192C] text-start">
                        {formatPrice(product.price)}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
