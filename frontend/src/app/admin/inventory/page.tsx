"use client";

import React, { useState, useEffect, Fragment } from "react";
import {
  Layers,
  Search,
  Plus,
  Minus,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Boxes,
  ShieldCheck,
  PackagePlus,
  ArrowUpRight,
  ArrowDownRight,
  Equal,
  Barcode,
  FileSpreadsheet,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { adminApi } from "@/lib/admin-api";
import { cn } from "@/lib/utils";
import { formatPrice } from "@/lib/price-utils";
import { getApiErrorMessage } from "@/lib/error-utils";

export default function AdminInventoryPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [adjustingId, setAdjustingId] = useState<string | null>(null);
  const [expandedRow, setExpandedRow] = useState<string | null>(null);

  // Safety Stock Modal
  const [isSafetyModalOpen, setIsSafetyModalOpen] = useState(false);
  const [safetyItem, setSafetyItem] = useState<any | null>(null);
  const [safetyStockVal, setSafetyStockVal] = useState("5");
  const [safetyError, setSafetyError] = useState<string | null>(null);
  const [isSavingSafety, setIsSavingSafety] = useState(false);

  // Custom Stock Modal
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [customStockItem, setCustomStockItem] = useState<any | null>(null);
  const [customStockMode, setCustomStockMode] = useState<"add" | "subtract" | "set">("add");
  const [customAmountVal, setCustomAmountVal] = useState("50");
  const [customError, setCustomError] = useState<string | null>(null);
  const [isSubmittingCustomStock, setIsSubmittingCustomStock] = useState(false);

  // TSV Export State & Handler
  const [isExportingTsv, setIsExportingTsv] = useState(false);

  const handleExportTsv = async () => {
    setIsExportingTsv(true);
    try {
      const { blob, filename, rowsCount } = await adminApi.exportVariantLabels(undefined, "tsv", true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast.success(`فایل TSV بارکدهای انبار برای BarTender دانلود شد (${rowsCount.toLocaleString("fa-IR")} برچسب)`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "خطا در دانلود فایل TSV بارکدها");
    } finally {
      setIsExportingTsv(false);
    }
  };

  useEffect(() => {
    loadInventoryData();
  }, []);

  const loadInventoryData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await adminApi.getProducts();
      setProducts(data);
    } catch (e) {
      setLoadError(getApiErrorMessage(e, "دریافت فهرست موجودی انبار ناموفق بود."));
    } finally {
      setIsLoading(false);
    }
  };

  const getItemStock = (item: any): number => {
    if (!item) return 0;
    return (
      item.stock_quantity ??
      item.inventory_count ??
      item.inventory?.available_quantity ??
      item.inventory?.quantity ??
      item.stock ??
      0
    );
  };

  const formatVariantTitle = (item: any, fallback = "کالای انتخابی"): string => {
    if (!item) return fallback;
    if (Array.isArray(item.options) && item.options.length > 0) {
      return item.options
        .map((o: any) => `${o.option_name || "ویژگی"}: ${o.value || ""}`)
        .join(" | ");
    }
    return item.name || item.title || (item.sku ? `تنوع با کد ${item.sku}` : fallback);
  };

  const handleOpenSafetyStock = (item: any) => {
    setSafetyItem(item);
    setSafetyStockVal(String(item.safety_stock || item.inventory?.safety_stock || 5));
    setSafetyError(null);
    setIsSafetyModalOpen(true);
  };

  const handleSaveSafetyStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!safetyItem) return;
    const parsed = Number(safetyStockVal);
    if (safetyStockVal.trim() === "" || !Number.isInteger(parsed) || parsed < 0) {
      setSafetyError("حداقل موجودی را به صورت عدد صحیح و صفر یا بیشتر وارد کنید.");
      return;
    }
    setSafetyError(null);
    setIsSavingSafety(true);
    try {
      await adminApi.setSafetyStock(safetyItem.id, parsed);
      toast.success("حداقل موجودی هشدار تنظیم شد.");
      setIsSafetyModalOpen(false);
      await loadInventoryData();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "خطا در تنظیم حداقل موجودی");
    } finally {
      setIsSavingSafety(false);
    }
  };

  const handleAdjustStock = async (variantOrProdId: string, delta: number) => {
    setAdjustingId(variantOrProdId);
    try {
      await adminApi.adjustStock(variantOrProdId, delta);
      const deltaLabel = `${delta > 0 ? "+" : ""}${delta.toLocaleString("fa-IR")}`;
      toast.success(`موجودی انبار (${deltaLabel}) بروزرسانی شد.`);
      await loadInventoryData();
    } catch (e: any) {
      toast.error(e?.response?.data?.message || e?.message || "خطا در بروزرسانی موجودی انبار");
    } finally {
      setAdjustingId(null);
    }
  };

  const handleOpenCustomStock = (item: any) => {
    setCustomStockItem(item);
    setCustomStockMode("add");
    setCustomAmountVal("50");
    setCustomError(null);
    setIsCustomModalOpen(true);
  };

  const handleSaveCustomStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customStockItem) return;
    const qty = Number(customAmountVal);
    if (customAmountVal.trim() === "" || !Number.isInteger(qty) || qty < 0 || (customStockMode !== "set" && qty <= 0)) {
      setCustomError(
        customStockMode === "set"
          ? "موجودی قطعی را به صورت عدد صحیح و صفر یا بیشتر وارد کنید."
          : "تعداد تغییر را به صورت عدد صحیح و بیشتر از صفر وارد کنید."
      );
      return;
    }
    setCustomError(null);
    setIsSubmittingCustomStock(true);
    try {
      if (customStockMode === "set") {
        await adminApi.setStockQuantity(customStockItem.id, qty);
        toast.success(`موجودی کالا دقیقا روی ${qty.toLocaleString("fa-IR")} عدد تنظیم شد.`);
      } else {
        const delta = customStockMode === "add" ? qty : -qty;
        await adminApi.adjustStock(customStockItem.id, delta);
        const deltaLabel = `${delta > 0 ? "+" : ""}${delta.toLocaleString("fa-IR")}`;
        toast.success(`موجودی کالا با موفقیت (${deltaLabel} عدد) بروزرسانی شد.`);
      }
      setIsCustomModalOpen(false);
      await loadInventoryData();
    } catch (err: any) {
      toast.error(
        err?.response?.data?.detail ||
          err?.response?.data?.message ||
          err?.message ||
          "خطا در بروزرسانی موجودی انبار"
      );
    } finally {
      setIsSubmittingCustomStock(false);
    }
  };

  const filteredProducts = products.filter((p) => {
    const name = (p.name || p.title || "").toLowerCase();
    const slug = (p.slug || "").toLowerCase();
    const id = String(p.id || "").toLowerCase();
    const code = p.insta_id !== undefined && p.insta_id !== null ? String(p.insta_id) : "";
    const q = searchQuery.toLowerCase().trim();
    return (
      !q ||
      name.includes(q) ||
      slug.includes(q) ||
      id.includes(q) ||
      code === q ||
      code.includes(q) ||
      (Array.isArray(p.variants) &&
        p.variants.some(
          (v: any) =>
            (v.sku && String(v.sku).toLowerCase().includes(q)) ||
            (v.barcode && String(v.barcode).toLowerCase().includes(q))
        ))
    );
  });

  const renderVariantGrid = (realVariants: any[]) => (
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                              {realVariants.map((v: any) => {
                                const vStock = getItemStock(v);
                                const safetyVal = v.safety_stock ?? v.inventory?.safety_stock ?? 5;
                                const vIsLow = vStock <= safetyVal && vStock > 0;
                                const vIsOut = vStock <= 0;
                                const hasOpts = Array.isArray(v.options) && v.options.length > 0;

                                return (
                                  <div
                                    key={v.id}
                                    className="bg-card border border-border p-4 rounded-2xl flex flex-col justify-between gap-3 hover:border-primary/30 transition-colors"
                                  >
                                    {/* Top: Attributes & SKU & Price */}
                                    <div className="space-y-2">
                                      <div className="flex items-start justify-between gap-2">
                                        {/* Options badges */}
                                        <div className="flex-1 min-w-0">
                                          {hasOpts ? (
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              {v.options.map((opt: any, optIdx: number) => (
                                                <span
                                                  key={optIdx}
 className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-muted text-foreground border border-border"
                                                >
                                                  <span className="text-muted-foreground font-medium">{opt.option_name}:</span>
                                                  <span className="text-foreground font-bold">{opt.value}</span>
                                                </span>
                                              ))}
                                            </div>
                                          ) : (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-muted text-muted-foreground border border-border">
                                              تنوع عمومی (پیش‌فرض)
                                            </span>
                                          )}
                                        </div>

                                        {/* SKU Pill */}
                                        <span
                                          className="text-[11px] font-mono text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-md shrink-0"
                                          dir="ltr"
                                        >
                                          {v.sku}
                                        </span>

                                        {/* Barcode Pill */}
                                        {v.barcode && (
                                          <span
                                            className="text-[11px] font-mono text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-md shrink-0 flex items-center gap-1"
                                            dir="ltr"
                                            title="بارکد کالا"
                                          >
                                            <Barcode className="w-3 h-3 text-primary" aria-hidden="true" />
                                            {v.barcode}
                                          </span>
                                        )}
                                      </div>

                                      {/* Price & Safety stock info row */}
                                      <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-0.5">
                                        {v.price ? (
                                          <span className="font-bold text-foreground">
                                            قیمت: {formatPrice(v.price)}
                                          </span>
                                        ) : (
                                          <span className="text-muted-foreground">ثبت نشده</span>
                                        )}
                                        <span className="text-[11px] text-muted-foreground">
                                          حد هشدار: {safetyVal.toLocaleString("fa-IR")} عدد
                                        </span>
                                      </div>
                                    </div>

                                    {/* Middle: Stock status display */}
                                    <div className="bg-card border border-border rounded-xl p-2.5 flex items-center justify-between">
                                      <div className="flex items-center gap-2">
                                        <span className="text-sm font-bold text-foreground">
                                          {vStock.toLocaleString("fa-IR")}{" "}
                                          <span className="text-[11px] text-muted-foreground font-normal">عدد موجود</span>
                                        </span>
                                      </div>

                                      <div>
                                        {vIsOut ? (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-destructive/10 text-destructive border border-destructive/30">
                                            <AlertTriangle className="w-2.5 h-2.5" aria-hidden="true" />
                                            ناموجود
                                          </span>
                                        ) : vIsLow ? (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                            <AlertTriangle className="w-2.5 h-2.5" aria-hidden="true" />
                                            رو به اتمام
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            <CheckCircle2 className="w-2.5 h-2.5" aria-hidden="true" />
                                            موجود
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    {/* Bottom: Action Controls */}
                                    <div className="flex items-center justify-between gap-1 pt-1 border-t border-border flex-wrap">
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => handleAdjustStock(v.id, -1)}
                                          disabled={adjustingId === v.id || vStock <= 0}
                                          className="inline-flex h-10 w-10 items-center justify-center bg-muted hover:bg-accent text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed rounded-xl text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                          title="کاهش ۱ عدد"
                                          aria-label="کاهش ۱ عدد"
                                        >
                                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleAdjustStock(v.id, 5)}
                                          disabled={adjustingId === v.id}
                                          className="h-10 px-3 bg-muted hover:bg-accent text-foreground rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                          title="افزایش ۵ عدد"
                                          aria-label="افزایش ۵ عدد"
                                        >
                                          +۵
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleAdjustStock(v.id, 20)}
                                          disabled={adjustingId === v.id}
                                          className="h-10 px-3 bg-muted hover:bg-accent text-foreground rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                          title="افزایش ۲۰ عدد"
                                          aria-label="افزایش ۲۰ عدد"
                                        >
                                          +۲۰
                                        </button>
                                      </div>

                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => handleOpenCustomStock(v)}
                                          className="h-10 px-3 bg-primary/10 hover:bg-primary/15 text-primary border border-primary/20 rounded-xl text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                          title="تنظیم موجودی دلخواه"
                                        >
                                          <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                                          <span>دلخواه</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleOpenSafetyStock(v)}
                                          className="inline-flex h-10 w-10 items-center justify-center bg-muted hover:bg-accent text-muted-foreground hover:text-primary rounded-xl text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                          title="تنظیم حد هشدار موجودی"
                                          aria-label="تنظیم حد هشدار موجودی"
                                        >
                                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
  );

  return (
    <div className="space-y-8 text-end" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground flex items-center gap-3">
            <Layers className="w-8 h-8 text-primary" aria-hidden="true" />
            کنترل انبار و موجودی کالاها
          </h1>
          <p className="text-xs md:text-sm text-muted-foreground mt-1">
            مدیریت هوشمند موجودی انبار، تنظیمات تنوع‌ها و افزایش/کاهش سریع موجودی لباس‌ها
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            onClick={handleExportTsv}
            disabled={isExportingTsv}
            variant="outline"
            className="h-11 px-4 rounded-xl border-primary/20 bg-primary/10 text-primary hover:bg-primary/10 font-bold text-xs flex items-center gap-2 shrink-0 transition-colors"
            type="button"
            title="دانلود فایل TSV تمام بارکدها برای چاپ در BarTender"
          >
            {isExportingTsv ? (
              <Loader2 className="w-4 h-4 animate-spin text-primary" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="w-4 h-4 text-primary" aria-hidden="true" />
            )}
            <span>خروجی TSV بارکدها</span>
          </Button>

          <Button
            type="button"
            onClick={loadInventoryData}
            disabled={isLoading}
            variant="outline"
            className="h-11 px-5 rounded-xl border-border bg-muted text-foreground hover:bg-accent font-bold text-xs flex items-center gap-2 shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
            بروزرسانی وضعیت انبار
          </Button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex items-center gap-3 bg-card border border-input rounded-2xl px-4 min-h-11 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
        <Search className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          aria-label="جستجوی کالا"
          placeholder="جستجوی کالا بر اساس نام یا کد..."
          className="flex-1 h-11 bg-transparent border-none outline-none text-foreground text-xs placeholder:text-muted-foreground"
        />
      </div>

      {/* Inventory Table */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-end text-xs table-fixed min-w-[880px]">
            <colgroup>
              <col className="w-[28%]" />
              <col className="w-[14%]" />
              <col className="w-[15%]" />
              <col className="w-[16%]" />
              <col className="w-[27%]" />
            </colgroup>
            <thead className="bg-card text-muted-foreground border-b border-border">
              <tr>
                <th scope="col" className="p-4 md:p-5 font-bold text-end">نام کالا / لباس</th>
                <th scope="col" className="p-4 md:p-5 font-bold text-end">دسته‌بندی</th>
                <th scope="col" className="p-4 md:p-5 font-bold text-end">موجودی کل انبار</th>
                <th scope="col" className="p-4 md:p-5 font-bold text-end">وضعیت تامین</th>
                <th scope="col" className="p-4 md:p-5 font-bold text-start">عملیات موجودی</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, rowIdx) => (
                  <tr key={`skeleton-${rowIdx}`} aria-hidden="true">
                    {Array.from({ length: 5 }).map((__, cellIdx) => (
                      <td key={`skeleton-${rowIdx}-${cellIdx}`} className="p-4 md:p-5">
                        <div className={`h-4 rounded-lg bg-muted ${cellIdx === 0 ? "w-40" : "w-20"}`} />
                      </td>
                    ))}
                  </tr>
                ))
              ) : loadError ? (
                <tr>
                  <td colSpan={5} className="py-12">
                    <div role="alert" className="flex flex-col items-center gap-3 text-xs text-destructive">
                      <span className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4" aria-hidden="true" />
                        {loadError}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={loadInventoryData}
                        className="h-10 px-4 rounded-xl text-xs font-bold gap-2"
                      >
                        <RefreshCw className="w-4 h-4" aria-hidden="true" />
                        تلاش دوباره
                      </Button>
                    </div>
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-16 text-muted-foreground">
                    {searchQuery.trim() ? "کالایی با این عبارت پیدا نشد." : "هنوز کالایی ثبت نشده است."}
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => {
                  const prodName = p.name || p.title || "محصول";
                  const realVariants = Array.isArray(p.variants)
                    ? p.variants.filter((v: any) => !v.is_placeholder && !v.sku?.endsWith("-DEFAULT"))
                    : [];
                  const hasVariants = realVariants.length > 0;
                  const isMultiVariant = realVariants.length > 1;
                  const isExpanded = expandedRow === p.id;

                  // Aggregate stock if multi-variant, otherwise single stock
                  const stock = isMultiVariant
                    ? realVariants.reduce((acc: number, v: any) => acc + getItemStock(v), 0)
                    : (p.stock_quantity ?? p.inventory_count ?? getItemStock(realVariants[0] || p.variants?.[0]) ?? 0);

                  const isLow = stock <= 5 && stock > 0;
                  const isOut = stock <= 0;
                  const singleItemId = realVariants[0]?.id || p.variants?.[0]?.id || p.id;

                  return (
                    <Fragment key={p.id}>
                      <tr className="hover:bg-accent transition-colors">
                        <td className="p-4 md:p-5 text-end">
                          <div className="flex items-center gap-3">
                            <img
                              src={p.imageUrl || p.image_url || p.image || "/placeholder.webp"}
                              alt={prodName}
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = "/placeholder.webp";
                              }}
                              className="w-12 h-14 object-cover rounded-xl border border-border shrink-0 bg-card"
                            />
                            <div className="space-y-0.5 min-w-0">
                              <span className="font-bold text-foreground text-xs block truncate max-w-xs">{prodName}</span>
                              <div className="flex items-center gap-2 flex-wrap">
                                {p.insta_id !== undefined && p.insta_id !== null && (
                                  <span
                                    className="text-[11px] font-mono font-bold text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded"
                                    title={`کد محصول: ${p.insta_id}`}
                                    dir="ltr"
                                  >
                                    کد: {p.insta_id}
                                  </span>
                                )}
                                <span className="text-[11px] text-muted-foreground font-mono" dir="ltr">
                                  ID: {p.id ? String(p.id).slice(0, 8) : "ثبت نشده"}
                                </span>
                                {hasVariants && (
                                  <button
                                    type="button"
                                    aria-expanded={isExpanded}
                                    onClick={() => setExpandedRow(isExpanded ? null : p.id)}
                                    className="inline-flex items-center gap-1 min-h-10 px-1 rounded-lg text-[11px] text-primary font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                  >
                                    <Boxes className="w-3 h-3" aria-hidden="true" />
                                    {realVariants.length.toLocaleString("fa-IR")} تنوع
                                    {isExpanded ? <ChevronUp className="w-3 h-3" aria-hidden="true" /> : <ChevronDown className="w-3 h-3" aria-hidden="true" />}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="p-4 md:p-5 text-end text-foreground truncate">
                          {p.category?.name || p.category || "پوشاک"}
                        </td>

                        <td className="p-4 md:p-5 text-end">
                          <div className="space-y-0.5">
                            <span className="text-sm font-bold text-foreground">
                              {stock.toLocaleString("fa-IR")}{" "}
                              <span className="text-[11px] text-muted-foreground font-normal">عدد</span>
                            </span>
                            {isMultiVariant && (
                              <span className="text-[11px] text-primary font-medium block">
                                (مجموع {realVariants.length.toLocaleString("fa-IR")} تنوع)
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="p-4 md:p-5 text-end">
                          {isOut ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-destructive/10 text-destructive border border-destructive/30">
                              <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                              ناموجود در انبار
                            </span>
                          ) : isLow ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                              <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                              موجودی اندک (هشدار)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                              موجود و آماده ارسال
                            </span>
                          )}
                        </td>

                        <td className="p-4 md:p-5 text-start">
                          {isMultiVariant ? (
                            <div className="flex items-center justify-end">
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() => setExpandedRow(isExpanded ? null : p.id)}
                                className={cn(
                                  "h-11 px-3.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                  isExpanded
                                    ? "bg-primary/10 text-primary border-primary/20"
                                    : "bg-muted hover:bg-accent text-foreground border-border"
                                )}
                                title="مشاهده و مدیریت تنوع‌های کالا"
                              >
                                <Boxes className="w-4 h-4 text-primary" aria-hidden="true" />
                                <span>{isExpanded ? "بستن فهرست تنوع‌ها" : `مدیریت ${p.variants.length.toLocaleString("fa-IR")} تنوع`}</span>
                                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />}
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1.5 flex-nowrap">
                              <button
                                type="button"
                                onClick={() => handleOpenCustomStock(p.variants?.[0] || p)}
                                className="h-10 px-3 rounded-xl bg-primary/10 text-primary hover:bg-primary/15 text-[11px] font-bold border border-primary/20 transition-colors flex items-center gap-1 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                title="افزایش یا کاهش به تعداد دلخواه"
                              >
                                <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>دلخواه</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAdjustStock(singleItemId, 20)}
                                disabled={adjustingId === singleItemId}
                                className="h-10 px-3 rounded-xl bg-muted text-foreground hover:bg-accent text-[11px] font-bold transition-colors shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                title="افزایش ۲۰ عدد"
                                aria-label="افزایش ۲۰ عدد"
                              >
                                +۲۰
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAdjustStock(singleItemId, 5)}
                                disabled={adjustingId === singleItemId}
                                className="h-10 px-3 rounded-xl bg-muted text-foreground hover:bg-accent text-[11px] font-bold transition-colors shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                title="افزایش ۵ عدد"
                                aria-label="افزایش ۵ عدد"
                              >
                                +۵
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAdjustStock(singleItemId, -1)}
                                disabled={adjustingId === singleItemId || stock <= 0}
                                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                title="کاهش یک عدد"
                                aria-label="کاهش یک عدد"
                              >
                                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenSafetyStock(p.variants?.[0] || p)}
                                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground hover:text-primary hover:bg-accent transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                title="تنظیم حد هشدار موجودی"
                                aria-label="تنظیم حد هشدار موجودی"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>

                      {/* Nested Variant Rows */}
                      {hasVariants && isExpanded && (
                        <tr className="bg-card">
                          <td colSpan={5} className="p-4 md:p-6 space-y-4 border-t border-border">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-foreground flex items-center gap-2">
                                <Boxes className="w-4 h-4 text-primary" aria-hidden="true" />
                                تنوع‌ها و موجودی انبار برای «{prodName}»:
                              </span>
                              <span className="text-[11px] text-muted-foreground">
                                تعداد کل تنوع‌های فعال: {realVariants.length.toLocaleString("fa-IR")} مورد
                              </span>
                            </div>

                            {renderVariantGrid(realVariants)}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Inventory Cards */}
      <div className="md:hidden space-y-3">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, idx) => (
            <div key={`m-skeleton-${idx}`} aria-hidden="true" className="bg-card border border-border rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-14 rounded-xl bg-muted" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-32 rounded-lg bg-muted" />
                  <div className="h-3 w-20 rounded-lg bg-muted" />
                </div>
              </div>
              <div className="h-10 rounded-xl bg-muted" />
            </div>
          ))
        ) : loadError ? (
          <div role="alert" className="bg-card border border-destructive/30 rounded-2xl p-6 flex flex-col items-center gap-3 text-xs text-destructive">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4" aria-hidden="true" />
              {loadError}
            </span>
            <Button type="button" variant="outline" onClick={loadInventoryData} className="h-10 px-4 rounded-xl text-xs font-bold gap-2">
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              تلاش دوباره
            </Button>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-card border border-border rounded-2xl p-8 text-center text-xs text-muted-foreground">
            {searchQuery.trim() ? "کالایی با این عبارت پیدا نشد." : "هنوز کالایی ثبت نشده است."}
          </div>
        ) : (
          filteredProducts.map((p) => {
            const prodName = p.name || p.title || "محصول";
            const realVariants = Array.isArray(p.variants)
              ? p.variants.filter((v: any) => !v.is_placeholder && !v.sku?.endsWith("-DEFAULT"))
              : [];
            const hasVariants = realVariants.length > 0;
            const isMultiVariant = realVariants.length > 1;
            const isExpanded = expandedRow === p.id;
            const stock = isMultiVariant
              ? realVariants.reduce((acc: number, v: any) => acc + getItemStock(v), 0)
              : (p.stock_quantity ?? p.inventory_count ?? getItemStock(realVariants[0] || p.variants?.[0]) ?? 0);
            const isLow = stock <= 5 && stock > 0;
            const isOut = stock <= 0;
            const singleItemId = realVariants[0]?.id || p.variants?.[0]?.id || p.id;

            return (
              <div key={p.id} className="bg-card border border-border rounded-2xl p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <img
                    src={p.imageUrl || p.image_url || p.image || "/placeholder.webp"}
                    alt={prodName}
                    loading="lazy"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = "/placeholder.webp";
                    }}
                    className="w-12 h-14 object-cover rounded-xl border border-border shrink-0 bg-card"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <span className="font-bold text-foreground text-xs block truncate">{prodName}</span>
                    <span className="text-[11px] text-muted-foreground block truncate">
                      {p.category?.name || p.category || "پوشاک"}
                      {p.insta_id !== undefined && p.insta_id !== null ? `، کد: ${p.insta_id}` : ""}
                    </span>
                    <span className="text-xs font-bold text-foreground tabular-nums block">
                      {stock.toLocaleString("fa-IR")}{" "}
                      <span className="text-[11px] text-muted-foreground font-normal">عدد موجود</span>
                    </span>
                  </div>
                  {isOut ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-destructive/10 text-destructive border border-destructive/30 shrink-0">
                      <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                      ناموجود
                    </span>
                  ) : isLow ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                      <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                      موجودی اندک
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                      <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                      موجود
                    </span>
                  )}
                </div>

                {isMultiVariant ? (
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedRow(isExpanded ? null : p.id)}
                    className={cn(
                      "w-full h-11 px-4 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-2 border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isExpanded
                        ? "bg-primary/10 text-primary border-primary/20"
                        : "bg-muted hover:bg-accent text-foreground border-border"
                    )}
                  >
                    <Boxes className="w-4 h-4 text-primary" aria-hidden="true" />
                    <span>{isExpanded ? "بستن فهرست تنوع‌ها" : `مدیریت ${p.variants.length.toLocaleString("fa-IR")} تنوع`}</span>
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" /> : <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />}
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleOpenCustomStock(p.variants?.[0] || p)}
                      className="h-10 px-3 rounded-xl bg-primary/10 text-primary hover:bg-primary/15 text-[11px] font-bold border border-primary/20 transition-colors flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <PackagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>دلخواه</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustStock(singleItemId, 20)}
                      disabled={adjustingId === singleItemId}
                      className="h-10 px-3 rounded-xl bg-muted text-foreground hover:bg-accent text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label="افزایش ۲۰ عدد"
                    >
                      +۲۰
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustStock(singleItemId, 5)}
                      disabled={adjustingId === singleItemId}
                      className="h-10 px-3 rounded-xl bg-muted text-foreground hover:bg-accent text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label="افزایش ۵ عدد"
                    >
                      +۵
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustStock(singleItemId, -1)}
                      disabled={adjustingId === singleItemId || stock <= 0}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label="کاهش یک عدد"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenSafetyStock(p.variants?.[0] || p)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-muted text-muted-foreground hover:text-primary hover:bg-accent transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label="تنظیم حد هشدار موجودی"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {hasVariants && isExpanded && (
                  <div className="pt-3 border-t border-border">
                    {renderVariantGrid(realVariants)}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Safety Stock Config Modal */}
      <Dialog open={isSafetyModalOpen} onOpenChange={setIsSafetyModalOpen}>
        <DialogContent className="w-[95vw] sm:max-w-lg md:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-primary" aria-hidden="true" />
              تنظیم حداقل موجودی هشدار
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveSafetyStock} noValidate className="space-y-4 mt-4">
            <p className="text-xs text-muted-foreground leading-relaxed">
              کالا: <strong className="text-foreground">{formatVariantTitle(safetyItem)}</strong>
              <br />
              هنگامی که موجودی انبار به کمتر از این مقدار برسد، اعلان هشدار کمبود موجودی در سیستم ثبت می‌گردد.
            </p>

            <div className="space-y-1.5">
              <label htmlFor="safety-stock-input" className="text-xs font-bold text-foreground">حداقل موجودی هشدار (تعداد عدد)</label>
              <Input
                id="safety-stock-input"
                type="number"
                inputMode="numeric"
                value={safetyStockVal}
                onChange={(e) => {
                  setSafetyStockVal(e.target.value);
                  if (safetyError) setSafetyError(null);
                }}
                aria-invalid={!!safetyError}
                aria-describedby={safetyError ? "safety-stock-error" : undefined}
                className={`bg-card h-11 text-xs text-foreground rounded-xl ${safetyError ? "border-destructive" : "border-border"}`}
              />
              {safetyError && (
                <p id="safety-stock-error" role="alert" className="text-[11px] text-destructive">
                  {safetyError}
                </p>
              )}
            </div>

            <div className="flex gap-3 pt-2">
              <Button
                type="submit"
                disabled={isSavingSafety}
                className="flex-1 h-11 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover font-bold text-xs gap-2"
              >
                {isSavingSafety && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {isSavingSafety ? "در حال ثبت..." : "ذخیره حد هشدار"}
              </Button>
              <Button
                type="button"
                onClick={() => setIsSafetyModalOpen(false)}
                variant="ghost"
                className="h-11 rounded-xl text-muted-foreground hover:text-foreground text-xs"
              >
                انصراف
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Custom Stock Adjustment Modal */}
      <Dialog open={isCustomModalOpen} onOpenChange={setIsCustomModalOpen}>
        <DialogContent className="w-[95vw] sm:max-w-lg md:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <PackagePlus className="w-5 h-5 text-primary" aria-hidden="true" />
              تغییر موجودی انبار به تعداد دلخواه
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveCustomStock} noValidate className="space-y-4 mt-4">
            {/* Item info banner */}
            <div className="bg-card border border-border p-3.5 rounded-2xl flex items-center justify-between">
              <div className="min-w-0 pe-1">
                <span className="font-bold text-foreground text-xs block truncate max-w-[260px]">
                  {formatVariantTitle(customStockItem)}
                </span>
                <div className="flex items-center gap-2 mt-0.5">
                  {customStockItem?.sku && (
                    <span className="text-[11px] text-muted-foreground font-mono" dir="ltr">
                      SKU: {customStockItem.sku}
                    </span>
                  )}
                  {customStockItem?.barcode && (
                    <span className="text-[11px] text-primary font-mono flex items-center gap-1" dir="ltr">
                      <Barcode className="w-3 h-3 text-primary" aria-hidden="true" />
                      {customStockItem.barcode}
                    </span>
                  )}
                </div>
              </div>
              <div className="text-start shrink-0">
                <span className="text-[11px] text-muted-foreground block">موجودی فعلی</span>
                <span className="text-sm font-bold text-foreground">
                  {getItemStock(customStockItem).toLocaleString("fa-IR")} عدد
                </span>
              </div>
            </div>

            {/* Mode selection (Increase / Decrease / Set Exact) */}
            <div className="space-y-1.5">
              <span id="stock-mode-label" className="block text-xs font-bold text-foreground">نوع عملیات:</span>
              <div role="group" aria-labelledby="stock-mode-label" className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  aria-pressed={customStockMode === "add"}
                  onClick={() => {
                    setCustomStockMode("add");
                    setCustomError(null);
                  }}
                  className={`min-h-11 px-2 rounded-xl font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1.5 border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    customStockMode === "add"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-muted text-muted-foreground border-border hover:bg-accent"
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                  افزایش
                </button>
                <button
                  type="button"
                  aria-pressed={customStockMode === "subtract"}
                  onClick={() => {
                    setCustomStockMode("subtract");
                    setCustomError(null);
                  }}
                  className={`min-h-11 px-2 rounded-xl font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1.5 border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    customStockMode === "subtract"
                      ? "bg-destructive/10 text-destructive border-destructive/30"
                      : "bg-muted text-muted-foreground border-border hover:bg-accent"
                  }`}
                >
                  <ArrowDownRight className="w-3.5 h-3.5 text-destructive shrink-0" aria-hidden="true" />
                  کاهش
                </button>
                <button
                  type="button"
                  aria-pressed={customStockMode === "set"}
                  onClick={() => {
                    setCustomStockMode("set");
                    setCustomError(null);
                  }}
                  className={`min-h-11 px-2 rounded-xl font-bold text-[11px] sm:text-xs flex items-center justify-center gap-1.5 border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    customStockMode === "set"
                      ? "bg-primary/10 text-primary border-primary/20"
                      : "bg-muted text-muted-foreground border-border hover:bg-accent"
                  }`}
                >
                  <Equal className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                  مقدار قطعی
                </button>
              </div>
            </div>

            {/* Preset Amount Chips */}
            <div className="space-y-1.5">
              <span className="block text-[11px] text-muted-foreground">
                {customStockMode === "set" ? "مقادیر قطعی آماده:" : "مقادیر پیشنهادی سریع:"}
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {(customStockMode === "set" ? [0, 5, 10, 25, 50, 100] : [10, 25, 50, 100, 250, 500]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={customAmountVal === String(preset)}
                    onClick={() => {
                      setCustomAmountVal(String(preset));
                      setCustomError(null);
                    }}
                    className={`min-h-10 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      customAmountVal === String(preset)
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-muted text-foreground border-border hover:bg-accent"
                    }`}
                  >
                    {customStockMode === "set"
                      ? preset.toLocaleString("fa-IR")
                      : `${customStockMode === "add" ? "+" : "-"}${preset.toLocaleString("fa-IR")}`}
                  </button>
                ))}
              </div>
            </div>

            {/* Input */}
            <div className="space-y-1.5">
              <label htmlFor="custom-stock-input" className="text-xs font-bold text-foreground">
                {customStockMode === "set"
                  ? "موجودی دقیق و جدید کالا:"
                  : `تعداد عدد جهت ${customStockMode === "add" ? "افزایش" : "کاهش"}:`}
              </label>
              <Input
                id="custom-stock-input"
                type="number"
                inputMode="numeric"
                value={customAmountVal}
                onChange={(e) => {
                  setCustomAmountVal(e.target.value);
                  if (customError) setCustomError(null);
                }}
                aria-invalid={!!customError}
                aria-describedby={customError ? "custom-stock-error" : undefined}
                placeholder={customStockMode === "set" ? "مثلاً ۲۰" : "مثلاً ۵۰"}
                className={`bg-card h-11 text-xs text-foreground rounded-xl ${customError ? "border-destructive" : "border-border"}`}
              />
              {customError && (
                <p id="custom-stock-error" role="alert" className="text-[11px] text-destructive">
                  {customError}
                </p>
              )}
            </div>

            {/* Result Calculation Preview */}
            <div className="bg-card border border-border p-3 rounded-xl flex items-center justify-between text-xs">
              <span className="text-muted-foreground">موجودی انبار پس از تغییر:</span>
              <span className="font-bold">
                {(() => {
                  const cur = getItemStock(customStockItem);
                  const val = parseInt(customAmountVal, 10) || 0;
                  const res = customStockMode === "set" ? Math.max(0, val) : customStockMode === "add" ? cur + val : Math.max(0, cur - val);
                  return (
                    <span
                      className={
                        customStockMode === "set"
                          ? "text-primary font-bold"
                          : customStockMode === "add"
                          ? "text-emerald-700 font-bold"
                          : "text-destructive font-bold"
                      }
                    >
                      {res.toLocaleString("fa-IR")} عدد
                    </span>
                  );
                })()}
              </span>
            </div>

            {/* Modal Actions */}
            <div className="flex gap-3 pt-2">
              <Button
                type="submit"
                disabled={
                  isSubmittingCustomStock ||
                  !customAmountVal ||
                  (customStockMode === "set" ? parseInt(customAmountVal, 10) < 0 : parseInt(customAmountVal, 10) <= 0)
                }
                className="flex-1 h-11 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover font-bold text-xs gap-2"
              >
                {isSubmittingCustomStock && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                {isSubmittingCustomStock
                  ? "در حال ثبت..."
                  : customStockMode === "set"
                  ? "ثبت موجودی قطعی"
                  : "ثبت تغییر موجودی"}
              </Button>
              <Button
                type="button"
                onClick={() => setIsCustomModalOpen(false)}
                variant="ghost"
                className="h-11 rounded-xl text-muted-foreground hover:text-foreground text-xs"
              >
                انصراف
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
