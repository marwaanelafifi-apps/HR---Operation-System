// Finance › Office Supplies Expenses: periods and the recent fulfilled list. Pure, tested.

import { daysInMonth, isoDate, localDateISO } from "./format";
import type { OfficeSupplyRequest } from "./office-supplies-store";

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type Period = { key: "today" | "month" | "quarter" | "year"; label: string; from: string; to: string };

/** Today, this month, this quarter and this year, as inclusive local date ranges. */
export function expensePeriods(now: Date = new Date()): Period[] {
  const y = now.getFullYear();
  const m = now.getMonth();
  const q = Math.floor(m / 3);
  const today = localDateISO(now);
  return [
    { key: "today", label: "Today", from: today, to: today },
    { key: "month", label: `${MONTH_SHORT[m]} ${y}`, from: isoDate(y, m, 1), to: isoDate(y, m, daysInMonth(y, m)) },
    { key: "quarter", label: `Q${q + 1} ${y}`, from: isoDate(y, q * 3, 1), to: isoDate(y, q * 3 + 2, daysInMonth(y, q * 3 + 2)) },
    { key: "year", label: `Year ${y}`, from: isoDate(y, 0, 1), to: isoDate(y, 11, 31) },
  ];
}

/** Fulfilled requests that carry a cost, most recently updated first. */
export function recentFulfilled(requests: OfficeSupplyRequest[], limit = 8): OfficeSupplyRequest[] {
  return requests
    .filter(r => r.status === "Done" && r.cost != null)
    .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt))
    .slice(0, limit);
}

/** `?month=YYYY-MM` → that month, never after this one; anything else → this month. */
export function parseFinanceMonth(q: string | null | undefined, now: Date = new Date()): { year: number; month: number } {
  const cur = { year: now.getFullYear(), month: now.getMonth() };
  const m = /^(\d{4})-(\d{2})$/.exec(q ?? "");
  if (!m) return cur;
  const year = Number(m[1]); const month = Number(m[2]) - 1;
  if (month < 0 || month > 11) return cur;
  return year * 12 + month > cur.year * 12 + cur.month ? cur : { year, month };
}

/** Query string with `employee` and `month` set and every other parameter (the tab) kept. */
export function financeQuery(current: string, employeeId: string, year: number, month: number): string {
  const p = new URLSearchParams(current);
  if (employeeId) p.set("employee", employeeId); else p.delete("employee");
  p.set("month", `${year}-${String(month + 1).padStart(2, "0")}`);
  return p.toString();
}
