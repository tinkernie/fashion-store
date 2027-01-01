"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import { ShoppingBag, User, Search, Trash2, Menu, Loader2, Sparkles, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MaviWordmark } from "@/components/ui/mavi-wordmark";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCart } from "@/store/cart";
import { useWishlist } from "@/store/wishlist";
import { useNotifications } from "@/store/notifications";
import NotificationDropdown from "@/components/notification-dropdown";
import { api } from "@/lib/api";
import { getApiErrorMessage } from "@/lib/error-utils";
import { formatPrice, formatPriceNumber, toPersianDigits } from "@/lib/price-utils";
import { isTokenExpired, clearAuthSession, getStoredAuth, parseJwtPayload } from "@/lib/auth";
import { LogoutConfirmationDialog } from "@/components/ui/logout-confirmation-dialog";
import { SearchCommand } from "@/components/search-command";

export default function Navbar() {
  const router = useRouter();
  const {
    items,
    removeItem,
    fetchCart,
    updateQuantity,
    applyCoupon,
    removeCoupon,
    coupon,
    getTotal,
    getDiscountAmount,
    getFinalTotal,
  } = useCart();
  const { fetchWishlist } = useWishlist();

  const [couponInput, setCouponInput] = useState("");
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isSuperuser, setIsSuperuser] = useState(false);
  const [isLogoutDialogOpen, setIsLogoutDialogOpen] = useState(false);
  const [userDisplayName, setUserDisplayName] = useState<string | null>(null);

  const checkAuth = () => {
    if (typeof window === "undefined") return;
    const { accessToken, refreshToken, user } = getStoredAuth();

    // Check if user has an active, valid token or refresh token
    const hasValidAccess = accessToken && !isTokenExpired(accessToken, 0);
    const hasValidRefresh = refreshToken && !isTokenExpired(refreshToken, 0);
    const authenticated = Boolean(hasValidAccess || hasValidRefresh);

    setIsLoggedIn(authenticated);

    if (authenticated) {
      let superuserFlag = Boolean(user?.is_superuser || user?.is_staff);
      if (!superuserFlag && accessToken) {
        const payload = parseJwtPayload(accessToken);
        if (payload?.is_superuser || payload?.is_staff) {
          superuserFlag = true;
        }
      }
      setIsSuperuser(superuserFlag);

      if (!superuserFlag && accessToken) {
        api.get("/api/users/me/").then((res) => {
          if (res.data?.is_superuser || res.data?.is_staff) {
            setIsSuperuser(true);
          }
        }).catch(() => {});
      }

      if (user) {
        setUserDisplayName(
          [user.first_name, user.last_name].filter(Boolean).join(" ") || user.phone_number || user.email || "کاربر گرامی"
        );
      } else if (accessToken) {
        try {
          const payload = parseJwtPayload(accessToken);
          setUserDisplayName(payload?.phone_number || payload?.phone || payload?.email || "کاربر گرامی");
        } catch {
          setUserDisplayName("کاربر گرامی");
        }
      } else {
        setUserDisplayName("کاربر گرامی");
      }
    } else {
      setIsSuperuser(false);
      setUserDisplayName(null);
      // Clean up orphaned user state if tokens are already expired/gone
      if (accessToken || refreshToken || user) {
        clearAuthSession({ notify: false, redirect: false });
      }
    }
  };

  useEffect(() => {
    checkAuth();
    const handleAuthEvent = () => checkAuth();
    window.addEventListener("auth-change", handleAuthEvent);
    window.addEventListener("storage", handleAuthEvent);
    return () => {
      window.removeEventListener("auth-change", handleAuthEvent);
      window.removeEventListener("storage", handleAuthEvent);
    };
  }, []);

  const handleLogout = async () => {
    const refresh = typeof window !== "undefined" ? localStorage.getItem("refresh_token") : null;
    if (refresh) {
      try {
        await api.post("/api/auth/logout/", { refresh });
      } catch {
        // Graceful silent fallback
      }
    }
    clearAuthSession({ notify: false, redirect: false });
    setIsLoggedIn(false);
    setUserDisplayName(null);
    useNotifications.getState().resetNotifications();
    toast.success("با موفقیت از حساب کاربری خارج شدید");
    router.push("/");
  };
  
  // Initialize Global Data from Backend
  useEffect(() => {
    const initData = async () => {
      try {
        await fetchCart();
        const { accessToken, refreshToken } = getStoredAuth();
        if (accessToken && (!isTokenExpired(accessToken, 0) || (refreshToken && !isTokenExpired(refreshToken, 0)))) {
          await fetchWishlist();
        }
      } catch {
        // Graceful silent fallback
      }
    };
    initData();
  }, [fetchCart, fetchWishlist]);

  // Search palette (Cmd/Ctrl+K)
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const navWrapRef = useRef<HTMLDivElement>(null);
  const [cartListRef] = useAutoAnimate<HTMLDivElement>();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Tuck the floating navbar away while scrolling down and bring it back on scroll up.
  useEffect(() => {
    const el = navWrapRef.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    (async () => {
      const [{ default: gsap }, { ScrollTrigger }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);

      const hide = gsap.to(el, {
        yPercent: -140,
        autoAlpha: 0,
        duration: 0.35,
        ease: "power2.out",
        paused: true,
      });
      const trigger = ScrollTrigger.create({
        start: 0,
        end: "max",
        onUpdate: (self) => {
          const dialogOpen = document.querySelector('[role="dialog"][data-state="open"]');
          if (window.scrollY < 80 || dialogOpen) {
            hide.reverse();
            return;
          }
          if (self.direction === 1) hide.play();
          else hide.reverse();
        },
      });
      cleanup = () => {
        trigger.kill();
        hide.kill();
      };
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  // Cart Totals
  const itemCount = items.reduce((total, item) => total + item.quantity, 0);
  const cartTotal = items.reduce((total, item) => total + (item.price * item.quantity), 0);

  return (
    <div className="fixed top-4 md:top-6 left-0 right-0 z-50 flex justify-center px-2 sm:px-4" ref={navWrapRef}>
      <motion.nav
        layout
        transition={{ type: "spring", stiffness: 350, damping: 30 }}
        className="relative overflow-hidden w-full bg-[#0082CA] backdrop-blur-2xl border border-white/25 rounded-full h-16 flex items-center justify-between px-3 sm:px-5 md:px-7 text-white shadow-xl shadow-[#0082CA]/30 max-w-5xl transition-all duration-300"
        dir="rtl"
      >
        {/* Right side: Brand Logo */}
        <Link href="/" className="flex items-center text-white hover:text-sky-100 shrink-0 transition-all group">
          <MaviWordmark className="h-5 sm:h-6 w-auto text-white drop-shadow-sm group-hover:scale-105 transition-transform" />
        </Link>

        {/* Center Section: Navigation Links (hidden on <lg to prevent tablet squashing) */}
        <div className="flex-1 flex items-center justify-center px-2 md:px-6 relative min-w-0">
          <div className="hidden lg:flex items-center gap-1.5 xl:gap-3 text-sm font-medium">
            <Link href="/products" className="text-white/95 hover:text-white hover:bg-white/15 px-3 py-1.5 rounded-full transition-all text-xs lg:text-sm font-semibold whitespace-nowrap">فروشگاه و کاتالوگ</Link>
            <Link href="/search?sort=newest" className="text-white/95 hover:text-white hover:bg-white/15 px-3 py-1.5 rounded-full transition-all text-xs lg:text-sm font-semibold whitespace-nowrap">جدیدترین‌ها</Link>
            <Link href="/search?sort=best_selling" className="text-white/95 hover:text-white hover:bg-white/15 px-3 py-1.5 rounded-full transition-all text-xs lg:text-sm font-semibold whitespace-nowrap">پرفروش‌ترین‌ها</Link>
            <Link href="/search?sort=trending" className="text-white/95 hover:text-white hover:bg-white/15 px-3 py-1.5 rounded-full transition-all text-xs lg:text-sm font-semibold whitespace-nowrap">ترندها</Link>
            <Link href="/blog" className="text-white/95 hover:text-white hover:bg-white/15 px-3 py-1.5 rounded-full transition-all text-xs lg:text-sm font-semibold whitespace-nowrap">مجله و وبلاگ</Link>
          </div>
        </div>

        {/* Left Side: Actions (Search Button, User, Cart Drawer, Mobile Menu) */}
        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3 text-white shrink-0 flex-nowrap">
          {/* Circular Search Trigger Button (Visually on the right) */}
          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/25 flex items-center justify-center cursor-pointer transition-all shrink-0 hover:scale-105 active:scale-95"
            aria-label="جستجو"
            aria-haspopup="dialog"
          >
            <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />
          </button>

          {/* User Dropdown (Visible on all screens, compact icon-only on mobile when logged in) */}
          <DropdownMenu dir="rtl">
            <DropdownMenuTrigger asChild>
              <button 
                className={cn(
                  "flex items-center gap-1 sm:gap-1.5 rounded-full transition-all outline-none cursor-pointer text-[10px] sm:text-xs font-semibold select-none shrink-0",
                  isLoggedIn 
                    ? "p-2 sm:px-3 sm:py-1.5 bg-white/20 hover:bg-white/30 ring-1 ring-white/30 text-white" 
                    : "px-2.5 sm:px-3 py-1 sm:py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white"
                )}
                aria-label="حساب کاربری"
              >
                <div className="relative flex items-center justify-center">
                  <User className="w-4 h-4 shrink-0" />
                  {isLoggedIn && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 absolute -top-0.5 -right-0.5 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
                  )}
                </div>
                {isLoggedIn ? (
                  <span className="hidden sm:inline truncate max-w-[110px]">
                    {userDisplayName || "حساب کاربری"}
                  </span>
                ) : (
                  <span className="truncate max-w-[70px] xs:max-w-[85px] sm:max-w-[110px]">
                    ورود / ثبت‌نام
                  </span>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="bg-white border border-sky-100 text-slate-800 w-52 rounded-2xl shadow-2xl mt-2 p-2 font-sans">
              {isLoggedIn ? (
                <>
                  <div className="px-3 py-2 border-b border-sky-100 mb-1">
                    <p className="text-[11px] text-slate-400">حساب کاربری</p>
                    <p className="text-xs font-bold text-slate-800 truncate">{userDisplayName}</p>
                  </div>
                  {isSuperuser && (
                    <>
                      <DropdownMenuItem asChild className="focus:bg-amber-50 focus:text-amber-800 cursor-pointer rounded-xl text-right font-bold text-amber-700">
                        <Link href="/admin" className="flex items-center justify-between w-full">
                          <span>پنل مدیریت</span>
                          <ShieldCheck className="w-4 h-4 text-amber-600" />
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator className="bg-sky-100" />
                    </>
                  )}
                  <DropdownMenuItem asChild className="focus:bg-sky-50 focus:text-[#0082CA] cursor-pointer rounded-xl text-right">
                    <Link href="/profile">پروفایل کاربری</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild className="focus:bg-sky-50 focus:text-[#0082CA] cursor-pointer rounded-xl text-right">
                    <Link href="/profile">سفارش‌های من</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild className="focus:bg-sky-50 focus:text-[#0082CA] cursor-pointer rounded-xl text-right">
                    <Link href="/profile">لیست علاقه‌مندی‌ها</Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="bg-sky-100" />
                  <DropdownMenuItem
                    onClick={() => setIsLogoutDialogOpen(true)}
                    className="focus:bg-rose-50 text-rose-500 hover:text-rose-600 cursor-pointer rounded-xl text-right font-bold text-xs"
                  >
                    خروج از حساب کاربری
                  </DropdownMenuItem>
                </>
              ) : (
                <DropdownMenuItem asChild className="focus:bg-sky-50 focus:text-[#0082CA] cursor-pointer rounded-xl text-right">
                  <Link href="/auth">ورود / ثبت‌نام</Link>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Customer Notifications (Strictly visible only when logged in, hidden for guests) */}
          {isLoggedIn && (
            <NotificationDropdown />
          )}

          {/* Shopping Cart Drawer */}
          <div className="flex items-center shrink-0">
            <Sheet>
              <SheetTrigger asChild>
                <button 
                  className="relative p-2 text-white hover:bg-white/20 rounded-full transition-colors cursor-pointer outline-none flex items-center shrink-0"
                  aria-label="سبد خرید"
                >
                  <ShoppingBag className="w-5 h-5 text-white" />
                  {itemCount > 0 && (
                    <span className="absolute -bottom-0.5 -right-0.5 sm:-top-1 sm:-right-1 bg-white text-[#0082CA] font-black text-[10px] w-4 h-4 rounded-full flex items-center justify-center shadow-md ring-1 ring-sky-100">
                      {toPersianDigits(itemCount)}
                    </span>
                  )}
                </button>
              </SheetTrigger>
              <SheetContent side="right" className="bg-white border-l border-sky-100 text-slate-800 w-full sm:max-w-md flex flex-col p-6 font-sans" dir="rtl">
                    <SheetHeader className="text-right pb-4 border-b border-sky-100 flex flex-row items-center justify-between">
                      <SheetTitle className="text-[#0B192C] text-lg font-black font-sans flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-[#0082CA] text-white flex items-center justify-center shadow-md shadow-[#0082CA]/25">
                          <ShoppingBag className="w-4 h-4 text-white" />
                        </div>
                        سبد خرید ({toPersianDigits(itemCount)})
                      </SheetTitle>
                    </SheetHeader>
                    
                    <div ref={cartListRef} className="flex-1 overflow-y-auto py-4 space-y-4">
                      {items.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-center space-y-4 text-slate-400 py-12">
                          <ShoppingBag className="w-14 h-14 opacity-25 text-[#0082CA]" />
                          <p className="text-sm font-medium">سبد خرید شما در حال حاضر خالی است.</p>
                          <SheetClose asChild>
                            <Button asChild className="rounded-xl bg-[#0082CA] hover:bg-[#0072B5] text-white font-bold text-xs h-10 px-5 shadow-sm">
                              <Link href="/products">مشاهده کاتالوگ فروشگاه</Link>
                            </Button>
                          </SheetClose>
                        </div>
                      ) : (
                        items.map((item) => {
                          const productTarget = item.product_slug || item.slug || item.product_id || item.id;
                          return (
                            <div key={item.id} className="flex gap-3 items-center bg-sky-50/50 hover:bg-sky-50 p-3 rounded-2xl border border-sky-100 transition-colors group">
                              <SheetClose asChild>
                                <Link
                                  href={`/products/${productTarget}`}
                                  className="flex gap-3 items-center flex-1 min-w-0 cursor-pointer text-right"
                                >
                                  <img
                                    src={item.imageUrl || "/placeholder.webp"}
                                    alt={item.name}
                                    className="w-16 h-20 object-cover rounded-xl border border-sky-100 shadow-sm group-hover:scale-102 transition-transform shrink-0"
                                  />
                                  <div className="flex-1 space-y-1 min-w-0">
                                    <h4 className="font-bold text-sm text-slate-800 group-hover:text-[#0082CA] transition-colors line-clamp-1">
                                      {item.name}
                                    </h4>
                                    {item.size && (
                                      <div className="text-xs text-slate-500 truncate">
                                        سایز: {item.size}
                                      </div>
                                    )}
                                    <div className="text-xs text-[#006CA8] font-bold">
                                      {formatPriceNumber(item.price)} تومان × {item.quantity}
                                    </div>
                                  </div>
                                </Link>
                              </SheetClose>
                              <button
                                type="button"
                                onClick={() => removeItem(item.id, item.size, item.variant_id)}
                                className="text-slate-400 hover:text-rose-500 transition-colors p-2 cursor-pointer shrink-0"
                                aria-label="حذف از سبد خرید"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {items.length > 0 && (
                      <div className="border-t border-sky-100 pt-4 space-y-4">
                        {/* Coupon Box */}
                        <div className="flex gap-2">
                          <Input
                            placeholder="کد تخفیف..."
                            value={couponInput}
                            onChange={(e) => setCouponInput(e.target.value)}
                            disabled={!!coupon}
                            className="bg-sky-50/60 border-sky-200 text-slate-800 rounded-xl text-xs h-10 placeholder:text-slate-400"
                          />
                          {coupon ? (
                            <Button
                              onClick={() => removeCoupon()}
                              variant="destructive"
                              size="sm"
                              className="rounded-xl text-xs shrink-0 cursor-pointer"
                            >
                              حذف کد
                            </Button>
                          ) : (
                            <Button
                              onClick={async () => {
                                if (!couponInput.trim()) return;
                                setIsApplyingCoupon(true);
                                try {
                                  await applyCoupon(couponInput.trim());
                                  toast.success("کد تخفیف اعمال شد");
                                  setCouponInput("");
                                } catch (err) {
                                  toast.error(getApiErrorMessage(err, "کد تخفیف نامعتبر است"));
                                } finally {
                                  setIsApplyingCoupon(false);
                                }
                              }}
                              disabled={isApplyingCoupon || !couponInput.trim()}
                              variant="secondary"
                              size="sm"
                              className="rounded-xl text-xs shrink-0 cursor-pointer bg-sky-100 text-[#006CA8] hover:bg-sky-200 border border-sky-200"
                            >
                              {isApplyingCoupon ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "اعمال"}
                            </Button>
                          )}
                        </div>

                        {/* Summary Details */}
                        <div className="space-y-1.5 text-xs text-slate-500">
                          <div className="flex justify-between">
                            <span>جمع اقلام:</span>
                            <span className="font-semibold text-slate-700">{formatPrice(getTotal())}</span>
                          </div>
                          {coupon && (
                            <div className="flex justify-between text-emerald-600 font-medium">
                              <span>تخفیف ({coupon.code}):</span>
                              <span>- {formatPrice(getDiscountAmount())}</span>
                            </div>
                          )}
                          <div className="flex justify-between text-sm font-bold text-slate-900 pt-2 border-t border-sky-100">
                            <span>مبلغ قابل پرداخت:</span>
                            <span className="text-[#0082CA] text-base">{formatPrice(getFinalTotal())}</span>
                          </div>
                        </div>

                        <SheetClose asChild>
                          <Button asChild className="w-full bg-[#0082CA] text-white hover:bg-[#006CA8] font-bold rounded-2xl h-12 shadow-lg shadow-[#0082CA]/25 cursor-pointer">
                            <Link href="/checkout">ثبت سفارش و پرداخت</Link>
                          </Button>
                        </SheetClose>
                      </div>
                    )}
                  </SheetContent>
                </Sheet>
              </div>

          {/* Mobile Navigation Sheet (visible on <lg screens) */}
          <div className="lg:hidden flex items-center">
            <Sheet>
              <SheetTrigger asChild>
                <button 
                  className="p-2 text-white hover:bg-white/20 rounded-full transition-colors cursor-pointer outline-none"
                  aria-label="منوی ناوبری اصلی"
                >
                  <Menu className="w-5 h-5 text-white" />
                </button>
              </SheetTrigger>
              <SheetContent side="right" className="bg-white border-l border-sky-100 text-slate-800 w-[280px] flex flex-col p-6 font-sans" dir="rtl">
                <SheetHeader className="text-right pb-6 border-b border-sky-100">
                  <SheetTitle className="text-[#0082CA] text-2xl font-black font-sans flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-[#0082CA] text-white flex items-center justify-center shadow-md shadow-[#0082CA]/25">
                      <Sparkles className="w-4 h-4 text-white" />
                    </div>
                    <span>ماوی</span>
                    <MaviWordmark className="h-4.5 w-auto text-[#0082CA]" />
                  </SheetTitle>
                </SheetHeader>
                <div className="flex flex-col gap-5 py-6 text-base font-medium">
                  <SheetClose asChild><Link href="/products" className="hover:text-[#0082CA] transition-colors text-slate-700">فروشگاه و کاتالوگ</Link></SheetClose>
                  <SheetClose asChild><Link href="/search?sort=newest" className="hover:text-[#0082CA] transition-colors text-slate-700">جدیدترین محصولات</Link></SheetClose>
                  <SheetClose asChild><Link href="/search?sort=best_selling" className="hover:text-[#0082CA] transition-colors text-slate-700">پرفروش‌ترین‌ها</Link></SheetClose>
                  <SheetClose asChild><Link href="/search?sort=trending" className="hover:text-[#0082CA] transition-colors text-slate-700">ترندها</Link></SheetClose>
                  <SheetClose asChild><Link href="/blog" className="hover:text-[#0082CA] transition-colors text-slate-700">مجله و وبلاگ مد</Link></SheetClose>
                  
                  <div className="border-t border-sky-100 pt-5 flex flex-col gap-4">
                    {isLoggedIn ? (
                      <>
                        <div className="pb-1">
                          <p className="text-[11px] text-slate-400">کاربر وارد شده:</p>
                          <p className="text-xs font-bold text-emerald-600 truncate">{userDisplayName}</p>
                        </div>
                        {isSuperuser && (
                          <SheetClose asChild>
                            <Link href="/admin" className="flex items-center gap-2 text-amber-600 font-bold hover:text-amber-700 py-1">
                              <ShieldCheck className="w-4 h-4 text-amber-500" />
                              <span>پنل مدیریت</span>
                            </Link>
                          </SheetClose>
                        )}
                        <SheetClose asChild><Link href="/profile" className="hover:text-[#0082CA] transition-colors text-slate-700">پروفایل کاربری</Link></SheetClose>
                        <SheetClose asChild>
                          <button
                            onClick={() => setIsLogoutDialogOpen(true)}
                            className="text-right text-rose-500 hover:text-rose-600 transition-colors font-bold text-sm cursor-pointer"
                          >
                            خروج از حساب کاربری
                          </button>
                        </SheetClose>
                      </>
                    ) : (
                      <SheetClose asChild><Link href="/auth" className="hover:text-[#0082CA] transition-colors text-slate-700 font-bold">ورود / ثبت‌نام</Link></SheetClose>
                    )}
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>

        </div>

      </motion.nav>

      <SearchCommand open={isSearchOpen} onOpenChange={setIsSearchOpen} />

      <LogoutConfirmationDialog
        open={isLogoutDialogOpen}
        onOpenChange={setIsLogoutDialogOpen}
        onConfirm={handleLogout}
      />
    </div>
  );
}