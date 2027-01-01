"use client";

import { useState } from "react";
import { flexRender, type SortingState, type ColumnVisibilityState } from "@tanstack/react-table";
import {
  getCoreRowModel,
  getSortedRowModel,
  useLegacyTable,
  type LegacyColumnDef,
} from "@tanstack/react-table/legacy";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Clock,
  Columns3,
  Eye,
  Package,
  Printer,
  RotateCcw,
  Store,
  Truck,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatShamsiDate } from "@/lib/jalali";
import { formatPrice, parsePrice } from "@/lib/price-utils";
import { cn } from "@/lib/utils";

export interface AdminOrder {
  id?: string;
  order_number?: string;
  status?: string;
  customer_name?: string;
  customer_phone?: string;
  customer_email?: string;
  customer?: { full_name?: string; phone?: string; email?: string } | null;
  shipping_address?: {
    full_name?: string;
    phone?: string;
    province?: string;
    city?: string;
    address?: string;
    postal_code?: string;
  } | null;
  shipping_method?: string;
  items_count?: number;
  items?: unknown[];
  total?: number | string;
  subtotal?: number;
  discount_amount?: number;
  shipping_cost?: number;
  payment_info?: { tracking_code?: string } | null;
  placed_at?: string;
  created_at?: string;
  channel?: string;
}

export function getStatusBadge(status: string) {
  const s = (status || "").toLowerCase();
  switch (s) {
    case "delivered":
      return {
        bg: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        label: "تحویل داده شده",
        icon: CheckCircle2,
      };
    case "shipping":
    case "shipped":
      return {
        bg: "bg-blue-500/10 text-blue-400 border-blue-500/20",
        label: "تحویل به پست",
        icon: Truck,
      };
    case "packing":
    case "processing":
      return {
        bg: "bg-purple-500/10 text-purple-400 border-purple-500/20",
        label: "در حال بسته‌بندی",
        icon: Package,
      };
    case "paid":
      return {
        bg: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
        label: "پرداخت شده",
        icon: CheckCircle2,
      };
    case "cancelled":
      return {
        bg: "bg-red-500/10 text-red-400 border-red-500/20",
        label: "لغو شده",
        icon: XCircle,
      };
    case "returned":
      return {
        bg: "bg-orange-500/10 text-orange-400 border-orange-500/20",
        label: "مرجوع شده",
        icon: RotateCcw,
      };
    default:
      return {
        bg: "bg-amber-500/10 text-amber-400 border-amber-500/20",
        label: "در انتظار پرداخت",
        icon: Clock,
      };
  }
}

const COLUMN_LABELS: Record<string, string> = {
  order_number: "شماره سفارش",
  customer: "مشتری و تحویل‌گیرنده",
  items_count: "تعداد اقلام",
  total: "مبلغ کل (تومان)",
  status: "وضعیت سفارش",
  actions: "اقدام",
};

interface OrdersTableProps {
  orders: AdminOrder[];
  isLoading?: boolean;
  onOpenDetails: (order: AdminOrder) => void;
  onDownloadInvoice: (orderRef: string) => void;
}

export function OrdersTable({
  orders,
  isLoading = false,
  onOpenDetails,
  onDownloadInvoice,
}: OrdersTableProps) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>({});

  const columns: LegacyColumnDef<AdminOrder>[] = [
    {
      id: "order_number",
      accessorFn: (order) => order.order_number || order.id || "",
      header: "شماره سفارش",
      cell: ({ row }) => {
        const order = row.original;
        const orderId = order.order_number || order.id?.substring(0, 8) || "سفارش";
        const isPos = order.channel === "pos" || String(order.order_number || "").startsWith("POS-");

        return (
          <div className="space-y-0.5 font-bold text-white">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-sm block" dir="ltr">
                #{orderId}
              </span>
              {isPos && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                  <Store className="w-2.5 h-2.5" />
                  حضوری
                </span>
              )}
            </div>
            <span className="text-[10px] text-gray-400 font-sans">
              {formatShamsiDate(order.placed_at || order.created_at, { mode: "full", withTime: true })}
            </span>
          </div>
        );
      },
    },
    {
      id: "customer",
      accessorFn: (order) => order.customer_name || order.shipping_address?.full_name || "",
      header: "مشتری و تحویل‌گیرنده",
      cell: ({ row }) => {
        const order = row.original;
        const customer = order.customer_name || order.shipping_address?.full_name || "کاربر سایت";
        const phone = order.customer_phone || order.shipping_address?.phone || "";

        return (
          <div className="space-y-0.5">
            <span className="font-bold text-white block">{customer}</span>
            {phone && (
              <span className="text-[10px] text-gray-400 font-mono block" dir="ltr">
                {phone}
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: "items_count",
      accessorFn: (order) => order.items_count ?? order.items?.length ?? 1,
      header: "تعداد اقلام",
      cell: ({ row }) => {
        const itemCount = row.original.items_count ?? row.original.items?.length ?? 1;
        return <span className="text-gray-300">{itemCount.toLocaleString("fa-IR")} قلم کالا</span>;
      },
    },
    {
      id: "total",
      accessorFn: (order) => parsePrice(order.total),
      header: "مبلغ کل (تومان)",
      cell: ({ row }) => (
        <span className="font-bold text-white text-xs md:text-sm">{formatPrice(row.original.total)}</span>
      ),
    },
    {
      id: "status",
      accessorFn: (order) => getStatusBadge(order.status || "").label,
      header: "وضعیت سفارش",
      cell: ({ row }) => {
        const badge = getStatusBadge(row.original.status || "");
        const Icon = badge.icon;
        return (
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${badge.bg}`}
          >
            <Icon className="w-3.5 h-3.5" />
            {badge.label}
          </span>
        );
      },
    },
    {
      id: "actions",
      header: "اقدام",
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const order = row.original;
        return (
          <div className="flex items-center gap-2 justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onDownloadInvoice(order.order_number || order.id || "");
              }}
              className="h-9 px-2.5 rounded-xl border-white/10 bg-white/5 hover:bg-white/10 text-cyan-400 hover:text-cyan-300 font-bold text-xs flex items-center gap-1.5 transition-all"
              title="دانلود فاکتور A5 (PDF)"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">فاکتور</span>
            </Button>

            <Button
              onClick={() => onOpenDetails(order)}
              className="h-9 px-3.5 rounded-xl bg-white/10 text-white hover:bg-white hover:text-black font-bold text-xs transition-all flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>جزئیات</span>
            </Button>
          </div>
        );
      },
    },
  ];

  const table = useLegacyTable<AdminOrder>({
    data: orders,
    columns,
    state: { sorting, columnVisibility },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const rows = table.getRowModel().rows;
  const visibleColumnCount = table.getVisibleLeafColumns().length;

  return (
    <div className="bg-[#111111] border border-white/10 rounded-3xl overflow-hidden shadow-xl">
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#141414]">
        <span className="text-[11px] text-gray-400">
          {orders.length.toLocaleString("fa-IR")} سفارش در این صفحه
        </span>
        <DropdownMenu dir="rtl">
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white/5 border border-white/10 text-gray-300 hover:text-white hover:bg-white/10 text-xs font-bold cursor-pointer transition-colors"
            >
              <Columns3 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ستون‌ها</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="bg-[#161616] border border-white/10 text-gray-200 w-52"
          >
            <DropdownMenuLabel className="text-[11px] text-gray-500">نمایش ستون‌ها</DropdownMenuLabel>
            {table
              .getAllLeafColumns()
              .filter((column) => column.getCanHide())
              .map((column) => (
                <DropdownMenuCheckboxItem
                  key={column.id}
                  checked={column.getIsVisible()}
                  onCheckedChange={(checked) => column.toggleVisibility(Boolean(checked))}
                  onSelect={(e) => e.preventDefault()}
                  className="text-xs focus:bg-white/10 focus:text-white"
                >
                  {COLUMN_LABELS[column.id] || column.id}
                </DropdownMenuCheckboxItem>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-right text-xs">
          <thead className="bg-[#161616] text-gray-400 border-b border-white/10">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  const direction = header.column.getIsSorted();
                  const isActions = header.column.id === "actions";

                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={
                        canSort
                          ? direction === "asc"
                            ? "ascending"
                            : direction === "desc"
                            ? "descending"
                            : "none"
                          : undefined
                      }
                      className={cn(
                        "p-4 md:p-5 font-bold whitespace-nowrap",
                        isActions && "text-left"
                      )}
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1.5 cursor-pointer hover:text-white transition-colors"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {direction === "asc" ? (
                            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : direction === "desc" ? (
                            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <ArrowUpDown className="w-3.5 h-3.5 opacity-50" aria-hidden="true" />
                          )}
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-white/5">
            {isLoading ? (
              <tr>
                <td colSpan={visibleColumnCount} className="text-center py-12 text-gray-500">
                  در حال دریافت سفارشات...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={visibleColumnCount} className="text-center py-12 text-gray-500">
                  هیچ سفارشی در این وضعیت یافت نشد.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="hover:bg-white/5 transition-colors">
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className={cn("p-4 md:p-5", cell.column.id === "actions" && "text-left")}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
