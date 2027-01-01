# Frontend Design Specification

> **Authoritative Specification:** [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)  
> **Brand Identity:** MAVi Mediterranean Azure & Crisp White Luxury Editorial  
> **Primary Tokens:** MAVi Azure Blue (`#0082CA` / `#0091DF`), Pure White (`#FFFFFF`), Ice Tints (`#F0F8FF` / `#E1F2FE`), Aegean Slate (`#0B192C`)  
> **Typography:** IRANYekan (Farsi Primary, self-hosted) + system-ui / Sans (Latin/Numerals)  
> **Dials:** `DESIGN_VARIANCE: 7` · `MOTION_INTENSITY: 6` · `VISUAL_DENSITY: 4`  

---

## 1. Core Visual Principles
- **Mediterranean Clarity:** High-end, contemporary fashion house fusing Mediterranean clarity with modern minimalist precision.
- **Locked Accent Palette:** Centered on MAVi Blue (`#0082CA` / `#0091DF`) and luminous white surfaces, avoiding pure monochrome black/white or generic palettes.
- **RTL-First Mechanics & Universal RTL Preservation:** Flawless right-to-left layout alignment with IRANYekan Persian typography. ALWAYS preserve native RTL (`dir="rtl"`) across all components, modal dialogs, popovers, select dropdowns, and date pickers. Floating portals must explicitly declare or inherit `dir="rtl"`, and calendar grids must strictly order days from Saturday (`ش`) to Friday (`ج`).
- **Interactive Discipline:** Strict adherence to the 8-state interactive checklist (default, hover, active/pressed, focus-visible, disabled, loading, empty, error) defined in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).
- **Flat Surfaces & Semantic Tokens:** cards, modals, and panels are flat bordered surfaces without decorative shadows; colors come from semantic tokens (`bg-primary`, `bg-primary-hover`, `bg-card`, `border-border`, `ring-ring`), never raw hex in new code. Full rules in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) §2.4, §4.3, §8.

---

## 2. Design Decision Hierarchy
When designing or modifying UI components, follow this strict precedence:
1. Explicit requirements and visual references provided by the user.
2. Established rules and tokens in `DESIGN.md` and [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).
3. Existing project-specific reusable components (`frontend/src/components`).
4. Project-installed design skills in `.claude/skills/` (mandatory, see `DESIGN_SYSTEM.md` §11 and `CLAUDE.md` § Mandatory Design Skills): `antislop` core + `antislop-ui`, `antislop-copywriting`, `antislop-human`, `antislop-layoutmobile`, `antislop-code`, `antislop-pixel`; `impeccable`; the `emilkowalski/skills` bundle (`emil-design-eng`, `animate`, `review-animations`, `apple-design`, and the rest); the `egm` bundle.
5. Established accessibility (WCAG 2.2 AA) and engineering standards.

**Enforcement:** these skills are mounted project-scoped in `.claude/skills/` and enabled in `.claude/settings.json`. Every UI change MUST consult `impeccable` + `antislop` (core and the matching sub-skill) before building, reviewing, or polishing, and `emil-design-eng` + `animate` before any motion change. See `DESIGN_SYSTEM.md` §11 for the full table and `AGENTS.md` §6 for the process rule.

---

## 3. Anti-AI-Slop Directives
All UI implementations must strictly avoid generic AI template patterns (active antislop: during):
- **BANNED:** AI purple/violet gradients, neon glow blobs, muddy warm beige/brass clichés, and unstyled raw emojis.
- **BANNED:** Arbitrary pill wrappers on non-button elements, excessive blur/glassmorphism, and layout-shifting hovers.
- **BANNED:** Low-contrast cyan on white, illegible ghost buttons, generic cards without hierarchy.
- **BANNED:** Fake UI chrome (fake browser bars, fake traffic lights, fake mobile frames), fake counters, and arbitrary animation noise.
- **ENFORCED:** Single locked accent palette, crisp physical micro-interactions, WCAG 2.2 AA contrast (>4.5:1 text, >3:1 UI components via `antislop-human`), and clean typography.
- **ENFORCED:** Human-written copy audited via `antislop-copywriting` (`.claude/skills/antislop-copywriting/`) for all user-facing strings.
- **ENFORCED:** Responsive stability across 320px–1440px+ without horizontal overflow via `antislop-layoutmobile`.
- **DELIVERY GATE:** Verification before declaring completion using `antislop` Delivery Gate checklist.

---

## 4. Responsive Quality Floors
Every UI change must render cleanly without layout breaks across:
- **Mobile (320px, 375px, 414px):** Single-column stacks, no horizontal overflow (`overflow-x: clip`), minimum 44×44px touch targets.
- **Tablet (768px):** Fluid grid transitions, readable typography scale.
- **Desktop (1024px, 1440px+):** Asymmetrical editorial bento rhythm, generous whitespace, structured MAVi containers.

---

## 5. Token & Component Implementation
For complete OKLCH semantic mappings, Tailwind utilities, and component specifications, refer directly to [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

---

## 6. Dynamic Storefront Banners & CMS Integration
- **Zero-Hardcoding Floor**: Every banner, carousel slide, promotional ribbon, or announcement rendered on the storefront must be dynamically driven from CMS (`SiteContent`). Hardcoding promotional copy or image URLs in templates is strictly prohibited.
- **Aspect Ratio Standard**: All banner images must strictly follow a horizontal landscape orientation (`width > height`), with a recommended 16:9 aspect ratio (or wider, e.g. 21:9 for wide hero scrims). Square and portrait images are blocked.
- **Dual Ingestion**: Admin CMS interfaces must support both direct image upload (with backend WebP optimization) and CDN/external image URL entry, with client-side dimension and orientation validation.
