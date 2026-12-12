// My requests (/requests): the three request types and the history. Pure rules, tested in
// my-requests.test.ts. Attendance has its own page (/attendance); old /requests/excuse links
// redirect here (lib/legacy-redirects.ts).

import { minutesLabel } from "./excuse-payroll";
import type { PermissionKey } from "./permissions-store";
import { addDaysISO, addMonthsISO, fmtDateGB, parseLocalDate } from "./format";
import { EMERGENCY_BACKDATE_DAYS, isEmergencyLeave } from "./leave-rules";

export type MyRequestsTab = "leave" | "excuse" | "letter" | "history";

export type MyRequestsTabDef = { key: MyRequestsTab; label: string; description: string; permission?: PermissionKey };

/** `permission`: the Settings › Roles switch that must be on for the tab to show (unchanged rules). */
export const MY_REQUESTS_TABS: readonly MyRequestsTabDef[] = [
  { key: "leave",   label: "Leave",     description: "Annual or emergency leave, from your yearly balance.", permission: "submit_leave" },
  { key: "excuse",  label: "Excuse",    description: "Arrive late or leave early, from your monthly hours.", permission: "submit_excuse" },
  { key: "letter",  label: "HR letter", description: "An employment or salary certificate, addressed to whoever needs it." },
  { key: "history", label: "History",   description: "Everything you asked for and what HR decided." },
];

/** Old tab names keep working: `vacation` was the leave tab on /requests/excuse. */
const ALIASES: Record<string, MyRequestsTab> = { vacation: "leave" };

export function visibleMyRequestsTabs(allowed: (key: PermissionKey) => boolean): MyRequestsTabDef[] {
  return MY_REQUESTS_TABS.filter(t => !t.permission || allowed(t.permission));
}

/** `?tab=` → a visible tab; unknown, hidden or missing falls back to the first visible tab. */
export function parseMyRequestsTab(q: string | null | undefined, visible: readonly MyRequestsTabDef[]): MyRequestsTab {
  const key = (q && (ALIASES[q] ?? q)) || "";
  return (visible.find(t => t.key === key) ?? visible[0] ?? MY_REQUESTS_TABS[3]).key;
}

// ── Forms (validation that names what is missing) ────────────────────────────


export type FormErrors<K extends string> = Partial<Record<K, string>>;

export type LeaveForm = { leaveType: string; fromDate: string; toDate: string; reason: string };

/**
 * Leave: a type, a start on or after the earliest date for that type (annual: 2 days' notice;
 * emergency: up to 3 days back), an end within the type's limit, a reason.
 */
export function leaveErrors(f: LeaveForm, opts: { minDate: string; maxDays: number; days: number }): FormErrors<keyof LeaveForm> {
  const e: FormErrors<keyof LeaveForm> = {};
  const emergency = isEmergencyLeave(f.leaveType);
  if (!f.leaveType) e.leaveType = "Choose the type of leave.";
  if (!f.fromDate) e.fromDate = "Pick the first day.";
  else if (f.fromDate < opts.minDate) e.fromDate = emergency
    ? `Emergency leave can start at most ${EMERGENCY_BACKDATE_DAYS} days back: the earliest is ${fmtDateGB(opts.minDate)}.`
    : `The earliest start is ${fmtDateGB(opts.minDate)} (2 days' notice).`;
  if (!f.toDate) e.toDate = "Pick the last day.";
  else if (f.fromDate && f.toDate < f.fromDate) e.toDate = "The last day can't be before the first.";
  else if (f.fromDate && opts.days === 0) e.toDate = "Every day in this range is a day off or a holiday: there is nothing to take.";
  else if (f.leaveType && opts.days > opts.maxDays) e.toDate = `This type allows at most ${opts.maxDays} working days in one request.`;
  if (!f.reason.trim()) e.reason = emergency ? "Emergency leave needs a reason: say what happened." : "Say briefly why.";
  return e;
}

export type ExcuseForm = { date: string; slot: string; fromTime: string; toTime: string; reason: string };

const mins = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };

/** Minutes between two HH:MM times, and the same in hours (exact: excuses count in minutes since Phase 6e). */
export function excuseDuration(fromTime: string, toTime: string): { minutes: number; hours: number } {
  if (!fromTime || !toTime) return { minutes: 0, hours: 0 };
  const minutes = Math.max(0, mins(toTime) - mins(fromTime));
  return { minutes, hours: +(minutes / 60).toFixed(4) };
}

/** Shortest excuse, in minutes. */
export const MIN_EXCUSE_MINUTES = 15;

/** First day a planned excuse may be for: tomorrow (it must be sent at least one day before). */
export const earliestPlannedExcuse = (today: string) => addDaysISO(1, today);

/**
 * Planned excuse (My Requests, rules of 2026-12-12): sent at least one day before the excuse day (no
 * same-day, past or backdated days; unplanned lateness is excused only from the Attendance popup on the
 * day), a working day, a time range of at least 15 minutes, a reason, and no more minutes than are left
 * in the excuse day's own month (`minutesLeftIn("YYYY-MM")`; approved + pending count).
 */
export function excuseErrors(
  f: ExcuseForm,
  minutesLeftIn: (month: string) => number,
  day: { today: string; dayOff: (ds: string) => string | null },
): FormErrors<keyof ExcuseForm> {
  const e: FormErrors<keyof ExcuseForm> = {};
  if (!f.date) e.date = "Pick the day.";
  else if (f.date < earliestPlannedExcuse(day.today)) e.date = "Send a planned excuse at least one day before. For lateness today, use the choice on the Attendance page after you check in or out.";
  else { const off = day.dayOff(f.date); if (off) e.date = `${off}: no shift that day, so no excuse is needed.`; }
  if (!f.slot) e.slot = "Choose late arrival or early departure.";
  if (!f.fromTime || !f.toTime) e.toTime = "Enter the start and end time.";
  else {
    const { minutes } = excuseDuration(f.fromTime, f.toTime);
    if (minutes <= 0) e.toTime = "The end time must be after the start time.";
    else if (minutes < MIN_EXCUSE_MINUTES) e.toTime = `Make it at least ${MIN_EXCUSE_MINUTES} minutes.`;
    else if (f.date && !e.date) {
      const left = minutesLeftIn(f.date.slice(0, 7));
      if (minutes > left) e.toTime = `This needs ${minutesLabel(minutes)} but you have ${minutesLabel(left)} left in ${excuseMonth(f.date).month}. Shorten it or ask HR.`;
    }
  }
  if (!f.reason.trim()) e.reason = "Say briefly why.";
  return e;
}

export const LETTER_TYPES = ["Employment certificate", "Salary certificate", "Experience letter", "No-objection letter", "Other"] as const;
export type LetterForm = { letterType: string; addressedTo: string; purpose: string; neededBy: string };

export function letterErrors(f: LetterForm, today: string): FormErrors<keyof LetterForm> {
  const e: FormErrors<keyof LetterForm> = {};
  if (!f.letterType) e.letterType = "Choose the kind of letter.";
  if (!f.addressedTo.trim()) e.addressedTo = "Say who the letter is for.";
  if (!f.purpose.trim()) e.purpose = "Say what it is for.";
  if (!f.neededBy) e.neededBy = "Pick the date you need it by.";
  else if (f.neededBy < today) e.neededBy = "Pick today or a later date.";
  return e;
}

/** "December 2026" and "1 Jan 2027": the excuse month and when its balance resets (never hard-coded). */
export function excuseMonth(today: string): { month: string; resets: string } {
  const d = parseLocalDate(today);
  const month = d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const next = addMonthsISO(1, `${today.slice(0, 7)}-01`);
  return { month, resets: fmtDateGB(next) };
}

/** Field names, in form order, for the "Still needed" line. */
export function missingList<K extends string>(errors: FormErrors<K>, labels: Record<K, string>): string {
  return (Object.keys(labels) as K[]).filter(k => errors[k]).map(k => labels[k]).join(", ");
}
