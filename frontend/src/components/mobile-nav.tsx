"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ShoppingBag, User, LayoutGrid } from "lucide-react";
import { useCart } from "@/store/cart";
import { toPersianDigits } from "@/lib/price-utils";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "خانه", icon: Home, match: (p: string) => p === "/" },
  { href: "/products", label: "فروشگاه", icon: LayoutGrid, match: (p: string) => p === "/products" || p === "/search" },
  { href: "/checkout", label: "سبد خرید", icon: ShoppingBag, match: (p: string) => p === "/checkout" },
  { href: "/profile", label: "پروفایل", icon: User, match: (p: string) => p === "/profile" },
] as const;

export default function MobileNav() {
  const pathname = usePathname();
  const items = useCart((state) => state.items);
  const itemCount = items.reduce((total, item) => total + item.quantity, 0);

  return (
    <nav
      aria-label="ناوبری پایین موبایل"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-primary border-t border-white/15 pb-safe text-white"
    >
      <div className="flex items-center justify-around h-16 px-2">
        {NAV_ITEMS.map(({ href, label, icon: Icon, match }) => {
          const isActive = match(pathname || "");
          const isCart = href === "/checkout";
          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative flex flex-col items-center justify-center w-full h-full min-h-11 gap-1 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset",
                isActive ? "bg-white/15 font-bold text-white" : "text-white/90 hover:bg-white/10 hover:text-white",
              )}
            >
              <span className="relative inline-flex">
                <Icon aria-hidden="true" className="w-5 h-5" />
                {isCart && itemCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1.5 -right-2 min-w-4 h-4 px-1 bg-white text-primary text-[11px] rounded-full flex items-center justify-center font-black"
                  >
                    {toPersianDigits(itemCount)}
                  </span>
                )}
              </span>
              <span className="text-[11px]">
                {label}
                {isCart && itemCount > 0 && <span className="sr-only"> ({toPersianDigits(itemCount)} قلم)</span>}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
