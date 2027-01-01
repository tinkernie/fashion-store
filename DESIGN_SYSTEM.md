# MAVi Fashion Store — Frontend Design System & UI Specification

> **Status:** Production Standard · Locked & Authoritative  
> **Aesthetic Family:** Mediterranean Azure & Crisp White Luxury Editorial  
> **Primary Identity:** Mavi Signature Azure (`#0082CA` brand anchor; `--primary` = mavi-700 `#006CA8` for AA-safe fills, links, and focus rings), Ice-Tint Surfaces, Flat Crisp Whites, Deep Slate Contrast  
> **Typography:** IRANYekan (Farsi Primary, self-hosted) + system-ui / Sans (Latin/Numerals)  
> **Dials:** `DESIGN_VARIANCE: 7` · `MOTION_INTENSITY: 6` · `VISUAL_DENSITY: 4`  
> **Mandatory Rule:** All agents, engineers, and contributors MUST reference and strictly follow this document for every UI change, component creation, or style overhaul.

---

## 1. Design Read & Core Philosophy

- **Brand Essence:** High-end, contemporary fashion house fusing Mediterranean clarity with modern minimalist precision.
- **Color Core:** A disciplined harmony of **Mavi Azure Blue**, **Pure Snow White**, and **Ice Blue tints**, grounded by deep Aegean navy/slate for text contrast.
- **Anti-Slop Stance (antislop active: during):**
  - BANNED: Generic AI purple gradients, neon glow blobs, muddy warm beige/brass clichés, unstyled raw emojis, fake statistics/counters, and low-contrast ghost buttons.
  - REJECTED: Low-contrast cyan on white, illegible ghost buttons, generic cards without hierarchy, layout-shifting hovers, and robotic AI-generated code comments.
  - ENFORCED: Single locked accent palette, crisp physical micro-interactions, WCAG 2.2 AA/AAA compliance (`antislop-human`), mobile/responsive resilience (`antislop-layoutmobile`), natural copy (`antislop-copywriting`), and flawless RTL alignment.

---

## 2. Color System & Overhaul (The Mavi Blue Spectrum)

The entire UI is built on a custom calibrated spectrum of **Mavi Blue (`#0082CA`)** and **Luminous White**, moving away from pure monochrome black/white.

### 2.1 The Palette Matrix

| Token Name | Hex Code | OKLCH Equivalent | Role & Application |
| :--- | :--- | :--- | :--- |
| `mavi-50` (Ice) | `#F0F8FF` | `oklch(0.97 0.025 242)` | Subtle container backgrounds, badges, hover fills |
| `mavi-100` (Mist) | `#E1F2FE` | `oklch(0.94 0.045 242)` | Secondary pill buttons, active card borders, tint scrims |
| `mavi-200` (Sky) | `#BAE3FD` | `oklch(0.88 0.080 242)` | Glassmorphism borders, interactive highlight rings |
| `mavi-300` | `#7CCCFB` | `oklch(0.79 0.125 242)` | Secondary accents, status indicators, badges |
| `mavi-400` | `#38B3F7` | `oklch(0.70 0.165 242)` | Dark mode accent highlights, hover glows |
| `mavi-500` (Primary) | `#0091DF` | `oklch(0.62 0.185 242)` | Vibrant Mavi Brand Color, active states, key badges |
| `mavi-600` (Logo Blue) | `#0082CA` | `oklch(0.58 0.182 242.5)` | **Brand Anchor Color** (from logo). 4.16:1 on white: decorative accents, large headings, icons only. Never small text, never white-label fills |
| `mavi-700` (Deep Azure) | `#006CA8` | `oklch(0.51 0.168 242.5)` | **`--primary` token**: primary CTA fills, links, active states, focus ring (5.5:1 with white) |
| `mavi-800` (Aegean) | `#005788` | `oklch(0.44 0.145 242.5)` | **`--primary-hover` token**: hover and pressed states for `bg-primary`, strong borders on light surfaces |
| `mavi-900` (Navy Accent) | `#004870` | `oklch(0.37 0.120 242)` | Subtitle text on light blue backgrounds |
| `mavi-950` (Midnight Navy) | `#002742` | `oklch(0.24 0.085 242)` | Dark mode elevated card background, deep headers |

### 2.2 Neutral & Surface Spectrum

| Token Name | Hex Code | OKLCH Equivalent | Role & Application |
| :--- | :--- | :--- | :--- |
| `white-pure` | `#FFFFFF` | `oklch(1.0 0 0)` | Primary light card backgrounds, crisp white text, CTA labels |
| `white-cloud` | `#FAFCFE` | `oklch(0.99 0.005 242)` | Light mode page canvas background |
| `slate-aegean` | `#0B192C` | `oklch(0.18 0.045 245)` | Primary body & heading text in Light Mode (contrast ratio > 12:1) |
| `slate-muted` | `#4B6178` | `oklch(0.48 0.038 245)` | Muted body copy, breadcrumbs, item metadata (contrast > 5.5:1) |
| `border-light` | `#E2EEF7` | `oklch(0.93 0.018 242)` | Subtle 1px borders for cards, inputs, and dividers |
| `night-canvas` | `#060F1E` | `oklch(0.13 0.040 245)` | Dark mode page background |
| `night-card` | `#0D1E36` | `oklch(0.19 0.048 245)` | Dark mode card & modal container surface |
| `night-border` | `#1B3252` | `oklch(0.28 0.045 245)` | Dark mode 1px structural borders |

### 2.3 Semantic CSS Token Mapping (`globals.css`)

`globals.css` maps each variable below to Tailwind utilities through `@theme inline` (`--color-primary: var(--primary)`, `--color-primary-hover: var(--primary-hover)`, and so on). Values shown are the production `:root` and `.dark` blocks.

```css
:root {
  /* Canvas & Text */
  --background: oklch(0.99 0.006 242.5);     /* #FAFCFE */
  --foreground: oklch(0.18 0.045 245);       /* #0B192C Aegean Slate */

  /* Containers & Popovers */
  --card: oklch(1 0 0);                      /* #FFFFFF Pure White */
  --card-foreground: oklch(0.18 0.045 245);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.18 0.045 245);

  /* Primary Brand Blue Action (mavi-700: 5.5:1 with white) */
  --primary: oklch(0.51 0.168 242.5);        /* #006CA8 Deep Azure */
  --primary-hover: oklch(0.44 0.145 242.5);  /* #005788 Aegean */
  --primary-foreground: oklch(1 0 0);        /* Pure White */

  /* Secondary & Accents */
  --secondary: oklch(0.96 0.03 242.5);
  --secondary-foreground: oklch(0.38 0.14 242.5);
  --accent: oklch(0.94 0.045 242.5);
  --accent-foreground: oklch(0.32 0.15 242.5);

  /* Muted, Borders & Focus */
  --muted: oklch(0.96 0.015 242.5);
  --muted-foreground: oklch(0.48 0.038 245); /* High contrast muted text */
  --destructive: oklch(0.577 0.245 27.325);
  --destructive-foreground: oklch(1 0 0);
  --border: oklch(0.92 0.02 242.5);          /* Soft ice border */
  --input: oklch(0.58 0.06 245);             /* Control boundary, >= 3:1 on white */
  --ring: oklch(0.51 0.168 242.5);

  --radius: 0.75rem;
}

.dark {
  --background: oklch(0.13 0.040 245);       /* #060F1E Deep Night Aegean */
  --foreground: oklch(0.98 0.01 242.5);      /* #F4F8FC */
  --card: oklch(0.18 0.045 245);             /* #0D1E36 */
  --card-foreground: oklch(0.98 0.01 242.5);
  --popover: oklch(0.18 0.045 245);
  --popover-foreground: oklch(0.98 0.01 242.5);

  --primary: oklch(0.64 0.185 242.5);        /* Electric Azure #1AA3FF */
  --primary-hover: oklch(0.58 0.185 242.5);
  --primary-foreground: oklch(1 0 0);
  --secondary: oklch(0.23 0.05 245);
  --secondary-foreground: oklch(0.95 0.02 242.5);
  --accent: oklch(0.24 0.06 245);
  --accent-foreground: oklch(0.95 0.02 242.5);

  --muted: oklch(0.21 0.04 245);
  --muted-foreground: oklch(0.72 0.03 242.5);
  --destructive: oklch(0.704 0.191 22.216);
  --border: oklch(0.28 0.045 245 / 70%);
  --input: oklch(0.55 0.04 245);
  --ring: oklch(0.64 0.185 242.5);
}
```

Motion tokens live in the same file under `@theme inline`: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`, `--ease-drawer: cubic-bezier(0.5, 0, 0.25, 1)`.

### 2.4 Token Usage Rules (mandatory)

Use the semantic utility, never the raw value:

| Need | Use | Never |
| :--- | :--- | :--- |
| Primary CTA fill | `bg-primary text-primary-foreground` (or `text-white`) | `bg-[#0082CA]` |
| Primary hover / pressed | `hover:bg-primary-hover` | `hover:bg-[#006CA8]`, `hover:bg-[#0072B5]` |
| Links and small brand text | `text-primary` | `text-[#0082CA]` (4.16:1, fails AA) |
| Page canvas / cards / popovers | `bg-background`, `bg-card`, `bg-popover`, `text-foreground` | raw white or navy hex |
| Muted text | `text-muted-foreground` or `text-slate-600` (both >= 4.5:1 on white) | `text-slate-400` (2.6:1), `text-slate-300` |
| Borders & input boundaries | `border-border`, `border-input` (>= 3:1) | `border-slate-100` on form controls |
| Subtle fills & accent surfaces | `bg-muted`, `bg-accent`, `bg-sky-50`, `bg-sky-100` | new arbitrary `bg-[#F0F8FF]` |
| Focus ring | `ring-ring` | `ring-[#0082CA]`, `ring-ring/50` |
| Errors | `text-destructive` inline; destructive buttons `bg-rose-600 text-white` | `bg-rose-500 text-white` (3.6:1) |
| Attention / pending actions | `bg-amber-700 hover:bg-amber-800 text-white`; badge `bg-amber-50 text-amber-800 border-amber-200` | `bg-amber-500 text-white` |
| Success / positive badges | `bg-emerald-50 text-emerald-700 border-emerald-200` | `text-emerald-500` on white |
| Destructive badges and discount pills | `bg-rose-50 text-rose-700 border-rose-200`; pill `bg-rose-600 text-white` | `bg-rose-500 text-white` |
| Pending / returned / refunded notices | rose, amber, teal tints: `bg-teal-50 text-teal-800 border-teal-200` | low-contrast tint pairs below 4.5:1 |

- Raw hex in `className` is banned in new or edited code. Legacy hex must be migrated to the token equivalent in any file that is touched.
- `text-slate-400` and `text-slate-300` are banned for text. The lightest permitted slate for a readable label is `text-slate-500` (4.76:1); default `text-slate-600`.
- Font sizes below `text-[11px]` (`text-[10px]`, `text-[9px]`) are banned.

---

## 3. Typography & RTL Engineering

- **Primary Font:** IRANYekan (`--font-iranyekan`, weights 400/500/700/800, loaded via `next/font/local` from `frontend/src/app/fonts/`, system-ui fallback) for all Persian text and numerals.
- **Language Separation:** Customer-facing interface copy is Persian (`dir="rtl"`, IRANYekan); engineering conversations and planning remain in English.
- **Secondary / Mono:** Geist Mono (`--font-mono`) for SKU codes, tracking numbers, and technical specifications.
- **Direction:** Native `dir="rtl"` with logical CSS properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`).
- **Purity Rule:** Headings are roman (`font-style: normal`). No italic emphasis inside Persian headlines (prevents clipping of Persian letters like `ی`, `گ`, `چ`).

### 3.1 Strict Invariant: Always Preserve Native RTL (`dir="rtl"`)
- **Universal Rule:** Every UI component, modal dialog, popover, tooltip, dropdown menu, date picker, form input, and table MUST strictly enforce and preserve native RTL layout (`dir="rtl"`).
- **Floating Overlays & Portals:** Any component rendering via a React Portal (such as Radix Popover, Dialog, or Tooltip) must explicitly declare `dir="rtl"` on its overlay content container to ensure consistent alignment and prevent LTR regression when rendered into `document.body`.
- **Calendar & Matrix Direction:** Solar Hijri (Shamsi) date pickers and calendars must order days horizontally from Right to Left: Saturday (`ش`), Sunday (`ی`), Monday (`د`), Tuesday (`س`), Wednesday (`چ`), Thursday (`پ`), and Friday (`ج`).
- **Logical Flow:** Always prefer CSS logical properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`) over physical left/right rules so all layouts remain naturally bidirectional and immune to RTL inversion bugs.

- **Hierarchy Scale:**

| Level | Size (Desktop / Mobile) | Weight | Line Height | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Display / Hero** | `text-5xl md:text-7xl` | `font-black` (900) | `leading-[1.15]` | `tracking-tight` | Main homepage hero headline |
| **Heading 1** | `text-3xl md:text-4xl` | `font-extrabold` (800) | `leading-snug` | `tracking-tight` | Page titles, primary collection headings |
| **Heading 2** | `text-2xl md:text-3xl` | `font-bold` (700) | `leading-snug` | normal | Section titles, modal headers |
| **Heading 3** | `text-xl md:text-2xl` | `font-bold` (700) | `leading-relaxed` | normal | Product titles in cards, drawer titles |
| **Body Large** | `text-base md:text-lg` | `font-normal` / `500` | `leading-relaxed` | normal | Hero subtext, lead paragraphs |
| **Body Regular** | `text-sm md:text-base` | `font-normal` (400) | `leading-relaxed` | normal | Product descriptions, cart item details |
| **Caption / Meta** | `text-xs md:text-sm` | `font-medium` (500) | `leading-normal` | normal | Price labels, attributes, status tags |
| **Eyebrow / Badge**| `text-[11px]` | `font-bold` (700) | `leading-none` | `tracking-wide` | Category chips, collection badges |

---

## 4. Spacing, Radius & Materiality

### 4.1 Spacing Scale
- Base unit: 4px grid. Standard paddings:
  - Micro: `gap-1.5` (6px), `gap-2` (8px), `gap-3` (12px)
  - Layout: `p-4` (16px), `p-6` (24px), `p-8` (32px), `p-12` (48px)
  - Section dividers: `py-16 md:py-24`

### 4.2 Corner Radii (Shape Consistency Lock)
- **Pills:** `rounded-full` for category chips, status badges, filter pills, and floating navigation.
- **Cards & Modals:** `rounded-2xl` for product cards, collection banners, dialogs, sheets, and admin panels. Never `rounded-3xl` on cards or modals.
- **Controls:** `rounded-xl` for buttons, inputs, selects, textareas, icon buttons, dropdown menus, and popover triggers. Small inline buttons inside a card may use `rounded-lg`.
- **Badges:** `rounded-full` with `px-3 py-1` (compact meta badges `px-2.5 py-0.5 text-[11px]`).

### 4.3 Flat Surfaces (no decorative shadows)

- **Default:** every card, panel, modal, popover, dropdown, and stat tile is flat: a `1px` border (`border-sky-100` / `border-border`) on `bg-card` or `bg-white`. No `shadow-sm`, `shadow-md`, `shadow-lg`, `shadow-xl`, or `shadow-2xl` on flat surfaces, and no colored glow shadows (`shadow-sky-500/25`, `shadow-[0_10px_30px...]`).
- **Elevation via borders and fills only:** hover changes `border-color` (`hover:border-sky-300`), background tint (`hover:bg-sky-50`), and text color. Never `hover:shadow-*`, never `hover:-translate-y-*`, never `transition-all`.
- **Glass:** limited to the floating storefront navbar island and the modal scrim (`bg-black/50 backdrop-blur-xs`). Admin panel surfaces are always opaque.
- **Overlays:** dialogs and sheets use a border on `bg-popover`; the scrim carries the separation.

---

## 5. Component Standards

### 5.1 Navbar
- **Structure:** Floating island pill (`max-w-5xl rounded-full h-16`), centered horizontally with `top-6`.
- **Palette:** Translucent white surface (`bg-white/90` with `backdrop-blur-2xl`), subtle border (`border-sky-100`), dark navy typography (`text-slate-800`), Mavi blue icon highlights (`hover:text-[#0082CA]`).
- **Interactive:** Search expander smoothly stretches with spring physics; badges indicate active cart and notification count in vibrant Mavi blue with white numerals.
- **User Account Trigger:** Compact pill (`rounded-full px-3 py-1.5`) pairing user avatar with Persian auth state label (`ورود / ثبت‌نام` for guest, user name or `حساب کاربری` with green status dot for authenticated users).

### 5.2 Hero Section
- **Viewport Rule:** `min-h-[90vh] md:min-h-[100dvh]` (never bare `h-screen`).
- **Stack Discipline:** Maximum 4 text elements:
  1. Eyebrow badge (e.g. `کالکشن جدید ۲۰۲۶` inside Ice Blue pill with Mavi Blue text)
  2. Headline (Max 2 lines desktop, `leading-[1.15]`)
  3. Subtext (Max 20 words, high legibility)
  4. CTAs (Primary Mavi Blue button + Secondary Ice/White outline button)

### 5.3 Product Card
- **Aspect Ratio:** `aspect-[3/4]` or `aspect-[4/5]` for fashion photography with `object-cover`.
- **Background:** Crisp white card container with `border border-sky-100/70`.
- **Details:**
  - Category / Brand: Small uppercase Mavi blue caption (`text-[#0082CA] text-xs font-semibold`).
  - Title: Slate heading, 1-2 lines clamped (`line-clamp-1` or `line-clamp-2`).
  - Price: Clean Toman formatting with formatted Persian digits (`lib/price-utils.ts`).
  - Action: Quick add-to-cart pill or favorite heart button with tactile spring feedback.

### 5.4 Buttons & Interactive CTAs

All buttons are built on `@/components/ui/button` (`Button` / `buttonVariants`) or match its classes. Shared focus ring constant used across the codebase: `FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"`.

- **Primary CTA:**
  - Background: `bg-primary` (`--primary`, mavi-700, 5.5:1 with white)
  - Label: `text-primary-foreground` (white), `font-bold`
  - Hover: `hover:bg-primary-hover transition-colors`
  - Active: subtle press only (`active:scale-[0.98]` on storefront CTAs; admin stays flat)
  - Disabled: `disabled:opacity-50 disabled:cursor-not-allowed`; pending submit adds `aria-busy="true"` + `disabled` + `Loader2` icon at fixed width
  - Size floor: `min-h-11` (44px) on every interactive control; icon buttons `h-11 w-11`
  - Shadow: none. Label must NEVER wrap to two lines at desktop. Max 3 words.
- **Secondary CTA:**
  - Background: `bg-sky-50` or `bg-white`
  - Text: `text-primary font-bold`; border `border border-sky-200`
  - Hover: `hover:bg-sky-100 hover:text-primary-hover`
- **Attention CTA (pending payment, actions needing user action):**
  - `bg-amber-700 text-white hover:bg-amber-800 border-amber-700 transition-colors` (4.9:1 with white)
- **Destructive CTA:**
  - `bg-rose-600 text-white hover:bg-rose-700 transition-colors` (4.7:1 with white)
- **Icon-only buttons:** always carry a Persian `aria-label` and `aria-hidden="true"` on the icon; decorative icons inside labelled buttons are also `aria-hidden="true"`.

---

## 6. The 8-State Interactive Checklist

Every interactive component MUST explicitly style the following 8 states:
1. **Default:** Crisp border, calibrated background, readable contrast.
2. **Hover:** Tint shift, soft blue elevation, smooth cursor pointer.
3. **Focus-Visible:** `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`. Never remove focus without a replacement ring.
4. **Active (Pressed):** Physical push feel with `scale-[0.98]` or `-translate-y-[1px]` on storefront and primary controls; admin rows stay flat.
5. **Disabled:** `disabled:opacity-50 disabled:cursor-not-allowed`, non-reactive.
6. **Loading:** Inline spinner (`Loader2` from Lucide, `aria-hidden="true"`) or `HoneycombLoader` for section-level loading (`role="status"` + Persian text), button fixed width, `aria-busy="true"`.
7. **Error:** Red destructive accent (`text-destructive`, `bg-rose-600` for destructive buttons), inline Persian error with `role="alert"` and `aria-describedby`.
8. **Success:** Emerald confirmation badge (`bg-emerald-50 text-emerald-700 border-emerald-200`) or Sonner toast after a real network success. No decorative `animate-pulse`; live status dots are static.

---

## 7. Motion & Animation Choreography

- **Library:** Framer Motion (`motion/react` / `framer-motion`) for component and layout animation. GSAP + ScrollTrigger drives storefront scroll reveals (`Reveal` in `components/gsap/reveal.tsx`) and the navbar hide-on-scroll; Lenis (`components/smooth-scroll.tsx`) provides smooth wheel scrolling on the storefront only (not admin) and pauses itself while dialogs/sheets lock scroll. `@formkit/auto-animate` animates cart line item add/remove. Embla Carousel drives product galleries, PhotoSwipe the fullscreen product lightbox, cmdk the search palette, and TanStack Query/Table the admin orders view.
- **Spring Standard:** `type: "spring", stiffness: 350, damping: 30` (snappy, physical, zero artificial float). Reserved for drag/gesture-driven UI and the navbar search expander.
- **Easing & Duration Tokens** (CSS tokens above; JS constant `const EASE: [number, number, number, number] = [0.23, 1, 0.32, 1]`):
  - Enter: `duration: 0.2` to `0.3`, ease `EASE` (ease-out). UI state changes never exceed 0.3s; page-level reveals may reach 0.5s.
  - Exit: `duration: 0.18`, `ease: "easeIn"`.
  - Hover color/border changes: `transition-colors duration-150` (max 200ms).
  - Image zoom on hover: `duration-300 ease-out motion-reduce:transition-none`.
  - Drawers / sheets: `--ease-drawer` `cubic-bezier(0.5, 0, 0.25, 1)`.
- **Page Transitions:** Staggered fade & vertical rise (`initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}`), stagger step 0.04s.
- **Banned:** `transition-all` (name the property instead), decorative `animate-pulse`, `animate-bounce`, infinite loops without meaning, animations on keyboard-only or high-frequency actions, hover-reveal-only controls on touch.
- **Accessibility:** ALWAYS respect `prefers-reduced-motion` via `useReducedMotion()`: `initial={reduceMotion ? false : {...}}` with `duration: reduceMotion ? 0 : ...`; CSS transitions add `motion-reduce:transition-none`. If reduced motion is requested, render instant states without transforms.

---

## 8. Anti-Patterns & Hard Bans

1. **NO AI Purple / Violet Slop:** Never use purple button glows or neon mesh gradients. The palette is strictly Mavi Blue & White.
2. **NO Emoji Icons:** Never use emojis (👕, 👗, 💎) as UI controls or category icons. Always use SVG icons from `lucide-react`.
3. **NO Unreadable Text on Buttons:** Never put white text on a white button or light blue text on a white background without passing 4.5:1 contrast.
4. **NO Layout-Shifting Hovers:** Never increase borders or element widths on hover; use box-shadow, background-color, or opacity changes.
5. **NO Unmotivated Scroll Hijacking:** Never hijack native browser scroll unless in an isolated carousel component or the approved storefront Lenis smooth scroll (which must disable itself under `prefers-reduced-motion` and pause for Dialogs/Sheets).
6. **NO Broken RTL Layouts:** Always verify chevron arrows, drawer slide-ins, and alignment follow right-to-left conventions.
7. **NO Raw Browser Tooltips / English Error Leaks:** Forms must explicitly specify `noValidate`. Never expose default browser validation popups (e.g. "Please select an item in the list") to users. All validation states, empty alerts, field hints, and error toasts must be rendered in human-written Persian (IRANYekan typography) with styled MAVi alert banners or Sonner toasts.
8. **NO Em Dash in Copy:** the character `—` is banned in every Persian and English user-facing string and in code comments. Use `،`, `:`, parentheses, or `-`.
9. **NO Raw Hex in New Code:** use the semantic tokens in §2.4. `text-[#0082CA]`, `bg-[#0082CA]`, `hover:bg-[#006CA8]`, `ring-[#0082CA]` are rejected.
10. **NO Low-Contrast Grey Text:** `text-slate-400` and `text-slate-300` on light surfaces are banned; minimum `text-slate-500`, default `text-slate-600` for meta text.
11. **NO Decorative Shadows or Elevation Hovers:** flat bordered surfaces only (§4.3). No `shadow-sm` through `shadow-2xl` on cards or modals, no `hover:shadow-*`, no `hover:-translate-y-*` on cards.
12. **NO Decorative Pulse or Infinite Motion:** status dots are static; `animate-pulse` belongs only on real skeleton content, never on avatars, badges, or icons.
13. **NO Dead Controls or Fake Feedback:** every button calls a real handler or API; a success toast must follow a real network success.
14. **NO Touch-Hidden Controls:** nothing that appears only on hover; on touch devices every action is visible and at least 44px.
15. **NO Latin Digits in Persian UI:** numerals use `toPersianDigits` / `formatPrice` from `@/lib/price-utils`; dates use `toLocaleDateString("fa-IR")`.

---

## 9. Implementation & Maintenance Checklist for Agents

Before committing any UI code:
- [ ] Colors use semantic tokens (`bg-primary`, `hover:bg-primary-hover`, `text-primary`, `bg-background`, `bg-card`, `border-border`, `ring-ring`, `text-muted-foreground`, `text-destructive`); no raw hex added (§2.4).
- [ ] Text and button contrast passes WCAG AA (4.5:1 text, 3:1 UI boundaries) in light and dark.
- [ ] Every interactive control is at least 44px (`min-h-11` / `h-11 w-11`), has the `focus-visible:ring-2 ring-ring ring-offset-2` ring, `cursor-pointer`, and a Persian `aria-label` when icon-only.
- [ ] Radii follow §4.2 (`rounded-2xl` / `rounded-xl` / `rounded-full`); no `rounded-3xl` on cards; surfaces are flat (§4.3).
- [ ] Motion uses the §7 tokens; `useReducedMotion()` respected; no `transition-all`; no decorative `animate-pulse`.
- [ ] Data views have loading (`role="status"` + HoneycombLoader or Loader2), empty, and error (`role="alert"` + retry) states.
- [ ] Forms: real `<label htmlFor>`, `noValidate`, inline Persian errors with `role="alert"` and `aria-describedby`, submit `disabled` + `aria-busy` while pending.
- [ ] Scrollable dialogs and popovers carry `data-lenis-prevent`.
- [ ] Persian numerals use `toPersianDigits` / `formatPrice`; dates use `fa-IR`.
- [ ] No em dash (`—`) and no raw emoji in copy; copy passed `antislop-copywriting`.
- [ ] Responsive behavior verified at 320px, 375px, 768px, 1024px, and 1440px with no horizontal scrollbar (`overflow-x: clip` on containers where needed).
- [ ] Skills consulted: `impeccable` + `antislop` (and sub-skills) for UI; `emil-design-eng` + `animate` for motion (§11).

---

## 10. Dynamic Banners & Marketing CMS Architecture

1. **Zero-Hardcoding Policy**: Every banner, announcement ribbon, carousel slide, or seasonal marketing graphic must be powered by the CMS (`SiteContent` model) and editable by store administrators via the Admin CMS panel. Hardcoding marketing copy, campaign dates, or image assets directly into Next.js components is strictly prohibited.
2. **Aspect Ratio & Orientation Rules**:
   - Storefront banners are designed for horizontal landscape rendering.
   - All banner image inputs must strictly enforce **horizontal orientation (`width > height`)**. Square (1:1) and vertical portrait (e.g. 3:4, 9:16) images are rejected by the media uploader to prevent broken layout proportions.
   - Recommended ratio is **16:9** (minimum recommended dimensions: `1600×900` or `1920×1080` for desktop carousels, responsive down to mobile).
3. **Dual Media Ingestion**:
   - Media uploaders for banners must support both:
     1. Direct file upload (automatically validated and converted to optimized WebP on the backend).
     2. Remote CDN image URL input.
   - Client-side validation inspects image width and height in real time before submission or upload.
4. **Multi-Slide Carousel Standards**:
   - Header hero slider must support unlimited slides dynamically ordered by priority/position.
   - Each slide contains: Title/Headline, Subtitle, Badge/Tag, CTA Button Label, CTA Link URL, and Banner Image.
   - In the absence of configured slides, a graceful fallback is displayed without breaking the layout.

---

## 11. Mandatory Design Skills (`.claude/skills/`)

The design skills are installed project-scoped in `.claude/skills/` and enabled via `.claude/settings.json` (plugins `ponytail@ponytail`, `unslop@heydamir`, `egm@egm`). They are mandatory for every UI task, not optional reading. This document stays the source of truth for tokens and product rules; the skills supply craft, motion, layout, copy, and anti-slop guidance. They never override this document, `AGENTS.md`, or the Hard Rules in `CLAUDE.md`.

| Source | Installed skills | Mandatory when |
| :--- | :--- | :--- |
| `google/elephant-goldfish-model` (EGM) | `.claude/skills/egm/` bundle: `egm`, `egm-bootstrap`, `egm-brainstorm`, `egm-draft`, `egm-review`, `egm-review-loop`, `egm-resolve`, `egm-drift-report`, `egm-lite` | Planning a spec or redesign (`egm-brainstorm`, `egm-draft`); fresh-eyes review of a plan or screen (`egm-review`, `egm-drift-report`) |
| `emilkowalski/skills` | `.claude/skills/`: `emil-design-eng`, `animate`, `improve-animations`, `review-animations`, `remove-animations`, `find-animation-opportunities`, `animation-performance`, `apple-design`, `choreograph`, `gestures`, `interrupt-ui`, `fix-layout-shift`, `break-ui`, `prototype`, `ui-research`, `learn-taste`, `animation-vocabulary`, `ask-emil`, `ask-sonner`, `pick-ui-library`, `mobile-native` | Any motion, easing, transition, gesture, or component feel work: `emil-design-eng` + `animate`; animation review: `review-animations` / `improve-animations`; edge-case stress test: `break-ui`; mobile feel: `mobile-native` |
| `pbakaus/impeccable` | `.claude/skills/impeccable/` | Direction, critique, audit, polish, layout, typography, color, harden, animate |
| `miqdadbadjuber/anti-slop` | `.claude/skills/`: `antislop` (core filter), `antislop-ui`, `antislop-copywriting`, `antislop-human`, `antislop-layoutmobile`, `antislop-code`, `antislop-pixel` | Always: `antislop` runs in `during` mode (see `AGENTS.md`) plus `antislop-ui`, `antislop-human`, `antislop-layoutmobile` for UI; `antislop-copywriting` for every Persian string; `antislop-code` for comments |
| Plugins | `ponytail@ponytail` (smallest complete change), `unslop@heydamir`, `egm@egm` reviewers | Every task; `unslop` pass before review |

**How to apply**

- Before any UI build, redesign, or audit: read this document, then load `impeccable` and `antislop` (core) plus the sub-skill that matches the work.
- Before adding or changing motion: load `emil-design-eng` and `animate`; use `review-animations` to review existing motion.
- Before writing or approving a plan: use EGM (`egm-brainstorm` / `egm-draft` / `egm-review`).
- Audit screens with `docs/ui/UI-REVIEW-CHECKLIST.md`; record findings in the `docs/ui/UI-AUDIT-FINDINGS.md` format.
- New project-specific lessons go into `DESIGN.md` or this document (see `learn-taste`), not only into a chat message.
