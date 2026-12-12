# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** Ghost Admin PWA
**Generated:** 2026-12-12 17:08:19
**Category:** Magazine/Blog
**Token files:** `tokens.json` (W3C Design Tokens Community Group JSON).
**CSS variables:** `tokens.css` (`:root` custom properties).
Token files are master-level only; `--page` overrides do not emit tokens.

---

## Global Rules

### Color Palette

| Role | Hex | CSS Variable |
|------|-----|--------------|
| Primary | `#18181B` | `--color-primary` |
| On Primary | `#FFFFFF` | `--color-on-primary` |
| Secondary | `#3F3F46` | `--color-secondary` |
| On Secondary | `#FFFFFF` | `--color-on-secondary` |
| Accent/CTA | `#EC4899` | `--color-accent` |
| On Accent/CTA | `#000000` | `--color-on-accent` |
| Background | `#FAFAFA` | `--color-background` |
| Foreground | `#09090B` | `--color-foreground` |
| Card | `#FFFFFF` | `--color-card` |
| Card Foreground | `#09090B` | `--color-card-foreground` |
| Muted | `#E8ECF0` | `--color-muted` |
| Muted Foreground | `#475569` | `--color-muted-foreground` |
| Border | `#E4E4E7` | `--color-border` |
| Destructive | `#DC2626` | `--color-destructive` |
| On Destructive | `#FFFFFF` | `--color-on-destructive` |
| Ring | `#18181B` | `--color-ring` |

**Color Notes:** Editorial black + accent pink

### Typography

- **Heading Font:** Libre Bodoni
- **Body Font:** Public Sans
- **Mood:** magazine, editorial, publishing, refined, journalism, print
- **Google Fonts:** [Libre Bodoni + Public Sans](https://fonts.googleapis.com/css2?family=Libre+Bodoni:wght@400;500;600;700&family=Public+Sans:wght@300;400;500;600;700&display=swap)

**CSS Import:**
```css
@import url('https://fonts.googleapis.com/css2?family=Libre+Bodoni:wght@400;500;600;700&family=Public+Sans:wght@300;400;500;600;700&display=swap');
```

### Spacing Variables

| Token | Value | Usage |
|-------|-------|-------|
| `--space-xs` | `4px` / `0.25rem` | Tight gaps |
| `--space-sm` | `8px` / `0.5rem` | Icon gaps, inline spacing |
| `--space-md` | `16px` / `1rem` | Standard padding |
| `--space-lg` | `24px` / `1.5rem` | Section padding |
| `--space-xl` | `32px` / `2rem` | Large gaps |
| `--space-2xl` | `48px` / `3rem` | Section margins |
| `--space-3xl` | `64px` / `4rem` | Hero padding |

### Shadow Depths

| Level | Value | Usage |
|-------|-------|-------|
| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.05)` | Subtle lift |
| `--shadow-md` | `0 4px 6px rgba(0,0,0,0.1)` | Cards, buttons |
| `--shadow-lg` | `0 10px 15px rgba(0,0,0,0.1)` | Modals, dropdowns |
| `--shadow-xl` | `0 20px 25px rgba(0,0,0,0.15)` | Hero images, featured cards |

---

## Component Specs

### Buttons

```css
/* Primary Button */
.btn-primary {
  background: #EC4899;
  color: #000000;
  padding: 12px 24px;
  border-radius: 8px;
  font-weight: 600;
  transition: all 200ms ease;
  cursor: pointer;
}

.btn-primary:hover {
  opacity: 0.9;
  transform: translateY(-1px);
}

/* Secondary Button */
.btn-secondary {
  background: transparent;
  color: #18181B;
  border: 2px solid #18181B;
  padding: 12px 24px;
  border-radius: 8px;
  font-weight: 600;
  transition: all 200ms ease;
  cursor: pointer;
}
```

### Cards

```css
.card {
  background: #FAFAFA;
  border-radius: 12px;
  padding: 24px;
  box-shadow: var(--shadow-md);
  transition: all 200ms ease;
  cursor: pointer;
}

.card:hover {
  box-shadow: var(--shadow-lg);
  transform: translateY(-2px);
}
```

### Inputs

```css
.input {
  padding: 12px 16px;
  border: 1px solid #E2E8F0;
  border-radius: 8px;
  font-size: 16px;
  transition: border-color 200ms ease;
}

.input:focus {
  border-color: #18181B;
  outline: none;
  box-shadow: 0 0 0 3px #18181B20;
}
```

### Modals

```css
.modal-overlay {
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
}

.modal {
  background: white;
  border-radius: 16px;
  padding: 32px;
  box-shadow: var(--shadow-xl);
  max-width: 500px;
  width: 90%;
}
```

---

## Style Guidelines

**Style:** Swiss Modernism 2.0

**Keywords:** Grid system, Helvetica, modular, asymmetric, international style, rational, clean, mathematical spacing

**Best For:** Corporate sites, architecture, editorial, SaaS, museums, professional services, documentation

**Key Effects:** display: grid, grid-template-columns: repeat(12 1fr), gap: 1rem, mathematical ratios, clear hierarchy

### Page Pattern

**Pattern Name:** App Shell (Sidebar + Filterable Data Table + Detail Panel)

- **Conversion Strategy:** Internal application workflow — optimize for scan speed, keyboard navigation, and data density rather than marketing conversion.
- **CTA Placement:** Toolbar action buttons (no marketing hero or trial CTA)
- **Section Order:** Sidebar / Top Navigation > Filter & Search Bar > KPI / Status Strip > Primary Data Table > Detail Panel

---

## Anti-Patterns (Do NOT Use)

- ❌ Poor typography
- ❌ Slow loading

### Additional Forbidden Patterns

- ❌ **Emojis as icons** — Use SVG icons (Heroicons, Lucide, Simple Icons)
- ❌ **Missing cursor:pointer** — All clickable elements must have cursor:pointer
- ❌ **Layout-shifting hovers** — Avoid scale transforms that shift layout
- ❌ **Low contrast text** — Maintain 4.5:1 minimum contrast ratio
- ❌ **Instant state changes** — Always use transitions (150-300ms)
- ❌ **Invisible focus states** — Focus states must be visible for a11y

---

## Pre-Delivery Checklist

Before delivering any UI code, verify:

- [ ] No emojis used as icons (use SVG instead)
- [ ] All icons from consistent icon set (Heroicons/Lucide)
- [ ] `cursor-pointer` on all clickable elements
- [ ] Hover states with smooth transitions (150-300ms)
- [ ] Light mode: text contrast 4.5:1 minimum
- [ ] Focus states visible for keyboard navigation
- [ ] `prefers-reduced-motion` respected
- [ ] Responsive: 375px, 768px, 1024px, 1440px
- [ ] No content hidden behind fixed navbars
- [ ] No horizontal scroll on mobile

---

## Project Overrides (approved 2026-12-12 — these win over everything above)

The generator classified this app as "Magazine/Blog" (a public reading site). This is a
private, mobile-first **admin tool** that must feel like Ghost 6 Admin and a native iOS app.
The rules below replace the conflicting parts of the generated master. `tokens.css` is the
single source of truth for values; component CSS must only use `var(--…)`.

### Style
- **Minimalism & Swiss Style** (skill style match): flat surfaces, crisp 1px borders,
  clear type hierarchy, no decorative shadows on list content, no glass/blur except the
  tab bar and sheet backdrop.
- No pink accent. Monochrome UI; colour only carries meaning (positive green, destructive
  red, warning amber, scheduled blue).

### Colour (dark is the default; light via `prefers-color-scheme: light`)
| Role | Dark | Light |
|---|---|---|
| Background | `#0A0A0B` | `#FFFFFF` |
| Surface / card | `#151517` | `#FFFFFF` |
| Raised (sheets, inputs) | `#1F1F22` | `#F4F4F5` |
| Border | `#2A2A2E` | `#E4E4E7` |
| Foreground | `#FAFAFA` | `#09090B` |
| Muted foreground | `#A1A1AA` | `#52525B` |
| Primary (button bg) | `#FAFAFA` | `#09090B` |
| On primary | `#09090B` | `#FFFFFF` |
| Positive | `#30CF43` | `#15803D` |
| Destructive | `#F45A4F` | `#C81E1E` |
| Warning | `#F5B83D` | `#B45309` |
| Info / scheduled | `#5EA8FF` | `#1D4ED8` |
| Focus ring | `#5EA8FF` | `#1D4ED8` |

All text/background pairs above are ≥ 4.5:1 (checked with `scripts/contrast` in the repo).

### Typography
- **Inter** variable, self-hosted (`/fonts/inter-var-latin.woff2`), system UI fallback.
  Never load Google Fonts at runtime.
- Scale (px): 16 caption/meta · 17 body · 20 list title · 24 section · 28 screen title · 34 large title.
  **Nothing below 16px**, inputs ≥ 16px (prevents iOS zoom).
- Line height 1.5 body, 1.25 headings; tabular numerals for stats.

### Layout & navigation
- Replace "Sidebar app shell" with an **iOS app shell**: large-title header, scrolling
  content, fixed **bottom tab bar** (Analytics, Posts, Pages, Members, More), safe-area
  insets on all edges, `100dvh` not `100vh`.
- Primary action of each screen lives bottom-right (floating button) or in a bottom
  sticky bar — thumb reach.
- Bottom sheets (radius 20, grab handle, swipe-to-dismiss) for settings, publish, filters.
- Push transitions (slide from right), reverse on back; off under reduced motion.

### Shape & motion
- Radii: 8 (controls), 12 (cards/rows), 16 (large cards), 20 (sheets), 999 (pills).
- Durations: 150 (press), 250 (enter), 200 (exit), 350 (sheet/push). Exit faster than enter.
- Easing: `cubic-bezier(.32,.72,0,1)` (iOS-like).
- Press feedback: background tint + `scale(.98)` on buttons only (no layout shift).

### Icons
- **Lucide** (`lucide-react`), outline, stroke 1.75, 22–24px in 44px hit areas.
  Icon-only buttons always carry `aria-label`. (Icons domain returned no DB match: Lucide is
  the master's own listed option.)

### Charts
- Trend over time → area chart, 20% fill, line in foreground colour, positive/negative
  delta shown as text + arrow (never colour alone). Hand-built SVG (<1000 points).
  Each chart has a visually-hidden summary/table.

### Overrides to the forbidden list
- "Hover states" → on touch, use `:active` press states; hover only under `(hover: hover)`.
- Responsive target is 375–430px first; tablet/desktop get a centred max-width column (640px).
