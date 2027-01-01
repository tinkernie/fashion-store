"use client";

import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import {
  Package,
  Search,
  CheckCircle2,
  Truck,
  MapPin,
  User,
  ShoppingBag,
  XCircle,
  Loader2,
  CreditCard,
  Printer,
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
import { AdminOrder, OrdersTable, getStatusBadge } from "@/components/admin/orders-table";
import { adminApi } from "@/lib/admin-api";
import { getApiErrorMessage } from "@/lib/error-utils";
import { formatPrice, parsePrice } from "@/lib/price-utils";

const STATUS_TABS = [
  { id: "all", label: "تمام سفارشات پرداخت‌شده" },
  { id: "paid", label: "پرداخت شده (جدید)" },
  { id: "packing", label: "در حال بسته‌بندی" },
  { id: "shipping", label: "ارسال شده به پست" },
  { id: "delivered", label: "تحویل مشتری" },
  { id: "cancelled", label: "لغو شده / مرجوعی" },
];

const STATUS_LABELS: Record<string, string> = {
  packing: "در حال بسته‌بندی",
  processing: "در حال بسته‌بندی",
  shipping: "ارسال شده به پست",
  shipped: "ارسال شده به پست",
  delivered: "تحویل مشتری",
  paid: "پرداخت شده",
  cancelled: "لغو شده",
  pending: "در انتظار پرداخت",
};

export default function AdminOrdersPage() {
  const queryClient = useQueryClient();
  const [ordersPage, setOrdersPage] = useState(1);
  const [activeStatusTab, setActiveStatusTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Order Details Modal
  const [modalOrder, setModalOrder] = useState<AdminOrder | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [transitionNote, setTransitionNote] = useState("");
  const [isInvoiceLoading, setIsInvoiceLoading] = useState(false);

  const ordersQuery = useQuery({
    queryKey: ["admin", "orders", ordersPage],
    queryFn: () => adminApi.getOrdersPage(ordersPage),
    placeholderData: keepPreviousData,
  });

  const ordersCount = ordersQuery.data?.count ?? 0;
  const ordersTotalPages = Math.max(1, Math.ceil(ordersCount / 50));

  useEffect(() => {
    if (ordersQuery.error) {
      toast.error(getApiErrorMessage(ordersQuery.error, "خطا در دریافت لیست سفارشات"));
    }
  }, [ordersQuery.error]);

  const detailKey = modalOrder ? modalOrder.order_number || modalOrder.id || "" : "";
  const detailQuery = useQuery({
    queryKey: ["admin", "order", detailKey],
    queryFn: () => adminApi.getOrder(detailKey),
    enabled: isModalOpen && Boolean(detailKey),
  });

  useEffect(() => {
    if (detailQuery.error) toast.error("خطا در بارگذاری جزئیات کامل سفارش");
  }, [detailQuery.error]);

  // Optimistic basic order stays visible until full details arrive and merge over it.
  const selectedOrder: AdminOrder | null = useMemo(
    () => (modalOrder ? { ...modalOrder, ...(detailQuery.data || {}) } : null),
    [modalOrder, detailQuery.data]
  );
  const isLoadingDetails = detailQuery.isFetching;

  const handleOpenDetails = (order: AdminOrder) => {
    setModalOrder(order);
    setTransitionNote("");
    setIsModalOpen(true);
  };

  const transitionMutation = useMutation({
    mutationFn: ({ orderId, newStatus }: { orderId: string; newStatus: string }) =>
      adminApi.transitionOrderStatus(orderId, newStatus, transitionNote),
    onSuccess: (_, { orderId, newStatus }) => {
      toast.success(`وضعیت سفارش به «${STATUS_LABELS[newStatus] || newStatus}» تغییر یافت`);
      setModalOrder((prev) => (prev ? { ...prev, status: newStatus } : prev));
      queryClient.setQueryData(
        ["admin", "order", detailKey],
        (prev: AdminOrder | undefined) => (prev ? { ...prev, status: newStatus } : prev)
      );
      queryClient.setQueryData(
        ["admin", "orders", ordersPage],
        (prev: { orders: AdminOrder[]; count: number } | undefined) =>
          prev
            ? {
                ...prev,
                orders: prev.orders.map((o) =>
                  o.id === orderId || o.order_number === orderId ? { ...o, status: newStatus } : o
                ),
              }
            : prev
      );
      queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "order"] });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "خطا در تغییر وضعیت سفارش"));
    },
  });

  const handleStatusTransition = (orderId: string, newStatus: string) => {
    transitionMutation.mutate({ orderId, newStatus });
  };

  const handleDownloadInvoice = async (orderRef: string) => {
    setIsInvoiceLoading(true);
    try {
      const { blob, filename } = await adminApi.downloadInvoicePdf(orderRef);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.target = "_blank";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast.success("فاکتور رسمی A5 آماده دانلود شد");
    } catch (err: any) {
      if (err?.response?.status === 503) {
        toast.error("سیستم رندر PDF فاکتور روی سرور در دسترس نیست.");
      } else {
        toast.error(getApiErrorMessage(err, "خطا در دانلود فاکتور"));
      }
    } finally {
      setIsInvoiceLoading(false);
    }
  };

  const orders: AdminOrder[] = ordersQuery.data?.orders ?? [];

  const filteredOrders = orders.filter((o) => {
    const orderNum = (o.order_number || o.id || "").toLowerCase();
    const customer = (o.customer_name || o.shipping_address?.full_name || "").toLowerCase();
    const phone = (o.customer_phone || o.shipping_address?.phone || "").toLowerCase();
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch = !q || orderNum.includes(q) || customer.includes(q) || phone.includes(q);
    
    let matchesTab = activeStatusTab === "all";
    if (!matchesTab) {
      if (activeStatusTab === "packing" || activeStatusTab === "processing") {
        matchesTab = o.status === "packing" || o.status === "processing";
      } else if (activeStatusTab === "shipping" || activeStatusTab === "shipped") {
        matchesTab = o.status === "shipping" || o.status === "shipped";
      } else {
        matchesTab = o.status === activeStatusTab;
      }
    }
    return matchesSearch && matchesTab;
  });

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground flex items-center gap-3">
            <Package className="w-8 h-8 text-primary" aria-hidden="true" />
            مدیریت سفارشات و ارسال مرسولات
          </h1>
          <p className="text-xs md:text-sm text-muted-foreground mt-1">
            پیگیری سفارش‌ها، مشاهده نشانی پستی خریداران و تغییر وضعیت ارسال بسته‌ها
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 hide-scrollbar">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={activeStatusTab === tab.id}
            onClick={() => setActiveStatusTab(tab.id)}
            className={`inline-flex items-center justify-center min-h-11 px-4 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              activeStatusTab === tab.id
                ? "bg-primary text-primary-foreground"
                : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-accent"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search Bar */}
      <div className="flex items-center gap-3 bg-card border border-input rounded-2xl px-4 min-h-11 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
        <Search className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          aria-label="جستجوی سفارش"
          placeholder="جستجو با شماره سفارش، نام تحویل‌گیرنده یا شماره تماس..."
          className="flex-1 h-11 bg-transparent border-none outline-none text-foreground text-xs placeholder:text-muted-foreground"
        />
      </div>

      {ordersQuery.isError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs text-destructive"
        >
          <span>دریافت لیست سفارشات ناموفق بود.</span>
          <button
            type="button"
            onClick={() => ordersQuery.refetch()}
            className="font-bold text-foreground hover:underline cursor-pointer"
          >
            تلاش دوباره
          </button>
        </div>
      )}

      {/* Orders Table */}
      <OrdersTable
        orders={filteredOrders}
        isLoading={ordersQuery.isLoading}
        onOpenDetails={handleOpenDetails}
        onDownloadInvoice={handleDownloadInvoice}
      />

      {/* Pagination */}
      {ordersTotalPages > 1 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted-foreground">
          <span className="tabular-nums">
            صفحه {ordersPage.toLocaleString("fa-IR")} از {ordersTotalPages.toLocaleString("fa-IR")}،{" "}
            {ordersCount.toLocaleString("fa-IR")} سفارش
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={ordersPage <= 1 || ordersQuery.isFetching}
              onClick={() => setOrdersPage(ordersPage - 1)}
              className="h-11 px-4 rounded-xl bg-card border border-border text-foreground hover:bg-accent font-bold disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              قبلی
            </button>
            <button
              type="button"
              disabled={ordersPage >= ordersTotalPages || ordersQuery.isFetching}
              onClick={() => setOrdersPage(ordersPage + 1)}
              className="h-11 px-4 rounded-xl bg-card border border-border text-foreground hover:bg-accent font-bold disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              بعدی
            </button>
          </div>
        </div>
      )}

      {/* --- Order Details & Lifecycle Modal --- */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent
          className="w-[95vw] sm:max-w-4xl md:max-w-5xl max-h-[90vh] overflow-y-auto"
          dir="rtl"
        >
          <DialogHeader className="border-b border-border pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <DialogTitle className="text-xl font-bold flex items-center gap-2">
                <Package className="w-5 h-5 text-primary" aria-hidden="true" />
                جزئیات سفارش #{selectedOrder?.order_number || selectedOrder?.id}
              </DialogTitle>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                {selectedOrder && (
                  <Button
                    type="button"
                    disabled={isInvoiceLoading}
                    onClick={() => handleDownloadInvoice(selectedOrder.order_number || selectedOrder.id || "")}
                    className="h-10 px-4 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground font-bold text-xs flex items-center gap-1.5"
                  >
                    {isInvoiceLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>چاپ فاکتور PDF</span>
                  </Button>
                )}

                {selectedOrder && (
                  <span
                    className={`text-xs px-3 py-1 rounded-full font-bold border ${
                      getStatusBadge(selectedOrder.status || "").bg
                    }`}
                  >
                    {getStatusBadge(selectedOrder.status || "").label}
                  </span>
                )}
              </div>
            </div>
          </DialogHeader>

          {selectedOrder && (
            <div className="space-y-6 mt-4">
              {/* Quick Status Workflow Changer */}
              <div className="p-4 rounded-2xl bg-card border border-border space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-foreground">تغییر وضعیت مرسوله</h4>
                  <span className="text-[11px] text-muted-foreground">
                    وضعیت فعلی: <strong className="text-foreground">{getStatusBadge(selectedOrder.status || "").label}</strong>
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { status: "paid", label: "تایید پرداخت", icon: CheckCircle2, active: ["paid"] },
                    { status: "packing", label: "بسته‌بندی", icon: Package, active: ["packing", "processing"] },
                    { status: "shipping", label: "تحویل به پست", icon: Truck, active: ["shipping", "shipped"] },
                    { status: "delivered", label: "تحویل مشتری", icon: CheckCircle2, active: ["delivered"] },
                    { status: "cancelled", label: "لغو سفارش", icon: XCircle, active: ["cancelled"] },
                  ].map((action) => {
                    const Icon = action.icon;
                    const isActive = action.active.includes(selectedOrder.status || "");
                    const isCancel = action.status === "cancelled";
                    const tone = isCancel
                      ? isActive
                        ? "bg-destructive/10 border-destructive text-destructive"
                        : "bg-muted border-border hover:bg-destructive/10 hover:border-destructive/40 text-destructive"
                      : isActive
                      ? "bg-primary/10 border-primary text-primary"
                      : "bg-muted border-border hover:bg-primary/10 hover:border-primary/40 text-primary";
                    return (
                      <button
                        key={action.status}
                        type="button"
                        disabled={transitionMutation.isPending}
                        aria-pressed={isActive}
                        onClick={() => handleStatusTransition(selectedOrder.id || selectedOrder.order_number || "", action.status)}
                        className={`min-h-11 p-2.5 rounded-xl border text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${tone}`}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        {action.label}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2">
                  <Input
                    aria-label="یادداشت تغییر وضعیت"
                    placeholder="یادداشت تغییر وضعیت (اختیاری)..."
                    value={transitionNote}
                    onChange={(e) => setTransitionNote(e.target.value)}
                    className="bg-card border-border text-foreground rounded-xl text-xs h-11"
                  />
                </div>
              </div>

              {/* Customer Account & Shipping Details Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Account Owner Card */}
                <div className="p-4 rounded-2xl bg-card border border-border space-y-3">
                  <h4 className="text-xs font-bold text-primary flex items-center gap-1.5">
                    <User className="w-4 h-4 text-primary" aria-hidden="true" />
                    مشخصات حساب کاربری خریدار
                  </h4>
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <span className="text-muted-foreground block text-[11px]">نام خریدار:</span>
                      <span className="text-foreground font-bold block mt-0.5">
                        {selectedOrder.customer?.full_name || selectedOrder.customer_name || selectedOrder.shipping_address?.full_name || "کاربر سایت"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[11px]">شماره همراه حساب:</span>
                      <span className="text-foreground font-mono block mt-0.5" dir="ltr">
                        {selectedOrder.customer?.phone || selectedOrder.customer_phone || selectedOrder.shipping_address?.phone || "ثبت نشده"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[11px]">ایمیل خریدار:</span>
                      <span className="text-foreground font-mono text-[11px] block mt-0.5" dir="ltr">
                        {selectedOrder.customer?.email || selectedOrder.customer_email || "ثبت نشده"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[11px]">روش ارسال انتخابی:</span>
                      <span className="text-foreground font-bold block mt-0.5">
                        {selectedOrder.shipping_method === "pickup"
                          ? "تحویل حضوری در فروشگاه (قیدار)"
                          : selectedOrder.shipping_method === "vizheh"
                          ? "پست ویژه (سریع)"
                          : "پست پیشتاز"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Recipient & Postal Address Card */}
                <div className="p-4 rounded-2xl bg-card border border-border space-y-3">
                  <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
                    اطلاعات تحویل‌گیرنده و نشانی پستی
                  </h4>
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <span className="text-muted-foreground block text-[11px]">نام تحویل‌گیرنده:</span>
                      <span className="text-foreground font-bold block mt-0.5">
                        {selectedOrder.shipping_address?.full_name || selectedOrder.customer?.full_name || selectedOrder.customer_name || "ثبت نشده"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[11px]">تلفن تماس تحویل‌گیرنده:</span>
                      <span className="text-foreground font-mono block mt-0.5" dir="ltr">
                        {selectedOrder.shipping_address?.phone || selectedOrder.customer?.phone || selectedOrder.customer_phone || "ثبت نشده"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[11px]">استان و شهر:</span>
                      <span className="text-foreground block mt-0.5">
                        {[selectedOrder.shipping_address?.province, selectedOrder.shipping_address?.city].filter(Boolean).join("، ") || "ثبت نشده"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[11px]">نشانی کامل پستی:</span>
                      <span className="text-foreground leading-relaxed block mt-0.5">
                        {selectedOrder.shipping_address?.address || "آدرس ثبت نشده"}
                      </span>
                    </div>
                    {selectedOrder.shipping_address?.postal_code && (
                      <div>
                        <span className="text-muted-foreground block text-[11px]">کد پستی:</span>
                        <span className="text-foreground font-mono block mt-0.5" dir="ltr">
                          {selectedOrder.shipping_address.postal_code}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Items in Order */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <ShoppingBag className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
                    اقلام سفارش داده شده
                  </h4>
                  {isLoadingDetails && (
                    <span className="text-[11px] text-primary flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      در حال دریافت ریز اقلام...
                    </span>
                  )}
                </div>
                <div className="p-4 rounded-2xl bg-card border border-border space-y-3">
                  {isLoadingDetails && (!selectedOrder.items || selectedOrder.items.length === 0) ? (
                    <div className="space-y-3 py-2">
                      <div className="flex items-center justify-between" aria-hidden="true">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-12 rounded-lg bg-muted" />
                          <div className="space-y-2">
                            <div className="w-32 h-3 rounded bg-muted" />
                            <div className="w-20 h-2.5 rounded bg-muted" />
                          </div>
                        </div>
                        <div className="w-16 h-3 rounded bg-muted" />
                      </div>
                    </div>
                  ) : selectedOrder.items && selectedOrder.items.length > 0 ? (
                    selectedOrder.items.map((item: any, idx: number) => {
                      const snap = item.product_snapshot || {};
                      const itemTitle = snap.title || item.product_title || item.name || `کالای شماره ${(idx + 1).toLocaleString("fa-IR")}`;
                      const itemOptions = snap.options || (item.size ? `سایز: ${item.size}` : "");
                      let rawImage = snap.image?.url || (typeof snap.image === "string" ? snap.image : "") || item.image?.url || (typeof item.image === "string" ? item.image : "") || item.product_image || "";
                      let finalImage = rawImage;
                      if (finalImage && !finalImage.startsWith("http") && !finalImage.startsWith("data:")) {
                        const backendBase = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
                        finalImage = `${backendBase}${finalImage.startsWith("/") ? "" : "/"}${finalImage}`;
                      }

                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between pb-3 border-b border-border last:border-0 last:pb-0 text-xs"
                        >
                          <div className="flex items-center gap-3">
                            {finalImage && (
                              <img
                                src={finalImage}
                                alt={itemTitle}
                                className="w-10 h-12 object-cover rounded-lg border border-border bg-card"
                                onError={(e) => {
                                  (e.currentTarget as HTMLElement).style.display = "none";
                                }}
                              />
                            )}
                            <div>
                              <span className="font-bold text-foreground block">
                                {itemTitle}
                              </span>
                              <span className="text-muted-foreground text-[11px] block mt-0.5">
                                تعداد: {(Number(item.quantity) || 0).toLocaleString("fa-IR")} عدد {itemOptions ? `| ${itemOptions}` : ""}
                              </span>
                            </div>
                          </div>
                          <span className="font-bold text-foreground tabular-nums">
                            {formatPrice(parsePrice(item.price || item.unit_price) * (Number(item.quantity) || 0))}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-muted-foreground text-xs py-2">اطلاعات ریز اقلام موجود نیست</div>
                  )}
                </div>
              </div>

              {/* Total & Payment Summary */}
              <div className="p-4 rounded-2xl bg-muted border border-border space-y-3">
                <div className="space-y-1.5 text-xs text-muted-foreground border-b border-border pb-3">
                  {selectedOrder.subtotal !== undefined && selectedOrder.subtotal > 0 && (
                    <div className="flex justify-between items-center">
                      <span>جمع اقلام:</span>
                      <span className="tabular-nums text-foreground font-mono">{formatPrice(selectedOrder.subtotal)}</span>
                    </div>
                  )}
                  {selectedOrder.discount_amount !== undefined && selectedOrder.discount_amount > 0 && (
                    <div className="flex justify-between items-center text-emerald-700">
                      <span>تخفیف کوپن:</span>
                      <span className="tabular-nums font-mono">-{formatPrice(selectedOrder.discount_amount)}</span>
                    </div>
                  )}
                  {selectedOrder.shipping_cost !== undefined && (
                    <div className="flex justify-between items-center">
                      <span>هزینه ارسال:</span>
                      <span className="text-foreground font-mono">
                        {selectedOrder.shipping_cost > 0 ? formatPrice(selectedOrder.shipping_cost) : "رایگان"}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex justify-between items-center pt-1">
                  <span className="text-sm font-bold text-foreground">مبلغ کل قابل پرداخت:</span>
                  <span className="text-lg font-bold text-foreground tabular-nums">
                    {formatPrice(selectedOrder.total)}
                  </span>
                </div>

                {selectedOrder.payment_info?.tracking_code && (
                  <div className="pt-2 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5 text-emerald-700 font-bold">
                      <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                      کد پیگیری پرداخت بانکی:
                    </span>
                    <span className="font-mono text-foreground" dir="ltr">
                      {selectedOrder.payment_info.tracking_code}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
