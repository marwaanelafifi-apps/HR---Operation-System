/** Summary period for the Team Performance month view. */
export type SummaryPeriod = "month" | "Q1" | "Q2" | "Q3" | "Q4" | "year";

/** Day/Month view mode toggle. */
export type ViewMode = "day" | "month";

/** Checks if a URL is a Google Maps link. */
export function isMapsUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    return h === "google.com" || h === "maps.google.com" || h === "maps.app.goo.gl" || h === "goo.gl" || h.endsWith(".google.com");
  } catch { return false; }
}

/** Human-readable meeting duration from startedAt to closedAt (or now). */
export function liveDuration(startedAt: string, closedAt?: string): string {
  const start = new Date(startedAt).getTime();
  const end = closedAt ? new Date(closedAt).getTime() : Date.now();
  const mins = Math.floor((end - start) / 60000);
  if (mins < 60) return `${mins}m`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

/** Formats a fractional-day count: 0.25 → "¼ day", 1 → "1 day", 2 → "2 days". */
export function fmtDays(n: number): string {
  if (n === 0.25) return "¼ day";
  if (n === 0.5) return "½ day";
  if (n === 0.75) return "¾ day";
  return `${n} ${n === 1 ? "day" : "days"}`;
}

/** Formats a numeric day count with a "d" suffix, trimming redundant trailing zeros. */
export function fmtD(n: number): string {
  return `${Number(n.toFixed(2))}d`;
}

/** Tailwind text-color classes for a net day balance (positive = bonus, negative = deduction). */
export function netTone(net: number): string {
  if (net > 0) return "text-emerald-700 dark:text-emerald-400";
  if (net < 0) return "text-rose-600 dark:text-rose-400";
  return "text-slate-400";
}

/** Display label for a net day balance: "+1d", "−0.5d", or "—" for zero. */
export function netLabel(net: number): string {
  if (net === 0) return "—";
  return `${net > 0 ? "+" : "−"}${fmtD(Math.abs(net))}`;
}

/** Formats a duration in seconds to a human-readable string, e.g. "3m 4s". */
export function fmtDuration(seconds?: number): string | null {
  if (!seconds || seconds <= 0) return null;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s}s`;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

/** True when the given date is a weekend in the Egyptian work week (Fri = 5, Sat = 6). */
export function isWeekend(year: number, month: number, day: number): boolean {
  const dow = new Date(year, month, day).getDay();
  return dow === 5 || dow === 6;
}

/** Returns the array of 0-indexed month numbers covered by the given summary period. */
export function periodMonthsFor(period: SummaryPeriod, currentMonth: number): number[] {
  if (period === "month") return [currentMonth];
  if (period === "year") return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const q = parseInt(period.slice(1), 10);
  const start = (q - 1) * 3;
  return [start, start + 1, start + 2];
}
