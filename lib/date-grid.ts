// Pure calendar-grid logic for the DatePicker (components/ui/date-picker.tsx). Tested in date-grid.test.ts.
import { addDaysISO, daysInMonth, isoDate, parseLocalDate } from "./format";

/** True when `iso` is a real `YYYY-MM-DD` calendar date. */
export function isValidISO(iso: string | undefined | null): iso is string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split("-").map(Number);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m - 1);
}

/** Cells of one month, Sunday first: leading `null`s, then each day's ISO, padded with `null` to whole weeks. */
export function monthGrid(year: number, month: number): (string | null)[] {
  const lead = new Date(year, month, 1).getDay();
  const cells: (string | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= daysInMonth(year, month); d++) cells.push(isoDate(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** Outside the optional `min` / `max` bounds (inclusive, `YYYY-MM-DD`). */
export function isOutOfRange(iso: string, min?: string, max?: string): boolean {
  return (!!min && iso < min) || (!!max && iso > max);
}

/** `iso` pulled inside `min` / `max`. */
export function clampISO(iso: string, min?: string, max?: string): string {
  if (min && iso < min) return min;
  if (max && iso > max) return max;
  return iso;
}

/** Same day `months` later; the day is clamped to the target month's length (Jan 31 + 1 → Feb 28/29). */
export function shiftMonths(iso: string, months: number): string {
  const d = parseLocalDate(iso);
  const total = d.getFullYear() * 12 + d.getMonth() + months;
  const year = Math.floor(total / 12);
  const month = total - year * 12;
  return isoDate(year, month, Math.min(d.getDate(), daysInMonth(year, month)));
}

export type GridKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End" | "PageUp" | "PageDown";
export const GRID_KEYS: ReadonlySet<string> = new Set<GridKey>(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);

/**
 * The day that gets focus after `key` (WAI-ARIA date-picker grid pattern):
 * arrows move a day / a week, Home / End go to the start / end of the week (Sunday-first),
 * PageUp / PageDown move a month, or a year with Shift. Not clamped to min / max.
 */
export function moveFocus(iso: string, key: GridKey, shift = false): string {
  const dow = parseLocalDate(iso).getDay();
  switch (key) {
    case "ArrowLeft":  return addDaysISO(-1, iso);
    case "ArrowRight": return addDaysISO(1, iso);
    case "ArrowUp":    return addDaysISO(-7, iso);
    case "ArrowDown":  return addDaysISO(7, iso);
    case "Home":       return addDaysISO(-dow, iso);
    case "End":        return addDaysISO(6 - dow, iso);
    case "PageUp":     return shiftMonths(iso, shift ? -12 : -1);
    case "PageDown":   return shiftMonths(iso, shift ? 12 : 1);
  }
}

/** Day the grid focuses when it opens: the value, else today, pulled inside the bounds. */
export function initialFocus(value: string, today: string, min?: string, max?: string): string {
  return clampISO(isValidISO(value) ? value : today, min, max);
}
