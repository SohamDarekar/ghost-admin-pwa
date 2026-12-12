# Publish Flow Page Overrides

> **PROJECT:** Ghost Admin PWA
> **Generated:** 2026-12-12 17:27:05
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
- Bottom sheet, step by step: options → confirm. Final 'send email' needs explicit extra confirmation showing recipient count.
- Primary button full-width at bottom of sheet, destructive tone for irreversible email send.
