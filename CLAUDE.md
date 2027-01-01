# fashion-store — Agent Instructions (MAVi)

Read [AGENTS.md](AGENTS.md) first: it is the binding process document (10-phase lifecycle, verification gates, commit/push/deploy, scope integrity). Every UI change must follow [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) and [DESIGN.md](DESIGN.md). Chat stays in English; storefront and admin copy is Persian (IRANYekan, native RTL).

## Repo Layout

- `frontend/` — Next.js 16 (App Router), React 19, Tailwind CSS 4, Framer Motion, GSAP/Lenis, Radix UI, TanStack Query/Table. Storefront and admin panel live in `frontend/src/app` and `frontend/src/components`.
- `backend/` — Django REST API (`backend/`). Read-only reference unless a task explicitly requires an additive contract change.
- `docs/` — deployment guide, walkthroughs, UI review checklist (`docs/ui/UI-REVIEW-CHECKLIST.md`, local) and audit findings (`docs/ui/UI-AUDIT-FINDINGS.md`, local).

## Hard Rules

- Never silently modify authentication, authorization, validation, routing, or API/data contracts.
- No speculative dependencies. No mock placeholders presented as finished features.
- No em dash (`—`) and no raw emoji in user-facing copy. Persian UI numbers use `toPersianDigits` / `formatPrice` from `@/lib/price-utils`.
- Never delete or overwrite uncommitted user work. Never force-push or bypass branch protections.
- Commit with a Conventional Commit title and the 4-part body (What changed / Why / Important implementation details / Verification), then push `origin/main` only after verification passes.
- UI copy must pass `antislop-copywriting`; code comments stay architectural and short (`antislop-code`).

## Mandatory Design Skills (project-scoped)

These skills are installed for this repository in `.claude/skills/` and are configured in `.claude/settings.json`. **Always consult them alongside `DESIGN_SYSTEM.md`** before building, reviewing, or polishing any UI. `DESIGN_SYSTEM.md` stays the source of truth for tokens, colors, typography, spacing, and product rules; the skills supply craft, motion, layout, copy, and anti-slop guidance.

| Source | Installed skills | Use for |
| :--- | :--- | :--- |
| `google/elephant-goldfish-model` (EGM) | `egm` bundle (`egm-bootstrap`, `egm-brainstorm`, `egm-draft`, `egm-review`, `egm-review-loop`, `egm-resolve`, `egm-drift-report`, `egm-lite`) in `.claude/skills/egm/` | Brainstorming, drafting specs/plans, fresh-eyes design review, drift reports |
| `emilkowalski/skills` | `emil-design-eng`, `animate`, `improve-animations`, `review-animations`, `remove-animations`, `find-animation-opportunities`, `animation-performance`, `apple-design`, `choreograph`, `gestures`, `interrupt-ui`, `fix-layout-shift`, `break-ui`, `prototype`, `ui-research`, `learn-taste`, `animation-vocabulary`, `ask-emil`, `ask-sonner`, `pick-ui-library`, `mobile-native` | Motion, easing, interaction polish, component feel, animation review |
| `pbakaus/impeccable` | `impeccable` | Design direction, critique, audit, polish, layout, typography, color, harden, animate |
| `miqdadbadjuber/anti-slop` | `antislop` (core filter), `antislop-ui`, `antislop-copywriting`, `antislop-human`, `antislop-layoutmobile`, `antislop-code`, `antislop-pixel` | Anti-AI-slop filter for UI, copy, accessibility, mobile layout, code comments, pixel cloning |
| Plugins (`ponytail@ponytail`, `unslop@heydamir`, `egm@egm`) | via `.claude/settings.json` | Smallest complete change; unslop pass; EGM reviewers |

### How to apply

- **Before any UI build or redesign:** read `DESIGN_SYSTEM.md`, then load `impeccable` and `antislop` (core) plus the relevant sub-skill (`antislop-ui`, `antislop-copywriting`, `antislop-human`, `antislop-layoutmobile`, `antislop-code`).
- **Before adding or changing motion/animation:** load `emil-design-eng` and `animate` (with `review-animations` / `improve-animations` when reviewing); Framer Motion + GSAP remain the animation libraries per the Design System.
- **Before writing specs or reviewing a design/plan:** use EGM (`egm-brainstorm` / `egm-draft` / `egm-review`).
- **Auditing a screen:** work through `docs/ui/UI-REVIEW-CHECKLIST.md` and record findings in `docs/ui/UI-AUDIT-FINDINGS.md` format.
- `antislop` runs in `during` mode; follow its "Two Usage Modes" notice rules before editing.
- Skills never override `DESIGN_SYSTEM.md` tokens, `AGENTS.md` process rules, or the Hard Rules above.

## graphify

The project knowledge graph lives in `graphify-out/` (local, gitignored). For codebase questions, prefer `graphify query "<question>"` (or `graphify path` / `graphify explain`) over raw grep when `graphify-out/graph.json` exists, and run `graphify update .` after code changes. See `AGENTS.md` §2.
