"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Ruler,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Loader2,
  AlertTriangle,
  RefreshCw,
  Eye,
  PencilLine,
  Check,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SizeGuideTable } from "@/components/products/size-guide-modal";
import { adminApi } from "@/lib/admin-api";
import {
  SIZE_GUIDE_MAX_CELL_VALUE,
  SIZE_GUIDE_MAX_MEASUREMENTS,
  SIZE_GUIDE_MAX_MEASUREMENT_LABEL,
  SIZE_GUIDE_MAX_SIZES,
  SIZE_GUIDE_MAX_SIZE_LABEL,
  SizeGuideColumn,
  SizeGuideConflict,
  SizeGuideMeasurement,
  SizeGuideWritePayload,
  createSizeGuideId,
  formatSizeGuideError,
  parseSizeGuideConflict,
  serializeSizeGuideDraft,
  validateSizeGuideDraft,
} from "@/lib/size-guide";
import { toast } from "sonner";

interface ProductSizeGuideManagerProps {
  isOpen: boolean;
  onClose: () => void;
  product: { id: string; title?: string; name?: string; slug?: string } | null;
  onSaved?: () => void;
}

type DeletionConfirmationState = Extract<
  SizeGuideConflict,
  { kind: "deletion_confirmation_required" }
> & {
  pendingPayload: Omit<SizeGuideWritePayload, "confirm_deletions">;
};

type VersionConflictState = Extract<SizeGuideConflict, { kind: "version_conflict" }>;

function formatUpdatedTimestamp(iso: string | null): string | null {
  if (!iso) return null;
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return null;
    return new Intl.DateTimeFormat("fa-IR", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(dt);
  } catch {
    return null;
  }
}

export default function ProductSizeGuideManager({
  isOpen,
  onClose,
  product,
  onSaved,
}: ProductSizeGuideManagerProps) {
  const productId = product?.id ? String(product.id) : "";
  const productTitle = product?.title || product?.name || "محصول";

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      {isOpen && productId ? (
        <ProductSizeGuideEditor
          key={productId}
          productId={productId}
          productTitle={productTitle}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </Dialog>
  );
}

function ProductSizeGuideEditor({
  productId,
  productTitle,
  onClose,
  onSaved,
}: {
  productId: string;
  productTitle: string;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [version, setVersion] = useState<number>(0);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [sizes, setSizes] = useState<SizeGuideColumn[]>([]);
  const [measurements, setMeasurements] = useState<SizeGuideMeasurement[]>([]);
  const [savedSnapshot, setSavedSnapshot] = useState<string>(
    JSON.stringify({ sizes: [], measurements: [] })
  );

  const [viewMode, setViewMode] = useState<"edit" | "preview">("edit");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [versionConflict, setVersionConflict] = useState<VersionConflictState | null>(null);
  const [deletionConfirm, setDeletionConfirm] = useState<DeletionConfirmationState | null>(
    null
  );

  const loadSizeGuide = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    setValidationError(null);
    setVersionConflict(null);
    setDeletionConfirm(null);
    try {
      const data = await adminApi.getProductSizeGuide(productId);
      setVersion(data.version);
      setUpdatedAt(data.updated_at);
      setSizes(data.sizes);
      setMeasurements(data.measurements);
      setSavedSnapshot(
        JSON.stringify(serializeSizeGuideDraft(data.sizes, data.measurements))
      );
    } catch (err) {
      setLoadError(formatSizeGuideError(err));
    } finally {
      setIsLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await adminApi.getProductSizeGuide(productId);
        if (cancelled) return;
        setVersion(data.version);
        setUpdatedAt(data.updated_at);
        setSizes(data.sizes);
        setMeasurements(data.measurements);
        setSavedSnapshot(
          JSON.stringify(serializeSizeGuideDraft(data.sizes, data.measurements))
        );
      } catch (err) {
        if (!cancelled) {
          setLoadError(formatSizeGuideError(err));
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [productId]);

  const serializedDraft = useMemo(
    () => serializeSizeGuideDraft(sizes, measurements),
    [sizes, measurements]
  );

  const isDirty = useMemo(
    () => JSON.stringify(serializedDraft) !== savedSnapshot,
    [serializedDraft, savedSnapshot]
  );

  const clearFeedback = () => {
    setValidationError(null);
    setDeletionConfirm(null);
  };

  const handleAddSize = () => {
    if (sizes.length >= SIZE_GUIDE_MAX_SIZES) {
      toast.warning(`حداکثر ${SIZE_GUIDE_MAX_SIZES.toLocaleString("fa-IR")} ستون سایز مجاز است.`);
      return;
    }
    clearFeedback();
    setSizes((prev) => [...prev, { id: createSizeGuideId(), label: "" }]);
  };

  const handleRenameSize = (sizeId: string, label: string) => {
    clearFeedback();
    setSizes((prev) => prev.map((s) => (s.id === sizeId ? { ...s, label } : s)));
  };

  const handleMoveSize = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= sizes.length) return;
    clearFeedback();
    setSizes((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleRemoveSize = (sizeId: string) => {
    clearFeedback();
    setSizes((prev) => prev.filter((s) => s.id !== sizeId));
    setMeasurements((prev) =>
      prev.map((m) => {
        if (!(sizeId in m.values)) return m;
        const nextValues = { ...m.values };
        delete nextValues[sizeId];
        return { ...m, values: nextValues };
      })
    );
  };

  const handleAddMeasurement = () => {
    if (measurements.length >= SIZE_GUIDE_MAX_MEASUREMENTS) {
      toast.warning(
        `حداکثر ${SIZE_GUIDE_MAX_MEASUREMENTS.toLocaleString("fa-IR")} ردیف اندازه‌گیری مجاز است.`
      );
      return;
    }
    clearFeedback();
    setMeasurements((prev) => [...prev, { id: createSizeGuideId(), label: "", values: {} }]);
  };

  const handleRenameMeasurement = (measurementId: string, label: string) => {
    clearFeedback();
    setMeasurements((prev) =>
      prev.map((m) => (m.id === measurementId ? { ...m, label } : m))
    );
  };

  const handleMoveMeasurement = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= measurements.length) return;
    clearFeedback();
    setMeasurements((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleRemoveMeasurement = (measurementId: string) => {
    clearFeedback();
    setMeasurements((prev) => prev.filter((m) => m.id !== measurementId));
  };

  const handleCellChange = (measurementId: string, sizeId: string, value: string) => {
    clearFeedback();
    setMeasurements((prev) =>
      prev.map((m) => {
        if (m.id !== measurementId) return m;
        const nextValues = { ...m.values };
        if (value === "") {
          delete nextValues[sizeId];
        } else {
          nextValues[sizeId] = value;
        }
        return { ...m, values: nextValues };
      })
    );
  };

  const handleClearGuideDraft = () => {
    clearFeedback();
    setSizes([]);
    setMeasurements([]);
  };

  const submitPayload = async (
    payload: SizeGuideWritePayload,
    onSuccessMessage: string
  ) => {
    if (!productId) return;
    setIsSaving(true);
    setValidationError(null);
    try {
      const updated = await adminApi.saveProductSizeGuide(productId, payload);
      setVersion(updated.version);
      setUpdatedAt(updated.updated_at);
      setSizes(updated.sizes);
      setMeasurements(updated.measurements);
      setSavedSnapshot(
        JSON.stringify(serializeSizeGuideDraft(updated.sizes, updated.measurements))
      );
      setVersionConflict(null);
      setDeletionConfirm(null);
      toast.success(onSuccessMessage);
      onSaved?.();
    } catch (err) {
      const conflict = parseSizeGuideConflict(err);
      if (conflict?.kind === "version_conflict") {
        setDeletionConfirm(null);
        setVersionConflict(conflict);
        toast.error(conflict.detail);
        return;
      }
      if (conflict?.kind === "deletion_confirmation_required") {
        setDeletionConfirm({
          ...conflict,
          pendingPayload: {
            version: payload.version,
            sizes: payload.sizes,
            measurements: payload.measurements,
          },
        });
        return;
      }
      const message = formatSizeGuideError(err);
      setValidationError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async () => {
    const clientErr = validateSizeGuideDraft(sizes, measurements);
    if (clientErr) {
      setValidationError(clientErr);
      toast.error(clientErr);
      return;
    }

    const cleanDraft = serializeSizeGuideDraft(sizes, measurements);
    const isClearing =
      cleanDraft.sizes.length === 0 && cleanDraft.measurements.length === 0;

    await submitPayload(
      {
        version,
        sizes: cleanDraft.sizes,
        measurements: cleanDraft.measurements,
      },
      isClearing ? "راهنمای سایز محصول حذف شد." : "راهنمای سایز با موفقیت ذخیره شد."
    );
  };

  const handleConfirmDeletions = async () => {
    if (!deletionConfirm) return;
    const isClearing =
      deletionConfirm.pendingPayload.sizes.length === 0 &&
      deletionConfirm.pendingPayload.measurements.length === 0;

    await submitPayload(
      {
        ...deletionConfirm.pendingPayload,
        confirm_deletions: true,
      },
      isClearing
        ? "راهنمای سایز محصول به صورت کامل پاک شد."
        : "تغییرات و حذف موارد انتخاب‌شده با موفقیت ذخیره شد."
    );
  };

  const formattedUpdated = formatUpdatedTimestamp(updatedAt);

  return (
    <DialogContent
        className="w-[95vw] sm:max-w-4xl md:max-w-5xl p-5 md:p-8 max-h-[90vh] overflow-y-auto"
        dir="rtl"
      >
        <DialogHeader aria-hidden="true" className="border-b border-border pb-4 space-y-2 text-end">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 ps-8">
            <DialogTitle aria-hidden="true" className="text-lg sm:text-xl font-bold flex items-center gap-2.5 text-foreground">
              <Ruler aria-hidden="true" className="w-5 h-5 text-primary shrink-0" />
              <span>راهنمای سایز «{productTitle}»</span>
            </DialogTitle>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-lg bg-muted border border-border text-[11px] font-mono text-foreground">
                {version === 0 ? "ثبت‌نشده (v0)" : `نسخه v${version}`}
              </span>
              {formattedUpdated && (
                <span className="text-[11px] text-muted-foreground">
                  آخرین ذخیره: {formattedUpdated}
                </span>
              )}
              {isDirty && (
                <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-700">
                  تغییرات ذخیره‌نشده
                </span>
              )}
            </div>
          </div>

          <DialogDescription aria-hidden="true" className="text-xs text-muted-foreground">
            ستون‌های سایز (حداکثر ۱۲) و سطرهای اندازه (حداکثر ۲۰) را تعریف کنید. جابه‌جایی یا تغییر نام، مقادیر سلول‌ها را حفظ می‌کند.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-foreground">
            <Loader2 aria-hidden="true" className="w-7 h-7 animate-spin text-primary" />
            <span className="text-xs font-medium">در حال بارگذاری راهنمای سایز...</span>
          </div>
        ) : loadError ? (
          <div className="my-6 rounded-2xl border border-destructive/30 bg-destructive/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle aria-hidden="true" className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-destructive">خطا در دریافت راهنمای سایز</p>
                <p className="text-xs text-destructive">{loadError}</p>
              </div>
            </div>
            <Button
              type="button"
              onClick={loadSizeGuide}
              variant="outline"
              className="border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/10 text-xs shrink-0"
            >
              <RefreshCw aria-hidden="true" className="w-3.5 h-3.5 ms-1.5" />
              تلاش مجدد
            </Button>
          </div>
        ) : (
          <div className="space-y-5 mt-3">
            {/* Optimistic concurrency conflict warning */}
            {versionConflict && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle aria-hidden="true" className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-amber-700">{versionConflict.detail}</p>
                    <p className="text-[11px] text-amber-700">
                      نسخه در حال ویرایش شما: v{versionConflict.expected_version} | نسخه فعلی سرور: v
                      {versionConflict.current_version}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  onClick={loadSizeGuide}
                  className="bg-primary text-primary-foreground hover:bg-primary-hover font-bold text-xs shrink-0 h-9"
                >
                  <RefreshCw aria-hidden="true" className="w-3.5 h-3.5 ms-1.5" />
                  بارگذاری نسخه جدید از سرور
                </Button>
              </div>
            )}

            {/* Deletion confirmation prompt from 409 deletion_confirmation_required */}
            {deletionConfirm && (
              <div
                role="alert"
                className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle aria-hidden="true" className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                  <div className="space-y-1.5 flex-1">
                    <p className="text-sm font-bold text-destructive">
                      تأیید حذف مقادیر ثبت‌شده
                    </p>
                    <p className="text-xs text-destructive">{deletionConfirm.detail}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {deletionConfirm.removed.sizes.map((item, idx) => (
                        <span
                          key={`rm-size-${idx}`}
                          className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-lg bg-destructive/10 border border-destructive/30 text-[11px] text-destructive"
                        >
                          <span>ستون سایز «{item.label}»</span>
                          <span className="text-destructive font-bold">
                            ({item.values_count.toLocaleString("fa-IR")} مقدار)
                          </span>
                        </span>
                      ))}
                      {deletionConfirm.removed.measurements.map((item, idx) => (
                        <span
                          key={`rm-meas-${idx}`}
                          className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-lg bg-destructive/10 border border-destructive/30 text-[11px] text-destructive"
                        >
                          <span>ردیف «{item.label}»</span>
                          <span className="text-destructive font-bold">
                            ({item.values_count.toLocaleString("fa-IR")} مقدار)
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={isSaving}
                    onClick={() => setDeletionConfirm(null)}
                    className="h-9 text-xs text-foreground hover:text-foreground"
                  >
                    بازگشت به ویرایش
                  </Button>
                  <Button
                    type="button"
                    disabled={isSaving}
                    onClick={handleConfirmDeletions}
                    className="h-9 bg-destructive hover:bg-destructive/90 text-white font-bold text-xs"
                  >
                    {isSaving ? (
                      <Loader2 aria-hidden="true" className="w-3.5 h-3.5 animate-spin ms-1.5" />
                    ) : (
                      <Check aria-hidden="true" className="w-3.5 h-3.5 ms-1.5" />
                    )}
                    تأیید حذف دائمی و ذخیره
                  </Button>
                </div>
              </div>
            )}

            {/* Validation error banner */}
            {validationError && !versionConflict && !deletionConfirm && (
              <div
                role="alert"
                className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive flex items-center gap-2"
              >
                <AlertTriangle aria-hidden="true" className="w-4 h-4 text-destructive shrink-0" />
                <span>{validationError}</span>
              </div>
            )}

            {/* Toolbar: mode switch + add column/row + clear */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-card border border-border rounded-2xl p-3">
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  onClick={() => setViewMode("edit")}
                  variant="ghost"
                  className={`h-10 px-3 rounded-xl text-xs font-bold gap-1.5 ${
                    viewMode === "edit"
                      ? "bg-primary/10 text-primary border border-primary/20"
                      : "text-foreground hover:text-foreground hover:bg-accent"
                  }`}
                >
                  <PencilLine aria-hidden="true" className="w-3.5 h-3.5" />
                  ویرایش جدول
                </Button>
                <Button
                  type="button"
                  onClick={() => setViewMode("preview")}
                  variant="ghost"
                  className={`h-10 px-3 rounded-xl text-xs font-bold gap-1.5 ${
                    viewMode === "preview"
                      ? "bg-primary/10 text-primary border border-primary/20"
                      : "text-foreground hover:text-foreground hover:bg-accent"
                  }`}
                >
                  <Eye aria-hidden="true" className="w-3.5 h-3.5" />
                  پیش‌نمایش فروشگاه
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  onClick={handleAddSize}
                  disabled={sizes.length >= SIZE_GUIDE_MAX_SIZES || isSaving}
                  variant="outline"
                  className="h-10 px-3 rounded-xl border-primary/20 bg-primary/10 text-primary hover:bg-primary/10 text-xs font-bold gap-1.5"
                >
                  <Plus aria-hidden="true" className="w-3.5 h-3.5" />
                  افزودن سایز ({sizes.length}/{SIZE_GUIDE_MAX_SIZES})
                </Button>
                <Button
                  type="button"
                  onClick={handleAddMeasurement}
                  disabled={measurements.length >= SIZE_GUIDE_MAX_MEASUREMENTS || isSaving}
                  variant="outline"
                  className="h-10 px-3 rounded-xl border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold gap-1.5"
                >
                  <Plus aria-hidden="true" className="w-3.5 h-3.5" />
                  افزودن ردیف اندازه ({measurements.length}/{SIZE_GUIDE_MAX_MEASUREMENTS})
                </Button>
                {(sizes.length > 0 || measurements.length > 0) && (
                  <Button
                    type="button"
                    onClick={handleClearGuideDraft}
                    disabled={isSaving}
                    variant="ghost"
                    className="h-10 px-3 rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 text-xs font-bold gap-1.5"
                  >
                    <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                    پاک کردن کل جدول
                  </Button>
                )}
              </div>
            </div>

            {viewMode === "preview" ? (
              <div className="bg-card rounded-2xl p-5 border border-border space-y-3">
                {serializedDraft.sizes.length === 0 &&
                serializedDraft.measurements.length === 0 ? (
                  <div className="py-8 text-center text-xs text-muted-foreground" dir="rtl">
                    هنوز سایز یا ردیف اندازه‌گیری برای نمایش وجود ندارد.
                  </div>
                ) : (
                  <SizeGuideTable sizeGuide={serializedDraft} productTitle={productTitle} />
                )}
              </div>
            ) : sizes.length === 0 && measurements.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center space-y-3">
                <Ruler aria-hidden="true" className="w-8 h-8 text-primary mx-auto" />
                <p className="text-sm font-bold text-foreground">
                  {version > 0
                    ? "جدول پاک شده است. برای حذف کامل در سرور «ذخیره تغییرات» را بزنید."
                    : "هنوز راهنمای سایزی برای این محصول ثبت نشده است."}
                </p>
                <p className="text-xs text-muted-foreground">
                  برای شروع، یک ستون سایز (مثلاً S، M، XL یا ۳۸) و یک ردیف اندازه (مثلاً قد لباس یا دور سینه) اضافه کنید.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Matrix table */}
                <div className="overflow-x-auto rounded-2xl border border-border bg-card">
                  <table className="w-full border-collapse text-xs text-end">
                    <thead>
                      <tr className="bg-card border-b border-border">
                        <th className="sticky end-0 z-10 bg-card p-3 text-foreground font-bold border-s border-border min-w-[210px]">
                          عنوان اندازه‌گیری (سطر)
                        </th>
                        {sizes.length === 0 ? (
                          <th className="p-3 text-center text-muted-foreground font-normal">
                            هنوز ستون سایز اضافه نشده است
                          </th>
                        ) : (
                          sizes.map((size, sIdx) => (
                            <th
                              key={size.id}
                              className="p-2.5 min-w-[140px] border-s border-border align-top"
                            >
                              <div className="space-y-1.5">
                                <Input
                                  value={size.label}
                                  onChange={(e) => handleRenameSize(size.id, e.target.value)}
                                  maxLength={SIZE_GUIDE_MAX_SIZE_LABEL}
                                  placeholder={`سایز ${(sIdx + 1).toLocaleString("fa-IR")}`}
                                  aria-label={`نام ستون سایز ${(sIdx + 1).toLocaleString("fa-IR")}`}
                                  className="h-8 bg-background border-border text-xs font-bold text-center text-primary rounded-lg"
                                />
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    disabled={sIdx === 0}
                                    onClick={() => handleMoveSize(sIdx, -1)}
                                    title="انتقال به راست (ستون قبل)"
                                    aria-label={`انتقال سایز ${size.label || sIdx + 1} به قبل`}
                                    className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowRight aria-hidden="true" className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={sIdx === sizes.length - 1}
                                    onClick={() => handleMoveSize(sIdx, 1)}
                                    title="انتقال به چپ (ستون بعد)"
                                    aria-label={`انتقال سایز ${size.label || sIdx + 1} به بعد`}
                                    className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowLeft aria-hidden="true" className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveSize(size.id)}
                                    title="حذف ستون سایز"
                                    aria-label={`حذف ستون ${size.label || sIdx + 1}`}
                                    className="p-1 rounded-md text-destructive hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                                  >
                                    <X aria-hidden="true" className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </th>
                          ))
                        )}
                      </tr>
                    </thead>

                    <tbody>
                      {measurements.length === 0 ? (
                        <tr>
                          <td
                            colSpan={Math.max(2, sizes.length + 1)}
                            className="p-6 text-center text-muted-foreground"
                          >
                            هنوز ردیف اندازه‌گیری اضافه نشده است. برای افزودن دکمه «افزودن ردیف اندازه» را بزنید.
                          </td>
                        </tr>
                      ) : (
                        measurements.map((m, mIdx) => (
                          <tr
                            key={m.id}
                            className="border-b border-border last:border-b-0 hover:bg-accent"
                          >
                            <td className="sticky end-0 z-10 bg-card p-2.5 border-s border-border align-middle">
                              <div className="flex items-center gap-1.5">
                                <div className="flex flex-col gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={mIdx === 0}
                                    onClick={() => handleMoveMeasurement(mIdx, -1)}
                                    title="انتقال به بالا"
                                    aria-label={`انتقال ردیف ${m.label || mIdx + 1} به بالا`}
                                    className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowUp aria-hidden="true" className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={mIdx === measurements.length - 1}
                                    onClick={() => handleMoveMeasurement(mIdx, 1)}
                                    title="انتقال به پایین"
                                    aria-label={`انتقال ردیف ${m.label || mIdx + 1} به پایین`}
                                    className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-30 cursor-pointer"
                                  >
                                    <ArrowDown aria-hidden="true" className="w-3 h-3" />
                                  </button>
                                </div>

                                <Input
                                  value={m.label}
                                  onChange={(e) => handleRenameMeasurement(m.id, e.target.value)}
                                  maxLength={SIZE_GUIDE_MAX_MEASUREMENT_LABEL}
                                  placeholder={`مثال: قد لباس (${mIdx + 1})`}
                                  aria-label={`عنوان اندازه‌گیری ردیف ${(mIdx + 1).toLocaleString("fa-IR")}`}
                                  className="h-8 bg-background border-border text-xs text-foreground rounded-lg flex-1 min-w-[120px]"
                                />

                                <button
                                  type="button"
                                  onClick={() => handleRemoveMeasurement(m.id)}
                                  title="حذف ردیف"
                                  aria-label={`حذف ردیف ${m.label || mIdx + 1}`}
                                  className="p-1.5 rounded-lg text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0 cursor-pointer"
                                >
                                  <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>

                            {sizes.length === 0 ? (
                              <td className="p-3 text-center text-muted-foreground">ثبت نشده</td>
                            ) : (
                              sizes.map((size) => (
                                <td
                                  key={`${m.id}-${size.id}`}
                                  className="p-2 border-s border-border align-middle"
                                >
                                  <Input
                                    value={m.values[size.id] || ""}
                                    onChange={(e) =>
                                      handleCellChange(m.id, size.id, e.target.value)
                                    }
                                    maxLength={SIZE_GUIDE_MAX_CELL_VALUE}
                                    placeholder="مثلاً ۳۸"
                                    aria-label={`مقدار ${m.label || "اندازه"} برای سایز ${size.label || ""}`}
                                    className="h-8 bg-background border-border focus:border-ring text-xs text-center text-foreground rounded-lg"
                                  />
                                </td>
                              ))
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <p className="text-[11px] text-muted-foreground">
                  مقادیر سلول‌ها متن آزاد هستند (مثلاً «۷۲ سانتی‌متر»، «72cm» یا «۱۱۰») و می‌توانید برخی سلول‌ها را خالی بگذارید. حداکثر طول هر سلول ۵۰ کاراکتر است.
                </p>
              </div>
            )}

            {/* Footer actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={loadSizeGuide}
                className="h-10 rounded-xl border-border bg-muted text-foreground hover:bg-accent text-xs"
              >
                <RefreshCw aria-hidden="true" className="w-3.5 h-3.5 ms-1.5" />
                بازخوانی از سرور
              </Button>

              <div className="flex items-center gap-2.5">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={isSaving}
                  onClick={onClose}
                  className="h-10 rounded-xl text-foreground hover:text-foreground text-xs"
                >
                  بستن
                </Button>
                <Button
                  type="button"
                  disabled={isSaving || Boolean(versionConflict)}
                  onClick={handleSave}
                  className="h-10 px-5 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover font-bold text-xs min-w-[130px]"
                >
                  {isSaving ? (
                    <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin mx-auto" />
                  ) : (
                    "ذخیره تغییرات"
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}
    </DialogContent>
  );
}
