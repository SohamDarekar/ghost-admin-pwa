# Post List Page Overrides

> **PROJECT:** Ghost Admin PWA
> **Generated:** 2026-12-12 17:27:04
> **Page Type:** Dashboard / Data View

> ⚠️ **IMPORTANT:** Rules in this file **override** the Master file (`design-system/MASTER.md`).
> Only deviations from the Master are documented here. For all other rules, refer to the Master.

---

## Page-Specific Rules

### Layout Overrides

- **Max Width:** 1400px or full-width
- **Grid:** 12-column grid for data flexibility

### Spacing Overrides

- **Content Density:** High — optimize for information display

### Typography Overrides

- No overrides — use Master typography

### Color Overrides

- No overrides — use Master colors

### Component Overrides

- Avoid: Desktop-first causing mobile issues
- Avoid: Large blocking CSS files
- Avoid: Default keyboard for all inputs

---

## Page-Specific Components

- No unique components for this page

---

## Recommendations

- Effects: Subtle hover (200-250ms), smooth transitions, sharp shadows if any, clear type hierarchy, fast loading
- Responsive: Start with mobile styles then add breakpoints
- Performance: Inline critical CSS defer non-critical
- Forms: Use inputmode attribute

---

## Project Notes (override the generated rules above)

- Ignore "1400px / 12-column grid": single column, max `var(--content-max)`, mobile-first.
- Large title, sticky segmented filter (All/Drafts/Scheduled/Published) + search field.
- Rows: 64px thumb, title (20px semibold, 2-line clamp), status pill + date + author in 16px muted.
- Skeleton rows, pull-to-refresh, infinite scroll, empty state with 'New post' action; FAB bottom-right above tab bar.
