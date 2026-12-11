// Pure attendance rules shared by the employee Attendance page and Finance.
// Records come in as arguments, so everything here is testable without a browser.

import type { DayRecord } from "./attendance-store";
import type { CRMDeduction } from "./crm-store";
import { daysInMonth, isoDate, localDateISO, parseLocalDate } from "./format";
import { calcDelayMinutes, deductionForDelay, deductionLabel, type WorkSchedule } from "./work-schedule";

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** "9:05 AM" for an ISO timestamp, in the viewer's local time. */
export const clockLabel = (iso: string) =>
  new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));

/** Minutes late for the day's check-in (0 with no check-in, on time or a day off). */
export function delayMinutesFor(record: DayRecord, schedule: WorkSchedule): number {
  if (!record.checkIn) return 0;
  return calcDelayMinutes(record.checkIn.at, schedule);
}

/** Hours between check-in and check-out (0 until both exist). */
export function hoursWorked(record: DayRecord): number {
  if (!record.checkIn || !record.checkOut) return 0;
  return (new Date(record.checkOut.at).getTime() - new Date(record.checkIn.at).getTime()) / 3600000;
}

/** "7h 05m", or "—" until the day has both stamps. */
export function workedLabel(record: DayRecord): string {
  if (!record.checkIn || !record.checkOut) return "—";
  const minutes = Math.round((new Date(record.checkOut.at).getTime() - new Date(record.checkIn.at).getTime()) / 60000);
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** True when the local calendar date `ds` is after today. */
export function isFutureDay(ds: string, now: Date = new Date()): boolean {
  return ds > localDateISO(now);
}

export type DayStatus = "present" | "late" | "absent" | "weekend" | "future";

/** Status of one day for the month views. */
export function dayStatus(record: DayRecord, isWorkday: boolean, isFuture: boolean, schedule: WorkSchedule): DayStatus {
  if (!isWorkday) return "weekend";
  if (isFuture) return "future";
  if (!record.checkIn) return "absent";
  if (delayMinutesFor(record, schedule) > 0) return "late";
  return "present";
}

export type MonthStats = {
  present: number;
  late: number;
  absent: number;
  lateMinTotal: number;
  hoursTotal: number;
  /** Day fractions deducted for late arrivals. */
  delayDeductDays: number;
};

/**
 * Present / late / absent counts for one month. Days after today are left out; a check-in on a day off
 * counts as present but never as late; an absence is a working day with no check-in.
 */
export function monthStats(
  records: Record<number, DayRecord>,
  year: number,
  month: number,
  offDays: Set<number>,
  schedule: WorkSchedule,
  now: Date = new Date(),
): MonthStats {
  const acc: MonthStats = { present: 0, late: 0, absent: 0, lateMinTotal: 0, hoursTotal: 0, delayDeductDays: 0 };
  for (const [dayStr, r] of Object.entries(records)) {
    const d = parseInt(dayStr, 10);
    if (isFutureDay(isoDate(year, month, d), now)) continue;
    const isWorkday = !offDays.has(d);
    if (r.checkIn) {
      acc.present++;
      const dm = delayMinutesFor(r, schedule);
      if (dm > 0 && isWorkday) {
        acc.late++;
        acc.lateMinTotal += dm;
        acc.delayDeductDays += deductionForDelay(dm, schedule);
      }
    } else if (isWorkday) {
      acc.absent++;
    }
    acc.hoursTotal += hoursWorked(r);
  }
  return acc;
}

/** Legacy adjustments without `kind` are deductions. */
export const isBonus = (d: CRMDeduction) => d.kind === "bonus";
export const isDeduction = (d: CRMDeduction) => (d.kind ?? "deduction") === "deduction";

/** Manager deductions and bonuses on one date. */
export function adjustmentsOn(entries: CRMDeduction[], ds: string): { deductions: CRMDeduction[]; bonuses: CRMDeduction[] } {
  const onDay = entries.filter(d => d.date === ds);
  return { deductions: onDay.filter(isDeduction), bonuses: onDay.filter(isBonus) };
}

const sumDays = (list: CRMDeduction[]) => list.reduce((s, d) => s + d.deductionDays, 0);

export type PayrollTotals = {
  /** Manager deductions, in days. */
  managerDeduction: number;
  /** Late-arrival deductions, in days. */
  delayDeduction: number;
  /** All deductions (manager + late), rounded to 2 places. */
  deduction: number;
  bonus: number;
  /** Deductions minus bonuses: positive means days taken off pay. */
  net: number;
};

/** Deductions, bonuses and the net balance for a month, in day units. */
export function payrollTotals(entries: CRMDeduction[], delayDeductDays: number): PayrollTotals {
  const managerDeduction = sumDays(entries.filter(isDeduction));
  const bonus = sumDays(entries.filter(isBonus));
  const deduction = +(managerDeduction + delayDeductDays).toFixed(2);
  return { managerDeduction, delayDeduction: delayDeductDays, deduction, bonus, net: +(deduction - bonus).toFixed(2) };
}

/** "−1.25d" / "+0.5d" / "0" for a net balance (positive = deducted). */
export function netDaysLabel(net: number, zero = "0"): string {
  if (net > 0) return `−${net}d`;
  if (net < 0) return `+${Math.abs(net)}d`;
  return zero;
}

export const ATTENDANCE_CSV_HEADER = ["Employee", "Date", "Day", "Check-In", "Check-Out", "Hours Worked", "Delay (min)", "Deduction", "Status"] as const;

/** One CSV row per day of the month for one employee. */
export function attendanceCsvRows(
  employeeName: string,
  records: Record<number, DayRecord>,
  year: number,
  month: number,
  isOff: (date: Date) => boolean,
  schedule: WorkSchedule,
  now: Date = new Date(),
): string[][] {
  const rows: string[][] = [];
  for (let d = 1; d <= daysInMonth(year, month); d++) {
    const ds = isoDate(year, month, d);
    const date = parseLocalDate(ds);
    const r = records[d] ?? {};
    const delay = delayMinutesFor(r, schedule);
    const hrs = hoursWorked(r);
    const status = dayStatus(r, !isOff(date), isFutureDay(ds, now), schedule);
    const deduct = delay > 0 ? deductionForDelay(delay, schedule) : 0;
    rows.push([
      employeeName,
      ds,
      WEEKDAY_SHORT[date.getDay()],
      r.checkIn ? clockLabel(r.checkIn.at) : "",
      r.checkOut ? clockLabel(r.checkOut.at) : "",
      hrs > 0 ? hrs.toFixed(2) : "",
      delay > 0 ? String(delay) : "",
      deduct > 0 ? deductionLabel(deduct) : "",
      status === "weekend" ? "Weekend" : status === "future" ? "" : status.charAt(0).toUpperCase() + status.slice(1),
    ]);
  }
  return rows;
}

// ── Calendar ─────────────────────────────────────────────────────────────────

export type CalendarKind = "present" | "late" | "absent" | "holiday" | "day-off" | "today" | "future";

export type CalendarDay = {
  day: number;
  ds: string;
  kind: CalendarKind;
  holidayName: string | null;
  isDayOff: boolean;
  delay: number;
  /** Day fraction deducted for the late arrival. */
  delayDeduct: number;
  hours: number;
  deductionDays: number;
  bonusDays: number;
};

/**
 * One calendar cell. A check-in decides present / late (never late on a day off); without one the day is a
 * holiday, a day off, still open (today), in the future, or absent.
 */
export function calendarDay(
  day: number,
  year: number,
  month: number,
  record: DayRecord,
  offDays: Set<number>,
  holidayName: string | null,
  schedule: WorkSchedule,
  adjustments: CRMDeduction[] = [],
  now: Date = new Date(),
): CalendarDay {
  const ds = isoDate(year, month, day);
  const isOff = offDays.has(day);
  const delay = isOff ? 0 : delayMinutesFor(record, schedule);
  const { deductions, bonuses } = adjustmentsOn(adjustments, ds);
  const today = localDateISO(now);
  const kind: CalendarKind = record.checkIn
    ? delay > 0 ? "late" : "present"
    : holidayName ? "holiday"
    : isOff ? "day-off"
    : ds === today ? "today"
    : ds > today ? "future"
    : "absent";
  return {
    day, ds, kind, holidayName, isDayOff: isOff, delay,
    delayDeduct: delay > 0 ? deductionForDelay(delay, schedule) : 0,
    hours: hoursWorked(record),
    deductionDays: sumDays(deductions),
    bonusDays: sumDays(bonuses),
  };
}

export const CALENDAR_LABEL: Record<CalendarKind, string> = {
  present: "Present",
  late: "Late",
  absent: "Absent",
  holiday: "Holiday",
  "day-off": "Day off",
  today: "Today",
  future: "Upcoming",
};

// ── Location (check-in) ──────────────────────────────────────────────────────

/** Browser permission for geolocation, as the Permissions API reports it. */
export type LocationPermission = "granted" | "prompt" | "denied" | "unsupported" | "unknown";
export type LocationFailure = "denied" | "unavailable" | "timeout" | "unsupported";
export type LocationReading = { at: string; accuracy: number | null; distance: number | null };

export type LocationState = "asking" | "allowed" | "denied" | "unavailable" | "stale";

/** A reading older than this no longer says where the person is. */
export const LOCATION_FRESH_MS = 2 * 60_000;

export type LocationView = { state: LocationState; title: string; detail: string };

function ago(ms: number): string {
  const m = Math.round(ms / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min ago`;
}

function readingText(r: LocationReading): string {
  const parts: string[] = [];
  if (r.distance !== null) parts.push(`${Math.round(r.distance)} m from the office`);
  if (r.accuracy) parts.push(`±${Math.round(r.accuracy)} m`);
  return parts.join(", ");
}

/**
 * What the page can honestly say about location. The browser is asked only when the person taps; a missing,
 * failed or old reading is never shown as being at the office.
 */
export function locationView(input: {
  permission: LocationPermission;
  busy: boolean;
  failure: LocationFailure | null;
  reading: LocationReading | null;
  now?: Date;
}): LocationView {
  const now = input.now ?? new Date();
  if (input.busy) return { state: "asking", title: "Checking your location…", detail: "Your browser may ask for permission. Allow it to check in." };
  if (input.failure === "denied" || (!input.failure && !input.reading && input.permission === "denied")) {
    return { state: "denied", title: "Location is blocked", detail: "Allow location for this site in your browser settings. Check-in needs one reading when you tap." };
  }
  if (input.failure || (!input.reading && input.permission === "unsupported")) {
    const detail = input.failure === "timeout"
      ? "The last try took too long. Move near a window or turn on Wi-Fi, then try again."
      : input.failure === "unsupported" || input.permission === "unsupported"
        ? "This browser cannot read your location. Open the app in Chrome, Safari or Edge."
        : "Your device could not find its position. Try again in a moment.";
    return { state: "unavailable", title: "Location unavailable", detail };
  }
  if (input.reading) {
    const age = now.getTime() - new Date(input.reading.at).getTime();
    const text = readingText(input.reading);
    if (age <= LOCATION_FRESH_MS) return { state: "allowed", title: "Location read", detail: `${text ? `${text}, ` : ""}${ago(age)}.` };
    return { state: "stale", title: "Last reading is old", detail: `Read ${ago(age)}${text ? ` (${text})` : ""}. It does not show where you are now; a new reading is taken when you tap.` };
  }
  if (input.permission === "granted") return { state: "allowed", title: "Location allowed", detail: "Read once, only when you tap. Nothing is tracked in between." };
  return { state: "asking", title: "Location not asked yet", detail: "Your browser will ask when you tap. It is read once, only then." };
}
