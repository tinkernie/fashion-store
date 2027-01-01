"use client";

import React from "react";
import Link from "next/link";
import { ChevronLeft, Store, Barcode } from "lucide-react";
import { PosTerminal } from "@/components/admin/pos-terminal";

export default function AdminPosPage() {
  return (
    <div className="space-y-6" dir="rtl">
      {/* Breadcrumb & Navigation */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Link href="/admin" className="inline-flex items-center min-h-10 rounded-lg hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            داشبورد
          </Link>
          <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="text-foreground font-bold">صندوق فروش حضوری و بارکدخوان</span>
        </div>
      </div>

      {/* POS Terminal Wrapper */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden min-h-[75vh]">
        <PosTerminal isModal={false} />
      </div>
    </div>
  );
}

