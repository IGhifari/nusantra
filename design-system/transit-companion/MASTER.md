# Design System Master File — Transit Companion

> **LOGIC:** When building or modifying any page in `apps/web/`, check `design-system/transit-companion/pages/[page-name].md` first.
> If that file exists, its rules **override** this Master file. Otherwise, follow the tokens and rules below.

---

**Project:** Transit Companion (KRL Bogor Line & TransJakarta)
**Style:** Minimalism & Swiss Editorial Floating Map
**Token Files:** `tokens.json` (W3C DTCG JSON) and `tokens.css` (CSS Custom Properties)
**Design Dials:** Variance 3/10 (Minimal / Disciplined) | Motion 3/10 (Subtle, Reduced-Motion Safe) | Density 7/10 (Information-Rich Commuter UI)

---

## Global Rules

### Color Palette

| Role | Hex | CSS Variable | Usage |
|------|-----|--------------|-------|
| Primary | `#18181B` | `--color-primary` | Active tabs, primary CTA buttons, selected card border (`1.5px`), dark pills, destination pin |
| On Primary | `#FFFFFF` | `--color-on-primary` | Text and icons on charcoal primary surfaces |
| Canvas / Background | `#ECECEC` | `--color-background` | App canvas & monochrome map backing |
| Surface / Card | `#FFFFFF` | `--color-card` | Floating icon rail, floating drawer, bottom summary card, selected card |
| Surface Subtle / Muted | `#F6F6F7` | `--color-muted` | Unselected list cards, search/autocomplete inputs, walking leg blocks |
| Foreground | `#18181B` | `--color-foreground` | Primary headings, stop names, key metric values |
| Muted Foreground | `#52525B` | `--color-muted-foreground` | Secondary text, route summaries (contrast 7.5:1 on `#FFFFFF`) |
| Subtle Label | `#71717A` | `--color-label` | Column labels, timestamps, helper text (contrast 4.8:1 on `#FFFFFF`, WCAG AA) |
| Border | `#E4E4E7` | `--color-border` | Floating card borders, dividers, circular icon button borders |
| Accent Lime | `#C8F53B` | `--color-accent-lime` | `LIVE` badge, `TERCEPAT` / `LANGSUNG` / `LENGANG` pill, route progress bar fill |
| On Accent Lime | `#18181B` | `--color-on-accent-lime` | High-contrast text on lime accent |
| Accent Lavender | `#E9D5FF` | `--color-accent-lavender` | `TRANSIT` / `LINTAS MODA` / `RAMAI` / `perkiraan` pill |
| On Accent Lavender | `#3B0764` | `--color-on-accent-lavender` | High-contrast text on lavender accent |
| Transit KRL (Bogor Line) | `#D62828` | `--color-transit-krl` | KRL Bogor Line map corridor, active KRL route stroke, KRL station dots, KRL timeline rail |
| Transit TransJakarta | `#0055A5` | `--color-transit-tj` | TransJakarta shelter dots on map (519 stops) |
| Destructive / Alert | `#DC2626` | `--color-destructive` | Crowded/disruption status (`PENUH SESAK`, `TERLAMBAT`, `GANGGUAN`), delete actions |
| Focus Ring | `#18181B` | `--color-ring` | Keyboard `:focus-visible` `2px solid` ring with `2px` offset |

### Typography

- **Font Stack:** System geometric sans (`-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif`) — zero external font network failure in offline PWA & CI.
- **OpenType Features:** `font-feature-settings: "cv02", "cv03", "cv04", "cv11"` for crisp tabular/commuter readability.
- **Scale & Hierarchy:**
  - Page / Drawer Heading: `18px` (`font-bold`, `tracking-tight`)
  - Card Active Title / Bottom Summary Title: `14–15px` (`font-bold`, `tracking-tight`)
  - List Card Title / Inputs: `13–13.5px` (`font-semibold` / `font-medium`)
  - Metric Values: `12–12.5px` (`font-semibold`)
  - Metadata Labels / Micro-badges: `11px` minimum (`font-medium` / `font-bold`, `whitespace-nowrap`) — never below `11px` for readable labels.

### Spacing & Radius

- **Rhythm:** 4px / 8px base grid (`--space-xs: 4px`, `--space-sm: 8px`, `--space-md: 16px`, `--space-lg: 24px`, `--space-xl: 32px`).
- **Floating Layout Gutters (Desktop `>= 1024px`):**
  - Left Icon Rail: `60px` width, `16px` (`top-4 left-4 bottom-4`) inset
  - Main Drawer Card: `364px` width, `88px` left offset (`16px` gap from rail)
  - Bottom Summary Card: `left: 468px`, `right: 16px`, `bottom: 16px`
  - Map `fitBounds` desktop padding: `paddingTopLeft: [470, 56]`, `paddingBottomRight: [56, 170]` so routes stay centered in the visible map canvas.
- **Radii:**
  - Floating surfaces & expanded cards: `16px` (`rounded-2xl`)
  - Collapsed list cards, inputs, primary CTA buttons: `12px` (`rounded-xl`)
  - Segmented tabs, pills, circular action buttons: `9999px` (`rounded-full`)

### Elevation & Map Styling

- **Floating Card Shadow (`--shadow-float`):** `0 12px 36px -10px rgba(0, 0, 0, 0.12), 0 2px 8px -2px rgba(0, 0, 0, 0.05)`
- **Map Controls Shadow (`--shadow-control`):** `0 6px 20px -6px rgba(0, 0, 0, 0.14)`
- **Basemap:** Keyless OpenStreetMap tiles (`tile.openstreetmap.org`) with `.leaflet-tile-pane { filter: grayscale(1) brightness(1.08) contrast(0.87); }` for a clean monochrome editorial backdrop.
- **Route & Stop Encoding:**
  - KRL Bogor Line corridor & active ride: `#D62828` solid red (`3px` corridor, `4px` active route with `7.5px` white halo).
  - TransJakarta active ride: `#18181B` charcoal (`3.2px`, dashed on secondary corridor).
  - Walking transfer: `#18181B` dotted (`2.5px`, `dashArray: '3 7'`).
  - Stop markers: KRL `#D62828`, TransJakarta `#0055A5`, active community reports override dot with status color + pulse ring.

---

## Component & Interaction Rules

1. **Cards (Collapsed vs Expanded):**
   - Unselected: `#F6F6F7` flat fill, `rounded-xl`, native `<button type="button">` for full keyboard operability.
   - Selected: `#FFFFFF` fill, `1.5px solid #18181B` border, `rounded-2xl`, subtle shadow; includes 4-column summary strip and collapsible accordion (`aria-expanded`).
2. **Icon Discipline:**
   - Vector SVGs only (no emoji or raw Unicode arrows for controls), consistent `1.9–2.1px` stroke width.
   - Decorative SVGs always carry `aria-hidden="true"`; icon-only buttons always carry `aria-label` and `title`.
3. **Touch Targets & Safe Areas:**
   - Minimum `44x44px` (`min-h-[44px] min-w-[44px]`) on mobile for all primary controls, map buttons, tabs, and action pills; may tighten to `36–40px` on desktop `lg:`.
   - Scrollable drawers include `pb-[max(1.25rem,env(safe-area-inset-bottom))]` and `overflow-x: hidden` on `body`.
4. **Accessibility & Keyboard:**
   - Global `:focus-visible` ring (`2px solid #18181B`, `outline-offset: 2px`).
   - Comboboxes (`StopAutocomplete`) support `ArrowDown`, `ArrowUp`, `Enter`, `Escape`, `role="listbox"`, `role="option"`, `aria-activedescendant`.
   - Tabs use `role="tablist"` / `role="tab"` / `aria-selected`; toggle filters use `aria-pressed`; async status/errors use `role="status"` / `role="alert"`.
5. **Reduced Motion:**
   - `@media (prefers-reduced-motion: reduce)` disables pulse animations, smooth scroll, and transitions; Leaflet `flyTo` switches to instant `setView(..., { animate: false })`.
