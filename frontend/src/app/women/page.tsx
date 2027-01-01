"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { api } from "@/lib/api";
import { formatPrice, parsePrice, getDiscountInfo, toPersianDigits } from "@/lib/price-utils";
import { ArrowRight, SlidersHorizontal, Filter, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

export default function WomenCategoryPage() {
  const [sortBy, setSortBy] = useState("newest");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([{ id: "all", label: "همه محصولات" }]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    let cancelled = false;

    const fetchData = async () => {
      setIsLoading(true);
      setHasError(false);
      try {
        let orderingParam = "newest";
        if (sortBy === "best_selling" || sortBy === "trending" || sortBy === "popularity") {
          orderingParam = sortBy;
        } else if (sortBy === "price-low") {
          orderingParam = "price_asc";
        } else if (sortBy === "price-high") {
          orderingParam = "price_desc";
        }

        const [prodRes, catRes] = await Promise.all([
          api.get("/api/products/", { params: { ordering: orderingParam, page_size: 50 } }),
          api.get("/api/categories/flat/"),
        ]);
        if (cancelled) return;

        const productsList = Array.isArray(prodRes.data) ? prodRes.data : prodRes.data.results || [];
        setProducts(productsList);

        const catList = Array.isArray(catRes.data) ? catRes.data : catRes.data.results || [];
        const mappedCats = catList.map((c: any) => ({
          id: c.slug || c.id,
          slug: c.slug,
          name: c.name || c.title,
          label: c.name || c.title,
        }));
        setCategories([{ id: "all", label: "همه محصولات" }, ...mappedCats]);
      } catch {
        if (!cancelled) setHasError(true);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    fetchData();
    return () => {
      cancelled = true;
    };
  }, [sortBy, reloadKey]);

  const filteredProducts = useMemo(() => {
    let result = products.filter((p) => {
      if (selectedCategory === "all") return true;

      const selected = selectedCategory.toLowerCase().trim();
      const pSlug = (p.category_slug || "").toLowerCase().trim();
      const pName = (p.category_name || p.category || "").toLowerCase().trim();
      const pId = String(p.category_id || "");

      return (
        pSlug === selected ||
        pName === selected ||
        pId === selected ||
        pSlug.includes(selected) ||
        selected.includes(pSlug) ||
        pName.includes(selected) ||
        selected.includes(pName)
      );
    });

    if (sortBy === "price-low") {
      result.sort((a, b) => parsePrice(a.price) - parsePrice(b.price));
    } else if (sortBy === "price-high") {
      result.sort((a, b) => parsePrice(b.price) - parsePrice(a.price));
    }

    return result;
  }, [products, selectedCategory, sortBy]);

  return (
    <main className="min-h-screen pt-24 md:pt-32 pb-24 px-4 md:px-12 max-w-7xl mx-auto relative text-slate-800" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 md:gap-6 mb-8 md:mb-12">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.3, ease: [0.23, 1, 0.32, 1] }}
        >
          <Link
            href="/"
            className={`inline-flex items-center gap-2 min-h-11 text-slate-600 hover:text-primary transition-colors mb-1 text-xs md:text-sm rounded-lg ${FOCUS_RING}`}
          >
            <ArrowRight aria-hidden="true" className="w-4 h-4" />
            بازگشت به صفحه اصلی
          </Link>
          <h1 className="text-3xl md:text-5xl font-black text-[#0B192C]">فروشگاه و محصولات</h1>
          <p className="text-slate-600 mt-2 md:mt-3 text-sm md:text-base" aria-live="polite">
            نمایش {toPersianDigits(filteredProducts.length)} محصول
          </p>
        </motion.div>

        <div className="flex items-center gap-2 md:gap-3 w-full md:w-auto">
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsMobileFilterOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={isMobileFilterOpen}
            className={`lg:hidden min-h-11 px-4 rounded-xl border-sky-200 bg-white text-primary font-bold text-sm shrink-0 hover:bg-sky-50 ${FOCUS_RING}`}
          >
            <Filter aria-hidden="true" className="w-4 h-4" />
            فیلترها
            {selectedCategory !== "all" && (
              <span className="ms-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary text-white text-[11px] px-1">
                {toPersianDigits(1)}
              </span>
            )}
          </Button>

          <div className="flex items-center gap-2 bg-white border border-sky-100 rounded-xl ps-3 pe-2 shrink-0 min-h-11">
            <SlidersHorizontal aria-hidden="true" className="w-4 h-4 text-slate-500" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="مرتب‌سازی محصولات"
              className={`bg-transparent border-none text-slate-800 outline-none h-11 text-xs md:text-sm font-medium cursor-pointer rounded-lg ${FOCUS_RING}`}
            >
              <option value="newest">جدیدترین‌ها</option>
              <option value="best_selling">پرفروش‌ترین‌ها</option>
              <option value="trending">داغ‌ترین ترندها</option>
              <option value="popularity">محبوب‌ترین‌ها</option>
              <option value="price-low">ارزان‌ترین</option>
              <option value="price-high">گران‌ترین</option>
            </select>
          </div>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-8 items-start">
        <motion.aside
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: reduceMotion ? 0 : 0.3, ease: [0.23, 1, 0.32, 1] }}
          aria-label="فیلترهای محصولات"
          className="hidden lg:block w-64 shrink-0"
        >
          <div className="bg-white border border-sky-100 rounded-2xl p-5 sticky top-28">
            <div className="flex items-center justify-between mb-4 border-b border-sky-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div
                  aria-hidden="true"
                  className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center"
                >
                  <Filter className="w-4 h-4" />
                </div>
                <h2 className="text-base font-black text-[#0B192C]">فیلترها</h2>
              </div>
              {selectedCategory !== "all" && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory("all")}
                  className={`min-h-11 px-2 rounded-lg text-xs font-bold text-rose-600 hover:text-rose-700 transition-colors cursor-pointer ${FOCUS_RING}`}
                >
                  پاک کردن
                </button>
              )}
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-bold text-slate-600">دسته‌بندی</h3>
              <div className="flex flex-col gap-1">
                {categories.map((cat) => (
                  <label
                    key={cat.id}
                    className="flex items-center gap-3 cursor-pointer min-h-11 px-2 rounded-xl hover:bg-sky-50 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
                  >
                    <input
                      type="radio"
                      name="category"
                      value={cat.id}
                      checked={selectedCategory === cat.id}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      className="w-4 h-4 accent-primary cursor-pointer"
                    />
                    <span
                      className={`text-xs transition-colors ${
                        selectedCategory === cat.id
                          ? "text-primary font-bold"
                          : "text-slate-700"
                      }`}
                    >
                      {cat.label}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </motion.aside>

        <Sheet open={isMobileFilterOpen} onOpenChange={setIsMobileFilterOpen}>
          <SheetContent
            side="bottom"
            className="lg:hidden rounded-t-2xl border-sky-100 bg-white text-slate-800 p-0 gap-0 max-h-[85svh]"
          >
            <SheetHeader className="border-b border-sky-100 px-5 py-4 pe-14">
              <SheetTitle className="text-base font-black text-[#0B192C]">فیلترها</SheetTitle>
            </SheetHeader>

            <div data-lenis-prevent className="flex-1 overflow-y-auto px-5 py-4">
              <h3 className="text-xs font-bold text-slate-600 mb-2">دسته‌بندی</h3>
              <div className="flex flex-col gap-1">
                {categories.map((cat) => (
                  <label
                    key={cat.id}
                    className="flex items-center gap-3 cursor-pointer min-h-11 px-2 rounded-xl hover:bg-sky-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
                  >
                    <input
                      type="radio"
                      name="mobile-category"
                      value={cat.id}
                      checked={selectedCategory === cat.id}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      className="w-5 h-5 accent-primary cursor-pointer"
                    />
                    <span
                      className={`text-sm transition-colors ${
                        selectedCategory === cat.id ? "text-primary font-bold" : "text-slate-700"
                      }`}
                    >
                      {cat.label}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="border-t border-sky-100 px-5 py-4 flex gap-3">
              <Button
                type="button"
                onClick={() => setIsMobileFilterOpen(false)}
                className={`flex-1 min-h-12 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-sm ${FOCUS_RING}`}
              >
                اعمال فیلتر ({toPersianDigits(filteredProducts.length)} محصول)
              </Button>
              {selectedCategory !== "all" && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSelectedCategory("all");
                    setIsMobileFilterOpen(false);
                  }}
                  className={`min-h-12 px-5 rounded-xl border-sky-200 bg-white text-slate-700 hover:bg-sky-50 font-bold text-sm ${FOCUS_RING}`}
                >
                  پاک کردن
                </Button>
              )}
            </div>
          </SheetContent>
        </Sheet>

        <div className="flex-1 w-full">
          {isLoading ? (
            <>
              <span role="status" className="sr-only">
                در حال دریافت محصولات
              </span>
              <div aria-hidden="true" className="grid grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="aspect-[3/4] bg-sky-50 rounded-2xl border border-sky-100" />
                ))}
              </div>
            </>
          ) : hasError ? (
            <div role="alert" className="bg-white border border-sky-100 rounded-2xl p-10 sm:p-16 text-center space-y-4">
              <p className="text-slate-700 text-sm md:text-base font-bold">
                دریافت محصولات فروشگاه ناموفق بود.
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReloadKey((k) => k + 1)}
                className={`min-h-11 px-6 rounded-full border-sky-200 text-xs font-bold ${FOCUS_RING}`}
              >
                تلاش دوباره
              </Button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white border border-sky-100 rounded-2xl p-10 sm:p-16 text-center space-y-4">
              <div
                aria-hidden="true"
                className="w-12 h-12 mx-auto rounded-xl bg-primary/10 text-primary flex items-center justify-center"
              >
                <ShoppingBag className="w-5 h-5" />
              </div>
              <p className="text-slate-700 text-sm md:text-base font-bold">
                محصولی در این دسته‌بندی یافت نشد.
              </p>
              <Button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`min-h-11 px-6 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs ${FOCUS_RING}`}
              >
                مشاهده تمام محصولات
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-6">
              {filteredProducts.map((product, index) => {
                const img = product.imageUrl || product.image || product.image_url || "/placeholder.webp";
                const catLabel = product.category_name || product.category;
                const disc = getDiscountInfo(product);
                const title = product.name || product.title;

                return (
                  <motion.div
                    key={product.id}
                    initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: reduceMotion ? 0 : 0.3,
                      delay: reduceMotion ? 0 : Math.min(index, 8) * 0.03,
                      ease: [0.23, 1, 0.32, 1],
                    }}
                    className="group flex flex-col bg-white border border-sky-100 hover:border-primary/50 rounded-2xl p-3 md:p-4 transition-colors duration-200"
                  >
                    <Link
                      href={`/products/${product.slug || product.id}`}
                      aria-label={title}
                      className={`relative block aspect-[3/4] overflow-hidden rounded-xl bg-sky-50 mb-3 ${FOCUS_RING}`}
                    >
                      {disc.hasDiscount && (
                        <span className="absolute top-2.5 start-2.5 z-10 px-2.5 py-1 rounded-full bg-primary text-white text-[11px] font-bold">
                          {toPersianDigits(disc.discountPercent)}٪ تخفیف
                        </span>
                      )}
                      <img
                        src={img}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = "/placeholder.webp";
                        }}
                        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                      />
                    </Link>
                    <div className="flex flex-col space-y-1">
                      {catLabel && (
                        <span className="text-[11px] text-primary font-semibold">{catLabel}</span>
                      )}
                      <h3 className="text-xs md:text-sm font-bold text-[#0B192C] line-clamp-1">
                        <Link
                          href={`/products/${product.slug || product.id}`}
                          className={`group-hover:text-primary transition-colors rounded-sm ${FOCUS_RING}`}
                        >
                          {title}
                        </Link>
                      </h3>
                      {disc.hasDiscount ? (
                        <div className="flex flex-col pt-1">
                          <span className="text-[11px] text-slate-500 line-through text-start">
                            {formatPrice(disc.basePrice)}
                          </span>
                          <span className="text-primary font-black text-xs md:text-sm text-start">
                            {formatPrice(disc.discountPrice)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[#0B192C] font-black text-xs md:text-sm pt-1 text-start">
                          {formatPrice(product.price)}
                        </span>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
