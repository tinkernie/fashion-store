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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-white flex items-center gap-3">
            <Package className="w-8 h-8 text-blue-400" />
            مدیریت سفارشات و ارسال مرسولات
          </h1>
          <p className="text-xs md:text-sm text-gray-400 mt-1">
            پیگیری سفارش‌ها، مشاهده نشانی پستی خریداران و تغییر وضعیت ارسال بسته‌ها
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 hide-scrollbar">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveStatusTab(tab.id)}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
              activeStatusTab === tab.id
                ? "bg-white text-black shadow-lg"
                : "bg-[#111111] border border-white/5 text-gray-400 hover:text-white hover:bg-white/5"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search Bar */}
      <div className="flex items-center gap-3 bg-[#111111] border border-white/10 rounded-2xl px-4 py-2">
        <Search className="w-4 h-4 text-gray-500 shrink-0" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="جستجو با شماره سفارش، نام تحویل‌گیرنده یا شماره تماس..."
          className="flex-1 bg-transparent border-none outline-none text-white text-xs placeholder:text-gray-600"
        />
      </div>

      {ordersQuery.isError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-xs text-red-300"
        >
          <span>دریافت لیست سفارشات ناموفق بود.</span>
          <button
            type="button"
            onClick={() => ordersQuery.refetch()}
            className="font-bold text-white hover:underline cursor-pointer"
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-gray-400">
          <span>
            صفحه {ordersPage.toLocaleString("fa-IR")} از {ordersTotalPages.toLocaleString("fa-IR")} —{" "}
            {ordersCount.toLocaleString("fa-IR")} سفارش
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={ordersPage <= 1 || ordersQuery.isFetching}
              onClick={() => setOrdersPage(ordersPage - 1)}
              className="h-9 px-4 rounded-xl bg-[#111111] border border-white/10 text-gray-300 hover:text-white hover:bg-white/5 font-bold disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
            >
              قبلی
            </button>
            <button
              type="button"
              disabled={ordersPage >= ordersTotalPages || ordersQuery.isFetching}
              onClick={() => setOrdersPage(ordersPage + 1)}
              className="h-9 px-4 rounded-xl bg-[#111111] border border-white/10 text-gray-300 hover:text-white hover:bg-white/5 font-bold disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
            >
              بعدی
            </button>
          </div>
        </div>
      )}

      {/* --- Order Details & Lifecycle Modal --- */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent
          className="bg-[#0e0e0e] border border-white/10 text-white w-[95vw] sm:max-w-4xl md:max-w-5xl p-6 max-h-[90vh] overflow-y-auto"
          dir="rtl"
        >
          <DialogHeader className="border-b border-white/10 pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <DialogTitle className="text-xl font-black flex items-center gap-2">
                <Package className="w-5 h-5 text-blue-400" />
                جزئیات سفارش #{selectedOrder?.order_number || selectedOrder?.id}
              </DialogTitle>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                {selectedOrder && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleDownloadInvoice(selectedOrder.order_number || selectedOrder.id || "")}
                    className="h-8 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1.5 shadow"
                  >
                    <Printer className="w-3.5 h-3.5" />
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
              <div className="p-4 rounded-2xl bg-[#141414] border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-gray-300">تغییر وضعیت مرسوله</h4>
                  <span className="text-[11px] text-gray-400">
                    وضعیت فعلی: <strong className="text-white">{getStatusBadge(selectedOrder.status || "").label}</strong>
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleStatusTransition(selectedOrder.id || selectedOrder.order_number || "", "paid")}
                    className={`p-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      selectedOrder.status === "paid"
                        ? "bg-indigo-500/30 border-indigo-500 text-white shadow-lg"
                        : "bg-[#1c1c1c] border-white/10 hover:bg-indigo-500/20 hover:border-indigo-500/40 text-indigo-300"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    تایید پرداخت (Paid)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusTransition(selectedOrder.id || selectedOrder.order_number || "", "packing")}
                    className={`p-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      selectedOrder.status === "packing" || selectedOrder.status === "processing"
                        ? "bg-purple-500/30 border-purple-500 text-white shadow-lg"
                        : "bg-[#1c1c1c] border-white/10 hover:bg-purple-500/20 hover:border-purple-500/40 text-purple-300"
                    }`}
                  >
                    <Package className="w-3.5 h-3.5" />
                    بسته‌بندی (Packing)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusTransition(selectedOrder.id || selectedOrder.order_number || "", "shipping")}
                    className={`p-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      selectedOrder.status === "shipping" || selectedOrder.status === "shipped"
                        ? "bg-blue-500/30 border-blue-500 text-white shadow-lg"
                        : "bg-[#1c1c1c] border-white/10 hover:bg-blue-500/20 hover:border-blue-500/40 text-blue-300"
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    تحویل به پست (Shipping)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusTransition(selectedOrder.id || selectedOrder.order_number || "", "delivered")}
                    className={`p-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      selectedOrder.status === "delivered"
                        ? "bg-emerald-500/30 border-emerald-500 text-white shadow-lg"
                        : "bg-[#1c1c1c] border-white/10 hover:bg-emerald-500/20 hover:border-emerald-500/40 text-emerald-300"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    تحویل مشتری (Delivered)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusTransition(selectedOrder.id || selectedOrder.order_number || "", "cancelled")}
                    className={`p-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      selectedOrder.status === "cancelled"
                        ? "bg-red-500/30 border-red-500 text-white shadow-lg"
                        : "bg-[#1c1c1c] border-white/10 hover:bg-red-500/20 hover:border-red-500/40 text-red-300"
                    }`}
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    لغو سفارش (Cancelled)
                  </button>
                </div>

                <div className="pt-2">
                  <Input
                    placeholder="یادداشت تغییر وضعیت (اختیاری)..."
                    value={transitionNote}
                    onChange={(e) => setTransitionNote(e.target.value)}
                    className="bg-[#181818] border-white/10 text-white rounded-xl text-xs h-9"
                  />
                </div>
              </div>

              {/* Customer Account & Shipping Details Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Account Owner Card */}
                <div className="p-4 rounded-2xl bg-[#141414] border border-white/10 space-y-3">
                  <h4 className="text-xs font-bold text-blue-400 flex items-center gap-1.5">
                    <User className="w-4 h-4 text-blue-400" />
                    مشخصات حساب کاربری خریدار
                  </h4>
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <span className="text-gray-500 block text-[11px]">نام خریدار:</span>
                      <span className="text-white font-bold block mt-0.5">
                        {selectedOrder.customer?.full_name || selectedOrder.customer_name || selectedOrder.shipping_address?.full_name || "کاربر سایت"}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 block text-[11px]">شماره همراه حساب:</span>
                      <span className="text-white font-mono block mt-0.5" dir="ltr">
                        {selectedOrder.customer?.phone || selectedOrder.customer_phone || selectedOrder.shipping_address?.phone || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 block text-[11px]">ایمیل خریدار:</span>
                      <span className="text-gray-300 font-mono text-[11px] block mt-0.5" dir="ltr">
                        {selectedOrder.customer?.email || selectedOrder.customer_email || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 block text-[11px]">روش ارسال انتخابی:</span>
                      <span className="text-amber-400 font-bold block mt-0.5">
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
                <div className="p-4 rounded-2xl bg-[#141414] border border-white/10 space-y-3">
                  <h4 className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-gray-400" />
                    اطلاعات تحویل‌گیرنده و نشانی پستی
                  </h4>
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <span className="text-gray-500 block text-[11px]">نام تحویل‌گیرنده:</span>
                      <span className="text-white font-bold block mt-0.5">
                        {selectedOrder.shipping_address?.full_name || selectedOrder.customer?.full_name || selectedOrder.customer_name || "ثبت نشده"}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 block text-[11px]">تلفن تماس تحویل‌گیرنده:</span>
                      <span className="text-white font-mono block mt-0.5" dir="ltr">
                        {selectedOrder.shipping_address?.phone || selectedOrder.customer?.phone || selectedOrder.customer_phone || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 block text-[11px]">استان و شهر:</span>
                      <span className="text-gray-200 block mt-0.5">
                        {[selectedOrder.shipping_address?.province, selectedOrder.shipping_address?.city].filter(Boolean).join("، ") || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 block text-[11px]">نشانی کامل پستی:</span>
                      <span className="text-gray-200 leading-relaxed block mt-0.5">
                        {selectedOrder.shipping_address?.address || "آدرس ثبت نشده"}
                      </span>
                    </div>
                    {selectedOrder.shipping_address?.postal_code && (
                      <div>
                        <span className="text-gray-500 block text-[11px]">کد پستی:</span>
                        <span className="text-white font-mono block mt-0.5" dir="ltr">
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
                  <h4 className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
                    <ShoppingBag className="w-4 h-4 text-gray-400" />
                    اقلام سفارش داده شده
                  </h4>
                  {isLoadingDetails && (
                    <span className="text-[11px] text-blue-400 flex items-center gap-1.5 animate-pulse">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      در حال دریافت ریز اقلام...
                    </span>
                  )}
                </div>
                <div className="p-4 rounded-2xl bg-[#141414] border border-white/10 space-y-3">
                  {isLoadingDetails && (!selectedOrder.items || selectedOrder.items.length === 0) ? (
                    <div className="space-y-3 py-2">
                      <div className="flex items-center justify-between animate-pulse">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-12 rounded-lg bg-white/5" />
                          <div className="space-y-2">
                            <div className="w-32 h-3 rounded bg-white/10" />
                            <div className="w-20 h-2.5 rounded bg-white/5" />
                          </div>
                        </div>
                        <div className="w-16 h-3 rounded bg-white/10" />
                      </div>
                    </div>
                  ) : selectedOrder.items && selectedOrder.items.length > 0 ? (
                    selectedOrder.items.map((item: any, idx: number) => {
                      const snap = item.product_snapshot || {};
                      const itemTitle = snap.title || item.product_title || item.name || `کالای شماره ${idx + 1}`;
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
                          className="flex items-center justify-between pb-3 border-b border-white/5 last:border-0 last:pb-0 text-xs"
                        >
                          <div className="flex items-center gap-3">
                            {finalImage && (
                              <img
                                src={finalImage}
                                alt={itemTitle}
                                className="w-10 h-12 object-cover rounded-lg border border-white/10 bg-[#181818]"
                                onError={(e) => {
                                  (e.currentTarget as HTMLElement).style.display = "none";
                                }}
                              />
                            )}
                            <div>
                              <span className="font-bold text-white block">
                                {itemTitle}
                              </span>
                              <span className="text-gray-400 text-[11px] block mt-0.5">
                                تعداد: {item.quantity} عدد {itemOptions ? `| ${itemOptions}` : ""}
                              </span>
                            </div>
                          </div>
                          <span className="font-bold text-white">
                            {formatPrice(parsePrice(item.price || item.unit_price) * item.quantity)}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <div className="text-gray-500 text-xs py-2">اطلاعات ریز اقلام موجود نیست</div>
                  )}
                </div>
              </div>

              {/* Total & Payment Summary */}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                <div className="space-y-1.5 text-xs text-gray-400 border-b border-white/10 pb-3">
                  {selectedOrder.subtotal !== undefined && selectedOrder.subtotal > 0 && (
                    <div className="flex justify-between items-center">
                      <span>جمع اقلام:</span>
                      <span className="text-white font-mono">{formatPrice(selectedOrder.subtotal)}</span>
                    </div>
                  )}
                  {selectedOrder.discount_amount !== undefined && selectedOrder.discount_amount > 0 && (
                    <div className="flex justify-between items-center text-emerald-400">
                      <span>تخفیف کوپن:</span>
                      <span className="font-mono">-{formatPrice(selectedOrder.discount_amount)}</span>
                    </div>
                  )}
                  {selectedOrder.shipping_cost !== undefined && (
                    <div className="flex justify-between items-center">
                      <span>هزینه ارسال:</span>
                      <span className="text-white font-mono">
                        {selectedOrder.shipping_cost > 0 ? formatPrice(selectedOrder.shipping_cost) : "رایگان"}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex justify-between items-center pt-1">
                  <span className="text-sm font-bold text-gray-300">مبلغ کل قابل پرداخت:</span>
                  <span className="text-lg font-black text-white">
                    {formatPrice(selectedOrder.total)}
                  </span>
                </div>

                {selectedOrder.payment_info?.tracking_code && (
                  <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs text-gray-400">
                    <span className="flex items-center gap-1.5 text-emerald-400 font-bold">
                      <CreditCard className="w-3.5 h-3.5" />
                      کد پیگیری پرداخت بانکی:
                    </span>
                    <span className="font-mono text-white" dir="ltr">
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
