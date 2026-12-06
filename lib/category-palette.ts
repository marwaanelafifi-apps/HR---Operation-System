// Category palette: colours that tell neighbouring CATEGORIES apart (deal party roles, employee
// roles, request kinds, timeline event types, calendar legends, comm-log types…).
//
// Use it when the colour means "which kind", not "how it is going". For statuses
// (Approved / Waiting / Declined…) use <StatusPill /> and its semantic tones instead.
//
// Rules
// - Eight muted hues, no purple / violet / indigo / fuchsia (brand rule).
// - Pill text is the 700 shade on the 50 shade (light) and the 300 shade on the 950 shade (dark);
//   every pair is ≥ 4.5:1 (WCAG AA), locked by lib/category-palette.test.ts.
// - Within one group of neighbours, give each category a different hue. The weakest pairs are
//   teal/green and blue/cyan, so avoid putting those two side by side when another hue is free.
// - Colour is never the only signal: always render the label (or a title) next to the colour.

export const CATEGORY_HUES = ["teal", "blue", "cyan", "green", "amber", "orange", "rose", "slate"] as const;
export type CategoryHue = (typeof CATEGORY_HUES)[number];

/** Pill / chip background + text (light and dark). */
export const CATEGORY_PILL: Record<CategoryHue, string> = {
  teal:   "bg-brand-50 text-brand-700 dark:bg-brand-900 dark:text-brand-300",
  blue:   "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  cyan:   "bg-cyan-50 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300",
  green:  "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  amber:  "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  orange: "bg-orange-50 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
  rose:   "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  slate:  "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

/** Small solid marker (legend dots, timeline dots). Decorative: pair it with a label. */
export const CATEGORY_DOT: Record<CategoryHue, string> = {
  teal:   "bg-brand-600",
  blue:   "bg-blue-500",
  cyan:   "bg-cyan-500",
  green:  "bg-emerald-500",
  amber:  "bg-amber-500",
  orange: "bg-orange-500",
  rose:   "bg-rose-500",
  slate:  "bg-slate-500",
};

/** Icon colour on a CATEGORY_PILL background. */
export const CATEGORY_ICON: Record<CategoryHue, string> = {
  teal:   "text-brand-700 dark:text-brand-300",
  blue:   "text-blue-700 dark:text-blue-300",
  cyan:   "text-cyan-700 dark:text-cyan-300",
  green:  "text-emerald-700 dark:text-emerald-300",
  amber:  "text-amber-700 dark:text-amber-300",
  orange: "text-orange-700 dark:text-orange-300",
  rose:   "text-rose-700 dark:text-rose-300",
  slate:  "text-slate-700 dark:text-slate-300",
};

// ── Shared category assignments ───────────────────────────────────────────────

/** Employee role chips (Admin › Users, employee profile). Six roles, six hues. */
export const ROLE_HUE: Record<string, CategoryHue> = {
  "CEO / Owner":      "amber",
  "Sales Manager":    "teal",
  "Broker":           "cyan",
  "Marketeer":        "orange",
  "Operations Admin": "slate",
  "Finance":          "blue",
};

export function rolePillClass(role: string): string {
  return CATEGORY_PILL[ROLE_HUE[role] ?? "slate"];
}
