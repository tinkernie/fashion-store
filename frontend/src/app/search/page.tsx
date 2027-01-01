"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  Search,
  SlidersHorizontal,
  X,
  ChevronDown,
  ArrowUpDown,
  Check,
  RotateCcw,
  ShoppingBag,
  Heart,
  Tag,
  Filter,
  Grid3X3,
  Layers,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Button as PaginationButton } from "@/components/ui/button-1";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
} from "@/components/ui/pagination";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";
import { toast } from "sonner";
import Link from "next/link";
import { formatPrice as formatPriceUtil, parsePrice, getDiscountInfo, toPersianDigits } from "@/lib/price-utils";
import { getSearchChips, type SearchChip } from "@/lib/search-chips";
import { GooeySearchBar } from "@/components/ui/animated-search-bar";
import { HoneycombLoader } from "@/components/ui/honeycomb-loader";
import { useWishlist } from "@/store/wishlist";
import { hasValidAuthSession } from "@/lib/auth";
import { useAuthModal } from "@/store/auth-modal";

function generatePaginationPages(currentPage: number, totalPages: number): (number | string)[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: (number | string)[] = [];
  pages.push(1);

  if (currentPage > 3) {
    pages.push("ellipsis-start");
  }

  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  if (currentPage < totalPages - 2) {
    pages.push("ellipsis-end");
  }

  pages.push(totalPages);
  return pages;
}




interface ProductItem {
  id: string;
  title: string;
  name?: string;
  slug: string;
  description?: string;
  category?: string;
  collections?: string[];
  price?: string | number;
  discount_price?: string | number;
  discount_percent?: number;
  discount_expires_at?: string;
  is_discount_active?: boolean;
  image?: string;
  imageUrl?: string;
  is_new?: boolean;
  rating?: number;
  stock_quantity?: number;
  is_in_stock?: boolean;
  insta_id?: number | null;
}

interface FilterFacet {
  categories: Array<{ id: string; name: string; slug: string }>;
  collections: Array<{ id: string; name: string; slug: string }>;
  price_range: { min: string | null; max: string | null };
  options: Array<{ name: string; values: string[] }>;
}

const SORT_OPTIONS = [
  { label: "جدیدترین‌ها", value: "newest" },
  { label: "پرفروش‌ترین‌ها", value: "best_selling" },
  { label: "داغ‌ترین ترندها", value: "trending" },
  { label: "محبوب‌ترین‌ها", value: "popularity" },
  { label: "ارزان‌ترین", value: "price_asc" },
  { label: "گران‌ترین", value: "price_desc" },
];

function parseOptionsParam(raw: string | null): Record<string, string[]> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, string[]> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (Array.isArray(value)) out[key] = value.map(String);
    }
    return out;
  } catch {
    return {};
  }
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // URL state
  const queryParam = searchParams.get("q") || "";
  const categoryParam = searchParams.get("category") || "";
  const collectionParam = searchParams.get("collection") || "";
  const minPriceParam = searchParams.get("min_price") || "";
  const maxPriceParam = searchParams.get("max_price") || "";
  const inStockParam = searchParams.get("in_stock") === "true";
  const codeParam = searchParams.get("code") || "";
  const sortParam = searchParams.get("sort") || "newest";
  const hasDiscountParam = searchParams.get("has_discount") || "";
  const selectedOptionsParam = parseOptionsParam(searchParams.get("options"));
  const reduceMotion = useReducedMotion();
  const scrollToTop = () =>
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });

  // Component states
  const [keyword, setKeyword] = useState(queryParam);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [facets, setFacets] = useState<FilterFacet>({
    categories: [],
    collections: [],
    price_range: { min: "0", max: "20000000" },
    options: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Local filter states for sidebar
  const [selectedCategory, setSelectedCategory] = useState(categoryParam);
  const [chips, setChips] = useState<SearchChip[]>([]);
  const [minPrice, setMinPrice] = useState(minPriceParam);
  const [maxPrice, setMaxPrice] = useState(maxPriceParam);
  const [inStockOnly, setInStockOnly] = useState(inStockParam);
  const [codeInput, setCodeInput] = useState(codeParam);
  const [selectedSort, setSelectedSort] = useState(sortParam);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>(selectedOptionsParam);

  const { items: wishlistItems, addItem: addWishlist, removeItem: removeWishlist } = useWishlist();

  // Sync with URL params
  useEffect(() => {
    setKeyword(queryParam);
    setSelectedCategory(categoryParam);
    setMinPrice(minPriceParam);
    setMaxPrice(maxPriceParam);
    setInStockOnly(inStockParam);
    setCodeInput(codeParam);
    setSelectedSort(sortParam);
    setSelectedOptions(parseOptionsParam(searchParams.get("options")));
  }, [searchParams, queryParam, categoryParam, minPriceParam, maxPriceParam, inStockParam, codeParam, sortParam]);

  // Ensure category facets are always available and synced with admin
  useEffect(() => {
    const loadCategories = async () => {
      try {
        const { getCategories } = await import("@/lib/categories");
        const list = await getCategories();
        const chipList = await getSearchChips(list).catch(() => [] as SearchChip[]);
        setChips(chipList);
        if (list.length > 0) {
          setFacets((prev) => ({
            ...prev,
            categories: list.map((c: any) => ({
              id: c.id,
              name: c.name || c.title,
              slug: c.slug || c.id,
            })),
          }));
        }
      } catch {
        // ignore
      }
    };
    loadCategories();

    const handleCatsUpdated = (e: any) => {
      const updatedList = Array.isArray(e.detail) ? e.detail : undefined;
      if (updatedList) {
        setFacets((prev) => ({
          ...prev,
          categories: updatedList.map((c: any) => ({
            id: c.id,
            name: c.name || c.title,
            slug: c.slug || c.id,
          })),
        }));
      }
      void getSearchChips(updatedList)
        .then(setChips)
        .catch(() => {});
    };
    window.addEventListener("fashion_categories_updated", handleCatsUpdated);
    return () => window.removeEventListener("fashion_categories_updated", handleCatsUpdated);
  }, []);


  // Execute API Search
  const fetchSearchResults = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (queryParam) {
        params.set("q", queryParam);
        params.set("search", queryParam);
        if (/^\d+$/.test(queryParam.trim())) {
          params.set("code", queryParam.trim());
        }
      }
      const explicitCode = searchParams.get("code");
      if (explicitCode) {
        params.set("code", explicitCode.trim());
      }
      if (categoryParam && categoryParam !== "all") {
        params.set("category", categoryParam);
      }
      if (collectionParam && collectionParam !== "all") {
        params.set("collection", collectionParam);
      }
      if (minPriceParam) params.set("min_price", minPriceParam);
      if (maxPriceParam) params.set("max_price", maxPriceParam);
      if (inStockParam) params.set("in_stock", "true");
      if (sortParam) {
        params.set("sort", sortParam);
        params.set("ordering", sortParam);
      }
      if (hasDiscountParam) {
        params.set("has_discount", hasDiscountParam);
      }

      if (Object.keys(selectedOptionsParam).length > 0) {
        params.set("options", JSON.stringify(selectedOptionsParam));
        // Top-level size filter matches size options by either name, case-insensitively.
        const sizeValues = Object.entries(selectedOptionsParam as Record<string, string[]>)
          .filter(([name]) => {
            const lower = name.toLowerCase();
            return lower === "size" || lower === "سایز";
          })
          .flatMap(([, values]) => (Array.isArray(values) ? values : []));
        if (sizeValues.length > 0) {
          params.set("size", sizeValues.join(","));
        }
      }
      params.set("page", String(currentPage));

      // Attempt search endpoint first
      let res;
      try {
        res = await api.get(`/api/search/products/?${params.toString()}`);
      } catch (searchErr) {
        // Fallback to standard products endpoint
        res = await api.get(`/api/products/?${params.toString()}`);
      }

      if (res.data) {
        if (Array.isArray(res.data)) {
          setProducts(res.data);
          setTotalCount(res.data.length);
          setTotalPages(1);
        } else if (res.data.products) {
          setProducts(res.data.products);
          if (res.data.filters) {
            setFacets(res.data.filters);
          }
          if (res.data.pagination) {
            setTotalCount(res.data.pagination.total_count || res.data.products.length);
            setTotalPages(res.data.pagination.total_pages || 1);
          }
        } else if (res.data.results) {
          setProducts(res.data.results);
          setTotalCount(res.data.count || res.data.results.length);
          setTotalPages(Math.ceil((res.data.count || res.data.results.length) / 20) || 1);
        }
      }
    } catch (e) {
      console.error("Search fetch failed:", e);
      toast.error("خطا در بارگذاری محصولات");
    } finally {
      setIsLoading(false);
    }
  }, [
    queryParam,
    categoryParam,
    collectionParam,
    minPriceParam,
    maxPriceParam,
    inStockParam,
    sortParam,
    searchParams,
    currentPage,
  ]);

  useEffect(() => {
    fetchSearchResults();
  }, [fetchSearchResults]);

  // Push new state to URL and reset pagination unless a target page is specified
  const applyFiltersToUrl = (newParams: Record<string, string | null>) => {
    const nextParams = new URLSearchParams(searchParams.toString());
    if (!("page" in newParams)) {
      nextParams.delete("page");
    }
    Object.entries(newParams).forEach(([k, v]) => {
      if (!v) {
        nextParams.delete(k);
      } else {
        nextParams.set(k, v);
      }
    });
    const nextPage = Number(newParams.page || "1");
    setCurrentPage(Number.isFinite(nextPage) && nextPage >= 1 ? nextPage : 1);
    router.push(`/search?${nextParams.toString()}`);
  };

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    applyFiltersToUrl({ q: keyword || null, page: "1" });
  };

  const handleClearAll = () => {
    setKeyword("");
    setSelectedCategory("");
    setMinPrice("");
    setMaxPrice("");
    setInStockOnly(false);
    setCodeInput("");
    setSelectedSort("newest");
    setSelectedOptions({});
    setCurrentPage(1);
    router.push("/search");
  };

  const handleOptionToggle = (optionName: string, value: string) => {
    const current = selectedOptions[optionName] || [];
    const exists = current.includes(value);
    const updated = exists
      ? current.filter((v) => v !== value)
      : [...current, value];

    const next = { ...selectedOptions };
    if (updated.length === 0) {
      delete next[optionName];
    } else {
      next[optionName] = updated;
    }
    setSelectedOptions(next);
    applyFiltersToUrl({
      options: Object.keys(next).length > 0 ? JSON.stringify(next) : null,
    });
  };

  const activeFiltersCount =
    (selectedCategory ? 1 : 0) +
    (minPrice || maxPrice ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (codeParam ? 1 : 0) +
    Object.values(selectedOptions).reduce((acc, v) => acc + v.length, 0);

  const formatPrice = (val?: string | number) => {
    if (!val) return "تماس بگیرید";
    return formatPriceUtil(val, "تماس بگیرید");
  };

  // Reusable Filter Sidebar Content (Render function to keep input focus persistent)
  const renderFilterSidebar = () => (
    <div className="space-y-6 text-start" dir="rtl">
      <div className="flex items-center justify-between gap-2 pb-4 border-b border-sky-100">
        <span className="text-sm font-bold text-[#0B192C] flex items-center gap-2">
          <span
            aria-hidden="true"
 className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center shrink-0"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </span>
          فیلترهای اعمال شده ({toPersianDigits(activeFiltersCount)})
        </span>
        {activeFiltersCount > 0 && (
          <button
            type="button"
            onClick={handleClearAll}
 className={`min-h-11 px-2 rounded-lg text-xs text-rose-600 hover:text-rose-700 transition-colors flex items-center gap-1 cursor-pointer font-bold ${FOCUS_RING}`}
          >
            <RotateCcw aria-hidden="true" className="w-3.5 h-3.5" />
            حذف همه
          </button>
        )}
      </div>

      {/* Category Filter */}
      <div className="space-y-2">
        <h4 className="text-xs font-black text-slate-600">دسته‌بندی‌ها</h4>
        <div data-lenis-prevent className="flex flex-col gap-1 max-h-56 overflow-y-auto pe-1">
          <button
            type="button"
            aria-pressed={!selectedCategory}
            onClick={() => {
              setSelectedCategory("");
              applyFiltersToUrl({ category: null });
            }}
 className={`flex items-center justify-between min-h-11 px-3 rounded-xl text-xs transition-colors cursor-pointer ${FOCUS_RING} ${
              !selectedCategory
                ? "bg-primary text-white font-bold"
                : "text-slate-700 font-medium hover:text-primary hover:bg-sky-50"
            }`}
          >
            <span>همه دسته‌بندی‌ها</span>
            {!selectedCategory && <Check aria-hidden="true" className="w-3.5 h-3.5" />}
          </button>
          {facets.categories?.map((cat) => {
            const isSelected = selectedCategory === cat.slug;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  const nextVal = isSelected ? "" : cat.slug;
                  setSelectedCategory(nextVal);
                  applyFiltersToUrl({ category: nextVal || null });
                }}
 className={`flex items-center justify-between min-h-11 px-3 rounded-xl text-xs transition-colors cursor-pointer ${FOCUS_RING} ${
                  isSelected
                    ? "bg-primary text-white font-bold"
                    : "text-slate-700 font-medium hover:text-primary hover:bg-sky-50"
                }`}
              >
                <span>{cat.name}</span>
                {isSelected && <Check aria-hidden="true" className="w-3.5 h-3.5" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Price Range Filter */}
      <div className="space-y-3 pt-4 border-t border-sky-100">
        <h4 className="text-xs font-black text-slate-600">محدوده قیمت (تومان)</h4>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="search-min-price" className="text-[11px] text-slate-600 block mb-1">
              از
            </label>
            <Input
              id="search-min-price"
              type="number"
              inputMode="numeric"
              placeholder="۰"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  applyFiltersToUrl({ min_price: minPrice || null, max_price: maxPrice || null, page: "1" });
                }
              }}
 className="h-11 text-xs bg-white border-sky-200 rounded-xl text-slate-800"
            />
          </div>
          <div>
            <label htmlFor="search-max-price" className="text-[11px] text-slate-600 block mb-1">
              تا
            </label>
            <Input
              id="search-max-price"
              type="number"
              inputMode="numeric"
              placeholder="حداکثر"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  applyFiltersToUrl({ min_price: minPrice || null, max_price: maxPrice || null, page: "1" });
                }
              }}
 className="h-11 text-xs bg-white border-sky-200 rounded-xl text-slate-800"
            />
          </div>
        </div>
        <Button
          type="button"
          onClick={() => applyFiltersToUrl({ min_price: minPrice || null, max_price: maxPrice || null, page: "1" })}
 className={`w-full h-11 text-xs bg-primary hover:bg-primary-hover text-white font-bold rounded-xl cursor-pointer transition-colors ${FOCUS_RING}`}
        >
          اعمال فیلتر قیمت
        </Button>
      </div>

      {/* In-stock filter */}
      <div className="space-y-2 pt-4 border-t border-sky-100">
        <h4 className="text-xs font-black text-slate-600">موجودی</h4>
        <button
          type="button"
          aria-pressed={inStockOnly}
          onClick={() => {
            const next = !inStockOnly;
            setInStockOnly(next);
            applyFiltersToUrl({ in_stock: next ? "true" : null, page: "1" });
          }}
 className={`w-full flex items-center justify-between min-h-11 px-3 rounded-xl text-xs font-bold transition-colors border cursor-pointer ${FOCUS_RING} ${
            inStockOnly
              ? "bg-primary text-white border-primary"
              : "bg-sky-50/60 text-slate-700 border-sky-200 hover:border-primary hover:text-primary"
          }`}
        >
          <span>فقط کالاهای موجود</span>
          {inStockOnly && <Check aria-hidden="true" className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Product code filter */}
      <div className="space-y-2 pt-4 border-t border-sky-100">
        <label htmlFor="search-code" className="block text-xs font-black text-slate-600">
          کد کالا
        </label>
        <div className="flex gap-2">
          <Input
            id="search-code"
            type="text"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                applyFiltersToUrl({ code: codeInput.trim() || null, page: "1" });
              }
            }}
            placeholder="اینستا آیدی، SKU یا بارکد"
            dir="ltr"
 className="h-11 text-xs bg-white border-sky-200 rounded-xl text-slate-800"
          />
          <Button
            type="button"
            onClick={() => applyFiltersToUrl({ code: codeInput.trim() || null, page: "1" })}
 className={`h-11 px-4 shrink-0 text-xs bg-primary hover:bg-primary-hover text-white font-bold rounded-xl cursor-pointer ${FOCUS_RING}`}
          >
            جستجو
          </Button>
        </div>
      </div>

      {/* Dynamic Options Filters (Size only - Color filter removed) */}
      {facets.options
        ?.filter((opt) => {
          const lower = opt.name.toLowerCase();
          return !lower.includes("color") && !opt.name.includes("رنگ");
        })
        .map((opt) => {
          const uniqueValues = Array.from(new Set(opt.values || []));

          const sizeOrder: Record<string, number> = {
            "2XS": 1, "XS": 2, "S": 3, "M": 4, "L": 5, "XL": 6, "2XL": 7, "3XL": 8, "تک سایز": 9, "Free": 10
          };
          uniqueValues.sort((a, b) => {
            const orderA = sizeOrder[a] || (isNaN(Number(a)) ? 99 : Number(a));
            const orderB = sizeOrder[b] || (isNaN(Number(b)) ? 99 : Number(b));
            return orderA - orderB;
          });

          return (
            <div key={opt.name} className="space-y-2 pt-4 border-t border-sky-100">
              <h4 className="text-xs font-black text-slate-600">
                {opt.name.includes("سایز") ? "انتخاب سایز" : opt.name}
              </h4>

              <div className="flex flex-wrap gap-2">
                {uniqueValues.map((val) => {
                  const isSelected = (selectedOptions[opt.name] || []).includes(val);
                  return (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleOptionToggle(opt.name, val)}
 className={`min-h-11 px-4 rounded-xl text-xs font-bold transition-colors border cursor-pointer ${FOCUS_RING} ${
                        isSelected
                          ? "bg-primary text-white border-primary"
                          : "bg-sky-50/60 text-slate-700 border-sky-200 hover:border-primary hover:text-primary"
                      }`}
                    >
                      {val}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-slate-800 pt-28 pb-24 px-4 sm:px-6 lg:px-8" dir="rtl">
      <div className="max-w-7xl mx-auto space-y-8">
        
        {/* Search Header Banner */}
        <div className="bg-white border border-sky-100 rounded-2xl p-5 md:p-8">
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl md:text-4xl font-black text-[#0B192C] flex items-center gap-3">
                  <span
                    aria-hidden="true"
 className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center shrink-0"
                  >
                    <Search className="w-5 h-5 text-white" />
                  </span>
                  کاتالوگ و جستجوی محصولات
                </h1>
                <p className="text-xs md:text-sm text-slate-600 mt-1.5">
                  جستجو در بین محصولات ماوی، جدیدترین استایل‌ها و کالکشن‌های فصلی
                </p>
              </div>

              {/* Curated category chips (managed in the admin CMS) */}
              {chips.length > 0 && (
                <div className="hidden lg:flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs text-slate-600 flex items-center gap-1">
                    <Tag aria-hidden="true" className="w-3.5 h-3.5 text-primary" />
                    محبوب:
                  </span>
                  {chips.map((chip) => {
                    const isActive = selectedCategory === chip.slug;
                    return (
                      <button
                        key={chip.slug}
                        type="button"
                        onClick={() => {
                          if (isActive) return;
                          setKeyword("");
                          applyFiltersToUrl({ category: chip.slug, q: null, page: "1" });
                        }}
                        aria-pressed={isActive}
 className={`inline-flex items-center min-h-11 max-w-[12rem] truncate text-xs px-4 rounded-full border transition-colors cursor-pointer ${FOCUS_RING} ${
                          isActive
                            ? "bg-primary border-primary text-white font-bold"
                            : "bg-sky-50 border-sky-200 text-slate-700 hover:text-primary hover:bg-sky-100"
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Search Bar */}
            <div className="py-2 flex justify-center w-full">
              <GooeySearchBar
                variant="blue"
                initialValue={keyword}
                placeholder="نام کالا، دسته‌بندی، متریال یا استایل مورد نظر را بنویسید..."
                buttonLabel="جستجوی کالا"
                autoExpand={true}
                inputWidth={560}
                onSearch={(query) => {
                  setKeyword(query);
                  applyFiltersToUrl({ q: query || null, page: "1" });
                }}
                onSelect={(selectedItem) => {
                  setKeyword(selectedItem);
                  applyFiltersToUrl({ q: selectedItem, page: "1" });
                }}
              />
            </div>
          </div>
        </div>

        {/* Catalog Control Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-sky-100 rounded-2xl p-4">
          <div className="flex items-center gap-3">
            {/* Mobile Filter Sheet Trigger */}
            <div className="lg:hidden">
              <Sheet>
                <SheetTrigger asChild>
                  <Button
                    variant="outline"
 className={`min-h-11 px-4 rounded-xl border border-sky-200 bg-white text-primary font-bold text-xs flex items-center gap-2 hover:bg-sky-50 transition-colors ${FOCUS_RING}`}
                  >
                    <Filter aria-hidden="true" className="w-4 h-4" />
                    فیلترها {activeFiltersCount > 0 && `(${toPersianDigits(activeFiltersCount)})`}
                  </Button>
                </SheetTrigger>
                <SheetContent
                  side="right"
 className="bg-white border-sky-100 text-slate-800 w-[min(320px,88vw)] overflow-y-auto p-5"
                  dir="rtl"
                >
                  <SheetHeader className="text-start pb-4 border-b border-sky-100 mb-4 pe-12">
                    <SheetTitle className="text-[#0B192C] text-lg font-black">فیلترهای جستجو</SheetTitle>
                  </SheetHeader>
                  {renderFilterSidebar()}
                </SheetContent>
              </Sheet>
            </div>

            <p className="text-xs md:text-sm text-slate-600" aria-live="polite">
              نمایش <span className="font-bold text-primary">{toPersianDigits(products.length)}</span> محصول از مجموع{" "}
              <span className="font-bold text-primary">{toPersianDigits(totalCount)}</span> کالا
            </p>
          </div>

          {/* Sort Dropdown */}
          <div className="flex items-center gap-3">
            <span id="search-sort-label" className="text-xs text-slate-600 shrink-0">مرتب‌سازی:</span>
            <DropdownMenu dir="rtl">
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  aria-labelledby="search-sort-label"
 className={`min-h-11 px-4 rounded-xl border-sky-200 bg-white text-slate-700 hover:bg-sky-50 font-bold text-xs flex items-center gap-2 cursor-pointer ${FOCUS_RING}`}
                >
                  <ArrowUpDown aria-hidden="true" className="w-3.5 h-3.5 text-primary" />
                  {SORT_OPTIONS.find((s) => s.value === selectedSort)?.label || "جدیدترین‌ها"}
                  <ChevronDown aria-hidden="true" className="w-3.5 h-3.5 text-slate-500" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="bg-popover text-foreground border border-border rounded-xl z-50 p-1.5">
                {SORT_OPTIONS.map((sortItem) => (
                  <DropdownMenuItem
                    key={sortItem.value}
                    onClick={() => {
                      setSelectedSort(sortItem.value);
                      applyFiltersToUrl({ sort: sortItem.value, page: "1" });
                    }}
 className={`min-h-11 cursor-pointer px-3 rounded-xl flex items-center justify-between text-xs ${
                      selectedSort === sortItem.value
                        ? "bg-primary/10 font-bold text-primary"
                        : "text-slate-700 focus:bg-accent focus:text-primary"
                    }`}
                  >
                    <span>{sortItem.label}</span>
                    {selectedSort === sortItem.value && <Check aria-hidden="true" className="w-3.5 h-3.5 text-primary" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Desktop Left Sticky Sidebar */}
          <aside aria-label="فیلترهای جستجو" className="hidden lg:block lg:col-span-3 sticky top-28 bg-white border border-sky-100 rounded-2xl p-5">
            {renderFilterSidebar()}
          </aside>

          {/* Right Product Grid */}
          <main className="lg:col-span-9 space-y-8">
            {isLoading ? (
              <>
                <span role="status" className="sr-only">
                  در حال دریافت نتایج جستجو
                </span>
                <div
                  aria-hidden="true"
 className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-5"
                >
                  {[...Array(8)].map((_, i) => (
                    <div key={i} className="bg-white border border-sky-100 rounded-2xl p-3 space-y-4">
                      <div className="aspect-[3/4] bg-sky-50 rounded-xl" />
                      <div className="space-y-2 px-1">
                        <div className="h-3 bg-sky-50 rounded w-1/3" />
                        <div className="h-4 bg-sky-50 rounded w-3/4" />
                        <div className="h-4 bg-sky-50 rounded w-1/2" />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : products.length === 0 ? (
              // Empty State
              <div className="bg-white border border-sky-100 rounded-2xl p-10 sm:p-12 text-center space-y-5">
                <div
                  aria-hidden="true"
 className="w-14 h-14 bg-primary/10 text-primary rounded-xl flex items-center justify-center mx-auto"
                >
                  <Search className="w-6 h-6" />
                </div>
                <div className="space-y-2 max-w-md mx-auto">
                  <h3 className="text-lg font-black text-[#0B192C]">کالایی یافت نشد</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    کالایی با مشخصات و فیلترهای انتخابی شما پیدا نشد. کلمات کلیدی دیگری را امتحان کنید یا فیلترها را حذف کنید.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={handleClearAll}
 className={`min-h-11 px-6 rounded-xl bg-primary text-white font-bold hover:bg-primary-hover cursor-pointer ${FOCUS_RING}`}
                >
                  حذف تمام فیلترها
                </Button>
              </div>
            ) : (
              // Products Grid
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-5">
                {products.map((product) => {
                  const isWishlisted = wishlistItems.some((w) => w.id === product.id);
                  const img = product.image || product.imageUrl || "/placeholder.webp";
                  const disc = getDiscountInfo(product);
                  const title = product.title || product.name;
                  const href = `/products/${product.slug || product.id}`;

                  return (
                    <motion.article
                      key={product.id}
                      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: reduceMotion ? 0 : 0.3, ease: [0.23, 1, 0.32, 1] }}
 className="group bg-white border border-sky-100 hover:border-primary/50 rounded-2xl overflow-hidden transition-colors duration-200 flex flex-col"
                    >
                      <div className="relative aspect-[3/4] overflow-hidden bg-sky-50">
                        <Link
                          href={href}
                          prefetch={false}
                          aria-label={title}
 className={`block h-full w-full ${FOCUS_RING}`}
                        >
                          <img
                            src={img}
                            alt=""
                            width={300}
                            height={400}
 className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = "/placeholder.webp";
                            }}
                          />
                        </Link>

                        {/* Wishlist Button */}
                        <button
                          type="button"
                          aria-label={isWishlisted ? `حذف ${title} از علاقه‌مندی‌ها` : `افزودن ${title} به علاقه‌مندی‌ها`}
                          aria-pressed={isWishlisted}
                          onClick={() => {
                            if (!hasValidAuthSession()) {
                              useAuthModal.getState().openAuthModal("برای افزودن به علاقه مندی ها باید ابتدا وارد حساب کاربری خود شوید.");
                              return;
                            }
                            if (isWishlisted) {
                              removeWishlist(product.id);
                              toast.info("از لیست علاقه‌مندی‌ها حذف شد");
                            } else {
                              addWishlist({
                                id: product.id,
                                name: title || "",
                                price: disc.hasDiscount ? disc.discountPrice : parsePrice(product.price),
                                imageUrl: img,
                                category: product.category || "فشن",
                              });
                              toast.success("به علاقه‌مندی‌ها افزوده شد");
                            }
                          }}
 className={`absolute top-3 end-3 inline-flex h-11 w-11 items-center justify-center rounded-full border transition-colors z-20 cursor-pointer ${FOCUS_RING} ${
                            isWishlisted
                              ? "bg-rose-50 border-rose-200 text-rose-600"
                              : "bg-white/95 border-sky-100 text-slate-600 hover:text-primary"
                          }`}
                        >
                          <Heart aria-hidden="true" className={`w-4 h-4 ${isWishlisted ? "fill-rose-500 text-rose-500" : ""}`} />
                        </button>

                        {/* Badges */}
                        <div className="absolute top-3 start-3 flex flex-col items-start gap-1.5 z-20">
                          {disc.hasDiscount && (
                            <span className="px-2.5 py-1 rounded-full bg-primary text-white text-[11px] font-bold">
                              {toPersianDigits(disc.discountPercent)}٪ تخفیف
                            </span>
                          )}
                          {product.is_in_stock === false || (product.stock_quantity !== undefined && product.stock_quantity <= 0) ? (
                            <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold">
                              ناموجود
                            </span>
                          ) : product.is_new ? (
                            <span className="px-2.5 py-1 rounded-full bg-sky-50 text-primary border border-sky-200 text-[11px] font-bold">
                              جدید
                            </span>
                          ) : null}
                        </div>
                      </div>

                      {/* Product Info */}
                      <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between space-y-2">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-semibold text-primary truncate">
                              {product.category || "پوشاک"}
                            </span>
                            {product.insta_id !== undefined && product.insta_id !== null && (
                              <span className="text-[11px] font-bold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded shrink-0">
                                کد: {toPersianDigits(product.insta_id)}
                              </span>
                            )}
                          </div>
                          <h3 className="text-xs sm:text-sm font-bold text-[#0B192C] group-hover:text-primary transition-colors line-clamp-1">
                            <Link href={href} prefetch={false} className={`rounded-sm ${FOCUS_RING}`}>
                              {title}
                            </Link>
                          </h3>
                        </div>

                        <div className="pt-2 border-t border-sky-100 flex items-end justify-between gap-2">
                          {disc.hasDiscount ? (
                            <div className="flex flex-col">
                              <span className="text-[11px] text-slate-500 line-through text-start">
                                {formatPriceUtil(disc.basePrice)}
                              </span>
                              <span className="text-xs sm:text-sm font-black text-primary text-start">
                                {formatPriceUtil(disc.discountPrice)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs sm:text-sm font-black text-[#0B192C] text-start">
                              {formatPriceUtil(product.price)}
                            </span>
                          )}
                          <Link
                            href={href}
                            prefetch={false}
 className={`inline-flex items-center min-h-11 px-2 rounded-lg text-xs text-primary hover:text-primary-hover transition-colors font-bold shrink-0 ${FOCUS_RING}`}
                          >
                            مشاهده
                          </Link>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}

            {/* Pagination Component */}
            {totalPages > 1 && (
              <div className="pt-12 pb-6 flex justify-center">
                <Pagination className="w-auto">
                  <PaginationContent className="bg-white border border-sky-100 p-1.5 rounded-2xl flex items-center gap-1">
                    {/* Previous Page Button */}
                    <PaginationItem>
                      <PaginationButton
                        variant="ghost"
                        size="sm"
                        disabled={currentPage <= 1}
                        onClick={() => {
                          setCurrentPage((p) => Math.max(p - 1, 1));
                          scrollToTop();
                        }}
 className="text-xs text-slate-700 hover:text-primary hover:bg-sky-50 rounded-xl gap-1 px-3 min-h-11 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <ChevronRight aria-hidden="true" className="w-4 h-4" />
                        <span className="hidden sm:inline">قبلی</span>
                      </PaginationButton>
                    </PaginationItem>

                    {/* Page Numbers & Ellipsis */}
                    {generatePaginationPages(currentPage, totalPages).map((item, idx) => {
                      if (item === "ellipsis-start" || item === "ellipsis-end") {
                        return (
                          <PaginationItem key={`ellipsis-${idx}`}>
                            <PaginationEllipsis className="text-slate-500 h-11 w-11" />
                          </PaginationItem>
                        );
                      }

                      const pageNum = Number(item);
                      const isActive = pageNum === currentPage;

                      return (
                        <PaginationItem key={pageNum}>
                          <PaginationButton
                            variant={isActive ? "outline" : "ghost"}
                            mode="icon"
                            size="sm"
                            onClick={() => {
                              setCurrentPage(pageNum);
                              scrollToTop();
                            }}
                            aria-current={isActive ? "page" : undefined}
 className={cn(
                              "rounded-xl font-bold text-xs min-h-11 min-w-11 transition-colors cursor-pointer",
                              isActive
                                ? "bg-primary text-white border-primary hover:bg-primary-hover hover:text-white"
                                : "text-slate-700 hover:text-primary hover:bg-sky-50"
                            )}
                          >
                            {pageNum.toLocaleString("fa-IR")}
                          </PaginationButton>
                        </PaginationItem>
                      );
                    })}

                    {/* Next Page Button */}
                    <PaginationItem>
                      <PaginationButton
                        variant="ghost"
                        size="sm"
                        disabled={currentPage >= totalPages}
                        onClick={() => {
                          setCurrentPage((p) => Math.min(p + 1, totalPages));
                          scrollToTop();
                        }}
 className="text-xs text-slate-700 hover:text-primary hover:bg-sky-50 rounded-xl gap-1 px-3 min-h-11 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <span className="hidden sm:inline">بعدی</span>
                        <ChevronLeft aria-hidden="true" className="w-4 h-4" />
                      </PaginationButton>
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center text-slate-800" dir="rtl">
          <HoneycombLoader 
            size="default" 
            text="در حال آماده‌سازی کاتالوگ و نتایج جستجو..." 
          />
        </div>
      }
    >
      <SearchContent />
    </Suspense>
  );
}
