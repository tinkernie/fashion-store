"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import {
  Sparkles,
  Layers,
  Boxes,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Search,
  Loader2,
  Check,
  AlertCircle,
  X,
  ExternalLink,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminApi } from "@/lib/admin-api";
import { formatPrice } from "@/lib/price-utils";
import { toast } from "sonner";
import { getApiErrorMessage } from "@/lib/error-utils";

interface ProductRelationsManagerProps {
  isOpen: boolean;
  onClose: () => void;
  product: any | null;
  allProducts: any[];
  onSaved?: () => void;
}

interface RelationItem {
  id: string;
  title: string;
  name?: string;
  price?: number | string;
  image_url?: string;
  imageUrl?: string;
  images?: string[];
  category?: string;
  category_name?: string;
  position?: number;
  is_manual_pin?: boolean;
}

export default function ProductRelationsManager({
  isOpen,
  onClose,
  product,
  allProducts,
  onSaved,
}: ProductRelationsManagerProps) {
  const [activeTab, setActiveTab] = useState<"complete_look" | "suggested" | "set_items">("complete_look");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isAutoFilling, setIsAutoFilling] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Complete the Look State (Max 6)
  const [lookItems, setLookItems] = useState<RelationItem[]>([]);
  // Suggested Related State (Max 8)
  const [relatedItems, setRelatedItems] = useState<RelationItem[]>([]);
  // Set Items State (bidirectional look links, Max 8)
  const [setItems, setSetItems] = useState<RelationItem[]>([]);

  // Search filter for available products
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (isOpen && product?.id) {
      loadRelations();
    } else {
      setLookItems([]);
      setRelatedItems([]);
      setSetItems([]);
      setSearchQuery("");
      setLoadError(null);
    }
  }, [isOpen, product?.id]);

  const loadRelations = async () => {
    if (!product?.id) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const [lookRes, relRes, setRes] = await Promise.allSettled([
        adminApi.getCompleteLook(product.id),
        adminApi.getRelatedProducts(product.id),
        adminApi.getSetItems(product.id),
      ]);

      const failed = [lookRes, relRes, setRes].filter((r) => r.status === "rejected") as PromiseRejectedResult[];
      if (failed.length > 0) {
        setLoadError(
          getApiErrorMessage(failed[0].reason, `دریافت ${failed.length === 3 ? "اطلاعات این بخش" : "بخشی از اطلاعات"} ناموفق بود.`)
        );
      }

      if (lookRes.status === "fulfilled") {
        setLookItems(lookRes.value || []);
      }
      if (relRes.status === "fulfilled") {
        // Only keep items that are not the current product
        const filtered = (relRes.value || []).filter(
          (item: any) => String(item.id) !== String(product.id)
        );
        setRelatedItems(filtered);
      }
      if (setRes.status === "fulfilled") {
        setSetItems(
          (setRes.value || [])
            .filter((item) => String(item.id) !== String(product.id))
            .map((item) => ({
              id: String(item.id),
              title: item.title || item.name || "",
              price: item.price,
              image_url: item.main_image || item.thumbnail || undefined,
            }))
        );
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در دریافت لیست محصولات مرتبط."));
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddLookItem = (candidate: any) => {
    if (lookItems.length >= 6) {
      toast.error("حداکثر ۶ آیتم برای ست لباس (تکمیل استایل) مجاز است.");
      return;
    }
    if (lookItems.some((it) => String(it.id) === String(candidate.id))) {
      toast.warning("این محصول قبلاً به ست اضافه شده است.");
      return;
    }
    setLookItems((prev) => [
      ...prev,
      {
        id: candidate.id,
        title: candidate.title || candidate.name,
        price: candidate.price,
        image_url: candidate.image_url || candidate.imageUrl || (candidate.images && candidate.images[0]),
        category: candidate.category || candidate.category_name,
        position: prev.length,
        is_manual_pin: true,
      },
    ]);
  };

  const handleRemoveLookItem = async (candidateId: string) => {
    const previous = lookItems;
    setLookItems((prev) => prev.filter((it) => String(it.id) !== String(candidateId)));
    if (product?.id) {
      try {
        await adminApi.deleteCompleteLookItem(product.id, candidateId);
        toast.success("آیتم از ست لباس حذف شد.");
        if (onSaved) onSaved();
      } catch (err) {
        setLookItems(previous);
        toast.error(getApiErrorMessage(err, "خطا در حذف آیتم از ست"));
      }
    }
  };

  const handleMoveLook = (index: number, direction: "up" | "down") => {
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= lookItems.length) return;
    const updated = [...lookItems];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIdx, 0, moved);
    setLookItems(updated);
  };

  const handleSaveLook = async () => {
    if (!product?.id) return;
    setIsSaving(true);
    try {
      const targetIds = lookItems.slice(0, 6).map((item) => String(item.id));
      const positions = targetIds.map((_, i) => i);
      // An empty list is a valid payload: the server clears every pinned item.
      await adminApi.updateCompleteLook(product.id, targetIds, positions);
      toast.success(targetIds.length === 0 ? "ست لباس خالی شد و ذخیره شد." : "ست لباس ذخیره شد.");
      if (onSaved) onSaved();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در ذخیره ست لباس."));
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddRelatedItem = (candidate: any) => {
    if (relatedItems.length >= 8) {
      toast.error("حداکثر ۸ آیتم برای پیشنهادات مرتبط مجاز است.");
      return;
    }
    if (relatedItems.some((it) => String(it.id) === String(candidate.id))) {
      toast.warning("این محصول قبلاً در پیشنهادات وجود دارد.");
      return;
    }
    setRelatedItems((prev) => [
      ...prev,
      {
        id: candidate.id,
        title: candidate.title || candidate.name,
        price: candidate.price,
        image_url: candidate.image_url || candidate.imageUrl || (candidate.images && candidate.images[0]),
        category: candidate.category || candidate.category_name,
        position: prev.length,
        is_manual_pin: true,
      },
    ]);
  };

  const handleRemoveRelatedItem = async (candidateId: string) => {
    const previous = relatedItems;
    setRelatedItems((prev) => prev.filter((it) => String(it.id) !== String(candidateId)));
    if (product?.id) {
      try {
        await adminApi.deleteRelatedItem(product.id, candidateId);
        toast.success("آیتم از پیشنهادات مرتبط حذف شد.");
        if (onSaved) onSaved();
      } catch (err) {
        setRelatedItems(previous);
        toast.error(getApiErrorMessage(err, "خطا در حذف آیتم از پیشنهادات"));
      }
    }
  };

  const handleMoveRelated = (index: number, direction: "up" | "down") => {
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= relatedItems.length) return;
    const updated = [...relatedItems];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIdx, 0, moved);
    setRelatedItems(updated);
  };

  const handleSaveRelated = async () => {
    if (!product?.id) return;
    setIsSaving(true);
    try {
      const targetIds = relatedItems.slice(0, 8).map((item) => String(item.id));
      const positions = targetIds.map((_, i) => i);
      // An empty list is a valid payload: the server clears every pinned item.
      await adminApi.updateRelatedProducts(product.id, targetIds, positions);
      toast.success(targetIds.length === 0 ? "پیشنهادات مرتبط خالی شد و ذخیره شد." : "پیشنهادات مرتبط ذخیره شد.");
      if (onSaved) onSaved();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در ذخیره محصولات مرتبط."));
    } finally {
      setIsSaving(false);
    }
  };

  const handleAutoFillRelated = async () => {
    if (!product?.id) return;
    setIsAutoFilling(true);
    try {
      const res = await adminApi.autoFillRelatedProducts(product.id, 8);
      toast.success(res.message || "پیشنهادهای خودکار برای محصولات مرتبط اضافه شدند.");
      await loadRelations();
      if (onSaved) onSaved();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در تکمیل خودکار پیشنهادات مرتبط."));
    } finally {
      setIsAutoFilling(false);
    }
  };

  const handleAddSetItem = (candidate: RelationItem) => {
    if (setItems.length >= 8) {
      toast.error("حداکثر ۸ قلم برای اقلام تصویر مجاز است.");
      return;
    }
    if (setItems.some((it) => String(it.id) === String(candidate.id))) {
      toast.warning("این محصول قبلاً به اقلام تصویر اضافه شده است.");
      return;
    }
    setSetItems((prev) => [
      ...prev,
      {
        id: String(candidate.id),
        title: candidate.title || candidate.name || "",
        price: candidate.price,
        image_url: candidate.image_url || candidate.imageUrl || candidate.images?.[0],
      },
    ]);
  };

  const handleMoveSetItem = (index: number, direction: "up" | "down") => {
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= setItems.length) return;
    const updated = [...setItems];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIdx, 0, moved);
    setSetItems(updated);
  };

  const handleSaveSetItems = async () => {
    if (!product?.id) return;
    setIsSaving(true);
    try {
      const payload = setItems.map((item, index) => ({
        product_id: String(item.id),
        sort_order: index,
      }));
      const saved = await adminApi.updateSetItems(product.id, payload);
      // Server returns the admin shape without images; keep local thumbnails, adopt server order.
      const byId = new Map(setItems.map((it) => [String(it.id), it]));
      setSetItems(
        saved.map((item) => {
          const id = String(item.product_id || item.id);
          return (
            byId.get(id) || {
              id,
              title: item.title || item.name || "",
              image_url: item.main_image || item.thumbnail || undefined,
            }
          );
        })
      );
      toast.success("اقلام تصویر ذخیره شد.");
      if (onSaved) onSaved();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در ذخیره اقلام تصویر."));
    } finally {
      setIsSaving(false);
    }
  };

  const activeItems =
    activeTab === "complete_look" ? lookItems : activeTab === "suggested" ? relatedItems : setItems;

  // Candidates list excluding current product and items already in current tab
  const activeIds = new Set(activeItems.map((it) => String(it.id)));
  if (product?.id) activeIds.add(String(product.id));

  const filteredCandidates = allProducts.filter((p) => {
    if (activeIds.has(String(p.id))) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const titleMatch = (p.title || p.name || "").toLowerCase().includes(q);
    const catMatch = (p.category || p.category_name || "").toLowerCase().includes(q);
    const slugMatch = (p.slug || "").toLowerCase().includes(q);
    return titleMatch || catMatch || slugMatch;
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="w-[95vw] sm:max-w-5xl md:max-w-6xl max-h-[90vh] flex flex-col p-0 overflow-hidden"
        dir="rtl"
      >
        {/* Modal Header */}
        <DialogHeader className="p-6 border-b border-border bg-muted/50">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="p-2.5 rounded-xl bg-primary/10 text-primary shrink-0" aria-hidden="true">
                <Sparkles className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <DialogTitle className="text-lg sm:text-xl font-bold text-foreground">
                  مدیریت ست لباس و محصولات مرتبط
                </DialogTitle>
                <p className="text-xs text-muted-foreground mt-1 truncate">
                  محصول مبدا: <span className="text-foreground font-medium">{product?.title || product?.name}</span>
                </p>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-1.5 bg-muted border border-border p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab("complete_look")}
                aria-pressed={activeTab === "complete_look"}
                className={`min-h-10 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  activeTab === "complete_look"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                تکمیل استایل (ست)
                <span className={`text-[11px] px-1.5 py-0.2 rounded-full ${activeTab === "complete_look" ? "bg-primary-foreground/20" : "bg-background"}`}>
                  {lookItems.length}/۶
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("suggested")}
                aria-pressed={activeTab === "suggested"}
                className={`min-h-10 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  activeTab === "suggested"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                محصولات مرتبط
                <span className={`text-[11px] px-1.5 py-0.2 rounded-full ${activeTab === "suggested" ? "bg-primary-foreground/20" : "bg-background"}`}>
                  {relatedItems.length}/۸
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("set_items")}
                aria-pressed={activeTab === "set_items"}
                className={`min-h-10 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  activeTab === "set_items"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Boxes className="w-3.5 h-3.5" aria-hidden="true" />
                اقلام تصویر
                <span className={`text-[11px] px-1.5 py-0.2 rounded-full ${activeTab === "set_items" ? "bg-primary-foreground/20" : "bg-background"}`}>
                  {setItems.length}/۸
                </span>
              </button>
            </div>
          </div>
        </DialogHeader>

        {/* Modal Body */}
        {isLoading ? (
          <div className="flex-1 flex flex-col items-center justify-center p-16 space-y-3" role="status">
            <Loader2 className="w-8 h-8 animate-spin text-primary" aria-hidden="true" />
            <p className="text-xs text-muted-foreground">در حال بارگذاری اطلاعات ست‌ها و پیشنهادات...</p>
          </div>
        ) : loadError ? (
          <div className="flex-1 flex flex-col items-center justify-center p-16 gap-3 text-center">
            <AlertCircle className="w-8 h-8 text-destructive" aria-hidden="true" />
            <p className="text-xs font-bold text-destructive">{loadError}</p>
            <Button type="button" variant="outline" onClick={loadRelations} className="h-11 px-4 rounded-xl text-xs font-bold">
              تلاش دوباره
            </Button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Tab Descriptions & Guidelines */}
            {activeTab === "complete_look" ? (
              <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 flex items-start gap-3">
                <Sparkles className="w-4 h-4 text-primary mt-0.5 shrink-0" aria-hidden="true" />
                <div className="text-xs text-primary leading-relaxed">
                  <p className="font-bold text-primary">بخش تکمیل استایل (Complete the Look):</p>
                  این آیتم‌ها به عنوان یک ست هماهنگ (مانند کفش، کیف، شلوار یا اکسسوری مکمل) روی صفحه محصول نمایش داده می‌شوند.
                  حداکثر سقف مجاز <strong className="text-foreground">۶ قلم کالا</strong> است.
                </div>
              </div>
            ) : activeTab === "suggested" ? (
              <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 flex items-start gap-3">
                <Layers className="w-4 h-4 text-primary mt-0.5 shrink-0" aria-hidden="true" />
                <div className="text-xs text-primary leading-relaxed">
                  <p className="font-bold text-primary">بخش پیشنهادات مرتبط (Suggested Products):</p>
                  آیتم‌های ذخیره‌شده در اسلایدر محصولات مشابه نمایش داده می‌شوند (حداکثر سقف <strong className="text-foreground">۸ قلم کالا</strong>). می‌توانید آیتم‌ها را دستی انتخاب نمایید یا با دکمه «تکمیل هوشمند پیشنهادها»، فضاهای خالی را با تحلیل هوشمند سیستم تکمیل کنید.
                </div>
              </div>
            ) : (
              <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 flex items-start gap-3">
                <Boxes className="w-4 h-4 text-primary mt-0.5 shrink-0" aria-hidden="true" />
                <div className="text-xs text-primary leading-relaxed">
                  <p className="font-bold text-primary">بخش اقلام تصویر (Set Items):</p>
                  این اقلام در بخش «اقلام همراه در تصویر» صفحه محصول نمایش داده می‌شوند. اتصال دوطرفه است؛ با افزودن یک محصول به این لیست، این محصول هم به لیست اقلام تصویر آن محصول اضافه می‌شود و با حذف آن، از هر دو طرف پاک می‌شود. حداکثر سقف مجاز <strong className="text-foreground">۸ قلم کالا</strong> است و محصول مقصد هم نباید پر باشد.
                </div>
              </div>
            )}

            {/* Current Pinned Items */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <span>آیتم‌های انتخاب‌شده</span>
                  <span className="text-xs text-muted-foreground font-normal">
                    (مرتب‌سازی از راست به چپ)
                  </span>
                </h3>
                <div className="flex items-center gap-2">
                  {activeTab === "suggested" && relatedItems.length < 8 && (
                    <button
                      type="button"
                      onClick={handleAutoFillRelated}
                      disabled={isAutoFilling || isLoading}
                      className="min-h-10 px-3 py-1.5 rounded-lg text-xs font-bold bg-primary/10 hover:bg-primary/15 text-primary border border-primary/20 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      title="پر کردن جاهای خالی اسلایدر با پیشنهادهای سیستم"
                    >
                      {isAutoFilling ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                      )}
                      <span>تکمیل خودکار پیشنهادها</span>
                    </button>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {activeTab === "complete_look"
                      ? `${lookItems.length} از ۶`
                      : activeTab === "suggested"
                        ? `${relatedItems.length} از ۸`
                        : `${setItems.length} از ۸`}
                  </span>
                </div>
              </div>

              {activeItems.length === 0 ? (
                <div className="border border-dashed border-border rounded-xl p-8 text-center text-xs text-muted-foreground">
                  هنوز هیچ کالایی به این بخش اضافه نشده است. از لیست زیر آیتم‌های مکمل را انتخاب کنید.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {activeItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="bg-muted border border-border rounded-xl p-3 flex items-center gap-3 relative group hover:border-primary/30 transition-colors"
                    >
                      {/* Position Badge */}
                      <span className="w-6 h-6 rounded-lg bg-background text-foreground text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                        {idx + 1}
                      </span>

                      {/* Image Thumbnail */}
                      <div className="w-12 h-14 rounded-lg bg-muted overflow-hidden relative shrink-0 border border-border">
                        {item.image_url || item.imageUrl ? (
                          <img
                            src={item.image_url || item.imageUrl}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[11px] text-muted-foreground">
                            بدون تصویر
                          </div>
                        )}
                      </div>

                      {/* Title & Price */}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-foreground truncate">{item.title}</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {item.price ? formatPrice(item.price) : "قیمت ثبت نشده"}
                        </p>
                        {item.category && (
                          <span className="text-[11px] text-muted-foreground font-medium">
                            {item.category}
                          </span>
                        )}
                      </div>

                      {/* Actions: Reorder & Remove */}
                      <div className="flex flex-col gap-1 shrink-0">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              activeTab === "complete_look"
                                ? handleMoveLook(idx, "up")
                                : activeTab === "suggested"
                                  ? handleMoveRelated(idx, "up")
                                  : handleMoveSetItem(idx, "up")
                            }
                            disabled={idx === 0}
                            aria-label={`انتقال ${item.title} به بالا`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-background hover:bg-accent disabled:opacity-30 text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              activeTab === "complete_look"
                                ? handleMoveLook(idx, "down")
                                : activeTab === "suggested"
                                  ? handleMoveRelated(idx, "down")
                                  : handleMoveSetItem(idx, "down")
                            }
                            disabled={idx === activeItems.length - 1}
                            aria-label={`انتقال ${item.title} به پایین`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-background hover:bg-accent disabled:opacity-30 text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            activeTab === "complete_look"
                              ? handleRemoveLookItem(item.id)
                              : activeTab === "suggested"
                                ? handleRemoveRelatedItem(item.id)
                                : setSetItems((prev) =>
                                    prev.filter((it) => String(it.id) !== String(item.id))
                                  )
                          }
                          aria-label={`حذف ${item.title} از لیست`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Candidate Product Picker */}
            <div className="space-y-3 pt-4 border-t border-border">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-foreground">افزودن محصول جدید به این بخش</h3>
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-muted-foreground absolute end-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <Input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="جستجو در محصولات"
                    placeholder="جستجو در محصولات..."
                    className="h-11 pe-9 ps-3 text-xs bg-background border-input text-foreground rounded-xl"
                  />
                </div>
              </div>

              <div className="max-h-64 sm:max-h-72 overflow-y-auto border border-border rounded-xl divide-y divide-border bg-muted">
                {filteredCandidates.length === 0 ? (
                  <div className="p-6 text-center text-xs text-muted-foreground">
                    محصولی برای افزودن یافت نشد یا همه محصولات انتخاب شده‌اند.
                  </div>
                ) : (
                  filteredCandidates.slice(0, 30).map((cand) => (
                    <div
                      key={cand.id}
                      className="p-2.5 flex items-center justify-between hover:bg-accent transition-colors gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-muted overflow-hidden relative shrink-0 border border-border">
                          {cand.image_url || cand.imageUrl || (cand.images && cand.images[0]) ? (
                            <img
                              src={cand.image_url || cand.imageUrl || cand.images[0]}
                              alt={cand.title || cand.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[11px] text-muted-foreground">
                              بدون عکس
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-foreground truncate">{cand.title || cand.name}</p>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] text-muted-foreground">
                            <span>{cand.price ? formatPrice(cand.price) : "قیمت ثبت نشده"}</span>
                            {cand.category && (
                              <>
                                <span>•</span>
                                <span className="text-muted-foreground">{cand.category}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <Button
                        type="button"
                        onClick={() =>
                          activeTab === "complete_look"
                            ? handleAddLookItem(cand)
                            : activeTab === "suggested"
                              ? handleAddRelatedItem(cand)
                              : handleAddSetItem(cand)
                        }
                        disabled={
                          activeTab === "complete_look"
                            ? lookItems.length >= 6
                            : activeTab === "suggested"
                              ? relatedItems.length >= 8
                              : setItems.length >= 8
                        }
                        aria-label={`افزودن ${cand.title || cand.name}`}
                        className="h-10 px-4 rounded-xl font-bold text-xs gap-1.5 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        افزودن
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Modal Footer */}
        <div className="p-4 border-t border-border bg-muted/50 flex items-center justify-between">
          <Button
            type="button"
            onClick={onClose}
            variant="ghost"
            className="h-11 px-4 text-xs text-muted-foreground hover:text-foreground"
          >
            بستن
          </Button>

          <Button
            type="button"
            onClick={
              activeTab === "complete_look"
                ? handleSaveLook
                : activeTab === "suggested"
                  ? handleSaveRelated
                  : handleSaveSetItems
            }
            disabled={isSaving || isLoading}
            className="min-w-[210px] h-11 font-bold text-xs px-6 rounded-xl gap-2"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                در حال ذخیره...
              </>
            ) : (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                {activeTab === "complete_look"
                  ? "ذخیره ست لباس (تکمیل استایل)"
                  : activeTab === "suggested"
                    ? "ذخیره پیشنهادات مرتبط"
                    : "ذخیره اقلام تصویر"}
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
