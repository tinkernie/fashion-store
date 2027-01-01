"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Command } from "cmdk";
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Flame,
  LayoutGrid,
  Loader2,
  Search,
  TrendingUp,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { formatPrice, toPersianDigits } from "@/lib/price-utils";
import { cn } from "@/lib/utils";

const QUICK_LINKS = [
  { href: "/products", label: "فروشگاه و کاتالوگ", icon: LayoutGrid },
  { href: "/search?sort=newest", label: "جدیدترین‌ها", icon: Clock },
  { href: "/search?sort=best_selling", label: "پرفروش‌ترین‌ها", icon: TrendingUp },
  { href: "/search?sort=trending", label: "ترندها", icon: Flame },
  { href: "/blog", label: "مجله و وبلاگ", icon: BookOpen },
];

const POPULAR_SEARCH_TAGS = [
  "پالتو کشمیر",
  "کت بلیزر میلان",
  "پیراهن ماکسی ساتن",
  "کیف دستی چرم",
  "بوت چرم ایتالیایی",
];

interface SearchProduct {
  id: string | number;
  slug?: string;
  name?: string;
  title?: string;
  price?: number | string;
  image?: string;
  imageUrl?: string;
  image_url?: string;
  category?: string;
  insta_id?: number | string | null;
}

const itemClass =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-right text-xs text-slate-700 outline-none data-[selected=true]:bg-primary/10 data-[selected=true]:text-primary";

const groupHeadingClass =
  "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-slate-500";

export function SearchCommand({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 200);
    return () => clearTimeout(timer);
  }, [query]);

  const resetSearch = () => {
    setQuery("");
    setDebouncedQuery("");
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) resetSearch();
    onOpenChange(nextOpen);
  };

  const hasQuery = debouncedQuery.length > 0;
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["search", debouncedQuery],
    queryFn: async () => {
      const res = await api.get("/api/products/", { params: { search: debouncedQuery } });
      const list: SearchProduct[] = Array.isArray(res.data) ? res.data : res.data.results || [];
      return list;
    },
    enabled: open && hasQuery,
  });

  const results = data ?? [];
  const searching = query.trim() !== debouncedQuery;
  const loading = hasQuery && (searching || isFetching) && results.length === 0;

  const go = (href: string) => {
    resetSearch();
    onOpenChange(false);
    router.push(href);
  };

  const viewAllHref = `/search?q=${encodeURIComponent(debouncedQuery)}`;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[12%] translate-y-0 gap-0 overflow-hidden rounded-2xl border border-sky-100 bg-white p-0 text-slate-800 w-[min(40rem,calc(100vw-2rem))] max-w-none data-open:animate-none data-closed:animate-none"
      >
        <DialogTitle className="sr-only">جستجوی محصولات</DialogTitle>
        <DialogDescription className="sr-only">
          نام محصول یا دسته‌بندی را بنویسید تا نتایج نمایش داده شود.
        </DialogDescription>

        <Command label="جستجوی محصولات" shouldFilter={false} dir="rtl" className="flex flex-col">
          <div className="flex items-center gap-2.5 border-b border-sky-100 px-4">
            <Search className="w-4 h-4 shrink-0 text-primary" aria-hidden="true" />
            <Command.Input
              value={query}
              onValueChange={setQuery}
              placeholder="جستجوی محصول، برند، استایل..."
              className="h-12 flex-1 bg-transparent text-sm font-medium text-slate-900 outline-none placeholder:text-slate-500"
            />
            {loading && <Loader2 className="w-4 h-4 shrink-0 animate-spin text-primary" aria-hidden="true" />}
            <kbd className="hidden sm:inline-block shrink-0 rounded border border-sky-100 bg-sky-50 px-1.5 py-0.5 text-[11px] font-mono text-slate-500">
              ESC
            </kbd>
          </div>

          <Command.List data-lenis-prevent className="max-h-[min(360px,60vh)] overflow-y-auto p-2">
            {!hasQuery ? (
              <>
                <Command.Group heading="دسترسی سریع" className={groupHeadingClass}>
                  {QUICK_LINKS.map((link) => {
                    const Icon = link.icon;
                    return (
                      <Command.Item
                        key={link.href}
                        value={`link ${link.href}`}
                        onSelect={() => go(link.href)}
                        className={itemClass}
                      >
                        <Icon className="w-4 h-4 shrink-0 text-primary" aria-hidden="true" />
                        <span className="font-medium">{link.label}</span>
                      </Command.Item>
                    );
                  })}
                </Command.Group>

                <Command.Separator className="my-1.5 h-px bg-sky-100" />

                <Command.Group
                  heading={
                    <span className="inline-flex items-center gap-1.5">
                      <Search className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                      جستجوهای پرتکرار
                    </span>
                  }
                  className={groupHeadingClass}
                >
                  {POPULAR_SEARCH_TAGS.map((tag) => (
                    <Command.Item
                      key={tag}
                      value={`tag ${tag}`}
                      onSelect={() => go(`/search?q=${encodeURIComponent(tag)}`)}
                      className={itemClass}
                    >
                      <span className="rounded-full border border-sky-200/60 bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                        {tag}
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>
              </>
            ) : isError ? (
              <div className="space-y-2 py-8 text-center text-xs text-slate-500">
                <p>جستجو انجام نشد. اتصال را بررسی کنید.</p>
                <button
                  type="button"
                  onClick={() => refetch()}
                  className="inline-flex min-h-11 items-center rounded-xl border border-sky-200 px-4 font-bold text-primary hover:bg-sky-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  تلاش دوباره
                </button>
              </div>
            ) : loading ? (
              <Command.Loading>
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" aria-hidden="true" />
                  در حال جستجو...
                </div>
              </Command.Loading>
            ) : results.length === 0 ? (
              <Command.Empty className="space-y-3 py-8 text-center">
                <p className="text-xs text-slate-500">محصولی با این عنوان یافت نشد.</p>
                <button
                  type="button"
                  onClick={() => go(viewAllHref)}
                  className="inline-flex min-h-11 items-center rounded-xl border border-sky-200 px-4 text-xs font-bold text-primary hover:bg-sky-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  جستجوی جامع در کاتالوگ
                </button>
              </Command.Empty>
            ) : (
              <Command.Group
                heading={`نتایج سریع محصولات (${toPersianDigits(results.length)})`}
                className={groupHeadingClass}
              >
                {results.slice(0, 6).map((product) => (
                  <Command.Item
                    key={product.id}
                    value={`product ${product.id}`}
                    onSelect={() => go(`/products/${product.slug || product.id}`)}
                    className={itemClass}
                  >
                    <img
                      src={product.imageUrl || product.image || product.image_url || "/placeholder.webp"}
                      alt={product.name || product.title || ""}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = "/placeholder.webp";
                      }}
                      className="w-11 h-13 shrink-0 rounded-xl border border-sky-100 object-cover"
                    />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-center gap-2">
                        <h4 className="truncate text-xs md:text-sm font-bold text-slate-800">
                          {product.name || product.title}
                        </h4>
                        {product.insta_id !== undefined && product.insta_id !== null && (
                          <span className="shrink-0 rounded border border-sky-200 bg-sky-50 px-1.5 text-[11px] font-bold font-mono text-primary">
                            کد: {product.insta_id}
                          </span>
                        )}
                      </div>
                      <span className="mt-0.5 truncate text-[11px] text-slate-400">{product.category}</span>
                    </div>
                    <div className="shrink-0 text-xs font-bold text-primary">
                      {formatPrice(product.price)}
                    </div>
                  </Command.Item>
                ))}
              </Command.Group>
            )}
          </Command.List>

          {hasQuery && !isError && results.length > 0 && (
            <div className="border-t border-sky-100 p-2">
              <Command.Item
                value="__view_all__"
                onSelect={() => go(viewAllHref)}
                className={cn(itemClass, "justify-center py-2 text-xs font-bold text-primary")}
              >
                <span>مشاهده تمام نتایج جستجو در کاتالوگ</span>
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </Command.Item>
            </div>
          )}
        </Command>
      </DialogContent>
    </Dialog>
  );
}
