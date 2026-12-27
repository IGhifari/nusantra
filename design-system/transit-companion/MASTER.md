# Design System Master File — Nusantra UI V2

> **LOGIC:** When building or modifying any page in `apps/web/`, check `design-system/transit-companion/pages/[page-name].md` first.
> If that file exists, its rules **override** this Master file. Otherwise, follow the tokens and rules below.

---

**Project:** Nusantra — Panduan Transportasi Umum Indonesia (31 wilayah, 31 moda)
**Direction:** Modern Transit 75% + Premium Floating Map 25% (Mobile-first, Map-first, Light & Dark equal)
**Token Files:** `tokens.json` (W3C DTCG JSON), `tokens.css` (Canonical CSS Custom Properties), synchronized with `apps/web/src/app/globals.css` and `apps/web/tailwind.config.js` (verified by `apps/web/tests/designTokens.test.mjs`)
**Design Dials:** Density 4–5/10 | Variation 5/10 | Motion 4/10 (150–250ms, Reduced-Motion Safe)

---

## Global Rules

### Semantic Color Palette (WCAG AA >= 4.5:1 Text, >= 3:1 Interactive Boundaries)

| Role | Light | Dark | CSS Variable | Usage |
|------|-------|------|--------------|-------|
| Background | `#F7F7F5` | `#0B1116` | `--bg` (`--color-background`) | App canvas & map backing |
| Surface | `#FFFFFF` | `#121B22` | `--surface` (`--color-card`) | Floating panels, cards, popups |
| Subtle surface | `#F0F2F0` | `#19252F` | `--surface-subtle` (`--color-muted`) | Secondary cards, input fills, walking blocks |
| Primary text | `#0F172A` | `#F1F5F9` | `--ink` (`--color-foreground`) | Headings, stop names, primary metrics |
| Secondary text | `#52606D` | `#A3B3C4` | `--ink-muted` (`--color-muted-foreground`) | Secondary metadata, helper text, timestamps |
| Decorative border | `#DFE3E0` | `#344553` | `--border` (`--color-border`) | Dividers, card outlines, non-interactive rules |
| Interactive border | `#7F8B86` | `#718496` | `--border-interactive` (`--color-border-interactive`) | Buttons, chips, inputs, interactive boundaries (>= 3:1) |
| Brand | `#0F2937` | `#E6F0F5` | `--brand` (`--color-primary`) | Primary CTA, focus ring, brand marks |
| Brand hover | `#163A4D` | `#FFFFFF` | `--brand-hover` (`--color-primary-hover`) | Primary CTA hover |
| On Brand | `#FFFFFF` | `#0B1922` | `--brand-ink` (`--color-on-primary`) | Text & icons on brand fills |
| Selected accent | `#205B47` | `#A5E0C7` | `--accent-selected` (`--color-accent-selected`) | Active chip/filter foreground & indicator |
| Selected background | `#DEF1E7` | `#223D36` | `--accent-selected-bg` (`--color-accent-selected-bg`) | Active chip/filter surface |
| Informational blue | `#1268C4` | `#83B5FF` | `--info` (`--color-info`) | Info badges, route notices |
| Informational background | `#E0F2FE` | `#112A45` | `--info-bg` (`--color-info-bg`) | Informational status banners |
| Violet | `#6443B6` | `#C0AAFF` | `--violet` (`--color-violet`) | Secondary semantic accent |
| Violet background | `#F3E8FF` | `#2B1D4A` | `--violet-bg` (`--color-violet-bg`) | Violet badge/notice surface |
| Success fg / bg | `#14532D` / `#DCFCE7` | `#BBF7D0` / `#132A1C` | `--color-status-success-fg` / `-bg` | Live connected, JakLingko savings, quiet status |
| Warning fg / bg | `#7A410D` / `#FEF3C7` | `#FFD191` / `#3B2308` | `--color-status-warning-fg` / `-bg` | Offline/stale cache, estimated fares, crowded warnings |
| Danger fg / bg | `#992F39` / `#FEE2E2` | `#FFADB1` / `#3F1519` | `--color-status-danger-fg` / `-bg` | Disruptions, errors, destructive confirmations |
| Destructive / On Destructive | `#DC2626` / `#FFFFFF` | `#F87171` / `#0B1116` | `--color-destructive` / `--color-on-destructive` | Destructive buttons & urgent indicators |

- **Transit mode & line colors:** All 39 `--color-transit-*` and dark `--color-transit-*-accent` tokens are preserved as the sole vivid chromatic layer; states are never communicated by color alone (always paired with icon or text label).

### Typography

- **Target Typeface:** `Plus Jakarta Sans` (not yet bundled — zero local `.woff2` assets currently exist in repository).
- **Active Deterministic Runtime Stack:** `"Avenir Next", "Segoe UI", "Helvetica Neue", Arial, sans-serif` (`--font-sans`) and `"Cascadia Code", "SFMono-Regular", Consolas, monospace` (`--font-mono`). Avoids build-time Google Fonts or external CDN requests in offline PWA and CI.
- **Scale & Hierarchy:**
  - Page title: `24–28px` (`--text-page-title: 1.625rem`)
  - Section heading: `18–20px` (`--text-section: 1.1875rem`)
  - Card heading: `16px` (`--text-card: 1rem`)
  - Body & form text: `14–16px` (`--text-body: 0.9375rem`)
  - Secondary metadata: `12–13px` (`--text-meta: 0.75rem`)
  - Primary metric: `28–32px` (`--text-metric: 1.875rem`)
  - Tabular numerals (`tabular-nums`) required for durations, fares, stop counts, and timestamps.

### Spacing, Radii, Elevation & Interaction

- **Spacing Scale:** `4, 8, 12, 16, 20, 24, 32, 40px` (`--space-1` through `--space-10`, with backward-compatible `--space-xs/sm/md/lg/xl` aliases).
- **Radii:** Control `12px` (`--radius-control`), Card `16px` (`--radius-card`), Sheet `24px` (`--radius-sheet`), Pill `9999px` (`--radius-pill`).
- **Touch Targets & Safe Areas:** Minimum `44px` independent mobile target (`--touch-target-min: 44px`); bottom safe area (`--safe-area-bottom: env(safe-area-inset-bottom, 0px)`).
- **Focus Ring:** `2px solid var(--color-ring)` with `2px` offset (`:focus-visible`).
- **Motion:** `150ms` fast (`--motion-fast`), `200ms` base (`--motion-base`), `250ms` slow (`--motion-slow`); disabled under `@media (prefers-reduced-motion: reduce)`.
- **Z-Index Layers (preserved until App Shell phase):** Map controls `400`, Floating drawer/summary `450`, Modals/sheets `500–800`, Skip link `900`.

---

## Reusable UI Primitives (`apps/web/src/components/ui/`)

- `Button` (primary, secondary, ghost, destructive; loading/disabled/size)
- `IconButton` (44px mobile touch target, required `aria-label`)
- `Chip` (selectable toggle with `aria-pressed`, selected accent/bg + interactive border)
- `Badge` (neutral, selected, info, violet, success, warning, danger)
- `Surface` / `Card` (default, subtle, floating, interactive)
- `TextField` (accessible interactive border, label/error/hint forwarding)
- `StatusBanner` (info, warning, danger, success, neutral; `role="status"` / `role="alert"`)
- `Skeleton` (`Skeleton`, `SkeletonCardList`, `SkeletonStopDetail`)
- `EmptyState` (neutral surface, optional primary action)

---

## Carry-Forward Requirements (Original UI V2 Design Review Findings)

- **UI-01:** Region discovery and coverage disclosure (preserving existing national discovery architecture) — **addressed in UI-V2.4**.
- **UI-02:** Group actual 31 transit mode IDs using existing API availability (`MODE_UI_META` and API-supplied available modes; never hardcode subsets) — **addressed in UI-V2.4**.
- **UI-03:** Accessible interactive borders (`--border-interactive`, >= 3:1) — **addressed in UI-V2.2**.
- **UI-04:** Planner field, filter, and primary CTA ordering at `320×568` — **addressed in UI-V2.3 & closed in UI-V2.4**.
- **UI-05:** Explicit selected filter states, active filter count, and reset behavior — **addressed in UI-V2.4**.
- **UI-06:** Departure date/time selection using actual origin-region timezone — **addressed in UI-V2.4**.

### Tracked Separately (Later UI V2 Phases & Known Limitations)

- **Bottom-sheet ergonomics:** Addressed in UI-V2.3 (3-state `peek`/`half`/`full` bottom sheet).
- **Route timeline hierarchy:** Addressed in UI-V2.5 (hero metrics, justified comparison badges, cohesive vertical multimodal timeline, overnight/cross-timezone disclosures).
- **Stop-detail polish:** Addressed in UI-V2.6 (marker visual-state hierarchy, cluster readability & reported badge indicator, map controls mobile-full visibility fix, ExplorePanel region/distance/quick-actions, SummaryCard origin/destination actions, and structured `/stops/[id]` page); 320px header wrapping polished in UI-V2.7.
- **Community reporting & moderation polish:** Addressed in UI-V2.7 (`ReportSheet` 3-tap flow & accessible boundaries, `ReportCard`/`ReportList` chronological & provenance hierarchy, `FlagConfirmDialog`, `RouteAlertStrip` community attribution, and `/admin` restrained V2 refresh with accessible delete confirmation); UI-04 closure reverified at `320×568` in UI-V2.7A (`ctaTop: 429px`, `ctaBottom: 473px`, `navTop: 511px`, zero internal scroll).
- **Personalization, settings & About polish:** Addressed in UI-V2.8 (`SavedPanel` origin-to-destination favorite/history cards, single-owner default preferences in `SettingsPanel`, reusable accessible `ConfirmActionDialog` preserving `tc_device_id` & unrelated local data, polished `ThemeToggle`, and V2 `/tentang` presentation preserving dynamic disclosures).
- **Leaflet target-size limitations:** Dense Leaflet marker clusters retain known WCAG 2.2 target-size findings when clusters or individual markers crowd geographically (documented with exact selectors/dimensions in UI-V2.6; tracked separately from UI-01–UI-06).
