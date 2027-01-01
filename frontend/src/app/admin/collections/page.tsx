"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Sparkles,
  Plus,
  Search,
  Pencil,
  Trash2,
  ExternalLink,
  Eye,
  CheckCircle2,
  Package,
  Layers,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  X,
  ShoppingBag,
  Check,
  Tag,
  ArrowRight,
  ChevronLeft,
  AlertCircle,
  HelpCircle,
  Percent,
  Calendar,
  Clock,
  CheckSquare,
  Square,
  AlertTriangle,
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
import { getApiErrorMessage } from "@/lib/error-utils";
import MediaUploader from "@/components/admin/media-uploader";
import { formatPrice, parsePrice } from "@/lib/price-utils";
import { formatShamsiDate } from "@/lib/jalali";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";

interface CollectionItem {
  id: string;
  name: string;
  slug: string;
  description?: string;
  hero_banner?: string | null;
  priority?: number;
  is_active?: boolean;
  published_from?: string | null;
  published_until?: string | null;
  products?: any[];
  [key: string]: any;
}

export default function AdminCollectionsPage() {
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [allProducts, setAllProducts] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  // Create / Edit Modal State
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingCollection, setEditingCollection] = useState<CollectionItem | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form Fields
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [heroBanner, setHeroBanner] = useState("");
  const [priority, setPriority] = useState("0");
  const [isActive, setIsActive] = useState(true);

  // Product Attachment Modal State
  const [selectedCollectionForProducts, setSelectedCollectionForProducts] = useState<CollectionItem | null>(null);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [productSearchQuery, setProductSearchQuery] = useState("");
  const [productActionLoading, setProductActionLoading] = useState<string | null>(null);
  const [selectedCatalogProductIds, setSelectedCatalogProductIds] = useState<string[]>([]);
  const [promoDiscountPercent, setPromoDiscountPercent] = useState<string>("");
  const [promoExpiresAt, setPromoExpiresAt] = useState<string>("");
  const [isBatchSubmitting, setIsBatchSubmitting] = useState(false);
  const [deleteConfirmState, setDeleteConfirmState] = useState<{
    isOpen: boolean;
    collection: CollectionItem | null;
  }>({ isOpen: false, collection: null });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [colls, prods] = await Promise.all([
        adminApi.getCollections(),
        adminApi.getProducts(),
      ]);
      setCollections(colls);
      setAllProducts(prods);
      setLoadError(null);
    } catch (e) {
      setLoadError(getApiErrorMessage(e, "دریافت فهرست کالکشن‌ها ناموفق بود."));
    } finally {
      setIsLoading(false);
    }
  };

  const generateSlugFromName = (val: string) => {
    return val
      .trim()
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .replace(/[\s_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  };

  const handleOpenCreate = () => {
    setEditingCollection(null);
    setName("");
    setSlug("");
    setDescription("");
    setHeroBanner("");
    setPriority("10");
    setIsActive(true);
    setIsFormModalOpen(true);
  };

  const handleOpenEdit = (col: CollectionItem) => {
    setEditingCollection(col);
    setName(col.name || "");
    setSlug(col.slug || "");
    setDescription(col.description || "");
    setHeroBanner(col.hero_banner || col.image_url || (col as any).seo_metadata?.hero_banner || "");
    setPriority(String(col.priority ?? 0));
    setIsActive(col.is_active !== false);
    setIsFormModalOpen(true);
  };

  const handleSaveCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("نام کالکشن الزامی است.");
      return;
    }
    const cleanSlug = slug.trim() || generateSlugFromName(name) || `col-${Date.now().toString(36)}`;

    setIsSubmitting(true);
    try {
      const existingMeta = editingCollection?.seo_metadata || {};
      const payload: any = {
        name: name.trim(),
        slug: cleanSlug,
        description: description.trim(),
        priority: parseInt(priority, 10) || 0,
        is_active: isActive,
        seo_metadata: {
          ...existingMeta,
          hero_banner: heroBanner.trim(),
        },
      };

      if (heroBanner.trim()) {
        payload.hero_banner = heroBanner.trim();
      }

      if (editingCollection) {
        await adminApi.updateCollection(editingCollection.id, payload);
        toast.success(`کالکشن «${name}» با موفقیت بروزرسانی شد.`);
      } else {
        await adminApi.createCollection(payload);
        toast.success(`کالکشن جدید «${name}» با موفقیت اضافه گردید.`);
      }

      setIsFormModalOpen(false);
      await loadData();
    } catch (err) {
      console.error("Failed to save collection:", err);
      toast.error(getApiErrorMessage(err, "خطا در ثبت اطلاعات کالکشن"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteCollection = (col: CollectionItem) => {
    setDeleteConfirmState({ isOpen: true, collection: col });
  };

  const executeDeleteCollection = async () => {
    if (!deleteConfirmState.collection) return;
    const col = deleteConfirmState.collection;
    try {
      setCollections((prev) => prev.filter((c) => c.id !== col.id));
      await adminApi.deleteCollection(col.id);
      toast.success(`کالکشن «${col.name}» با موفقیت حذف گردید.`);
      if (selectedCollectionForProducts?.id === col.id) {
        setIsProductModalOpen(false);
        setSelectedCollectionForProducts(null);
      }
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در حذف کالکشن"));
      await loadData();
    }
  };

  // --- Product Attachment & Promotional Discount Handlers ---
  const handleOpenProductManager = async (col: CollectionItem) => {
    setSelectedCollectionForProducts(col);
    setIsProductModalOpen(true);
    setProductSearchQuery("");
    setSelectedCatalogProductIds([]);
    setPromoDiscountPercent("");
    setPromoExpiresAt("");
    // Refresh collection to have latest products
    try {
      const fresh = await adminApi.getCollection(col.slug || col.id);
      if (fresh) {
        setSelectedCollectionForProducts(fresh);
        setCollections((prev) => prev.map((c) => (c.id === fresh.id ? fresh : c)));
      }
    } catch {
      // Keep existing
    }
  };

  const setExpiryPresetDays = (days: number) => {
    const target = new Date();
    target.setDate(target.getDate() + days);
    target.setHours(23, 59, 0, 0);
    const yyyy = target.getFullYear();
    const mm = String(target.getMonth() + 1).padStart(2, "0");
    const dd = String(target.getDate()).padStart(2, "0");
    const hh = String(target.getHours()).padStart(2, "0");
    const min = String(target.getMinutes()).padStart(2, "0");
    setPromoExpiresAt(`${yyyy}-${mm}-${dd}T${hh}:${min}`);
  };

  const handleToggleSelectCatalogProduct = (productId: string) => {
    setSelectedCatalogProductIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  };

  const handleSelectAllVisibleCatalogProducts = () => {
    const visibleIds = availableCatalogProducts.map((p) => String(p.id));
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedCatalogProductIds.includes(id));
    if (allSelected) {
      setSelectedCatalogProductIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedCatalogProductIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleClearCatalogSelection = () => {
    setSelectedCatalogProductIds([]);
  };

  const handleBatchAddProducts = async () => {
    if (!selectedCollectionForProducts) return;
    if (selectedCatalogProductIds.length === 0) {
      toast.error("لطفاً حداقل یک محصول را از لیست کاتالوگ انتخاب کنید.");
      return;
    }

    const pct = promoDiscountPercent.trim() ? parseInt(promoDiscountPercent, 10) : 0;
    if (isNaN(pct) || pct < 0 || pct > 99) {
      toast.error("درصد تخفیف باید عددی بین ۰ تا ۹۹ باشد.");
      return;
    }

    let isoExpiry: string | null = null;
    if (pct > 0) {
      if (!promoExpiresAt) {
        toast.error("در صورت تعیین درصد تخفیف، تعیین تاریخ انقضای تخفیف الزامی است.");
        return;
      }
      const expDate = new Date(promoExpiresAt);
      if (isNaN(expDate.getTime()) || expDate.getTime() <= Date.now()) {
        toast.error("تاریخ انقضای تخفیف باید در آینده باشد.");
        return;
      }
      isoExpiry = expDate.toISOString();
    }

    setIsBatchSubmitting(true);
    try {
      const res = await adminApi.batchAddProductsToCollection(
        selectedCollectionForProducts.id,
        {
          product_ids: selectedCatalogProductIds,
          discount_percent: pct,
          expires_at: isoExpiry,
        }
      );

      toast.success(
        pct > 0
          ? `تخفیف ${pct}٪ با موفقیت روی ${res.discounted_count ?? selectedCatalogProductIds.length} محصول اعمال و به کالکشن متصل شد.`
          : `محصولات با موفقیت به کالکشن متصل شدند (تخفیف کالکشن روی آن‌ها پاکسازی شد).`
      );

      setSelectedCatalogProductIds([]);

      // Refresh collection & products
      const [freshCol, freshProds] = await Promise.all([
        adminApi.getCollection(selectedCollectionForProducts.slug || selectedCollectionForProducts.id),
        adminApi.getProducts(),
      ]);
      if (freshCol) {
        setSelectedCollectionForProducts(freshCol);
        setCollections((prev) => prev.map((c) => (c.id === freshCol.id ? freshCol : c)));
      }
      if (freshProds) {
        setAllProducts(freshProds);
      }
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در اعمال تخفیف و افزودن گروهی به کالکشن"));
    } finally {
      setIsBatchSubmitting(false);
    }
  };

  const handleAddProduct = async (productId: string) => {
    if (!selectedCollectionForProducts) return;
    setProductActionLoading(productId);
    try {
      const pct = promoDiscountPercent.trim() ? parseInt(promoDiscountPercent, 10) : 0;
      let isoExpiry: string | null = null;
      if (pct > 0) {
        if (!promoExpiresAt) {
          toast.error("در صورت تعیین درصد تخفیف، تعیین تاریخ انقضای تخفیف الزامی است.");
          setProductActionLoading(null);
          return;
        }
        const expDate = new Date(promoExpiresAt);
        if (isNaN(expDate.getTime()) || expDate.getTime() <= Date.now()) {
          toast.error("تاریخ انقضای تخفیف باید در آینده باشد.");
          setProductActionLoading(null);
          return;
        }
        isoExpiry = expDate.toISOString();
      }

      await adminApi.batchAddProductsToCollection(
        selectedCollectionForProducts.id,
        {
          product_ids: [productId],
          discount_percent: pct,
          expires_at: isoExpiry,
        }
      );
      toast.success(pct > 0 ? `محصول با تخفیف ${pct}٪ به کالکشن افزوده شد.` : "محصول به کالکشن افزوده شد.");

      // Refresh data
      const [freshCol, freshProds] = await Promise.all([
        adminApi.getCollection(selectedCollectionForProducts.slug || selectedCollectionForProducts.id),
        adminApi.getProducts(),
      ]);
      if (freshCol) {
        setSelectedCollectionForProducts(freshCol);
        setCollections((prev) => prev.map((c) => (c.id === freshCol.id ? freshCol : c)));
      }
      if (freshProds) {
        setAllProducts(freshProds);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در افزودن محصول به کالکشن"));
    } finally {
      setProductActionLoading(null);
    }
  };

  const handleRemoveProduct = async (productId: string) => {
    if (!selectedCollectionForProducts) return;
    setProductActionLoading(productId);
    try {
      await adminApi.removeProductFromCollection(selectedCollectionForProducts.id, productId);
      toast.success("محصول از کالکشن حذف شد (تخفیف پروموشن آن در صورت وجود بازگردانی شد).");

      // Refresh data
      const [freshCol, freshProds] = await Promise.all([
        adminApi.getCollection(selectedCollectionForProducts.slug || selectedCollectionForProducts.id),
        adminApi.getProducts(),
      ]);
      if (freshCol) {
        setSelectedCollectionForProducts(freshCol);
        setCollections((prev) => prev.map((c) => (c.id === freshCol.id ? freshCol : c)));
      }
      if (freshProds) {
        setAllProducts(freshProds);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در حذف محصول از کالکشن"));
    } finally {
      setProductActionLoading(null);
    }
  };

  // Filtered Collections
  const filteredCollections = useMemo(() => {
    return collections.filter((c) => {
      const query = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !query ||
        (c.name || "").toLowerCase().includes(query) ||
        (c.slug || "").toLowerCase().includes(query) ||
        (c.description || "").toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" && c.is_active !== false) ||
        (statusFilter === "inactive" && c.is_active === false);

      return matchesSearch && matchesStatus;
    });
  }, [collections, searchQuery, statusFilter]);

  // Products available to add into the selected collection
  const availableCatalogProducts = useMemo(() => {
    if (!selectedCollectionForProducts) return [];
    const attachedIds = new Set(
      (selectedCollectionForProducts.products || []).map((p: any) => String(p.id))
    );
    const query = productSearchQuery.toLowerCase().trim();

    return allProducts.filter((p) => {
      const matchesSearch =
        !query ||
        (p.name || p.title || "").toLowerCase().includes(query) ||
        (p.category || "").toLowerCase().includes(query);
      return matchesSearch;
    });
  }, [allProducts, selectedCollectionForProducts, productSearchQuery]);

  const totalProductsInAllCollections = useMemo(() => {
    return collections.reduce((sum, c) => sum + (c.products?.length || 0), 0);
  }, [collections]);

  return (
    <div className="space-y-8" dir="rtl">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground flex items-center gap-3">
            <Sparkles aria-hidden="true" className="w-8 h-8 text-primary" />
            مدیریت کالکشن‌ها و مناسبت‌های ویژه
          </h1>
          <p className="text-xs md:text-sm text-muted-foreground mt-1">
            ایجاد و مدیریت کالکشن‌های تخفیف و ایونت‌های فصلی برای نمایش در پایین صفحه اصلی و تعیین محصولات موجود هر کالکشن.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            aria-label="بروزرسانی داده‌ها"
            onClick={loadData}
            variant="outline"
            size="sm"
            disabled={isLoading}
            className="h-11 px-3 rounded-xl border-border bg-muted hover:bg-accent text-foreground disabled:opacity-50 disabled:cursor-not-allowed"
            title="بروزرسانی داده‌ها"
          >
            <RefreshCw aria-hidden="true" className={cn("w-4 h-4", isLoading && "animate-spin")} />
          </Button>

          <Button
            type="button"
            onClick={handleOpenCreate}
            className="h-11 px-5 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover font-bold text-xs flex items-center gap-2"
          >
            <Plus aria-hidden="true" className="w-4 h-4" />
            افزودن کالکشن جدید
          </Button>
        </div>
      </div>

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-2xl p-5 space-y-2 relative overflow-hidden">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-bold">کل کالکشن‌های سیستم</span>
            <Layers aria-hidden="true" className="w-4 h-4 text-primary" />
          </div>
          <div className="text-2xl font-bold text-foreground">
            {collections.length.toLocaleString("fa-IR")}{" "}
            <span className="text-xs font-normal text-muted-foreground">کالکشن</span>
          </div>
          <span className="text-[11px] text-muted-foreground block">
            نمایش‌داده‌شده در کاتالوگ و روت‌های فروشگاه
          </span>
        </div>

        <div className="bg-card border border-emerald-200 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-bold">کالکشن‌های فعال صفحه اصلی</span>
            <CheckCircle2 aria-hidden="true" className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-bold text-emerald-700">
            {collections.filter((c) => c.is_active !== false).length.toLocaleString("fa-IR")}{" "}
            <span className="text-xs font-normal text-muted-foreground">فعال</span>
          </div>
          <span className="text-[11px] text-muted-foreground block">
            بر اساس بازه زمانی انتشار و وضعیت فعال
          </span>
        </div>

        <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-bold">مجموع محصولات متصل</span>
            <ShoppingBag aria-hidden="true" className="w-4 h-4 text-primary" />
          </div>
          <div className="text-2xl font-bold text-foreground">
            {totalProductsInAllCollections.toLocaleString("fa-IR")}{" "}
            <span className="text-xs font-normal text-muted-foreground">قلم لباس</span>
          </div>
          <span className="text-[11px] text-muted-foreground block">
            محصولات منتخب تخصیص‌یافته به مجموعه‌ها
          </span>
        </div>
      </div>

      {/* Control Bar: Search & Status Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3 bg-card border border-input rounded-2xl px-4 min-h-11 w-full sm:max-w-md focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
          <Search aria-hidden="true" className="w-4 h-4 text-muted-foreground shrink-0" />
          <input
            type="search"
            aria-label="جستجوی کالکشن"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجوی کالکشن بر اساس نام یا نامک..."
            className="flex-1 h-11 bg-transparent border-none outline-none text-foreground text-xs placeholder:text-muted-foreground"
          />
        </div>

        <div role="group" aria-label="فیلتر وضعیت کالکشن" className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto">
          <button
            type="button"
            aria-pressed={statusFilter === "all"}
            onClick={() => setStatusFilter("all")}
            className={cn(
              "min-h-11 px-3 rounded-xl text-xs font-bold transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              statusFilter === "all"
                ? "bg-primary text-primary-foreground font-bold"
                : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            همه ({collections.length.toLocaleString("fa-IR")})
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === "active"}
            onClick={() => setStatusFilter("active")}
            className={cn(
              "min-h-11 px-3 rounded-xl text-xs font-bold transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              statusFilter === "active"
                ? "bg-emerald-50 text-emerald-700 font-bold border border-emerald-200"
                : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            فعال ({collections.filter((c) => c.is_active !== false).length.toLocaleString("fa-IR")})
          </button>
          <button
            type="button"
            aria-pressed={statusFilter === "inactive"}
            onClick={() => setStatusFilter("inactive")}
            className={cn(
              "min-h-11 px-3 rounded-xl text-xs font-bold transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              statusFilter === "inactive"
                ? "bg-amber-50 text-amber-700 font-bold border border-amber-200"
                : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            غیرفعال ({collections.filter((c) => c.is_active === false).length.toLocaleString("fa-IR")})
          </button>
        </div>
      </div>

      {/* Collections Table */}
 <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-end text-xs">
            <thead className="bg-card text-muted-foreground border-b border-border">
              <tr>
                <th scope="col" className="py-4 px-6 font-bold">کالکشن / تصویر بنر</th>
                <th scope="col" className="py-4 px-4 font-bold">نامک آدرس (URL)</th>
                <th scope="col" className="py-4 px-4 font-bold">تعداد محصولات</th>
                <th scope="col" className="py-4 px-4 font-bold">اولویت نمایش</th>
                <th scope="col" className="py-4 px-4 font-bold">وضعیت</th>
                <th scope="col" className="py-4 px-6 font-bold text-start">مدیریت و عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                [0, 1, 2, 3].map((row) => (
                  <tr key={row} aria-hidden="true">
                    {[0, 1, 2, 3, 4, 5].map((cell) => (
                      <td key={cell} className="py-5 px-4">
                        <div className="h-4 rounded-md bg-muted" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : loadError ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center">
                    <div role="alert" className="space-y-3">
                      <p className="text-sm font-bold text-foreground">دریافت فهرست کالکشن‌ها ناموفق بود</p>
                      <p className="text-xs text-muted-foreground">{loadError}</p>
                      <Button type="button" variant="outline" onClick={loadData} className="h-11 rounded-xl">
                        تلاش دوباره
                      </Button>
                    </div>
                  </td>
                </tr>
              ) : filteredCollections.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-muted-foreground">
                    {searchQuery.trim() || statusFilter !== "all"
                      ? "کالکشنی با این فیلترها پیدا نشد. عبارت جستجو را تغییر دهید یا فیلتر وضعیت را روی «همه» بگذارید."
                      : "هنوز کالکشنی ثبت نشده است. با دکمه «افزودن کالکشن جدید» اولین مجموعه را بسازید."}
                  </td>
                </tr>
              ) : (
                filteredCollections.map((col) => {
                  const bannerUrl = col.hero_banner || col.image_url || col.image || (col as any).seo_metadata?.hero_banner;
                  const prodCount = col.products?.length || 0;

                  return (
                    <tr key={col.id} className="hover:bg-accent/60 transition-colors">
                      {/* Name & Banner */}
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-14 h-14 rounded-xl overflow-hidden bg-muted border border-border shrink-0 relative flex items-center justify-center">
                            {bannerUrl ? (
                              <img
                                src={bannerUrl}
                                alt={col.name}
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).src = "/placeholder.webp";
                                }}
                              />
                            ) : (
                              <Sparkles aria-hidden="true" className="w-5 h-5 text-muted-foreground" />
                            )}
                          </div>
                          <div className="space-y-1 min-w-0">
                            <span className="font-bold text-foreground text-sm block truncate max-w-xs">
                              {col.name}
                            </span>
                            {col.description && (
                              <p className="text-[11px] text-muted-foreground truncate max-w-sm line-clamp-1">
                                {col.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Slug */}
                      <td className="py-4 px-4 font-mono text-[11px] text-muted-foreground" dir="ltr">
                        /collections/{col.slug}
                      </td>

                      {/* Products Count */}
                      <td className="py-4 px-4">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 font-bold text-xs">
                          <ShoppingBag aria-hidden="true" className="w-3.5 h-3.5" />
                          {prodCount.toLocaleString("fa-IR")} محصول
                        </span>
                      </td>

                      {/* Priority */}
                      <td className="py-4 px-4 text-foreground font-mono text-xs">
                        {Number(col.priority ?? 0).toLocaleString("fa-IR")}
                      </td>

                      {/* Status */}
                      <td className="py-4 px-4">
                        <span
                          className={cn(
                            "px-2.5 py-1 rounded-full text-[11px] font-bold border",
                            col.is_active !== false
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                          )}
                        >
                          {col.is_active !== false ? "فعال در سایت" : "غیرفعال"}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-6 text-start">
                        <div className="flex items-center justify-end gap-2">
                          {/* Manage Products Button */}
                          <Button
                            type="button"
                            aria-label={`انتخاب محصولات ${col.name}`}
                            onClick={() => handleOpenProductManager(col)}
                            size="sm"
                            className="h-10 px-3 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover font-bold text-[11px] flex items-center gap-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Package aria-hidden="true" className="w-3.5 h-3.5" />
                            انتخاب محصولات ({prodCount.toLocaleString("fa-IR")})
                          </Button>

                          {/* View in Store */}
                          <Button
                            asChild
                            variant="ghost"
                            size="sm"
                            className="h-10 w-10 p-0 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            title="مشاهده در سایت"
                          >
                            <Link
                              href={`/collections/${col.slug || col.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`مشاهده کالکشن ${col.name} در سایت`}
                            >
                              <ExternalLink aria-hidden="true" className="w-3.5 h-3.5" />
                            </Link>
                          </Button>

                          {/* Edit */}
                          <Button
                            type="button"
                            onClick={() => handleOpenEdit(col)}
                            variant="ghost"
                            size="sm"
                            className="h-10 w-10 p-0 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            aria-label={`ویرایش کالکشن ${col.name}`}
                            title="ویرایش مشخصات"
                          >
                            <Pencil aria-hidden="true" className="w-3.5 h-3.5" />
                          </Button>

                          {/* Delete */}
                          <Button
                            type="button"
                            onClick={() => handleDeleteCollection(col)}
                            variant="ghost"
                            size="sm"
                            className="h-10 w-10 p-0 text-muted-foreground hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            aria-label={`حذف کالکشن ${col.name}`}
                            title="حذف کالکشن"
                          >
                            <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* --- Collection Create / Edit Modal --- */}
      <Dialog open={isFormModalOpen} onOpenChange={setIsFormModalOpen}>
        <DialogContent
          className="w-[95vw] sm:max-w-3xl md:max-w-4xl md:p-8 max-h-[90vh] overflow-y-auto"
          dir="rtl"
        >
          <DialogHeader>
            <DialogTitle aria-hidden="true" className="text-xl font-bold flex items-center gap-2">
              <Sparkles aria-hidden="true" className="w-5 h-5 text-amber-700" />
              {editingCollection ? "ویرایش مشخصات کالکشن" : "ایجاد کالکشن مناسبتی / تخفیفی جدید"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveCollection} className="space-y-5 mt-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-foreground">نام کالکشن</label>
                <Input
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!editingCollection && !slug) {
                      setSlug(generateSlugFromName(e.target.value));
                    }
                  }}
                  placeholder="مثال: فروش ویژه زمستانه یا کالکشن نوروز"
                  required
                  className="bg-card border-border h-11 text-xs text-foreground rounded-xl"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-foreground">نامک انگلیسی (Slug برای URL)</label>
                <Input
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="winter-sale"
                  required
                  className="bg-card border-border h-11 text-xs text-foreground rounded-xl font-mono"
                  dir="ltr"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-foreground">توضیحات کالکشن (نمایش در هدر رویداد)</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="توضیح کوتاه درباره تم کالکشن، تخفیف‌ها یا جزئیات لباس‌ها..."
                rows={3}
                className="w-full bg-card border border-border text-foreground rounded-xl p-3 text-xs outline-none focus:border-ring resize-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            {/* Banner Image Uploader */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-foreground">بنر یا تصویر کاور کالکشن</label>
              <MediaUploader
                value={heroBanner}
                onChange={(url) => setHeroBanner(url)}
                label="آپلود یا درج لینک تصویر بنر کالکشن"
                aspectRatio="collection"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-foreground">اولویت نمایش (Priority)</label>
                <Input
                  type="number"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  placeholder="10"
                  className="bg-card border-border h-11 text-xs text-foreground rounded-xl font-mono"
                  dir="ltr"
                />
                <span className="text-[11px] text-muted-foreground">
                  عدد بالاتر در ابتدای اسلایدر و لیست صفحه اصلی نشان داده می‌شود.
                </span>
              </div>

              <div className="space-y-1.5 flex flex-col justify-center">
                <label className="text-xs font-bold text-foreground mb-2">وضعیت انتشار</label>
                <button
                  type="button"
                  onClick={() => setIsActive(!isActive)}
                  className={cn(
                    "flex items-center justify-between p-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer",
                    isActive
                      ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                      : "bg-muted border-border text-muted-foreground"
                  )}
                >
                  <span>{isActive ? "کالکشن فعال است (نمایش در سایت)" : "کالکشن غیرفعال (پیش‌نویس)"}</span>
                  <div
                    className={cn(
                      "w-4 h-4 rounded-full flex items-center justify-center border",
                      isActive ? "bg-emerald-500 border-emerald-200 text-foreground" : "border-input"
                    )}
                  >
                    {isActive && <Check aria-hidden="true" className="w-3 h-3" />}
                  </div>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
              <Button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                variant="outline"
                className="h-11 px-5 rounded-xl border-border text-xs text-muted-foreground hover:text-foreground"
              >
                انصراف
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="h-11 px-6 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover font-bold text-xs flex items-center gap-2"
              >
                {isSubmitting && <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />}
                {editingCollection ? "بروزرسانی کالکشن" : "ایجاد و ذخیره کالکشن"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* --- Dedicated Product Selection & Management Modal --- */}
      <Dialog open={isProductModalOpen} onOpenChange={setIsProductModalOpen}>
        <DialogContent
          className="w-[95vw] sm:max-w-6xl md:max-w-7xl md:p-8 max-h-[92vh] flex flex-col"
          dir="rtl"
        >
          <DialogHeader aria-hidden="true" className="border-b border-border pb-4 shrink-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                  <Package aria-hidden="true" className="w-5 h-5" />
                </div>
                <div>
                  <DialogTitle aria-hidden="true" className="text-lg md:text-xl font-bold text-foreground">
                    مدیریت و تخفیف‌گذاری محصولات کالکشن «{selectedCollectionForProducts?.name}»
                  </DialogTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    افزودن محصولات، تعیین درصد تخفیف پروموشن با تاریخ انقضا و مدیریت اقلام متصل به این کالکشن.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 font-bold shrink-0">
                  {(selectedCollectionForProducts?.products?.length || 0).toLocaleString("fa-IR")} محصول متصل
                </span>
                {selectedCatalogProductIds.length > 0 && (
                  <span className="text-xs px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-bold shrink-0">
                    {selectedCatalogProductIds.length.toLocaleString("fa-IR")} انتخاب شده
                  </span>
                )}
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-6 pt-4 pe-1">
            {/* 1. Batch Promotional Discount Configuration Card */}
            <div className="bg-card border border-border rounded-2xl p-4 md:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <Tag aria-hidden="true" className="w-4 h-4 text-amber-700" />
                  <h3 className="text-xs md:text-sm font-bold text-foreground">
                    تنظیمات تخفیف پروموشن کالکشن (Promotional Discount)
                  </h3>
                </div>
                <span className="text-[11px] text-muted-foreground bg-muted px-2.5 py-1 rounded-lg border border-border">
                  تخفیف‌های پروموشن کالکشن با کوپن‌های سبد خرید همپوشانی (Stack) ندارند
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Discount Percent */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <Percent aria-hidden="true" className="w-3.5 h-3.5 text-amber-700" />
                    درصد تخفیف پروموشن (۰ تا ۹۹)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={99}
                    placeholder="مثلاً ۲۰ (عدد ۰ برای بدون تخفیف)"
                    value={promoDiscountPercent}
                    onChange={(e) => setPromoDiscountPercent(e.target.value)}
                    className="h-10 bg-background border-border text-foreground rounded-xl text-xs font-mono"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    عدد ۰ باعث پاکسازی تخفیف قبلی کالکشن و بازگشت به قیمت پایه محصول می‌شود.
                  </p>
                </div>

                {/* Expiry Date */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <Clock aria-hidden="true" className="w-3.5 h-3.5 text-amber-700" />
                    تاریخ و ساعت انقضای تخفیف
                    {parseInt(promoDiscountPercent || "0", 10) > 0 && (
                      <span className="text-destructive text-[11px] font-normal">(الزامی در صورت تخفیف)</span>
                    )}
                  </label>
                  <Input
                    type="datetime-local"
                    value={promoExpiresAt}
                    onChange={(e) => setPromoExpiresAt(e.target.value)}
                    className="h-10 bg-background border-border text-foreground rounded-xl text-xs font-mono"
                  />
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                    <span className="text-[11px] text-muted-foreground">پیش‌تنظیم سریع:</span>
                    <button
                      type="button"
                      onClick={() => setExpiryPresetDays(3)}
                      className="text-[11px] px-2 py-0.5 rounded-lg bg-muted hover:bg-accent text-foreground transition-colors"
                    >
                      +۳ روز
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpiryPresetDays(7)}
                      className="text-[11px] px-2 py-0.5 rounded-lg bg-muted hover:bg-accent text-foreground transition-colors"
                    >
                      +۷ روز
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpiryPresetDays(14)}
                      className="text-[11px] px-2 py-0.5 rounded-lg bg-muted hover:bg-accent text-foreground transition-colors"
                    >
                      +۱۴ روز
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpiryPresetDays(30)}
                      className="text-[11px] px-2 py-0.5 rounded-lg bg-muted hover:bg-accent text-foreground transition-colors"
                    >
                      +۳۰ روز
                    </button>
                    {promoExpiresAt && (
                      <button
                        type="button"
                        onClick={() => setPromoExpiresAt("")}
                        className="text-[11px] px-2 py-0.5 rounded-lg text-destructive hover:bg-destructive/10 transition-colors"
                      >
                        پاکسازی
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Warning Notice & Batch Action Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-border">
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <AlertCircle aria-hidden="true" className="w-4 h-4 text-primary shrink-0" />
                  <span>
                    محصولاتی که دارای تخفیف کمپین سراسری هستند، ابتدا باید از کمپین خارج شوند.
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {selectedCatalogProductIds.length > 0 && (
                    <Button
                      type="button"
                      onClick={handleClearCatalogSelection}
                      variant="ghost"
                      size="sm"
                      className="h-9 px-3 rounded-xl text-muted-foreground hover:text-foreground text-xs"
                    >
                      لغو انتخاب‌ها
                    </Button>
                  )}
                  <Button
                    type="button"
                    onClick={handleBatchAddProducts}
                    disabled={isBatchSubmitting || selectedCatalogProductIds.length === 0}
                    className="h-10 px-5 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover font-bold text-xs flex items-center gap-2 disabled:opacity-50"
                  >
                    {isBatchSubmitting ? (
                      <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles aria-hidden="true" className="w-4 h-4" />
                    )}
                    {selectedCatalogProductIds.length > 0
                      ? `اعمال و اتصال (${selectedCatalogProductIds.length.toLocaleString("fa-IR")}) محصول انتخابی`
                      : "محصولی انتخاب نشده است"}
                  </Button>
                </div>
              </div>
            </div>

            {/* 2. Currently Attached Products Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-foreground flex items-center gap-2">
                  <CheckCircle2 aria-hidden="true" className="w-4 h-4 text-emerald-700" />
                  محصولات حاضر در این کالکشن ({selectedCollectionForProducts?.products?.length || 0})
                </h3>
              </div>

              {(!selectedCollectionForProducts?.products ||
                selectedCollectionForProducts.products.length === 0) ? (
                <div className="p-6 rounded-2xl bg-muted/50 border border-dashed border-border text-center space-y-1">
                  <ShoppingBag aria-hidden="true" className="w-8 h-8 text-muted-foreground mx-auto" />
                  <p className="text-xs text-muted-foreground font-bold">هنوز هیچ محصولی به این کالکشن متصل نشده است.</p>
                  <p className="text-[11px] text-muted-foreground">
                    از لیست کاتالوگ زیر محصول مورد نظر خود را انتخاب کرده و روی «اعمال و اتصال» یا «افزودن» کلیک کنید.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {selectedCollectionForProducts.products.map((item: any) => {
                    const itemImg = item.imageUrl || item.image_url || "/placeholder.webp";
                    const isRemoving = productActionLoading === String(item.id);
                    const hasActiveDiscount = Boolean(item.is_discount_active && (item.discount_percent || item.discount_price));

                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between p-3 rounded-2xl bg-card border border-border hover:border-primary/30 transition-colors text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={itemImg}
                            alt={item.title || item.name}
                            className="w-12 h-14 object-cover rounded-xl border border-border bg-muted shrink-0"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = "/placeholder.webp";
                            }}
                          />
                          <div className="min-w-0 space-y-1">
                            <span className="font-bold text-foreground block truncate">
                              {item.title || item.name}
                            </span>
                            
                            {hasActiveDiscount ? (
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[11px] text-emerald-700 font-mono font-bold">
                                    {formatPrice(item.discount_price || item.price)}
                                  </span>
                                  <span className="text-[11px] text-muted-foreground line-through font-mono">
                                    {formatPrice(item.price)}
                                  </span>
                                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                                    {item.discount_percent}٪
                                  </span>
                                </div>
                                {item.discount_expires_at && (
                                  <span className="text-[11px] text-muted-foreground block truncate" title={item.discount_expires_at}>
                                    انقضا: {formatShamsiDate(item.discount_expires_at, { mode: "full", withTime: true })}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] text-amber-700 font-mono">
                                  {formatPrice(item.price)}
                                </span>
                                <span className="text-[11px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                                  قیمت پایه
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveProduct(String(item.id))}
                          disabled={isRemoving}
                          className="p-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-xl transition-colors cursor-pointer shrink-0"
                          title="حذف از این کالکشن (تخفیف پروموشن بازگردانی می‌شود)"
                        >
                          {isRemoving ? (
                            <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin text-destructive" />
                          ) : (
                            <Trash2 aria-hidden="true" className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. Catalog Products Picker Section with Multi-select Checkboxes */}
            <div className="space-y-4 pt-4 border-t border-border">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold text-foreground flex items-center gap-2">
                      <Plus aria-hidden="true" className="w-4 h-4 text-amber-700" />
                      انتخاب از کاتالوگ محصولات فروشگاه
                    </h3>
                    <Button
                      type="button"
                      onClick={handleSelectAllVisibleCatalogProducts}
                      variant="outline"
                      size="sm"
                      className="h-7 px-2.5 rounded-lg border-border bg-muted hover:bg-accent text-foreground text-[11px]"
                    >
                      {availableCatalogProducts.length > 0 &&
                      availableCatalogProducts.every((p) => selectedCatalogProductIds.includes(String(p.id)))
                        ? "لغو انتخاب موارد این بخش"
                        : "انتخاب همه موارد این بخش"}
                    </Button>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    تیک محصولات مورد نظر خود را بزنید و سپس با دکمه بالایی به صورت گروهی تخفیف پروموشن اعمال کنید.
                  </span>
                </div>

                <div className="flex items-center gap-2 bg-card border border-border rounded-xl px-3 py-1.5 w-full sm:max-w-xs">
                  <Search aria-hidden="true" className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <input
                    type="text"
                    value={productSearchQuery}
                    onChange={(e) => setProductSearchQuery(e.target.value)}
                    placeholder="جستجو در نام محصول..."
                    className="bg-transparent border-none outline-none text-foreground text-xs w-full focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  {productSearchQuery && (
                    <button onClick={() => setProductSearchQuery("")} className="text-muted-foreground">
                      <X aria-hidden="true" className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {availableCatalogProducts.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-xs">
                  محصولی یافت نشد.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-80 overflow-y-auto pe-1">
                  {availableCatalogProducts.map((product) => {
                    const isAlreadyAttached = (selectedCollectionForProducts?.products || []).some(
                      (p: any) => String(p.id) === String(product.id)
                    );
                    const isSelected = selectedCatalogProductIds.includes(String(product.id));
                    const isAdding = productActionLoading === String(product.id);
                    const img = product.imageUrl || product.image_url || product.image || "/placeholder.webp";

                    return (
                      <div
                        key={product.id}
                        onClick={() => handleToggleSelectCatalogProduct(String(product.id))}
                        className={cn(
                          "flex items-center justify-between p-3 rounded-2xl border transition-colors text-xs cursor-pointer select-none",
                          isSelected
                            ? "bg-primary/5 border-primary/20 ring-1 ring-primary/30"
                            : isAlreadyAttached
                            ? "bg-emerald-50 border-emerald-200 opacity-90 hover:border-emerald-300"
                            : "bg-card border-border hover:border-primary/30"
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Selection Checkbox */}
                          <div
                            className={cn(
                              "w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 transition-colors",
                              isSelected
                                ? "bg-primary border-primary text-primary-foreground"
                                : "border-border bg-muted hover:border-primary/30"
                            )}
                          >
                            {isSelected && <Check aria-hidden="true" className="w-3.5 h-3.5 stroke-[3]" />}
                          </div>

                          <img
                            src={img}
                            alt={product.name || product.title}
                            className="w-12 h-14 object-cover rounded-xl border border-border bg-muted shrink-0"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = "/placeholder.webp";
                            }}
                          />
                          <div className="min-w-0 space-y-0.5">
                            <span className="font-bold text-foreground block truncate">
                              {product.name || product.title}
                            </span>
                            <span className="text-[11px] text-muted-foreground block truncate">
                              {product.category_name || product.category || "پوشاک"}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] text-amber-700 font-mono font-bold">
                                {formatPrice(product.price)}
                              </span>
                              {isAlreadyAttached && (
                                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                                  متصل
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div onClick={(e) => e.stopPropagation()}>
                          <Button
                            type="button"
                            onClick={() => handleAddProduct(String(product.id))}
                            disabled={isAdding}
                            size="sm"
                            className="h-8 px-3 rounded-xl bg-muted hover:bg-accent text-foreground hover:text-foreground text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            {isAdding ? (
                              <Loader2 aria-hidden="true" className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <>
                                <Plus aria-hidden="true" className="w-3.5 h-3.5 me-1" />
                                {isAlreadyAttached ? "بروزرسانی" : "افزودن"}
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-border flex justify-between items-center shrink-0">
            <span className="text-[11px] text-muted-foreground">
              تغییرات به صورت آنی در سرور ذخیره می‌شوند.
            </span>
            <Button
              onClick={() => setIsProductModalOpen(false)}
              className="h-10 px-6 rounded-xl bg-primary text-primary-foreground font-bold text-xs hover:bg-primary-hover"
            >
              اتمام و بستن پنجره
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteConfirmState.isOpen}
        onOpenChange={(open) => setDeleteConfirmState((prev) => ({ ...prev, isOpen: open }))}
        title="حذف کالکشن"
        description={`آیا از حذف کامل کالکشن «${deleteConfirmState.collection?.name || ""}» اطمینان دارید؟ این عملیات غیرقابل بازگشت است.`}
        confirmText="حذف کالکشن"
        cancelText="انصراف"
        variant="destructive"
        onConfirm={executeDeleteCollection}
      />
    </div>
  );
}
