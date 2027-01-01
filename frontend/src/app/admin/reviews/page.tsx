"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  MessageSquare,
  Search,
  CheckCircle2,
  XCircle,
  Trash2,
  Star,
  RefreshCw,
  Clock,
  ExternalLink,
  ShoppingBag,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

import { adminApi, ProductReview } from "@/lib/admin-api";
import { getApiErrorMessage } from "@/lib/error-utils";
import { formatShamsiDate } from "@/lib/jalali";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>("pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<string>("all");
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    setLoadError(null);
    const [reviewsData, productsData] = await Promise.allSettled([
      adminApi.getReviews(),
      adminApi.getProducts(),
    ]);

    if (productsData.status === "fulfilled") {
      setProducts(productsData.value);
    }
    if (reviewsData.status === "fulfilled") {
      setReviews(reviewsData.value);
    } else {
      setLoadError(getApiErrorMessage(reviewsData.reason, "دریافت فهرست نظرات ناموفق بود."));
    }
    setIsLoading(false);
  };

  const handleApprove = async (id: string) => {
    setActionLoadingId(id);
    try {
      await adminApi.approveReview(id);
      toast.success("نظر کاربر تایید و در سایت منتشر شد.");
      setReviews((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: "approved" } : r))
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در تایید نظر"));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleReject = async (id: string) => {
    setActionLoadingId(id);
    try {
      await adminApi.rejectReview(id);
      toast.success("نظر کاربر رد شد و نمایش داده نخواهد شد.");
      setReviews((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: "rejected" } : r))
      );
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در رد نظر"));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDelete = (id: string) => {
    setDeleteConfirmId(id);
  };

  const executeDelete = async () => {
    if (!deleteConfirmId) return;
    const id = deleteConfirmId;
    setActionLoadingId(id);
    try {
      await adminApi.deleteReview(id);
      toast.success("دیدگاه مورد نظر حذف گردید.");
      setReviews((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در حذف نظر"));
    } finally {
      setActionLoadingId(null);
    }
  };

  const totalCount = reviews.length;
  const pendingCount = reviews.filter((r) => r.status === "pending").length;
  const approvedCount = reviews.filter((r) => r.status === "approved").length;
  const rejectedCount = reviews.filter((r) => r.status === "rejected").length;

  const filteredReviews = reviews.filter((review) => {
    if (activeTab !== "all" && review.status !== activeTab) {
      return false;
    }
    if (selectedProduct !== "all" && String(review.product_id) !== String(selectedProduct)) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchText = (review.text || "").toLowerCase().includes(q);
      const matchUser = (review.user_name || "").toLowerCase().includes(q);
      const matchProduct = (review.product_title || "").toLowerCase().includes(q);
      if (!matchText && !matchUser && !matchProduct) return false;
    }
    return true;
  });

  const statCards = [
    {
      id: "pending",
      label: "در انتظار بررسی",
      hint: "دیدگاه جدید نیازمند تایید",
      count: pendingCount,
      icon: Clock,
      tone: "text-amber-700",
      activeClass: "bg-amber-50 border-amber-200",
    },
    {
      id: "approved",
      label: "تایید و منتشر شده",
      hint: "دیدگاه‌های فعال در سایت",
      count: approvedCount,
      icon: CheckCircle2,
      tone: "text-emerald-700",
      activeClass: "bg-emerald-50 border-emerald-200",
    },
    {
      id: "rejected",
      label: "رد شده",
      hint: "نظرات غیرقابل انتشار",
      count: rejectedCount,
      icon: XCircle,
      tone: "text-destructive",
      activeClass: "bg-destructive/10 border-destructive/30",
    },
    {
      id: "all",
      label: "کل دیدگاه‌ها",
      hint: "مجموع نظرات ثبت‌شده",
      count: totalCount,
      icon: MessageSquare,
      tone: "text-muted-foreground",
      activeClass: "bg-muted border-border",
    },
  ];

  return (
    <div className="space-y-8" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground flex items-center gap-3">
            <MessageSquare className="w-8 h-8 text-primary" aria-hidden="true" />
            مدیریت و تایید نظرات کاربران
          </h1>
          <p className="text-xs md:text-sm text-muted-foreground mt-1">
            بررسی و تعیین وضعیت دیدگاه‌های ارسال‌شده قبل از انتشار در فروشگاه
          </p>
        </div>

        <Button
          type="button"
          onClick={loadData}
          disabled={isLoading}
          variant="outline"
          className="h-11 px-5 rounded-xl border-border bg-muted text-foreground hover:bg-accent font-bold text-xs flex items-center gap-2 shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
          بروزرسانی لیست
        </Button>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          const isActive = activeTab === card.id;
          return (
            <button
              key={card.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => setActiveTab(card.id)}
              className={`p-5 rounded-2xl border text-end transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                isActive ? card.activeClass : "bg-card border-border hover:border-primary/30"
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className={`text-xs font-bold ${card.tone === "text-muted-foreground" ? "text-foreground" : card.tone}`}>
                  {card.label}
                </span>
                <Icon className={`w-4 h-4 ${card.tone}`} aria-hidden="true" />
              </div>
              <p className="text-2xl md:text-3xl font-bold text-foreground font-sans tabular-nums">
                {isLoading ? "…" : card.count.toLocaleString("fa-IR")}
              </p>
              <span className="text-[11px] text-muted-foreground mt-1 block">{card.hint}</span>
            </button>
          );
        })}
      </div>

      {/* Filters & Search Row */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between bg-card border border-border rounded-2xl p-3">
        <div className="flex items-center gap-3 bg-card border border-input rounded-xl px-4 min-h-11 flex-1 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
          <Search className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="جستجو در نظرات"
            placeholder="جستجو بر اساس متن نظر، نام مشتری یا نام محصول..."
            className="flex-1 h-11 bg-transparent border-none outline-none text-foreground text-xs placeholder:text-muted-foreground"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="پاک کردن عبارت جستجو"
              className="inline-flex h-10 px-2 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground text-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              پاک کردن
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 bg-card border border-input rounded-xl px-3 min-h-11 shrink-0 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
          <ShoppingBag className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
          <select
            value={selectedProduct}
            onChange={(e) => setSelectedProduct(e.target.value)}
            aria-label="فیلتر بر اساس محصول"
            className="h-11 bg-transparent border-none outline-none text-foreground text-xs cursor-pointer"
          >
            <option value="all" className="bg-card text-foreground">
              همه محصولات ({products.length.toLocaleString("fa-IR")})
            </option>
            {products.map((p) => (
              <option key={p.id} value={p.id} className="bg-card text-foreground">
                {p.name || p.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Reviews List */}
      <div className="space-y-4">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, idx) => (
            <div key={`skeleton-${idx}`} aria-hidden="true" className="bg-card border border-border rounded-2xl p-5 md:p-6 space-y-4">
              <div className="flex items-center gap-4">
                <div className="w-11 h-11 rounded-2xl bg-muted" />
                <div className="space-y-2">
                  <div className="h-4 w-32 rounded-lg bg-muted" />
                  <div className="h-3 w-48 rounded-lg bg-muted" />
                </div>
              </div>
              <div className="h-16 rounded-2xl bg-muted" />
            </div>
          ))
        ) : loadError ? (
          <div
            role="alert"
            className="bg-card border border-destructive/30 rounded-2xl p-8 flex flex-col items-center gap-3 text-center text-xs text-destructive"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4" aria-hidden="true" />
              {loadError}
            </span>
            <Button
              type="button"
              variant="outline"
              onClick={loadData}
              className="h-10 px-4 rounded-xl text-xs font-bold gap-2"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              تلاش دوباره
            </Button>
          </div>
        ) : filteredReviews.length === 0 ? (
          <div className="bg-card border border-border rounded-2xl p-12 text-center space-y-4">
            <MessageSquare className="w-12 h-12 text-muted-foreground mx-auto" aria-hidden="true" />
            <h3 className="text-lg font-bold text-foreground">هیچ دیدگاهی در این بخش یافت نشد</h3>
            <p className="text-xs md:text-sm text-muted-foreground max-w-sm mx-auto">
              با تغییر فیلترها یا پاک کردن عبارت جستجو، نتایج دیگری را مشاهده کنید.
            </p>
          </div>
        ) : (
          filteredReviews.map((review) => {
            const isPending = review.status === "pending";
            const isApproved = review.status === "approved";
            const isRejected = review.status === "rejected";
            const isActing = actionLoadingId === review.id;
            const rating = Math.max(0, Math.min(5, Number(review.rating) || 0));

            return (
              <motion.div
                key={review.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`bg-card border rounded-2xl p-5 md:p-6 transition-colors ${
                  isPending ? "border-amber-200" : "border-border"
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 mb-4">
                  <div className="flex items-start gap-4">
                    <div className="w-11 h-11 rounded-2xl bg-muted border border-border flex items-center justify-center text-foreground font-bold shrink-0" aria-hidden="true">
                      {review.user_name?.charAt(0) || "ک"}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center gap-3 flex-wrap">
                        <h4 className="text-foreground font-bold text-sm md:text-base">
                          {review.user_name}
                        </h4>

                        {isPending && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            در انتظار بررسی
                          </span>
                        )}
                        {isApproved && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            تایید شده (منتشر در سایت)
                          </span>
                        )}
                        {isRejected && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-destructive/10 text-destructive border border-destructive/30">
                            <XCircle className="w-3 h-3" aria-hidden="true" />
                            رد شده
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                        <Link
                          href={`/products/${review.product_slug || review.product_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-foreground hover:text-foreground font-medium underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span>محصول: {review.product_title}</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </Link>
                        <span aria-hidden="true">•</span>
                        <span className="text-muted-foreground font-sans">
                          {formatShamsiDate(review.created_at, { mode: "full" })}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 bg-card border border-border px-3 py-1.5 rounded-xl self-start">
                    <span className="flex items-center gap-1" role="img" aria-label={`امتیاز ${rating.toLocaleString("fa-IR")} از ۵`}>
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < rating ? "text-amber-600 fill-current" : "text-muted-foreground"
                          }`}
                          aria-hidden="true"
                        />
                      ))}
                    </span>
                    <span className="text-xs font-bold text-foreground me-1.5 font-sans tabular-nums" aria-hidden="true">
                      {rating.toLocaleString("fa-IR")} از ۵
                    </span>
                  </div>
                </div>

                <div className="bg-background border border-border rounded-2xl p-4 my-4">
                  <p className="text-foreground text-xs md:text-sm leading-relaxed whitespace-pre-line">
                    {review.text}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-border flex-wrap gap-3">
                  <div className="flex items-center gap-2">
                    {!isApproved && (
                      <Button
                        type="button"
                        onClick={() => handleApprove(review.id)}
                        disabled={isActing}
                        className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center gap-1.5"
                      >
                        {isActing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        تایید و انتشار نظر
                      </Button>
                    )}

                    {!isRejected && (
                      <Button
                        type="button"
                        onClick={() => handleReject(review.id)}
                        disabled={isActing}
                        variant="outline"
                        className="h-10 px-4 rounded-xl border-border bg-muted hover:bg-destructive/10 hover:text-destructive hover:border-destructive/40 text-foreground font-bold text-xs flex items-center gap-1.5 transition-colors"
                      >
                        {isActing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        رد کردن دیدگاه
                      </Button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(review.id)}
                    disabled={isActing}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    title="حذف دیدگاه"
                    aria-label="حذف دیدگاه"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </motion.div>
            );
          })
        )}
      </div>

      <ConfirmDialog
        open={!!deleteConfirmId}
        onOpenChange={(open) => !open && setDeleteConfirmId(null)}
        title="حذف دیدگاه کاربر"
        description="آیا از حذف این دیدگاه مطمئن هستید؟ این عملیات غیرقابل بازگشت است."
        confirmText="حذف دیدگاه"
        cancelText="انصراف"
        variant="destructive"
        isLoading={!!deleteConfirmId && actionLoadingId === deleteConfirmId}
        onConfirm={executeDelete}
      />
    </div>
  );
}