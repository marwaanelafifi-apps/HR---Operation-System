// Pure rules for the Sales Targets screen. Tested in sales-targets.test.ts.
// The per-person sums come from salesProgressForPeriod (deals-store); this file adds periods,
// team totals and ranking on top without changing which deals count.
import {
  dealDate, MONTHLY_SALES_TARGET_EGP, QUARTERLY_SALES_TARGET_EGP, YEARLY_SALES_TARGET_EGP,
  type Deal, type SalesPeriodProgress,
} from "./deals-store";
import { daysInMonth, isoDate } from "./format";

export type TargetPeriod = "month" | "Q1" | "Q2" | "Q3" | "Q4" | "year";

export const TARGET_PERIODS: { key: TargetPeriod; label: string }[] = [
  { key: "month", label: "Month" },
  { key: "Q1", label: "Q1" },
  { key: "Q2", label: "Q2" },
  { key: "Q3", label: "Q3" },
  { key: "Q4", label: "Q4" },
  { key: "year", label: "Year" },
];

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

/** Quarter of a 0-indexed month, as a period key. */
export function quarterOf(month: number): TargetPeriod {
  return `Q${Math.floor(month / 3) + 1}` as TargetPeriod;
}

/** Per-salesperson target for one period. */
export function targetForPeriod(period: TargetPeriod): number {
  if (period === "month") return MONTHLY_SALES_TARGET_EGP;
  if (period === "year") return YEARLY_SALES_TARGET_EGP;
  return QUARTERLY_SALES_TARGET_EGP;
}

/** 0-indexed months the period covers (`month` is used only for the Month period). */
export function periodMonths(period: TargetPeriod, month: number): number[] {
  if (period === "month") return [month];
  if (period === "year") return Array.from({ length: 12 }, (_, i) => i);
  const start = (Number(period.slice(1)) - 1) * 3;
  return [start, start + 1, start + 2];
}

/** First and last calendar day of the period, `YYYY-MM-DD`, inclusive. */
export function periodRange(period: TargetPeriod, year: number, month: number): { from: string; to: string } {
  const months = periodMonths(period, month);
  const first = months[0];
  const last = months[months.length - 1];
  return { from: isoDate(year, first, 1), to: isoDate(year, last, daysInMonth(year, last)) };
}

/** "December 2026", "Q4 2026", "Full year 2026". */
export function periodTitle(period: TargetPeriod, year: number, month: number): string {
  if (period === "month") return `${MONTH_NAMES[month]} ${year}`;
  if (period === "year") return `Full year ${year}`;
  return `${period} ${year}`;
}

/** Deal statuses that count towards targets. Cancelled and Pending approval never count. */
export function dealCounts(d: Deal): boolean {
  return d.dealStatus !== "Cancelled" && d.dealStatus !== "Pending approval";
}

/** Deals that count and are dated inside the period (contract date, else reservation date). */
export function dealsInPeriod(deals: Deal[], period: TargetPeriod, year: number, month: number): Deal[] {
  const { from, to } = periodRange(period, year, month);
  return deals.filter(d => {
    if (!dealCounts(d)) return false;
    const iso = dealDate(d);
    return !!iso && iso >= from && iso <= to;
  });
}

/** Whole-number percentage, not capped at 100 so over-achievement shows. 0 when there is no target. */
export function pctOf(value: number, target: number): number {
  return target > 0 ? Math.round((value / target) * 100) : 0;
}

export interface TargetTotals {
  achieved: number;
  target: number;
  /** What is still missing; 0 once the target is met. */
  remaining: number;
  /** Achieved beyond the target; 0 until it is met. */
  above: number;
  pct: number;
}

export function totalsOf(value: number, target: number): TargetTotals {
  return {
    achieved: value,
    target,
    remaining: Math.max(0, target - value),
    above: Math.max(0, value - target),
    pct: pctOf(value, target),
  };
}

/** The team: sum of everyone's achieved volume against the sum of their targets. */
export function teamTotals(rows: ReadonlyArray<Pick<SalesPeriodProgress, "value" | "target">>): TargetTotals {
  return totalsOf(
    rows.reduce((s, r) => s + r.value, 0),
    rows.reduce((s, r) => s + r.target, 0),
  );
}

export interface RankedProgress extends TargetTotals {
  employeeId: string;
  employeeName: string;
  rank: number;
}

/**
 * Salespeople ordered by % of target achieved (highest first); ties by volume, then name.
 * People on the same % and volume share a rank.
 */
export function rankByAchievement(rows: ReadonlyArray<SalesPeriodProgress>): RankedProgress[] {
  const ratio = (r: SalesPeriodProgress) => (r.target > 0 ? r.value / r.target : 0);
  const sorted = [...rows].sort((a, b) =>
    ratio(b) - ratio(a) || b.value - a.value || a.employeeName.localeCompare(b.employeeName));
  let rank = 0;
  return sorted.map((r, i) => {
    const prev = sorted[i - 1];
    if (!prev || ratio(prev) !== ratio(r) || prev.value !== r.value) rank = i + 1;
    return { employeeId: r.employeeId, employeeName: r.employeeName, rank, ...totalsOf(r.value, r.target) };
  });
}

/** Tone for a % of target: met, on the way, behind, far behind. Always shown next to the number. */
export function progressTone(pct: number): "success" | "brand" | "warning" | "danger" {
  if (pct >= 100) return "success";
  if (pct >= 60) return "brand";
  if (pct >= 30) return "warning";
  return "danger";
}
