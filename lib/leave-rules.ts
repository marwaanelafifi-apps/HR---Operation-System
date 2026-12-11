// Leave rules (Phase 6d, decisions A4, A5, A7). Pure, tested in leave-rules.test.ts.
//
// A4  Emergency (casual) leave may start today or up to 3 days back, needs a reason and still
//     goes to HR for approval. Annual leave keeps the 2 days' notice.
// A5  A request's length is counted in working days: the weekly days off and the holidays from
//     HR › Office & Schedule are left out. `VacationRequest.days` stores working days from 6d;
//     older records are recounted once (`migrateLeaveWorkingDays`, flag below) and keep their
//     calendar count in `calendarDays`.
// A7  Overlap: another approved or waiting leave of the same person on any of the same days.

import { addDaysISO, fmtDateRange, fmtWeekdayDate, parseLocalDate } from "./format";
import { getHolidayName, isDayOff, type WorkSchedule } from "./work-schedule";
import type { KeyValueStorage } from "./request-id-migration";

export const EMERGENCY_BACKDATE_DAYS = 3;
export const ANNUAL_NOTICE_DAYS = 2;

/** "Casual" is the store key of emergency (casual) leave; the key is unchanged. */
export const isEmergencyLeave = (type: string) => type === "Casual";

/** Short name used in lists: "Annual", "Emergency". */
export const leaveTypeShort = (type: string) => (isEmergencyLeave(type) ? "Emergency" : type);

/** Earliest first day for this type, from `today`: emergency up to 3 days back, annual 2 days ahead. */
export function earliestLeaveStart(type: string, today: string): string {
  return isEmergencyLeave(type) ? addDaysISO(-EMERGENCY_BACKDATE_DAYS, today) : addDaysISO(ANNUAL_NOTICE_DAYS, today);
}

export type DayOff = { date: string; reason: string };

/** Working days between two dates (inclusive), and which days were left out and why. */
export function workingDaysIn(from: string, to: string, schedule: WorkSchedule): { working: number; calendar: number; off: DayOff[] } {
  if (!from || !to || to < from) return { working: 0, calendar: 0, off: [] };
  let working = 0, calendar = 0;
  const off: DayOff[] = [];
  for (let d = from; d <= to && calendar < 400; d = addDaysISO(1, d)) {
    calendar += 1;
    if (isDayOff(parseLocalDate(d), schedule)) {
      const holiday = getHolidayName(d, schedule);
      off.push({ date: d, reason: holiday ? holiday : "Weekly day off" });
    } else working += 1;
  }
  return { working, calendar, off };
}

/** "Fri 18 Dec: weekly day off; Fri 25 Dec: Christmas" style list, short. */
export function describeDaysOff(off: readonly DayOff[], max = 3): string {
  const parts = off.slice(0, max).map(o => `${fmtWeekdayDate(o.date)} (${o.reason === "Weekly day off" ? "day off" : o.reason})`);
  return parts.join(", ") + (off.length > max ? ` +${off.length - max} more` : "");
}

/**
 * The latest last day that keeps the request within `maxWorking` working days: it may run on
 * over days off that follow, but stops before the next working day.
 */
export function latestLeaveEnd(from: string, maxWorking: number, schedule: WorkSchedule): string {
  let working = 0, d = from, last = from;
  for (let i = 0; i < 400; i++, d = addDaysISO(1, d)) {
    const off = isDayOff(parseLocalDate(d), schedule);
    if (!off) {
      if (working === maxWorking) break;
      working += 1;
    }
    last = d;
  }
  return last;
}

type LeaveLike = { id: string; employeeId: string; fromDate: string; toDate: string; status: string };

/** Approved or waiting leave of the same person that shares at least one day with this range. */
export function overlappingLeave<T extends LeaveLike>(range: { id?: string; employeeId: string; fromDate: string; toDate: string }, others: readonly T[]): T[] {
  if (!range.fromDate || !range.toDate) return [];
  return others.filter(o =>
    o.id !== range.id && o.employeeId === range.employeeId
    && (o.status === "approved" || o.status === "pending")
    && o.fromDate <= range.toDate && o.toDate >= range.fromDate);
}

// ── One-time recount of existing records (A5) ────────────────────────────────

export const LEAVE_WORKING_DAYS_FLAG = "opshub_leave_working_days_v1";
const HR_REQUESTS_KEY = "opshub_hr_requests_v1";

type RawVacation = { fromDate?: string; toDate?: string; days?: number; calendarDays?: number; daysBasis?: string; [k: string]: unknown };

/**
 * Recounts `days` of existing leave in working days, keeping the old figure in `calendarDays`.
 * Records already counted in working days (`daysBasis: "working"`) are left alone, so a repeat is
 * safe. Returns `null` when it already ran, else how many records changed.
 */
export function migrateLeaveWorkingDays(storage: KeyValueStorage, schedule: WorkSchedule): number | null {
  if (storage.getItem(LEAVE_WORKING_DAYS_FLAG)) return null;
  const raw = storage.getItem(HR_REQUESTS_KEY);
  let changed = 0;
  if (raw) {
    const store = JSON.parse(raw) as { vacations?: RawVacation[]; [k: string]: unknown };
    if (Array.isArray(store.vacations)) {
      const vacations = store.vacations.map(v => {
        if (v.daysBasis === "working" || !v.fromDate || !v.toDate) return v;
        const { working, calendar } = workingDaysIn(v.fromDate, v.toDate, schedule);
        changed += 1;
        return { ...v, calendarDays: typeof v.days === "number" ? v.days : calendar, days: working, daysBasis: "working" };
      });
      if (changed) storage.setItem(HR_REQUESTS_KEY, JSON.stringify({ ...store, vacations }));
    }
  }
  storage.setItem(LEAVE_WORKING_DAYS_FLAG, new Date().toISOString());
  return changed;
}

// ── Balance while deciding (A7) ──────────────────────────────────────────────

/**
 * The person's yearly balance around one request: what is left before it (other approved or
 * waiting leave counted), after approving it, and whether it would overdraw.
 */
export function leaveBalanceAround(entitlement: number, usedByOthers: number, days: number): { entitlement: number; before: number; after: number; over: boolean } {
  const before = entitlement - usedByOthers;
  return { entitlement, before, after: before - days, over: days > before };
}

/** "Ahmed's annual leave 14 – 16 Dec 2026 (approved)" lines for the overlap flag. */
export function overlapSummary(list: readonly { fromDate: string; toDate: string; status: string; leaveType: string }[]): string[] {
  return list.map(o => `${leaveTypeShort(o.leaveType)} leave ${fmtDateRange(o.fromDate, o.toDate)} (${o.status === "approved" ? "approved" : "waiting"})`);
}
