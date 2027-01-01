# Walkthrough: هم‌ترازی کتابخانه‌های UI با `sample_project` (mem-vault-ui)

تاریخ: 2027-01-01 · وضعیت: در انتظار تأیید صریح کاربر · antislop: `during` (global preference)

## 1. Task Overview

پروژه‌ی فعلی (`frontend`: Next.js 16 App Router، React 19.2، Tailwind CSS 4، فروشگاه مد ماوی با RTL فارسی) از نظر کتابخانه‌های UI و ابزارها با پروژه‌ی نمونه‌ی `sample_project` (mem-vault-ui، React 19 + Vite + Tailwind 4) هم‌تراز می‌شود. رویکرد تأییدشده‌ی کاربر: **جایگزینی هدفمند**؛ یعنی کتابخانه‌های غایب نصب و در نقاط معادل، جای کدهای دست‌ساز را بگیرند، بدون بازنویسی بخش‌هایی که کد فعلی سالم دارند. برای انیمیشن و اسکرول ویترین: **GSAP + Lenis** در کنار framer-motion موجود. برای تایپوگرافی: **فونت‌های IRANYekan از پوشه‌ی fonts پروژه‌ی نمونه** جایگزین وزیرمتن می‌شود و وزیرمتن از سایت حذف می‌شود.

## 2. Confirmed Requirements

از پاسخ‌های کاربر در این نشست:

1. **سطح پیاده‌سازی**: جایگزینی هدفمند. بسته‌های غایب نصب و در نقاط معادل استفاده شوند: Embla + PhotoSwipe برای گالری محصول، cmdk برای جست‌وجوی ⌘K، TanStack Query/Table برای جدول سفارش‌های ادمین، auto-animate برای سبد خرید، GSAP + Lenis برای اسکرول ویترین. بقیه‌ی کد فعلی دست‌نخورده می‌ماند.
2. **انیمیشن**: GSAP + Lenis برای اسکرول نرم و ریویل‌های اسکرولی فقط در ویترین (نه ادمین)؛ framer-motion موجود برای میکروتعامل‌ها می‌ماند.
3. **فونت**: «فونت‌های پوشه‌ی fonts در sample project برای فونت سایت استفاده شوند و وزیرمتن فعلی حذف شود.»
4. **موارد ویژه‌ی نمونه** (react-isokit، فونت‌های National Park/JetBrains Mono، react-aria/interactions): به توصیه‌ی پیشنهادی کنار گذاشته می‌شوند؛ کاربر فقط برای فونت‌ها تصمیم متفاوت داد.
5. قواعد `AGENTS.md`: هیچ تغییری روی کد/کانفیگ قبل از تأیید این walkthrough؛ کپی جدید رابط کاربری انسانی؛ بنرها فقط از CMS؛ Commit به main و push و deploy پس از تأیید تست‌ها.
6. تعارض با مستندات: `DESIGN.md`، `DESIGN_SYSTEM.md` و `AGENTS.md` وزیرمتن را الزام کرده‌اند. درخواست صریح کاربر (اولویت ۱ سلسله‌مراتب تصمیم طراحی) بر آن‌ها حاکم است و مستندات به IRANYekan به‌روزرسانی می‌شوند.

## 3. Current-State Analysis

### 3.1 کتابخانه‌های `sample_project` و نحوه‌ی مصرف واقعی

| بسته | کاربرد واقعی در نمونه | فایل‌های شاخص |
| --- | --- | --- |
| `gsap` | ریویل اسکرولی، بک‌گراند SVG، هدر hide/show | `lib/motion.tsx`، `components/ui/reveal-text.tsx`، `components/landing/VaultBlueprintBg.tsx`، `pages/Landing.tsx` |
| `lenis` | اسکرول نرم متصل به ticker گسپ | `lib/motion.tsx` |
| `embla-carousel-react` | اسلایدر مدیا با پشتیبانی RTL | `components/ui/media-gallery.tsx` |
| `photoswipe` | لایت‌باکس زوم با import پویا | `components/ui/media-gallery.tsx` |
| `cmdk` | پالت فرمان ⌘K روی Radix Dialog | `components/ui/command-palette.tsx` |
| `@tanstack/react-query` | کش و وضعیت داده‌ی کلاینت | `lib/query-client.ts`، `App.tsx` |
| `@tanstack/react-table` | جدول با سورت و نمایش/مخفی‌سازی ستون | `components/ui/data-table.tsx`، `pages/dashboard/Audit.tsx`، `Usage.tsx` |
| `@formkit/auto-animate` | انیمیشن ورود/خروج آیتم‌های لیست | `pages/dashboard/Memories.tsx` |
| `@react-aria/interactions` | `usePress`/`useHover` در دکمه‌ی spotlight | `components/ui/spotlight-button.tsx` |
| `react-loading-skeleton` | اسکلتون تم‌دار | `components/ui/skeletons.tsx` |
| `react-isokit` | تصویر ایزومتریک درِ خزانه | `components/ui/vault-door.tsx` |
| `motion` | میکروتعامل‌ها (۳۵ فایل) | سراسر `src` |
| `@fontsource-variable/vazirmatn` | فونت فارسی نمونه | `styles/base.css` |
| `@fontsource-variable/national-park`، `jetbrains-mono` | فونت لاتین/مونو نمونه | `styles/base.css` |
| `react-router-dom` | مسیربندی SPA | `App.tsx` |
| `radix` (`dialog`، `dropdown-menu`، `slot`، `tooltip`) | پرایمیتیوهای دسترس‌پذیر | `components/ui/*` |
| `sonner`، `zustand`، `react-hook-form`، `@hookform/resolvers`، `zod`، `lucide-react`، `class-variance-authority`، `clsx`، `tailwind-merge` | پایه‌های UI/فرم/استیت | چندین فایل |

### 3.2 وضعیت پروژه‌ی فعلی (`frontend/package.json`)

- **معادل موجود (بدون اقدام)**: `framer-motion` ↔ `motion`؛ `radix-ui` + `@radix-ui/react-slot`/`alert-dialog`/`label` ↔ Radixهای نمونه؛ `sonner`، `zustand`، `react-hook-form`، `@hookform/resolvers`، `zod`، `lucide-react`، `class-variance-authority`، `clsx`، `tailwind-merge` عیناً نصب‌اند؛ Next App Router ↔ `react-router-dom`؛ `components/ui/skeleton.tsx` (pulse تم‌دار) ↔ `react-loading-skeleton`.
- **غایب**: `gsap`، `lenis`، `embla-carousel-react`، `photoswipe`، `cmdk`، `@tanstack/react-query`، `@tanstack/react-table`، `@formkit/auto-animate`.
- **تایپوگرافی فعلی**: `frontend/src/app/layout.tsx` از `next/font/google` وزیرمتن را با متغیر `--font-vazirmatn` لود می‌کند؛ `globals.css` خط ۱۰: `--font-sans: var(--font-vazirmatn)`؛ `--font-mono` به `--font-geist-mono` اشاره دارد که هیچ‌جا لود نمی‌شود (مونوی مرده).
- **فونت‌های نمونه**: `sample_project/fonts/` شامل ۸ وزن TTF ایران‌یکان (Thin تا ExtraBlack، ۵۷ تا ۶۲KB هرکدام) و `Marhey-Bold.woff2` (۱۵KB، در هیچ فایل نمونه استفاده نشده). خود سایت نمونه `sample_project/src/assets/fonts/` را با ۴ وزن woff2 (Regular 400، Medium 500، Bold 700، ExtraBold 800، هرکدام ~۲۶–۲۷KB) در `base.css` تعریف کرده و سرو می‌کند. لاتین/مونو نمونه National Park و JetBrains Mono است.
- **گالری محصول**: `components/products/product-gallery.tsx` (۸۹۵ خط) سوایپ، زوم/پن/پینچ، تامبنیل، کیبورد و لایت‌باکس تمام‌صفحه را دستی با framer-motion پیاده کرده؛ در `product-detail-client.tsx:789` مصرف می‌شود.
- **جست‌وجو**: `components/navbar.tsx` یک اکاردئون inline با debounce ۲۵۰ms روی `/api/products/?search=`، میان‌بر Ctrl/Cmd+K و Enter به `/search?q=` دارد. صفحه‌ی `/search` و `AnimatedSearchBar` جدا هستند و دست‌نخورده می‌مانند.
- **ادمین سفارش‌ها**: `app/admin/orders/page.tsx` (۷۴۸ خط) با `useEffect` + `useState`، تب‌های وضعیت، فیلتر جست‌وجوی کلاینتی، جدول دستی ۶ ستونه، صفحه‌بندی سروری ۵۰تایی (`adminApi.getOrdersPage`)، مودال جزئیات (`adminApi.getOrder`) و تغییر وضعیت (`adminApi.transitionOrderStatus`).
- **سبد خرید**: کشوی `Sheet` در `navbar.tsx` با لیست `items.map` از استور zustand (`store/cart.ts`).
- **اسکرول**: `components/scroll-manager.tsx` فقط `window.scrollTo(0,0)` روی لود/تغییر مسیر؛ بدون اسکرول نرم.
- **سایر**: `next.config.ts` دارای `reactCompiler: true`؛ تست فرانت نصب نیست (اسکریپت‌ها: dev، dev:mock، build، start، lint)؛ بک‌اند pytest دارد.
- **ریچ‌ادیتور وبلاگ**: `components/admin/blog-rich-editor.tsx:51` گزینه‌ی «وزیرمتن (پیش‌فرض)» با مقدار `Vazirmatn`؛ `backend/blog/sanitizer.py:33` وایت‌لیست `ALLOWED_FONTS = ("Vazirmatn", "Estedad", "Noto Naskh Arabic", "Tahoma", "Arial")` که `IRANYekan` را نمی‌پذیرد.
- **فاکتور PDF سروری**: `backend/orders/invoice.py` و قالب‌های `backend/templates/orders/invoice*.html` از `backend/static/fonts/Vazirmatn-*.ttf` برای PDF ویزپرینت استفاده می‌کنند؛ مستقل از فونت سایت است.

## 4. Identified Problems

1. گالری محصول ۸۹۵ خط منطق دستی و پرریسک (پینچ/زوم/پن/کیبورد/لایت‌باکس/RTL) دارد در حالی که نمونه همان مسئله را با Embla + PhotoSwipe حل کرده است.
2. جست‌وجوی نوبار منطق inline دستی با debounce، click-outside و کیبورد دارد و تجربه‌ی ⌘K استاندارد (پالت با ناوبری کامل کیبورد) ندارد.
3. صفحه‌ی سفارش‌های ادمین بدون کش کلاینت، بدون سورت و بدون کنترل ستون‌هاست؛ هر بار مونت دوباره fetch می‌کند و بعد از هر mutation دستی reload می‌شود.
4. سبد خرید بدون انیمیشن ورود/خروج آیتم است.
5. ویترین اسکرول نرم و ریویل اسکرولی (GSAP) ندارد.
6. فونت سایت وزیرمتن است نه IRANYekan؛ حذف وزیرمتن بدون به‌روزرسانی ریچ‌ادیتور و وایت‌لیست بک‌اند، انتخاب فونت پیش‌فرض وبلاگ را می‌شکند.
7. `--font-mono` به متغیر لودنشده‌ی `--font-geist-mono` اشاره دارد و `font-mono` عملاً بی‌اثر است.
8. مستندات طراحی (DESIGN.md، DESIGN_SYSTEM.md، AGENTS.md) وزیرمتن را الزام کرده‌اند و باید با تصمیم جدید هم‌راستا شوند.

## 5. Proposed Solution

### 5.1 فونت IRANYekan و حذف وزیرمتن

- کپی ۴ فایل woff2 از `sample_project/src/assets/fonts/` به `frontend/src/app/fonts/` (همان فونت‌های پوشه‌ی fonts نمونه، اما فشرده؛ TTFهای خام ۲.۲ برابر سنگین‌ترند و خود نمونه هم woff2 را سرو می‌کند). وزن‌ها: 400 Regular، 500 Medium، 700 Bold، 800 ExtraBold.
- `layout.tsx`: حذف `import { Vazirmatn } from "next/font/google"` و جایگزینی با `next/font/local` با `variable: "--font-iranyekan"`، `display: "swap"`، `fallback: ["system-ui", "sans-serif"]`. با این کار درخواست خارجی Google Fonts از بیلد حذف و فونت self-host و preload می‌شود.
- `globals.css`: `--font-sans: var(--font-iranyekan), system-ui, sans-serif;` و `--font-mono: ui-monospace, SFMono-Regular, Menlo, monospace;` (رفع متغیر مرده).
- `blog-rich-editor.tsx`: گزینه‌ی اول به `{ label: "ایران‌یکان (پیش‌فرض)", value: "IRANYekan" }`.
- `backend/blog/sanitizer.py`: افزودن `"IRANYekan"` به `ALLOWED_FONTS` و نگه‌داشتن `"Vazirmatn"` برای پست‌های ذخیره‌شده‌ی قبلی (خروجی HTML آن‌ها معتبر می‌ماند و در نمایش با fallback به IRANYekan رندر می‌شود). تست sanitizer برای IRANYekan اضافه می‌شود.
- وزن ۹۰۰ (`font-black` که در سایت زیاد استفاده شده) به نزدیک‌ترین وزن موجود یعنی ۸۰۰ (ExtraBold) نگاشت می‌شود؛ دقیقاً مثل خود نمونه. در صورت درخواست بعدی، تبدیل `IRANYekan-Black.ttf` به woff2 ممکن است (fonttools فعلاً نصب نیست).
- `Marhey-Bold.woff2` استفاده‌نشده در نمونه است و وارد سایت نمی‌شود.

### 5.2 GSAP + Lenis (فقط ویترین)

- نصب `gsap` و `lenis`.
- `components/smooth-scroll.tsx` (جدید، `"use client"`): الگوی `lib/motion.tsx` نمونه با `usePathname` نکست؛ Lenis با `{ duration: 1.05, smoothWheel: true }`؛ اتصال به GSAP با dynamic import (`gsap` + `gsap/ScrollTrigger`)، `lenis.on('scroll', ScrollTrigger.update)`، `gsap.ticker.add(t => lenis.raf(t * 1000))`، `lagSmoothing(0)`. روی تغییر مسیر: `lenis.scrollTo(0, { immediate: true })` و `ScrollTrigger.refresh()`. با `prefers-reduced-motion: reduce` یا مسیر `/admin*` اصلاً فعال نمی‌شود و به تغییر media query هم واکنش نشان می‌دهد. `data-lenis-prevent` روی کانتینرهای اسکرول داخلی (لیست کشوها/مودال‌ها) تا اسکرول داخلی‌شان قفل نشود.
- `scroll-manager.tsx`: وقتی Lenis فعال است، reset با `window.scrollTo` را رد می‌کند (از context پراوایدر) تا دو mecanism با هم نجنگند؛ در حالت کاهش حرکت و ادمین رفتار فعلی حفظ می‌شود.
- `layout-shell.tsx`: `SmoothScrollProvider` فقط دور شاخه‌ی غیرادمین.
- `components/gsap/reveal.tsx` (جدید): پوشش ریویل اسکرولی به سبک `reveal-text.tsx` نمونه (`y: 18`، `opacity: 0`، `duration: 0.65`، `ease: "power2.out"`، `clearProps`، `ScrollTrigger { start: "top 90%", once: true }`، `gsap.context` + `revert`، رد شدن در reduced-motion). روی تیتر بخش‌های زیر خط تاشو اعمال می‌شود: `product-rail.tsx`، `collections-section.tsx`، `suggested-sets-section.tsx`، `home-blog-section.tsx` و تیتر سکشن‌های `home-client.tsx`. انیمیشن‌های کارت‌ها همان framer-motion فعلی می‌مانند تا انیمیشن دوگانه رخ ندهد.
- نوبار: hide-on-scroll با GSAP (اسکرول پایین → پنهان، بالا → نمایش) هم‌رفتار با هدر `Landing.tsx` نمونه؛ در reduced-motion و وقتی پالت/کشو باز است غیرفعال.

### 5.3 گالری محصول: Embla + PhotoSwipe

- نصب `embla-carousel-react` و `photoswipe`.
- بازنویسی داخلی `product-gallery.tsx` با همان props (بدون تغییر در `product-detail-client.tsx`):
  - اسلایدر inline با Embla (`direction: 'rtl'` از `document.documentElement.dir`، `loop` برای بیش از یک تصویر)؛ تامبنیل‌ها با `select`/`scrollTo` هم‌گام؛ دکمه‌های قبلی/بعدی، شمارنده و بج تخفیف با همان مارک‌آپ؛ ریست هنگام تغییر محصول؛ fallback تصویر حفظ می‌شود.
  - لایت‌باکس تمام‌صفحه با PhotoSwipe (import پویا `photoswipe` + `photoswipe/style.css` دقیقاً مثل `media-gallery.tsx` نمونه؛ `dataSource` از تصاویر گالری با width/height/alt؛ `index` = اسلاید فعال). زوم/پینچ/کیبورد/بستن با Escape داخلی PhotoSwipe است؛ state و هندلرهای زوم/پن/پینچ دستی حذف می‌شوند.
  - در reduced-motion، Embla بدون انیمیشن (`duration: 0`).
- تفاوت پذیرفته‌شده‌ی UX: نوار تامبنیل داخل لایت‌باکس و دکمه‌های ‎+/-‎ زوم دستی حذف می‌شوند (تامبنیل‌ها در صفحه باقی می‌مانند؛ PhotoSwipe پینچ/دبل‌تپ/چرخ ماوس/کیبورد دارد). اگر این حذف قابل قبول نباشد، باید قبل از پیاده‌سازی اعلام شود.

### 5.4 جست‌وجوی ⌘K با cmdk

- نصب `cmdk`.
- `components/search-command.tsx` (جدید): `Command` روی `components/ui/dialog.tsx` (Radix Dialog؛ پورتال روی body، `dir="rtl"`، عنوان/توضیح sr-only برای screen reader، Escape و برگشت فوکوس توسط Radix).
- ترتیب محتوا: ورودی جست‌وجو؛ نتایج محصول از `/api/products/?search=` با TanStack Query (`useQuery`، کلید `['search', debouncedTerm]`، `staleTime: 60_000`، `enabled` برای عبارت غیرخالی) و debounce ~۲۵۰ms؛ هر نتیجه → `/products/[slug]`؛ آیتم «مشاهده همه نتایج» → `/search?q=...`؛ لینک‌های سریع فقط به مسیرهای واقعی: فروشگاه (`/products`)، جدیدترین‌ها (`/search?sort=newest`)، پرفروش‌ترین‌ها (`/search?sort=best_selling`)، ترندها (`/search?sort=trending`)، مجله (`/blog`).
- حالت‌ها: `Command.Loading` (اسپینر)، `Command.Empty` با پیام فارسی بسته به خالی بودن عبارت/نتیجه، خطای درخواست با پیام قابل فهم. متن‌ها با `/humanizer` (بدون em dash، بدون کلیشه).
- `navbar.tsx`: حذف منطق inline (stateها، افکت debounce/click-outside، رفرنس‌ها، JSX نتایج)؛ دکمه‌ی جست‌وجو پالت را باز می‌کند و میان‌بر Ctrl/Cmd+K سراسری سر جای خود می‌ماند (حالا پالت را باز/بسته می‌کند). صفحه‌ی `/search` و `AnimatedSearchBar` دست‌نخورده.

### 5.5 TanStack Query

- نصب `@tanstack/react-query`.
- `frontend/src/app/providers.tsx` (جدید، `"use client"`): `QueryClient` یک‌بار با `useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } } }))`؛ در `layout.tsx` دور children.
- مصرف: جست‌وجوی پالت (بند 5.4) و لیست سفارش‌های ادمین (بند 5.6). دیتافچ سرور-ساید صفحات Next و `axios` فعلی دست‌نخورده می‌مانند.

### 5.6 جدول سفارش‌های ادمین: TanStack Query + Table

- نصب `@tanstack/react-table`.
- `components/admin/orders-table.tsx` (جدید): `useReactTable` با `getCoreRowModel` + `getSortedRowModel`؛ ستون‌های فعلی (شماره سفارش + بج حضوری + تاریخ شمسی، مشتری و تحویل‌گیرنده، تعداد اقلام، مبلغ کل، وضعیت سفارش، اقدام) با همان استایل تیره‌ی `#111111/#161616`؛ سورت روی ستون‌های قابل‌سورت با دکمه‌ی هدر و `aria-sort`؛ منوی نمایش/مخفی‌سازی ستون‌ها با همان زبان بصری تیره؛ ردیف خالی همان پیام «هیچ سفارشی در این وضعیت یافت نشد.».
- `app/admin/orders/page.tsx`: `loadOrders` با `useQuery(['admin','orders',page])`؛ تغییر وضعیت با `useMutation` + `invalidateQueries(['admin','orders'])`؛ تب‌ها، فیلتر جست‌وجوی کلاینتی روی `filteredOrders`، صفحه‌بندی سروری ۵۰تایی، مودال جزئیات، toastها و `isLoading/isFetching` فعلی حفظ می‌شوند. فقط ناحیه‌ی fetch لیست و جدول عوض می‌شود؛ بقیه‌ی ۷۴۸ خط دست‌نخورده می‌ماند.

### 5.7 auto-animate برای سبد خرید

- نصب `@formkit/auto-animate`.
- در `navbar.tsx`: `useAutoAnimate` روی کانتینر آیتم‌های کشوی سبد خرید؛ افزودن/حذف آیتم نرم انیمیت می‌شود (~۱۸۰ms). در reduced-motion غیرفعال (`duration: 0`).

### 5.8 کنارگذاشته‌ها (با دلیل)

| مورد | تصمیم | دلیل |
| --- | --- | --- |
| `motion` | استفاده از `framer-motion` موجود | همان کتابخانه با نام قبلی؛ نصب دوباره بی‌فایده است |
| `react-router-dom` | Next App Router | معادل کامل در پروژه هست |
| Radixهای تک‌بسته‌ای نمونه | `radix-ui` + بسته‌های نصب‌شده | معادل موجود |
| `sonner`، `zustand`، `react-hook-form`، `@hookform/resolvers`، `zod`، `lucide-react`، `cva`، `clsx`، `tailwind-merge` | بدون اقدام | عیناً نصب‌اند |
| `react-loading-skeleton` | `components/ui/skeleton.tsx` موجود | اسکلتون تم‌دار با توکن‌های پروژه وجود دارد؛ کتابخانه‌ی دوم لازم نیست |
| `@react-aria/interactions` | حذف | دکمه‌ها بومی و دسترس‌پذیرند؛ دکمه‌ی مغناطیسی/spotlight نمونه تزئینی و مغایر anti-slop است |
| `react-isokit` | حذف | تصویر ایزومتریک درِ خزانه مخصوص برند mem-vault است؛ در فروشگاه مد کاربردی ندارد |
| `national-park`، `jetbrains-mono` | حذف | فونت برند نمونه‌اند؛ طبق تصمیم کاربر فقط فونت‌های پوشه‌ی fonts (IRANYekan) استفاده می‌شود؛ مونو به ui-monospace سیستم نگاشت می‌شود |
| `Marhey-Bold.woff2` | حذف | در خود نمونه هم استفاده نشده؛ افزودنش تصمیم طراحی بی‌دلیل است |

## 6. Files and Components Affected

| مسیر | نوع | تغییر |
| --- | --- | --- |
| `frontend/package.json`، `frontend/package-lock.json` | ویرایش | افزودن ۸ بسته: `gsap`، `lenis`، `embla-carousel-react`، `photoswipe`، `cmdk`، `@tanstack/react-query`، `@tanstack/react-table`، `@formkit/auto-animate` |
| `frontend/src/app/fonts/IRANYekan-{Regular,Medium,Bold,ExtraBold}.woff2` | جدید | کپی از `sample_project/src/assets/fonts/` |
| `frontend/src/app/layout.tsx` | ویرایش | `next/font/local` ایران‌یکان؛ حذف وزیرمتن؛ افزودن `Providers` |
| `frontend/src/app/globals.css` | ویرایش | توکن `--font-sans` و `--font-mono` |
| `frontend/src/app/providers.tsx` | جدید | `QueryClientProvider` |
| `frontend/src/components/smooth-scroll.tsx` | جدید | Lenis + GSAP ticker/ScrollTrigger |
| `frontend/src/components/gsap/reveal.tsx` | جدید | پوشش ریویل اسکرولی |
| `frontend/src/components/scroll-manager.tsx` | ویرایش | رد کردن reset پنجره وقتی Lenis فعال است |
| `frontend/src/components/layout-shell.tsx` | ویرایش | mount پراوایدر اسکرول برای شاخه‌ی غیرادمین |
| `frontend/src/components/navbar.tsx` | ویرایش | پالت cmdk جای جست‌وجوی inline؛ auto-animate لیست سبد؛ hide-on-scroll با GSAP |
| `frontend/src/components/search-command.tsx` | جدید | پالت ⌘K با cmdk + useQuery |
| `frontend/src/components/products/product-gallery.tsx` | ویرایش | بازنویسی با Embla + PhotoSwipe |
| `frontend/src/components/home/product-rail.tsx` | ویرایش | Reveal روی هدر بخش |
| `frontend/src/components/collections-section.tsx` | ویرایش | Reveal روی هدر بخش |
| `frontend/src/components/suggested-sets-section.tsx` | ویرایش | Reveal روی هدر بخش |
| `frontend/src/components/home-blog-section.tsx` | ویرایش | Reveal روی هدر بخش |
| `frontend/src/components/home-client.tsx` | ویرایش | Reveal روی تیتر سکشن‌های زیر خط تاشو |
| `frontend/src/components/admin/orders-table.tsx` | جدید | جدول TanStack با استایل تیره |
| `frontend/src/app/admin/orders/page.tsx` | ویرایش | `useQuery`/`useMutation` + جدول جدید |
| `frontend/src/components/admin/blog-rich-editor.tsx` | ویرایش | گزینه‌ی پیش‌فرض IRANYekan |
| `backend/blog/sanitizer.py` | ویرایش | افزودن `"IRANYekan"` به `ALLOWED_FONTS` |
| `backend/blog/tests/test_sanitizer.py` | ویرایش | تست پذیرش IRANYekan |
| `DESIGN.md`، `DESIGN_SYSTEM.md`، `AGENTS.md` | ویرایش | وزیرمتن → ایران‌یکان؛ توکن `--font-iranyekan`؛ یادداشت موتور حرکت (GSAP + Lenis برای اسکرول، framer-motion برای میکروتعامل) |

خارج از دامنه: `backend/orders/invoice.py`، `backend/templates/orders/invoice*.html`، `backend/static/fonts/Vazirmatn-*.ttf`، `docs/DEPLOYMENT_GUIDE.md` (فونت PDF فاکتور سروری؛ ارتباطی با فونت سایت ندارد و تغییرش ریسک چیدمان PDF دارد).

## 7. Implementation Sequence

1. جایگزینی فونت: کپی woff2ها، `layout.tsx`، `globals.css`، ریچ‌ادیتور، سنیتایزر و تست بک‌اند.
2. نصب ۸ بسته در `frontend` با `npm install`.
3. GSAP + Lenis: `smooth-scroll.tsx`، `scroll-manager.tsx`، `layout-shell.tsx`، `reveal.tsx`، اعمال Reveal روی هدر بخش‌ها، hide-on-scroll نوبار.
4. `providers.tsx` و اتصال در `layout.tsx`.
5. پالت cmdk (`search-command.tsx`) و پاک‌سازی جست‌وجوی inline از `navbar.tsx`.
6. بازنویسی `product-gallery.tsx` با Embla + PhotoSwipe.
7. `orders-table.tsx` + تبدیل صفحه‌ی سفارش‌ها به Query/Table.
8. auto-animate روی لیست سبد خرید.
9. به‌روزرسانی مستندات (DESIGN.md، DESIGN_SYSTEM.md، AGENTS.md).
10. تأیید کامل (بند 11)، بازبینی نهایی (بند 15)، سپس Commit به main، push و deploy طبق `AGENTS.md` §7 و `docs/DEPLOYMENT_GUIDE.md`.

## 8. Dependencies and Integration Points

- **APIهای موجود بک‌اند بدون تغییر**: `/api/products/?search=` (پالت جست‌وجو)، `adminApi.getOrdersPage`/`getOrder`/`transitionOrderStatus`، مسیر `/search?q=`.
- **`ProductGallery`**: امضای props ثابت می‌ماند؛ تنها مصرف‌کننده `components/products/product-detail-client.tsx` است.
- **`layout.tsx`**: `Providers` همه‌ی مسیرها (ویترین و ادمین) را می‌پوشاند تا نوبار و ادمین به `useQuery` دسترسی داشته باشند؛ `SmoothScrollProvider` فقط شاخه‌ی ویترین.
- **`reactCompiler: true`**: همه‌ی فایل‌های جدید با `"use client"` و هوک‌های استاندارد سازگارند؛ نیازی به memo دستی نیست.
- **`ScrollManager`**: از context پراوایدر اسکرول برای تشخیص فعال بودن Lenis استفاده می‌کند.
- **سفارش‌های ادمین**: `adminApi` بدون تغییر؛ فقط لایه‌ی fetch/جدول عوض می‌شود.

## 9. Preservation Requirements

- میکروتعامل‌های framer-motion، ترنزیشن `app/template.tsx` و انیمیشن‌های کارت‌ها دست‌نخورده می‌مانند.
- همه‌ی مسیرها، قراردادهای API، قواعد CMS برای بنرها (هیچ کپی/لینک/تصویر hardcode جدید)، RTL و ساختار فعلی UI حفظ می‌شود.
- گالری: انتخاب تصویر بر اساس variant، تامبنیل‌ها، شمارنده، بج تخفیف و fallback حفظ می‌شود.
- `/search` و `AnimatedSearchBar` دست‌نخورده؛ میان‌بر Ctrl/Cmd+K حفظ می‌شود.
- ادمین سفارش‌ها: تب‌های وضعیت، جست‌وجو، صفحه‌بندی ۵۰تایی، مودال جزئیات، تغییر وضعیت، toastها، بج سفارش حضوری و پیام خالی حفظ می‌شوند.
- `ScrollManager` در ادمین و حالت reduced-motion همان رفتار قبلی را دارد.
- پست‌های قبلی وبلاگ با `font-family: Vazirmatn` همچنان از وایت‌لیست بک‌اند عبور می‌کنند.

## 10. Security, Accessibility, Performance, and UX Considerations

- **امنیت**: پارامتر جست‌وجو با `axios params` انکد می‌شود؛ هیچ `dangerouslySetInnerHTML` جدیدی اضافه نمی‌شود؛ اندپوینت جدیدی ساخته نمی‌شود.
- **دسترس‌پذیری**: پالت Radix Dialog با عنوان/توضیح و trap و Escape؛ ناوبری کامل کیبوردی cmdk؛ هدرهای سورت `button` + `aria-sort`؛ `scope="col"`؛ Lenis/GSAP/auto-animate در `prefers-reduced-motion: reduce` خاموش؛ target حداقل 44px؛ `:focus-visible` حفظ می‌شود؛ `dir="rtl"` برای Embla و cmdk.
- **عملکرد**: GSAP/ScrollTrigger و PhotoSwipe (+CSS) با `import()` پویا خارج از باندل اولیه؛ Embla سبک؛ React Query کش ۶۰ ثانیه‌ای و جلوگیری از fetch تکراری؛ Lenis روی یک حلقه‌ی ticker گسپ سوار است (rAF اضافه ندارد)؛ ۴ فایل فونت مجموعاً ~۱۰۶KB self-host (حذف درخواست Google Fonts).
- **UX**: حالت‌های loading/empty/error برای پالت جست‌وجو و جدول سفارش‌ها؛ انیمیشن سبد خرید کوتاه؛ بدون انیمیشن تزئینی تازه (antislop `during`)؛ متن‌های فارسی جدید با `/humanizer` و بدون em dash.
- **ریسک اسکرول**: `data-lenis-prevent` برای کانتینرهای اسکرول داخلی؛ توقف/کنترل تعامل با overlayها (Sheet، Dialog، PhotoSwipe) در تست دستی بررسی می‌شود.

## 11. Testing and Verification Plan

1. **استاتیک/بیلد فرانت**:
   - `cd frontend && npx tsc --noEmit`
   - `npm run lint`
   - `npm run build` (تولید موفق بیلد Next 16 و نبود خطای React Compiler)
2. **بک‌اند (سنیتایزر)**: `cd backend && pytest blog/tests/test_sanitizer.py`
3. **اجرای واقعی**: `npm run dev` (و در صورت نبود API محلی، `npm run dev:mock`) و کلیک‌تراوی با مرورگر پیش‌نمایش در عرض 1440px و 375px:
   - خانه: اسکرول نرم Lenis، ریویل هدرها، پنهان/نمایان‌شدن نوبار، پایداری لینک‌ها و کارت‌ها.
   - جست‌وجو: باز شدن پالت با دکمه و با Ctrl/Cmd+K، تایپ عبارت و نمایش محصولات از API، Enter → `/search?q=...`، انتخاب محصول → `/products/[slug]`، Escape، حالت خالی/خطا.
   - محصول: سوایپ/دکمه‌های اسلایدر Embla در RTL، هم‌گامی تامبنیل و شمارنده، باز شدن PhotoSwipe روی تصویر فعال، زوم پینچ/دابل‌تپ/کیبورد، بستن با Escape، تغییر variant.
   - سبد خرید: افزودن/حذف آیتم با انیمیشن auto-animate.
   - ادمین سفارش‌ها: بارگذاری لیست، سورت ستون‌ها، نمایش/مخفی‌سازی ستون، تب‌ها، جست‌وجو، صفحه‌بندی، مودال جزئیات، تغییر وضعیت و رفرش خودکار لیست.
   - reduced-motion (شبیه‌سازی DevTools): خاموش بودن Lenis/GSAP/auto-animate و سالم ماندن گالری.
   - کنسول بدون خطا؛ بدون overflow افقی در 320/375.
4. **فونت**: بررسی computed font-family = `IRANYekan`؛ نبود درخواست به `fonts.googleapis.com`؛ `grep -ri vazir frontend/src` خالی (به‌جز وایت‌لیست بک‌اند و PDF).
5. **گزارش Delivery Gate و anti-slop** و ثبت کلیک‌تراوی طبق R-35.

## 12. Acceptance Criteria

- IRANYekan (وزن‌های 400/500/700/800) فونت فعال سایت است؛ وزیرمتن از layout/globals/docs حذف شده؛ بیلد به Google Fonts وابسته نیست؛ گزینه‌ی پیش‌فرض ادیتور وبلاگ IRANYekan است و بک‌اند آن را می‌پذیرد؛ پست‌های قبلی Vazirmatn سالم می‌مانند.
- Lenis در صفحات ویترین اسکرول نرم می‌دهد و در ادمین/reduced-motion خاموش است؛ تغییر مسیر به بالای صفحه برمی‌گردد؛ ریویل‌های GSAP کار می‌کنند؛ نوبار روی اسکرول پایین پنهان و روی بالا نمایان می‌شود.
- Ctrl/Cmd+K یا دکمه‌ی جست‌وجو پالت cmdk را باز می‌کند؛ جست‌وجوی زنده محصولات واقعی، Enter به `/search?q=`، انتخاب محصول، Escape و حالت‌های loading/empty/error برقرار است.
- گالری محصول با Embla (سوایپ، دکمه‌ها، تامبنیل، شمارنده، RTL) و PhotoSwipe (باز شدن روی تصویر فعال، زوم، بستن) کار می‌کند و انتخاب variant حفظ شده است.
- سفارش‌های ادمین با TanStack Query بار می‌شوند و جدول با TanStack Table سورت و کنترل ستون دارد؛ همه‌ی قابلیت‌های قبلی صفحه سالم‌اند.
- سبد خرید افزودن/حذف آیتم را با auto-animate انیمیت می‌کند (و در reduced-motion نه).
- هر ۸ بسته‌ی جدید در `package.json` مصرف واقعی دارند؛ بسته‌ی بی‌مصرف اضافه نشده است؛ موارد کنارگذاشته‌شده در این سند ثبت‌اند.
- `tsc --noEmit`، `lint`، `build` و تست‌های بک‌اند پاس؛ کنسول بدون خطا؛ بدون overflow در موبایل.
- Commit طبق Conventional Commit روی `main`، push به `origin/main` و deploy به production طبق `docs/DEPLOYMENT_GUIDE.md`.

## 13. Risks and Contingencies

| ریسک | پاسخ |
| --- | --- |
| تغییر UX لایت‌باکس: حذف نوار تامبنیل داخل فول‌اسکرین و دکمه‌های +/- زوم دستی | تامبنیل‌ها در صفحه می‌مانند؛ PhotoSwipe پینچ/دابل‌تپ/چرخ ماوس/کیبورد دارد؛ اگر کاربر نپذیرد، لایت‌باکس دستی حفظ و فقط Embla برای اسلایدر inline اعمال می‌شود |
| تضاد Lenis با اسکرول مودال/Sheet/PhotoSwipe و drag | `data-lenis-prevent` روی کانتینرهای داخلی؛ تست دستی overlayها؛ خاموشی کامل در reduced-motion و ادمین |
| رگرسیون صفحه‌ی ۷۴۸ خطی سفارش‌ها | فقط لایه‌ی fetch لیست و ناحیه‌ی جدول عوض می‌شود؛ مودال/ترنزیشن/فیلترها دست‌نخورده؛ کلیک‌تراوی کامل قبل از commit |
| جهت RTL در Embla | `direction: 'rtl'` از `document.documentElement.dir`؛ تست سوایپ هر دو جهت |
| وزن ۹۰۰ (`font-black`) بدون فایل ۹۰۰ | به ۸۰۰ (ExtraBold) نگاشت می‌شود، همان رفتار نمونه؛ در صورت نیاز تبدیل TTF Black به woff2 در گام بعدی |
| نبود React Query/کامپایلر ری‌اکت تداخل | Provider کلاینت‌محور؛ در صورت خطای بیلد، کوچک‌سازی نقطه‌ی مصرف بررسی می‌شود |
| نبود API محلی بک‌اند در تست مرورگر | استفاده از `npm run dev:mock` موجود در صورت لزوم؛ تست‌های pytest بک‌اند جدا اجرا می‌شوند |
| در دسترس نبودن سرور production یا SSH هنگام deploy | commit و push انجام می‌شود و deploy طبق گزارش صادقانه متوقف/اعلام می‌شود |

## 14. Documentation Updates

- `DESIGN.md`: خطوط ۶ و ۱۴ → IRANYekan / ایران‌یکان.
- `DESIGN_SYSTEM.md`: خطوط ۶، ۱۱۸، ۱۱۹، ۲۳۸ → IRANYekan و توکن `--font-iranyekan`؛ افزودن یادداشت موتور حرکت (GSAP + Lenis برای اسکرول ویترین، framer-motion برای میکروتعامل‌ها).
- `AGENTS.md`: خطوط ۶، ۹۰، ۹۳ → ایران‌یکان.
- این walkthrough در همین مسیر (`docs/walkthroughs/2027-01-01-library-parity.md`) به‌عنوان سند تصمیم می‌ماند.
- `docs/DEPLOYMENT_GUIDE.md` و بخش PDF بک‌اند دست‌نخورده.

## 15. Completion Checklist

- [ ] فونت‌های woff2 در `frontend/src/app/fonts/` کپی شد و `layout.tsx`/`globals.css` به IRANYekan منتقل شد
- [ ] ریچ‌ادیتور + `sanitizer.py` + تست بک‌اند برای IRANYekan به‌روز شد
- [ ] ۸ بسته نصب و `package-lock.json` به‌روز شد
- [ ] Lenis + GSAP (فقط ویترین، با reduced-motion و هماهنگی `ScrollManager`) پیاده شد
- [ ] Reveal روی هدر بخش‌های خانه اعمال شد؛ hide-on-scroll نوبار کار می‌کند
- [ ] `QueryClientProvider` در layout اضافه شد
- [ ] پالت cmdk جای جست‌وجوی inline نشست و ⌘K/Enter/Escape/حالت‌ها کار می‌کنند
- [ ] گالری محصول با Embla + PhotoSwipe بازنویسی و همه‌ی رفتارهای حفظ‌شدنی تأیید شد
- [ ] جدول سفارش‌های ادمین با TanStack Query/Table بازنویسی و کلیک‌تراوی کامل شد
- [ ] auto-animate سبد خرید فعال و reduced-motion-safe است
- [ ] مستندات به‌روز شد
- [ ] `tsc --noEmit`، `lint`، `build`، `pytest blog/tests/test_sanitizer.py` پاس شد
- [ ] بررسی مرورگر در 1440px و 375px + reduced-motion + کنسول بدون خطا + گزارش anti-slop Delivery Gate
- [ ] Commit با Conventional Commit روی main، push به origin/main، deploy و گزارش نهایی
