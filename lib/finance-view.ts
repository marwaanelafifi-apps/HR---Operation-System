// Finance: Office Supplies Expenses periods, Salaries rows, Month end rows and the URL state. Pure, tested.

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

/** Fulfilled requests that carry a cost, most recently done first (older records: last update). */
export function recentFulfilled(requests: OfficeSupplyRequest[], limit = 8): OfficeSupplyRequest[] {
  return requests
    .filter(r => r.status === "Done" && r.cost != null)
    .sort((a, b) => (b.doneAt || b.updatedAt || b.createdAt).localeCompare(a.doneAt || a.updatedAt || a.createdAt))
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

// ── Salaries (read-only for Finance; HR edits them in the profile) ───────────

export const SALARY_CHANGED_ACTION = "salary_changed";

export type SalaryRow = { id: string; name: string; role: string; department: string; status: string; salary: number | null; changedAt: string | null; changedBy: string | null };

/** One row per person; "last changed" comes from the audit trail (the newest salary change for them). */
export function salaryRows(
  employees: readonly { id: string; name: string; role: string; department: string; status: string; salary?: number }[],
  audit: readonly { action: string; subjectId?: string; at: string; actorName?: string }[],
): SalaryRow[] {
  const last = new Map<string, { at: string; by: string | null }>();
  for (const a of audit) {
    if (a.action !== SALARY_CHANGED_ACTION || !a.subjectId) continue;
    const cur = last.get(a.subjectId);
    if (!cur || a.at > cur.at) last.set(a.subjectId, { at: a.at, by: a.actorName ?? null });
  }
  return employees
    .map(e => ({ id: e.id, name: e.name, role: e.role, department: e.department, status: e.status, salary: e.salary && e.salary > 0 ? e.salary : null, changedAt: last.get(e.id)?.at ?? null, changedBy: last.get(e.id)?.by ?? null }))
    .sort((a, b) => Number(a.status === "Inactive") - Number(b.status === "Inactive") || a.name.localeCompare(b.name));
}

// ── Month end ────────────────────────────────────────────────────────────────

/** Before Close payroll: what still needs attention (never blocks; Finance decides). */
export function closeChecks(rows: readonly { name: string; salary: number | null; pendingDays: number }[]): string[] {
  const out: string[] = [];
  const noSalary = rows.filter(r => r.salary === null).map(r => r.name);
  const waiting = rows.filter(r => r.pendingDays > 0);
  if (noSalary.length) out.push(`Salary not set by HR: ${noSalary.join(", ")}.`);
  if (waiting.length) out.push(`${waiting.reduce((s, r) => s + r.pendingDays, 0)} day(s) still waiting for an excuse decision or a same-day choice: ${waiting.map(r => r.name).join(", ")}. After closing they can no longer change.`);
  return out;
}
