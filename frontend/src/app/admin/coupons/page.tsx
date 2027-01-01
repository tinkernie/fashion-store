"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Percent,
  Plus,
  Trash2,
  Copy,
  Loader2,
  RefreshCw,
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
import { formatShamsiDate } from "@/lib/jalali";
import { ShamsiDatePicker } from "@/components/ui/shamsi-date-picker";
import { formatPrice } from "@/lib/price-utils";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

interface CouponFieldErrors {
  code?: string;
  discountValue?: string;
}

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deleteConfirmCoupon, setDeleteConfirmCoupon] = useState<{ id: string; codeName: string } | null>(null);

  // Form
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<"percentage" | "fixed">("percentage");
  const [discountValue, setDiscountValue] = useState("");
  const [maxUsage, setMaxUsage] = useState("");
  const [minOrder, setMinOrder] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [fieldErrors, setFieldErrors] = useState<CouponFieldErrors>({});

  const loadCoupons = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await adminApi.getCoupons();
      setCoupons(data);
    } catch (e) {
      console.error("Error loading coupons:", e);
      setLoadError(getApiErrorMessage(e, "خطا در دریافت لیست تخفیف‌ها"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: CouponFieldErrors = {};
    if (!code.trim()) errors.code = "کد تخفیف را وارد کنید.";
    if (!discountValue) errors.discountValue = "مقدار تخفیف را وارد کنید.";
    else if (Number(discountValue) <= 0) errors.discountValue = "مقدار تخفیف باید بیشتر از صفر باشد.";
    else if (discountType === "percentage" && Number(discountValue) > 100) errors.discountValue = "درصد تخفیف نمی‌تواند بیشتر از ۱۰۰ باشد.";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      await adminApi.createCoupon({
        code: code.trim().toUpperCase(),
        discount_type: discountType,
        discount_value: Number(discountValue),
        max_uses: maxUsage ? Number(maxUsage) : undefined,
        max_per_user: 1,
        min_purchase: minOrder ? Number(minOrder) : 0,
        min_order_amount: minOrder ? Number(minOrder) : 0,
        valid_until: validUntil ? `${validUntil}T23:59:59Z` : undefined,
        is_active: true,
      });
      toast.success("کد تخفیف جدید ایجاد شد");
      setIsModalOpen(false);
      loadCoupons();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در ایجاد کد تخفیف"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteCoupon = (id: string, codeName: string) => {
    setDeleteConfirmCoupon({ id, codeName });
  };

  const executeDeleteCoupon = async () => {
    if (!deleteConfirmCoupon) return;
    const { id } = deleteConfirmCoupon;
    setIsDeleting(true);
    try {
      await adminApi.deleteCoupon(id);
      toast.success("کد تخفیف حذف شد");
      setCoupons((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در حذف کد تخفیف"));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopy = async (c: string) => {
    try {
      await navigator.clipboard.writeText(c);
      toast.success(`کد "${c}" کپی شد`);
    } catch {
      toast.error("کپی در مرورگر ممکن نشد. کد را دستی انتخاب و کپی کنید.");
    }
  };

  const getStatus = (c: any): { label: string; className: string } => {
    if (c.is_active === false) {
      return { label: "غیرفعال", className: "bg-destructive/10 text-destructive border border-destructive/30" };
    }
    if (c.valid_until && new Date(c.valid_until).getTime() < Date.now()) {
      return { label: "منقضی", className: "bg-amber-50 text-amber-700 border border-amber-200" };
    }
    return { label: "فعال", className: "bg-emerald-50 text-emerald-700 border border-emerald-200" };
  };

  return (
    <div className="space-y-8" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground flex items-center gap-3">
            <Percent className="w-8 h-8 text-primary" aria-hidden="true" />
            تخفیف‌ها و کدهای تبلیغاتی
          </h1>
          <p className="text-xs md:text-sm text-muted-foreground mt-1">
            تعریف کدهای تخفیف درصدی و ریالی برای کمپین‌ها و جشنواره‌های فروش با تقویم هجری شمسی
          </p>
        </div>

        <Button
          type="button"
          onClick={() => {
            setCode("");
            setDiscountValue("");
            setMaxUsage("");
            setMinOrder("");
            setValidUntil("");
            setFieldErrors({});
            setIsModalOpen(true);
          }}
          className="h-11 px-5 rounded-xl font-bold text-xs gap-2 shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          ساخت کد تخفیف جدید
        </Button>
      </div>

      {/* Coupons Table */}
 <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-end text-xs">
            <thead className="bg-card text-muted-foreground border-b border-border">
              <tr>
                <th scope="col" className="p-4 md:p-5 font-bold">کد تخفیف</th>
                <th scope="col" className="p-4 md:p-5 font-bold">نوع و مقدار تخفیف</th>
                <th scope="col" className="p-4 md:p-5 font-bold">سقف استفاده</th>
                <th scope="col" className="p-4 md:p-5 font-bold">تاریخ انقضا (هجری شمسی)</th>
                <th scope="col" className="p-4 md:p-5 font-bold">وضعیت</th>
                <th scope="col" className="p-4 md:p-5 font-bold text-start">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                [0, 1, 2].map((row) => (
                  <tr key={`skeleton-${row}`} aria-hidden="true">
                    {[0, 1, 2, 3, 4, 5].map((cell) => (
                      <td key={cell} className="p-4 md:p-5">
                        <div className="h-5 rounded-md bg-muted animate-pulse motion-reduce:animate-none" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : loadError ? (
                <tr>
                  <td colSpan={6} className="text-center py-12">
                    <p className="text-destructive font-bold mb-3">{loadError}</p>
                    <Button type="button" variant="outline" onClick={loadCoupons} className="h-11 px-4 rounded-xl text-xs font-bold gap-2">
                      <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      تلاش دوباره
                    </Button>
                  </td>
                </tr>
              ) : coupons.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-muted-foreground">
                    هنوز کدی ثبت نشده است. با دکمه بالا اولین کد تخفیف را بسازید.
                  </td>
                </tr>
              ) : (
                coupons.map((c) => {
                  const status = getStatus(c);
                  return (
                    <tr key={c.id || c.code} className="hover:bg-accent transition-colors">
                      <td className="p-4 md:p-5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm text-foreground bg-muted px-3 py-1 rounded-lg border border-border" dir="ltr">
                            {c.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(c.code)}
                            aria-label={`کپی کد ${c.code}`}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>

                      <td className="p-4 md:p-5 font-bold text-foreground tabular-nums">
                        {c.discount_type === "percentage" || c.discount_percent
                          ? `${(c.discount_value || c.discount_percent).toLocaleString("fa-IR")}% تخفیف`
                          : formatPrice(c.discount_value || c.amount || 0)}
                      </td>

                      <td className="p-4 md:p-5 text-foreground tabular-nums">
                        {c.max_uses ? `${(c.used_count || 0).toLocaleString("fa-IR")} از ${c.max_uses.toLocaleString("fa-IR")}` : "نامحدود"}
                      </td>

                      <td className="p-4 md:p-5 text-foreground font-sans">
                        {c.valid_until ? formatShamsiDate(c.valid_until, { mode: "full" }) : "همیشگی (بدون انقضا)"}
                      </td>

                      <td className="p-4 md:p-5">
                        <span className={`${status.className} text-[11px] font-bold px-2.5 py-1 rounded-full`}>
                          {status.label}
                        </span>
                      </td>

                      <td className="p-4 md:p-5 text-start">
                        <button
                          type="button"
                          onClick={() => handleDeleteCoupon(c.id, c.code)}
                          aria-label={`حذف کد تخفیف ${c.code}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-destructive/10 text-destructive hover:bg-destructive/15 transition-colors ms-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* --- Add Coupon Modal with Shamsi Date Picker --- */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent
          className="w-[95vw] sm:max-w-xl md:max-w-2xl"
          dir="rtl"
        >
          <DialogHeader className="border-b border-border pb-4">
            <DialogTitle className="text-xl font-bold flex items-center gap-2">
              <Percent className="w-5 h-5 text-primary" aria-hidden="true" />
              تعریف کد تخفیف جدید
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleCreateCoupon} noValidate className="space-y-4 mt-4">
            <div className="space-y-2">
              <label htmlFor="coupon-code" className="text-xs font-medium text-foreground">کد تخفیف (حروف انگلیسی یا عدد)</label>
              <Input
                id="coupon-code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (fieldErrors.code) setFieldErrors((prev) => ({ ...prev, code: undefined }));
                }}
                placeholder="مثال: NOROOZ1405"
                aria-invalid={!!fieldErrors.code}
                aria-describedby={fieldErrors.code ? "coupon-code-error" : undefined}
                className={`h-11 text-foreground text-xs font-mono tracking-widest uppercase ${fieldErrors.code ? "border-destructive" : ""}`}
                dir="ltr"
              />
              {fieldErrors.code && (
                <p id="coupon-code-error" className="text-[11px] text-destructive font-medium">{fieldErrors.code}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label htmlFor="coupon-type" className="text-xs font-medium text-foreground">نوع تخفیف</label>
                <select
                  id="coupon-type"
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as "percentage" | "fixed")}
                  className="w-full bg-card border border-input rounded-xl h-11 px-3 text-foreground text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-ring"
                >
                  <option value="percentage">درصدی (%)</option>
                  <option value="fixed">مبلغ ثابت (تومان)</option>
                </select>
              </div>

              <div className="space-y-2">
                <label htmlFor="coupon-value" className="text-xs font-medium text-foreground">
                  {discountType === "percentage" ? "درصد تخفیف (مثال: ۲۰)" : "مبلغ به تومان"}
                </label>
                <Input
                  id="coupon-value"
                  type="number"
                  inputMode="numeric"
                  value={discountValue}
                  onChange={(e) => {
                    setDiscountValue(e.target.value);
                    if (fieldErrors.discountValue) setFieldErrors((prev) => ({ ...prev, discountValue: undefined }));
                  }}
                  placeholder={discountType === "percentage" ? "20" : "100000"}
                  aria-invalid={!!fieldErrors.discountValue}
                  aria-describedby={fieldErrors.discountValue ? "coupon-value-error" : undefined}
                  className={`h-11 text-foreground text-xs ${fieldErrors.discountValue ? "border-destructive" : ""}`}
                  dir="ltr"
                />
                {fieldErrors.discountValue && (
                  <p id="coupon-value-error" className="text-[11px] text-destructive font-medium">{fieldErrors.discountValue}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label htmlFor="coupon-max-usage" className="text-xs font-medium text-foreground">حداکثر دفعات استفاده (اختیاری)</label>
                <Input
                  id="coupon-max-usage"
                  type="number"
                  inputMode="numeric"
                  value={maxUsage}
                  onChange={(e) => setMaxUsage(e.target.value)}
                  placeholder="مثال: 100"
                  className="h-11 text-foreground text-xs"
                  dir="ltr"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="coupon-min-order" className="text-xs font-medium text-foreground">حداقل مبلغ خرید (تومان)</label>
                <Input
                  id="coupon-min-order"
                  type="number"
                  inputMode="numeric"
                  value={minOrder}
                  onChange={(e) => setMinOrder(e.target.value)}
                  placeholder="مثال: 500000"
                  className="h-11 text-foreground text-xs"
                  dir="ltr"
                />
              </div>
            </div>

            {/* Hijri Shamsi Date Picker */}
            <div className="space-y-2">
              <span className="block text-xs font-medium text-foreground">تاریخ پایان اعتبار (تقویم هجری شمسی)</span>
              <ShamsiDatePicker
                value={validUntil}
                onChange={setValidUntil}
                placeholder="انتخاب تاریخ انقضا به هجری شمسی..."
              />
            </div>

            <div className="flex gap-3 pt-4 border-t border-border">
              <Button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 h-12 rounded-xl font-bold text-sm gap-2"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                ثبت و فعال‌سازی تخفیف
              </Button>
              <Button
                type="button"
                onClick={() => setIsModalOpen(false)}
                variant="ghost"
                className="h-12 rounded-xl text-muted-foreground hover:text-foreground"
              >
                انصراف
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteConfirmCoupon}
        onOpenChange={(open) => !open && setDeleteConfirmCoupon(null)}
        title="حذف کد تخفیف"
        description={`آیا از حذف کد تخفیف «${deleteConfirmCoupon?.codeName || ""}» مطمئن هستید؟ این عملیات غیرقابل بازگشت است.`}
        confirmText="حذف تخفیف"
        cancelText="انصراف"
        variant="destructive"
        isLoading={isDeleting}
        onConfirm={executeDeleteCoupon}
      />
    </div>
  );
}