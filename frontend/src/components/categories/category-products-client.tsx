"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { formatPrice, parsePrice, getDiscountInfo, toPersianDigits } from "@/lib/price-utils";
import { ShoppingBag, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { getApiErrorMessage } from "@/lib/error-utils";

interface CategoryProductsClientProps {
  initialProducts: any[];
  category: any;
  categorySlug: string;
  initialHasMore?: boolean;
}

const SORT_OPTIONS = [
  { id: "newest", label: "جدیدترین" },
  { id: "popular", label: "محبوب‌ترین" },
  { id: "price_asc", label: "ارزان‌ترین" },
  { id: "price_desc", label: "گران‌ترین" },
];

export default function CategoryProductsClient({
  initialProducts,
  categorySlug,
  initialHasMore = false,
}: CategoryProductsClientProps) {
  const [products, setProducts] = useState<any[]>(initialProducts);
  const [sortBy, setSortBy] = useState<string>("newest");
  const [onlyInStock, setOnlyInStock] = useState<boolean>(false);
  const [nextPage, setNextPage] = useState(2);
  const [hasMore, setHasMore] = useState<boolean>(initialHasMore);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  const handleLoadMore = async () => {
    if (isLoadingMore) return;
    setIsLoadingMore(true);
    setLoadMoreError(null);
    try {
      const res = await api.get("/api/products/", {
        params: { category: categorySlug, page: nextPage, page_size: 20 },
      });
      const data = res.data;
      const incoming: any[] = Array.isArray(data) ? data : data?.results || [];
      setProducts((prev) => {
        const seen = new Set(prev.map((p) => String(p.id ?? p.slug)));
        const fresh = incoming.filter((p) => !seen.has(String(p.id ?? p.slug)));
        return [...prev, ...fresh];
      });
      setNextPage((p) => p + 1);
      setHasMore(!Array.isArray(data) && Boolean(data?.next) && incoming.length > 0);
    } catch (err) {
      setLoadMoreError(getApiErrorMessage(err, "دریافت محصولات بیشتر ناموفق بود."));
    } finally {
      setIsLoadingMore(false);
    }
  };

  const sortedProducts = useMemo(() => {
    let list = [...products];

    if (onlyInStock) {
      list = list.filter((p) => {
        const stock = p.stock_quantity ?? p.inventory_count ?? 1;
        return stock > 0 && p.status !== "out_of_stock";
      });
    }

    if (sortBy === "price_asc") {
      list.sort((a, b) => parsePrice(a.price) - parsePrice(b.price));
    } else if (sortBy === "price_desc") {
      list.sort((a, b) => parsePrice(b.price) - parsePrice(a.price));
    } else if (sortBy === "popular") {
      list.sort(
        (a, b) =>
          Number(b.reviews_count || b.review_count || 0) -
          Number(a.reviews_count || a.review_count || 0)
      );
    }
    return list;
  }, [products, sortBy, onlyInStock]);

  return (
    <div className="space-y-6">
      {/* Filter and Sorting Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white rounded-2xl border border-sky-100">
        <div className="flex flex-wrap items-center gap-2">
          <span id="category-sort-label" className="text-xs font-bold text-slate-600">
            مرتب‌سازی:
          </span>
          <div role="group" aria-labelledby="category-sort-label" className="flex items-center gap-1.5 flex-wrap">
            {SORT_OPTIONS.map((sortOption) => (
              <button
                key={sortOption.id}
                type="button"
                aria-pressed={sortBy === sortOption.id}
                onClick={() => setSortBy(sortOption.id)}
                className={`min-h-11 px-3 rounded-xl text-xs font-bold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                  sortBy === sortOption.id
                    ? "bg-primary text-white"
                    : "bg-sky-50 text-slate-700 hover:bg-sky-100 hover:text-primary"
                }`}
              >
                {sortOption.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-2 min-h-11 text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyInStock}
              onChange={(e) => setOnlyInStock(e.target.checked)}
              className="w-5 h-5 rounded accent-primary"
            />
            <span>فقط کالاهای موجود</span>
          </label>
          <span className="text-xs text-slate-600">
            {toPersianDigits(sortedProducts.length)} کالا
          </span>
        </div>
      </div>

      {/* Products Grid */}
      {sortedProducts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-sky-100 p-12 text-center space-y-4">
          <div aria-hidden="true" className="w-14 h-14 mx-auto rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <h2 className="text-base font-black text-[#0B192C]">
            {onlyInStock ? "کالای موجودی در این دسته‌بندی نیست" : "هیچ محصولی در این دسته‌بندی یافت نشد"}
          </h2>
          <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
            {onlyInStock
              ? "فیلتر «فقط کالاهای موجود» را بردارید تا همه محصولات این دسته را ببینید."
              : "محصولات این دسته به زودی اضافه می‌شوند. می‌توانید از سایر دسته‌بندی‌های ماوی دیدن کنید."}
          </p>
          {onlyInStock ? (
            <button
              type="button"
              onClick={() => setOnlyInStock(false)}
              className="inline-flex items-center gap-2 min-h-11 px-5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-hover transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              نمایش همه محصولات این دسته
            </button>
          ) : (
            <Link
              href="/products"
              className="inline-flex items-center gap-2 min-h-11 px-5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              مشاهده تمام محصولات
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
          {sortedProducts.map((prod) => {
            const disc = getDiscountInfo(prod);
            const imageSrc =
              prod.imageUrl ||
              prod.image_url ||
              (Array.isArray(prod.images) && prod.images[0]?.url) ||
              (Array.isArray(prod.images) && typeof prod.images[0] === "string" ? prod.images[0] : null) ||
              "/placeholder.webp";

            return (
              <Link
                key={prod.id || prod.slug}
                href={`/products/${prod.slug || prod.id}`}
                prefetch={false}
                className="group flex flex-col bg-white rounded-2xl border border-sky-100 hover:border-primary/50 transition-colors duration-200 overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {/* Image Container */}
                <div className="relative aspect-[3/4] bg-sky-50/50 overflow-hidden">
                  <img
                    src={imageSrc}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = "/placeholder.webp";
                    }}
                    className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300 ease-out"
                  />
                  {disc.hasDiscount && (
                    <div className="absolute top-2.5 right-2.5 z-10">
                      <span className="px-2.5 py-0.5 rounded-full bg-primary text-white text-[11px] font-bold">
                        {toPersianDigits(disc.discountPercent)}٪ تخفیف
                      </span>
                    </div>
                  )}
                  {prod.category && (
                    <div className="absolute bottom-2.5 right-2.5 z-10">
                      <span className="px-2 py-0.5 rounded-md bg-white text-[11px] font-bold text-slate-700 border border-sky-100">
                        {prod.category}
                      </span>
                    </div>
                  )}
                </div>

                {/* Details */}
                <div className="p-3.5 sm:p-4 flex flex-col flex-1 justify-between space-y-3">
                  <h3 className="text-xs sm:text-sm font-bold text-[#0B192C] group-hover:text-primary transition-colors line-clamp-2 leading-snug">
                    {prod.title || prod.name}
                  </h3>

                  <div className="space-y-1">
                    {disc.hasDiscount ? (
                      <div className="flex flex-col">
                        <span className="text-[11px] text-slate-500 line-through">
                          {formatPrice(prod.price)}
                        </span>
                        <div className="flex items-baseline gap-1 text-sm sm:text-base font-black text-primary">
                          <span>{formatPrice(disc.discountPrice)}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-sm sm:text-base font-black text-[#0B192C]">
                        {formatPrice(prod.price)}
                      </div>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {hasMore && (
        <div className="flex flex-col items-center gap-3 pt-2">
          {loadMoreError && (
            <p role="alert" className="text-xs font-medium text-destructive text-center">
              {loadMoreError}
            </p>
          )}
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={isLoadingMore}
            className="inline-flex items-center justify-center gap-2 min-h-11 px-6 rounded-xl border border-primary/40 bg-white text-primary text-xs font-bold hover:bg-primary hover:text-white transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoadingMore && <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />}
            <span>{isLoadingMore ? "در حال دریافت..." : loadMoreError ? "تلاش دوباره" : "نمایش محصولات بیشتر"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
