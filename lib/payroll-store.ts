// Month end and payroll close (Phase 6e rules 5 and 6). Finance applies a person's unused excuse hours to
// their late / early deductions (`payroll_manage`), can undo that until the month is closed, and closes the
// month (`payroll_close`); only `payroll_reopen` (CEO / Owner) reopens it. Every change is audit-logged.
// Storage is injectable so the rules are tested without a browser (payroll-store.test.ts).

import { logAuditEvent } from "./audit-log";
import type { MonthEndAllocation } from "./excuse-payroll";
import { uid } from "./ids";

export const MONTH_END_KEY = "opshub_month_end_v1";
export const PAYROLL_CLOSE_KEY = "opshub_payroll_close_v1";
export const PAYROLL_CHANGED = "opshub-payroll-changed";

export type Actor = { employeeId: string; employeeName: string };

export type MonthEndRun = {
  id: string;
  employeeId: string;
  employeeName: string;
  /** "YYYY-MM" */
  month: string;
  allocations: MonthEndAllocation[];
  minutes: number;
  appliedAt: string;
  appliedById: string;
  appliedByName: string;
  undoneAt?: string;
  undoneById?: string;
  undoneByName?: string;
};

export type PayrollMonthEvent = { action: "closed" | "reopened"; at: string; byId: string; byName: string };
export type PayrollMonth = { month: string; closed: boolean; history: PayrollMonthEvent[] };

type Store = Pick<Storage, "getItem" | "setItem">;
const browser = (): Store | null => (typeof window === "undefined" ? null : window.localStorage);

function read<T>(key: string, storage: Store | null): T[] {
  if (!storage) return [];
  try { const v = JSON.parse(storage.getItem(key) ?? "[]"); return Array.isArray(v) ? (v as T[]) : []; } catch { return []; }
}
function write(key: string, value: unknown, storage: Store | null) {
  if (!storage) return;
  try { storage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PAYROLL_CHANGED));
}

export const monthOf = (ds: string) => ds.slice(0, 7);

// ── Payroll close ────────────────────────────────────────────────────────────

export function loadPayrollMonths(storage: Store | null = browser()): PayrollMonth[] {
  return read<PayrollMonth>(PAYROLL_CLOSE_KEY, storage);
}

export function isPayrollClosed(month: string, storage: Store | null = browser()): boolean {
  return loadPayrollMonths(storage).some(m => m.month === month && m.closed);
}

/** "December 2026 payroll is closed" for a refused change, or null when the month is open. */
export function closedReason(ds: string, storage: Store | null = browser()): string | null {
  const month = monthOf(ds);
  if (!isPayrollClosed(month, storage)) return null;
  const [y, m] = month.split("-").map(Number);
  return `${new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" })} payroll is closed, so it can no longer change.`;
}

function setClosed(month: string, closed: boolean, actor: Actor, storage: Store | null): boolean {
  const months = loadPayrollMonths(storage);
  const cur = months.find(m => m.month === month);
  if ((cur?.closed ?? false) === closed) return false;
  const evt: PayrollMonthEvent = { action: closed ? "closed" : "reopened", at: new Date().toISOString(), byId: actor.employeeId, byName: actor.employeeName };
  const next = cur ? months.map(m => (m.month === month ? { ...m, closed, history: [...m.history, evt] } : m)) : [...months, { month, closed, history: [evt] }];
  write(PAYROLL_CLOSE_KEY, next, storage);
  logAuditEvent({ category: "payroll", action: closed ? "payroll_closed" : "payroll_reopened", actorId: actor.employeeId, actorName: actor.employeeName, description: `${closed ? "Closed" : "Reopened"} payroll for ${month}` });
  return true;
}
export const closePayroll = (month: string, actor: Actor, storage: Store | null = browser()) => setClosed(month, true, actor, storage);
export const reopenPayroll = (month: string, actor: Actor, storage: Store | null = browser()) => setClosed(month, false, actor, storage);

// ── Month end ────────────────────────────────────────────────────────────────

export function loadMonthEndRuns(storage: Store | null = browser()): MonthEndRun[] {
  return read<MonthEndRun>(MONTH_END_KEY, storage);
}

/** Allocations still in force (not undone) for one person, optionally one month. */
export function activeAllocations(employeeId: string, month?: string, storage: Store | null = browser()): MonthEndAllocation[] {
  return loadMonthEndRuns(storage)
    .filter(r => r.employeeId === employeeId && !r.undoneAt && (!month || r.month === month))
    .flatMap(r => r.allocations);
}

export function monthEndMinutes(employeeId: string, month: string, storage: Store | null = browser()): number {
  return activeAllocations(employeeId, month, storage).reduce((s, a) => s + a.minutes, 0);
}

export type ApplyInput = { employeeId: string; employeeName: string; month: string; allocations: MonthEndAllocation[] };

/** Saves one person's applied hours. Refused (null) when the month is closed or nothing is applied. */
export function applyMonthEnd(input: ApplyInput, actor: Actor, storage: Store | null = browser()): MonthEndRun | null {
  if (isPayrollClosed(input.month, storage)) return null;
  const allocations = input.allocations.filter(a => a.minutes > 0 && monthOf(a.date) === input.month);
  const minutes = allocations.reduce((s, a) => s + a.minutes, 0);
  if (!minutes) return null;
  const run: MonthEndRun = {
    id: uid("mend"), employeeId: input.employeeId, employeeName: input.employeeName, month: input.month, allocations, minutes,
    appliedAt: new Date().toISOString(), appliedById: actor.employeeId, appliedByName: actor.employeeName,
  };
  write(MONTH_END_KEY, [...loadMonthEndRuns(storage), run], storage);
  logAuditEvent({
    category: "payroll", action: "month_end_applied", actorId: actor.employeeId, actorName: actor.employeeName,
    subjectId: input.employeeId, subjectName: input.employeeName,
    description: `Applied ${minutes} min of unused excuse time to ${input.month} deductions`,
    details: allocations.map(a => `${a.date} ${a.kind}: ${a.minutes} min`).join("; "),
  });
  return run;
}

/** Bulk "Apply for all": one run per person with something to apply. */
export function applyMonthEndForAll(inputs: ApplyInput[], actor: Actor, storage: Store | null = browser()): MonthEndRun[] {
  return inputs.map(i => applyMonthEnd(i, actor, storage)).filter((r): r is MonthEndRun => !!r);
}

/** Undo a run until the month is closed. */
export function undoMonthEnd(runId: string, actor: Actor, storage: Store | null = browser()): boolean {
  const runs = loadMonthEndRuns(storage);
  const run = runs.find(r => r.id === runId);
  if (!run || run.undoneAt || isPayrollClosed(run.month, storage)) return false;
  write(MONTH_END_KEY, runs.map(r => (r.id === runId ? { ...r, undoneAt: new Date().toISOString(), undoneById: actor.employeeId, undoneByName: actor.employeeName } : r)), storage);
  logAuditEvent({
    category: "payroll", action: "month_end_undone", actorId: actor.employeeId, actorName: actor.employeeName,
    subjectId: run.employeeId, subjectName: run.employeeName, description: `Undid ${run.minutes} min of month-end excuse time for ${run.month}`,
  });
  return true;
}

export function onPayrollChanged(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => { if (e.key === MONTH_END_KEY || e.key === PAYROLL_CLOSE_KEY) cb(); };
  window.addEventListener(PAYROLL_CHANGED, cb);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(PAYROLL_CHANGED, cb); window.removeEventListener("storage", onStorage); };
}
