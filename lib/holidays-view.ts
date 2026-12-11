// HR › Holidays screen rules (pure, tested in holidays-view.test.ts). Storage stays in
// lib/work-schedule.ts (holidays and holiday notices).

import type { HolidayNotice, PublicHoliday } from "./work-schedule";
import { localDateISO, parseLocalDate } from "./format";
import type { CategoryHue } from "./category-palette";

/** Who may send or revoke a holiday notice (same roles as before, moved out of the component). */
export const HOLIDAY_NOTICE_ROLES: readonly string[] = ["CEO / Owner", "Sales Manager", "Operations Admin", "Finance"];

export const HOLIDAY_KIND_LABEL: Record<PublicHoliday["kind"], string> = { civil: "Civil", islamic: "Islamic", coptic: "Coptic" };
/** Category hues (never the success green), distinct from each other. */
export const HOLIDAY_KIND_HUE: Record<PublicHoliday["kind"], CategoryHue> = { civil: "slate", islamic: "teal", coptic: "blue" };

export function holidayYears(holidays: PublicHoliday[]): string[] {
  return [...new Set(holidays.map(h => h.date.slice(0, 4)))].sort();
}

/** The year to open: the one with the next upcoming holiday, else the current year if listed, else the last. */
export function defaultHolidayYear(holidays: PublicHoliday[], now: Date = new Date()): string {
  const today = localDateISO(now);
  const next = holidays.map(h => h.date).filter(d => d >= today).sort()[0];
  if (next) return next.slice(0, 4);
  const years = holidayYears(holidays);
  const y = String(now.getFullYear());
  return years.includes(y) ? y : years[years.length - 1] ?? y;
}

export function daysFromToday(date: string, now: Date = new Date()): number {
  return Math.round((parseLocalDate(date).getTime() - parseLocalDate(localDateISO(now)).getTime()) / 86_400_000);
}

export type HolidayRow = { holiday: PublicHoliday; past: boolean; notice?: HolidayNotice };

/** One year's holidays in date order, each marked past (before today) with its notice if sent. */
export function holidayRows(holidays: PublicHoliday[], notices: HolidayNotice[], year: string, now: Date = new Date()): HolidayRow[] {
  return holidays
    .filter(h => h.date.startsWith(year))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(h => ({ holiday: h, past: daysFromToday(h.date, now) < 0, notice: notices.find(n => n.holidayDate === h.date) }));
}

/** Holidays today or within the next 3 days whose notice has not gone out yet. */
export function noticesDue(holidays: PublicHoliday[], notices: HolidayNotice[], now: Date = new Date()): PublicHoliday[] {
  return holidays.filter(h => {
    if (notices.some(n => n.holidayDate === h.date)) return false;
    const d = daysFromToday(h.date, now);
    return d >= 0 && d <= 3;
  }).sort((a, b) => a.date.localeCompare(b.date));
}

export function whenLabel(date: string, now: Date = new Date()): string {
  const d = daysFromToday(date, now);
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d > 1) return `In ${d} days`;
  return d === -1 ? "Yesterday" : `${-d} days ago`;
}
