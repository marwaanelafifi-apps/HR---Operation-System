// Pure attendance rules shared by the employee Attendance page and Finance.
// Records come in as arguments, so everything here is testable without a browser.

import type { DayRecord } from "./attendance-store";
import type { CRMDeduction } from "./crm-store";
import { daysInMonth, fmtTimeShort, isoDate, localDateISO, parseLocalDate } from "./format";
import { calcDelayMinutes, deductionLabel, type WorkSchedule } from "./work-schedule";
import { dayPay, EMPTY_PAY, PAY_STATE_LABEL, type DayPay, type PayContext, type WindowState } from "./excuse-payroll";

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** "9:05 AM" for an ISO timestamp, in the viewer's local time. */
export const clockLabel = (iso: string) => fmtTimeShort(iso);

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
  /** Of `present`, check-ins on a day off or holiday (extra days). */
  presentOnDaysOff: number;
  late: number;
  absent: number;
  lateMinTotal: number;
  hoursTotal: number;
  /** Day fractions deducted for late arrivals and early leave, after excuses and month-end hours. */
  delayDeductDays: number;
  /** Days still waiting: an excuse HR has not decided, or a same-day choice not made yet. */
  pendingDays: number;
};

/**
 * Present / late / absent counts for one month. Days after today are left out; a check-in on a day off
 * counts as present but never as late; an absence is a past working day with no check-in (today is still open).
 */
export function monthStats(
  records: Record<number, DayRecord>,
  year: number,
  month: number,
  offDays: Set<number>,
  schedule: WorkSchedule,
  now: Date = new Date(),
  /** Days whose stamp names nobody: no check-in is credited, and no absence is charged. */
  unknownDays: ReadonlySet<number> = new Set(),
  /** The person's excuses and month-end hours (Phase 6e coverage rules). */
  pay: PayContext = EMPTY_PAY,
): MonthStats {
  const acc: MonthStats = { present: 0, presentOnDaysOff: 0, late: 0, absent: 0, lateMinTotal: 0, hoursTotal: 0, delayDeductDays: 0, pendingDays: 0 };
  for (const [dayStr, r] of Object.entries(records)) {
    const d = parseInt(dayStr, 10);
    if (isFutureDay(isoDate(year, month, d), now)) continue;
    const isWorkday = !offDays.has(d);
    const isToday = isoDate(year, month, d) === localDateISO(now);
    if (r.checkIn) {
      acc.present++;
      if (!isWorkday) acc.presentOnDaysOff++;
      const dm = delayMinutesFor(r, schedule);
      if (dm > 0 && isWorkday) {
        acc.late++;
        acc.lateMinTotal += dm;
      }
      if (isWorkday) {
        const dp = dayPay(isoDate(year, month, d), r, schedule, pay, now);
        acc.delayDeductDays = +(acc.delayDeductDays + dp.deduction).toFixed(2);
        if (dp.state === "pending" || dp.state === "needs-decision") acc.pendingDays++;
      }
    } else if (isWorkday && !isToday && !unknownDays.has(d)) {
      acc.absent++; // today is still open, not an absence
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

export const ATTENDANCE_CSV_HEADER = [
  "Employee", "Date", "Day", "Check-In", "Check-Out", "Hours Worked", "Delay (min)", "Late deduction", "Manager deduction (days)", "Bonus (days)", "Status",
] as const;

/**
 * One CSV row per day of the month for one employee, with the same day words as the screen
 * ("No record", "Today", "Holiday", "Day off"). `unknown`: the person has no stamp this month (true),
 * or the days whose stamp names nobody.
 */
export function attendanceCsvRows(
  employeeName: string,
  records: Record<number, DayRecord>,
  year: number,
  month: number,
  offDays: Set<number>,
  holidayOf: (ds: string) => string | null,
  schedule: WorkSchedule,
  adjustments: CRMDeduction[] = [],
  now: Date = new Date(),
  unknown: boolean | ReadonlySet<number> = false,
  pay: PayContext = EMPTY_PAY,
): string[][] {
  return monthCalendar(year, month, records, offDays, holidayOf, schedule, adjustments, now, unknown, pay).map(c => {
    const r = records[c.day] ?? {};
    return [
      employeeName,
      c.ds,
      WEEKDAY_SHORT[parseLocalDate(c.ds).getDay()],
      r.checkIn ? clockLabel(r.checkIn.at) : "",
      r.checkOut ? clockLabel(r.checkOut.at) : "",
      c.hours > 0 ? c.hours.toFixed(2) : "",
      c.delay > 0 ? String(c.delay) : "",
      c.delayDeduct > 0 ? deductionLabel(c.delayDeduct) : "",
      c.deductionDays > 0 ? String(c.deductionDays) : "",
      c.bonusDays > 0 ? String(c.bonusDays) : "",
      c.kind === "future" ? "" : dayWord(c) + (c.holidayName ? ` (${c.holidayName})` : ""),
    ];
  });
}

// ── Calendar ─────────────────────────────────────────────────────────────────

export type CalendarKind = "present" | "late" | "absent" | "unknown" | "holiday" | "day-off" | "today" | "future";

export type CalendarDay = {
  day: number;
  ds: string;
  isToday: boolean;
  kind: CalendarKind;
  holidayName: string | null;
  isDayOff: boolean;
  delay: number;
  /** Day fraction deducted for late arrival and early leave (after excuses and month-end hours). */
  delayDeduct: number;
  /** Excuse / decision state of the day's late or early minutes (null when on time). */
  payState: WindowState | null;
  pay: DayPay;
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
  /** No stamp on this device names the person (this month, or this day): a missing check-in proves nothing. */
  noRecords = false,
  pay: PayContext = EMPTY_PAY,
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
    : noRecords ? "unknown"
    : "absent";
  const dp: DayPay = isOff ? { windows: [], deduction: 0, state: null } : dayPay(ds, record, schedule, pay, now);
  return {
    day, ds, isToday: ds === today, kind, holidayName, isDayOff: isOff, delay,
    delayDeduct: dp.deduction,
    payState: dp.state,
    pay: dp,
    hours: hoursWorked(record),
    deductionDays: sumDays(deductions),
    bonusDays: sumDays(bonuses),
  };
}

/** The day's word: the excuse / deduction state when lateness or early leave matters, else the kind. */
export function dayWord(c: Pick<CalendarDay, "kind" | "payState">): string {
  if (c.payState && c.payState !== "no-deduction") return PAY_STATE_LABEL[c.payState];
  return CALENDAR_LABEL[c.kind];
}

export const CALENDAR_LABEL: Record<CalendarKind, string> = {
  present: "Present",
  late: "Late",
  absent: "Absent",
  unknown: "No record",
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

// ── Who a stamp belongs to ───────────────────────────────────────────────────
// Records are stored per day on this device (key unchanged). Since Phase 6d each stamp names the person;
// older stamps do not, and are never credited to anyone in Finance.

/** Only the stamps recorded for this person (Finance). Notes go with their stamp. */
export function recordFor(record: DayRecord, employeeId: string): DayRecord {
  const out: DayRecord = {};
  if (record.checkIn?.employeeId === employeeId) { out.checkIn = record.checkIn; if (record.deductionNote) out.deductionNote = record.deductionNote; }
  if (record.checkOut?.employeeId === employeeId) { out.checkOut = record.checkOut; if (record.earlyNote) out.earlyNote = record.earlyNote; }
  return out;
}

/** The person's own page: their stamps, plus older stamps that name nobody (made on this device). */
export function ownRecord(record: DayRecord, employeeId: string): DayRecord {
  const mine = (id?: string) => id === undefined || id === employeeId;
  const out: DayRecord = {};
  if (record.checkIn && mine(record.checkIn.employeeId)) { out.checkIn = record.checkIn; if (record.deductionNote) out.deductionNote = record.deductionNote; }
  if (record.checkOut && mine(record.checkOut.employeeId)) { out.checkOut = record.checkOut; if (record.earlyNote) out.earlyNote = record.earlyNote; }
  return out;
}

export function mapRecords(records: Record<number, DayRecord>, pick: (r: DayRecord) => DayRecord): Record<number, DayRecord> {
  const out: Record<number, DayRecord> = {};
  for (const [d, r] of Object.entries(records)) out[Number(d)] = pick(r);
  return out;
}

/** True when some day of the month has a check-in or check-out. */
export function hasAnyStamp(records: Record<number, DayRecord>): boolean {
  return Object.values(records).some(r => r.checkIn || r.checkOut);
}

/** Day numbers whose stamps name nobody (older check-ins on this device). */
export function unattributedDaySet(records: Record<number, DayRecord>): Set<number> {
  const out = new Set<number>();
  for (const [d, r] of Object.entries(records)) if ((r.checkIn && !r.checkIn.employeeId) || (r.checkOut && !r.checkOut.employeeId)) out.add(Number(d));
  return out;
}

/** Days with a stamp that names nobody (older check-ins on this device). */
export function unattributedDays(records: Record<number, DayRecord>): number {
  return Object.values(records).filter(r => (r.checkIn && !r.checkIn.employeeId) || (r.checkOut && !r.checkOut.employeeId)).length;
}

/** Where a stamp came from, said plainly. A field stamp is never shown as a verified office presence. */
export function stampSource(stamp: NonNullable<DayRecord["checkIn"]>): string {
  if (stamp.kind === "field") {
    const where = [stamp.meetingZone, stamp.projectName].filter(Boolean).join(" · ");
    return `Field${where ? ` at ${where}` : ""}; office location not checked`;
  }
  if (stamp.waived) return "Location check waived by admin";
  if (stamp.distance === null || stamp.distance === undefined) return "No location reading";
  return `${Math.round(stamp.distance)} m from the office${stamp.accuracy ? `, ±${Math.round(stamp.accuracy)} m` : ""}`;
}

// ── Tabs ─────────────────────────────────────────────────────────────────────

export type AttendanceTab = "today" | "month";
export const ATTENDANCE_TABS: readonly { key: AttendanceTab; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "month", label: "Month" },
];
export function parseAttendanceTab(q: string | null | undefined): AttendanceTab {
  return q === "month" ? "month" : "today";
}

export type FinanceTab = "attendance" | "month-end" | "salaries" | "supplies";
export const FINANCE_TABS: readonly { key: FinanceTab; label: string; short: string }[] = [
  { key: "attendance", label: "Employees Attendance", short: "Attendance" },
  { key: "month-end", label: "Month end", short: "Month end" },
  { key: "salaries", label: "Salaries", short: "Salaries" },
  { key: "supplies", label: "Office Supplies Expenses", short: "Supplies" },
];
/** `?tab=` → a tab this viewer may open, else the first one they may. */
export function parseFinanceTab(q: string | null | undefined, allowed: readonly FinanceTab[]): FinanceTab | null {
  const asked = FINANCE_TABS.find(t => t.key === q)?.key;
  return asked && allowed.includes(asked) ? asked : allowed[0] ?? null;
}

/** Query string with `tab` set and every other parameter kept. */
export function withTab(current: string, tab: string): string {
  const params = new URLSearchParams(current);
  params.set("tab", tab);
  return params.toString();
}

// ── Finance: all-employees summary ───────────────────────────────────────────

export type SummaryRow = {
  id: string;
  name: string;
  role: string;
  present: number;
  late: number;
  /** null: no stamp on this device names the person this month, so absences cannot be counted. */
  absent: number | null;
  hours: number;
  deduction: number;
  bonus: number;
  net: number;
};

export type SummarySortKey = "name" | "present" | "late" | "absent" | "hours" | "deduction" | "bonus" | "net";

export function summaryRow(
  person: { id: string; name: string; role: string },
  records: Record<number, DayRecord>,
  adjustments: CRMDeduction[],
  year: number,
  month: number,
  offDays: Set<number>,
  schedule: WorkSchedule,
  now: Date = new Date(),
  unknownDays: ReadonlySet<number> = new Set(),
  pay: PayContext = EMPTY_PAY,
): SummaryRow {
  const s = monthStats(records, year, month, offDays, schedule, now, unknownDays, pay);
  const totals = payrollTotals(adjustments, s.delayDeductDays);
  const absent = hasAnyStamp(records) ? s.absent : null;
  return { id: person.id, name: person.name, role: person.role, present: s.present, late: s.late, absent, hours: s.hoursTotal, deduction: totals.deduction, bonus: totals.bonus, net: totals.net };
}

export function sortSummary(rows: SummaryRow[], sort: { key: SummarySortKey; dir: "asc" | "desc" }): SummaryRow[] {
  const dir = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const c = sort.key === "name" ? a.name.localeCompare(b.name) : (a[sort.key] ?? -1) - (b[sort.key] ?? -1);
    return c !== 0 ? c * dir : a.name.localeCompare(b.name);
  });
}

/** Column totals; Absent is null as soon as one person's absences are unknown. */
export function summaryTotals(rows: SummaryRow[]): Omit<SummaryRow, "id" | "name" | "role"> {
  const t = { present: 0, late: 0, absent: 0, hours: 0, deduction: 0, bonus: 0, net: 0 };
  for (const r of rows) for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] += r[k] ?? 0;
  for (const k of ["deduction", "bonus", "net"] as const) t[k] = +t[k].toFixed(2);
  return { ...t, absent: rows.some(r => r.absent === null) ? null : t.absent };
}

/** Every day of the month as a calendar cell. */
export function monthCalendar(
  year: number,
  month: number,
  records: Record<number, DayRecord>,
  offDays: Set<number>,
  holidayOf: (ds: string) => string | null,
  schedule: WorkSchedule,
  adjustments: CRMDeduction[] = [],
  now: Date = new Date(),
  noRecords: boolean | ReadonlySet<number> = false,
  pay: PayContext = EMPTY_PAY,
): CalendarDay[] {
  return Array.from({ length: daysInMonth(year, month) }, (_, i) => {
    const day = i + 1;
    return calendarDay(day, year, month, records[day] ?? {}, offDays, holidayOf(isoDate(year, month, day)), schedule, adjustments, now, typeof noRecords === "boolean" ? noRecords : noRecords.has(day), pay);
  });
}

/** Working days from the 1st up to today (the whole month once it is over). */
export function workingDaysSoFar(year: number, month: number, offDays: Set<number>, now: Date = new Date()): number {
  const today = localDateISO(now);
  let n = 0;
  for (let d = 1; d <= daysInMonth(year, month); d++) if (!offDays.has(d) && isoDate(year, month, d) <= today) n++;
  return n;
}

/** Month step for the navigator; never past the current month. */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}
