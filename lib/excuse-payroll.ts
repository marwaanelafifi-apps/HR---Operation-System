// Phase 6e payroll rules for late arrivals, early leave and excuse hours (approved 2026-12-12;
// CLAUDE.md "Attendance, excuse and deduction rules" is the source of truth). Pure: records come in
// as arguments, so every rule is tested in excuse-payroll.test.ts.
//
// - 4 excuse hours (240 min) per calendar month; used = approved + pending excuses dated in the month
//   + hours applied at month end. Withdrawn / declined excuses use nothing. Counted in exact minutes.
// - An excuse covers only the minutes where its From–To overlaps the late window (shift start → check-in)
//   or the early window (check-out → shift end). Uncovered minutes go through the deduction table.
// - Pending excuse minutes are not deducted while HR decides. Uncovered minutes on the day itself, with no
//   choice made, "need a decision" (nothing deducted) until the day ends; then the normal deduction applies.
// - Early leave is deducted only from EARLY_LEAVE_DEDUCTED_FROM on.

import type { DayRecord } from "./attendance-store";
import { localDateISO, parseLocalDate } from "./format";
import { deductionForDelay, isDayOff, type WorkSchedule } from "./work-schedule";

export const EXCUSE_ALLOWANCE_MIN = 240;
/** Early check-outs before this day were never deducted and stay that way (decision 2026-12-12). */
export const EARLY_LEAVE_DEDUCTED_FROM = "2026-12-12";

export type ExcuseLike = {
  date: string;
  slot: "Morning" | "Evening";
  fromTime?: string;
  toTime?: string;
  hoursUsed: number;
  status: string;
};

/** Hours applied at month end to one window (Finance › Month end). */
export type MonthEndAllocation = { date: string; kind: WindowKind; minutes: number };

export const hhmmToMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); };
export const minToHHMM = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const clockMin = (iso: string) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };

/** Approved and pending excuses hold hours; withdrawn, declined (rejected) and cancelled ones do not. */
export const holdsHours = (status: string) => status === "approved" || status === "pending";

/** Minutes an excuse takes from the allowance: its exact From–To, else its recorded hours. */
export function excuseMinutes(e: Pick<ExcuseLike, "fromTime" | "toTime" | "hoursUsed">): number {
  if (e.fromTime && e.toTime) return Math.max(0, hhmmToMin(e.toTime) - hhmmToMin(e.fromTime));
  return Math.round((e.hoursUsed || 0) * 60);
}

/** Minutes used in a month ("YYYY-MM"): approved + pending excuses dated in it, plus month-end hours. */
export function excuseMinutesUsed(excuses: readonly ExcuseLike[], month: string, monthEndMinutes = 0): number {
  return excuses.filter(e => e.date.slice(0, 7) === month && holdsHours(e.status)).reduce((s, e) => s + excuseMinutes(e), 0) + monthEndMinutes;
}

/** Minutes left in a month: 240 − used, never below 0. */
export function excuseMinutesLeft(excuses: readonly ExcuseLike[], month: string, monthEndMinutes = 0): number {
  return Math.max(0, EXCUSE_ALLOWANCE_MIN - excuseMinutesUsed(excuses, month, monthEndMinutes));
}

/** "45 min", "1 h", "2 h 30 min". */
export function minutesLabel(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
}

// ── Windows ──────────────────────────────────────────────────────────────────

export type WindowKind = "late" | "early";
export type Window = { kind: WindowKind; start: number; end: number; minutes: number; deductible: boolean };

function shiftBounds(ds: string, schedule: WorkSchedule): { start: number; end: number } | null {
  const date = parseLocalDate(ds);
  if (isDayOff(date, schedule)) return null;
  const cfg = schedule.days[date.getDay()];
  if (!cfg || cfg.isOff) return null;
  return { start: cfg.startHour * 60 + cfg.startMinute, end: cfg.endHour * 60 + cfg.endMinute };
}

/** The late window (shift start → check-in) and early window (check-out → shift end) of a working day. */
export function dayWindows(ds: string, record: DayRecord, schedule: WorkSchedule): Window[] {
  const b = shiftBounds(ds, schedule);
  if (!b) return [];
  const out: Window[] = [];
  if (record.checkIn) {
    const at = clockMin(record.checkIn.at);
    if (at > b.start) out.push({ kind: "late", start: b.start, end: at, minutes: at - b.start, deductible: true });
  }
  // A field check-out (an outside meeting closed) is work, not early leave.
  if (record.checkOut && record.checkOut.kind !== "field") {
    const at = clockMin(record.checkOut.at);
    if (at < b.end) out.push({ kind: "early", start: at, end: b.end, minutes: b.end - at, deductible: ds >= EARLY_LEAVE_DEDUCTED_FROM });
  }
  return out;
}

/** Clock range an excuse covers. Without times: its hours from shift start (late) or up to shift end (early). */
export function excuseRange(e: ExcuseLike, ds: string, schedule: WorkSchedule): { start: number; end: number } | null {
  if (e.fromTime && e.toTime) return { start: hhmmToMin(e.fromTime), end: hhmmToMin(e.toTime) };
  const b = shiftBounds(ds, schedule);
  if (!b) return null;
  const m = excuseMinutes(e);
  return e.slot === "Evening" ? { start: b.end - m, end: b.end } : { start: b.start, end: b.start + m };
}

/** Minutes of [a] covered by a set of ranges (overlaps between ranges counted once). */
function coveredMinutes(win: { start: number; end: number }, ranges: { start: number; end: number }[]): number {
  const clipped = ranges
    .map(r => ({ start: Math.max(win.start, r.start), end: Math.min(win.end, r.end) }))
    .filter(r => r.end > r.start)
    .sort((x, y) => x.start - y.start);
  let total = 0; let cursor = win.start;
  for (const r of clipped) {
    const s = Math.max(cursor, r.start);
    if (r.end > s) { total += r.end - s; cursor = r.end; }
  }
  return total;
}

// ── Day outcome ──────────────────────────────────────────────────────────────

export type WindowState = "excused" | "partly-excused" | "pending" | "needs-decision" | "deducted" | "month-end" | "no-deduction";

export type WindowOutcome = Window & {
  approved: number;
  pending: number;
  monthEnd: number;
  /** Minutes neither excused, pending nor covered at month end. */
  uncovered: number;
  /** Day fraction deducted for this window (0 while a decision is open or pending). */
  deduction: number;
  /** Deduction the uncovered minutes would carry (what "Accept the deduction" confirms). */
  wouldDeduct: number;
  state: WindowState;
};

export type DayPay = {
  windows: WindowOutcome[];
  /** Sum of the windows' deductions, in days (late and early add up; no cap). */
  deduction: number;
  /** The one word the calendar shows, or null when nothing about lateness needs saying. */
  state: WindowState | null;
};

export type PayContext = {
  /** This person's excuses (any month; only the day's own are used). */
  excuses: readonly ExcuseLike[];
  /** Active month-end allocations for this person. */
  monthEnd: readonly MonthEndAllocation[];
};
export const EMPTY_PAY: PayContext = { excuses: [], monthEnd: [] };

const STATE_ORDER: WindowState[] = ["needs-decision", "pending", "deducted", "partly-excused", "month-end", "excused", "no-deduction"];

/** What lateness and early leave cost on one day, after excuses, choices and month-end hours. */
export function dayPay(ds: string, record: DayRecord, schedule: WorkSchedule, pay: PayContext = EMPTY_PAY, now: Date = new Date()): DayPay {
  const isToday = ds === localDateISO(now);
  const dayExcuses = pay.excuses.filter(e => e.date === ds);
  const windows = dayWindows(ds, record, schedule).map((w): WindowOutcome => {
    const slot = w.kind === "late" ? "Morning" : "Evening";
    const ranges = (status: string) => dayExcuses
      .filter(e => e.status === status && (e.fromTime && e.toTime ? true : e.slot === slot))
      .map(e => excuseRange(e, ds, schedule)).filter((r): r is { start: number; end: number } => !!r);
    const approved = coveredMinutes(w, ranges("approved"));
    const pending = Math.min(w.minutes - approved, coveredMinutes(w, [...ranges("approved"), ...ranges("pending")]) - approved);
    const monthEnd = Math.min(w.minutes - approved - pending, pay.monthEnd.filter(a => a.date === ds && a.kind === w.kind).reduce((s, a) => s + a.minutes, 0));
    const uncovered = Math.max(0, w.minutes - approved - pending - monthEnd);
    const wouldDeduct = w.deductible ? deductionForDelay(uncovered, schedule) : 0;
    const choice = w.kind === "late" ? record.lateChoice : record.earlyChoice;
    const open = wouldDeduct > 0 && isToday && choice !== "deduct";
    const deduction = open ? 0 : wouldDeduct;
    const state: WindowState =
      open ? "needs-decision"
      : pending > 0 ? "pending"
      : deduction > 0 ? (approved + monthEnd > 0 ? "partly-excused" : "deducted")
      : monthEnd > 0 ? "month-end"
      : approved > 0 ? (uncovered > 0 ? "partly-excused" : "excused")
      : "no-deduction";
    return { ...w, approved, pending, monthEnd, uncovered, deduction, wouldDeduct, state };
  });
  const deduction = +windows.reduce((s, w) => s + w.deduction, 0).toFixed(2);
  const state = windows.length ? STATE_ORDER.find(s => windows.some(w => w.state === s)) ?? null : null;
  return { windows, deduction, state };
}

export const PAY_STATE_LABEL: Record<WindowState, string> = {
  excused: "Excused",
  "partly-excused": "Partly excused",
  pending: "Excuse pending",
  "needs-decision": "Needs a decision",
  deducted: "Deducted",
  "month-end": "Excused at month end",
  "no-deduction": "Late",
};

// ── Same-day choice ──────────────────────────────────────────────────────────

/** The choice is open on the day itself only; after that the normal deduction applies. */
export function canChooseOn(ds: string, now: Date = new Date()): boolean {
  return ds === localDateISO(now);
}

/** Excuse that covers exactly the uncovered part of a window (clock times, exact minutes). */
export function coverRestExcuse(w: WindowOutcome): { slot: "Morning" | "Evening"; fromTime: string; toTime: string; minutes: number } {
  // The uncovered part is the window minus what excuses already hold: for a late window it is the end
  // part (just before check-in) when an excuse started at shift start; take the latest uncovered stretch.
  const minutes = w.uncovered;
  return w.kind === "late"
    ? { slot: "Morning", fromTime: minToHHMM(w.end - minutes), toTime: minToHHMM(w.end), minutes }
    : { slot: "Evening", fromTime: minToHHMM(w.start), toTime: minToHHMM(w.start + minutes), minutes };
}

/** Can the uncovered minutes be excused with the hours left? Returns the reason when not. */
export function coverRestCheck(uncovered: number, minutesLeft: number): { ok: true } | { ok: false; reason: string } {
  if (uncovered <= 0) return { ok: false, reason: "Nothing is left to cover." };
  if (minutesLeft < uncovered) return { ok: false, reason: `You need ${minutesLabel(uncovered)} but have ${minutesLabel(minutesLeft)} of excuse time left this month.` };
  return { ok: true };
}

// ── Month end ────────────────────────────────────────────────────────────────

export type MonthEndCandidate = { date: string; kind: WindowKind; uncovered: number; deduction: number };

export type MonthEndPlan = {
  minutesLeft: number;
  /** Uncovered minutes behind this month's deductions. */
  deductedMinutes: number;
  allocations: MonthEndAllocation[];
  appliedMinutes: number;
  /** Deducted days before and after applying. */
  before: number;
  after: number;
};

/**
 * Unused hours cancel deductions oldest first (late before early on the same day), never more than the
 * hours left. A partly covered window is re-run through the table on its remaining minutes.
 */
export function monthEndPlan(candidates: readonly MonthEndCandidate[], minutesLeft: number, schedule: WorkSchedule): MonthEndPlan {
  const list = candidates.filter(c => c.deduction > 0 && c.uncovered > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.kind === b.kind ? 0 : a.kind === "late" ? -1 : 1));
  let budget = Math.max(0, minutesLeft);
  const allocations: MonthEndAllocation[] = [];
  let after = 0;
  for (const c of list) {
    const take = Math.min(budget, c.uncovered);
    if (take > 0) { allocations.push({ date: c.date, kind: c.kind, minutes: take }); budget -= take; }
    after += deductionForDelay(c.uncovered - take, schedule);
  }
  const before = list.reduce((s, c) => s + c.deduction, 0);
  return {
    minutesLeft,
    deductedMinutes: list.reduce((s, c) => s + c.uncovered, 0),
    allocations,
    appliedMinutes: allocations.reduce((s, a) => s + a.minutes, 0),
    before: +before.toFixed(2),
    after: +after.toFixed(2),
  };
}

/** "Ahmed: 3 h unused, 5 h of deductions → 3 h cancelled, 2 h still deducted (2 days → 1 day)". */
export function monthEndPreview(name: string, plan: MonthEndPlan): string {
  const still = plan.deductedMinutes - plan.appliedMinutes;
  return `${name}: ${minutesLabel(plan.minutesLeft)} unused, ${minutesLabel(plan.deductedMinutes)} of deductions → ${minutesLabel(plan.appliedMinutes)} cancelled, ${minutesLabel(still)} still deducted`;
}
