// Vacation and HR letter requests — stored in this browser only.

import { addDaysISO } from "./format";
import { uid } from "./ids";
import { repairStoreIds } from "./store-id-migration";
import { migrateRequestOwnersOnce } from "./requests-store";
import { isOwnRecord } from "./request-owner-migration";
import { migrateLeaveWorkingDays } from "./leave-rules";
import { loadWorkSchedule } from "./work-schedule";

/** Recounts existing leave in working days, once per browser (flag in lib/leave-rules.ts). */
let workingDaysCounted = false;
function recountWorkingDaysOnce() {
  if (workingDaysCounted || typeof window === "undefined") return;
  workingDaysCounted = true;
  try { migrateLeaveWorkingDays(window.localStorage, loadWorkSchedule()); } catch { /* retried on the next page load */ }
}

/** `withdrawn`: the employee took back their own pending request (Phase 6d). */
export type Status = "pending" | "approved" | "rejected" | "withdrawn";

// ── Egyptian leave types (Labor Law No. 12/2003) ──────────────────────────────
export type LeaveType = "Annual" | "Casual";

export interface LeaveTypeInfo {
  key: LeaveType;
  labelEn: string;
  labelAr: string;
  description: string;
  /** Maximum calendar days allowed per single request for this type. */
  maxDays: number;
  fromBalance: boolean;
}

export const LEAVE_TYPE_INFO: LeaveTypeInfo[] = [
  {
    key: "Annual",
    labelEn: "Annual Leave",
    labelAr: "إجازة سنوية",
    description: "Deducted from your annual balance · 2 days advance notice required.",
    maxDays: 4,
    fromBalance: true,
  },
  {
    key: "Casual",
    labelEn: "Emergency (casual)",
    labelAr: "إجازة عارضة",
    description: "For something urgent · today or up to 3 days back · a reason is required · HR still approves it.",
    maxDays: 4,
    fromBalance: true,
  },
];

/** Minimum calendar days advance notice for annual leave (emergency leave: lib/leave-rules.ts). */
export const ADVANCE_NOTICE_DAYS = 2;

/** Parse a date string that may be ISO ("2023-01-15") or human-readable ("Jan 2023"). */
function parseFlexDate(str: string): Date | null {
  if (!str) return null;
  // ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return new Date(`${str}T00:00`);
  // "Mon YYYY" e.g. "Jan 2021" — parseable by Date constructor directly
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

function completedYears(dateStr: string): number {
  const d = parseFlexDate(dateStr);
  if (!d) return -1;
  return Math.floor((Date.now() - d.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
}

/**
 * Annual leave entitlement per Egyptian Labor Law No. 12/2003:
 *   < 1 year service  → 15 days
 *   1–9 years service → 21 days
 *   ≥ 10 years service OR age ≥ 50 → 30 days
 *
 * @param joinedDateStr  ISO or "Mon YYYY" hire date
 * @param birthDateStr   Optional ISO or "Mon YYYY" birth date for the age-50 rule
 */
export function annualLeaveEntitlement(joinedDateStr: string, birthDateStr?: string): number {
  // Age ≥ 50 → 30 days regardless of service length
  if (birthDateStr) {
    const age = completedYears(birthDateStr);
    if (age >= 50) return 30;
  }
  const years = completedYears(joinedDateStr);
  if (years < 0) return 21;    // unknown / unparseable → safe default
  if (years < 1)  return 15;   // first year
  if (years < 10) return 21;   // 1–9 years
  return 30;                   // 10+ years
}

/** Fallback entitlement when join date is unknown. */
export const ANNUAL_LEAVE_ENTITLEMENT = 21;

/** Earliest date an employee may select as a leave start date (today + ADVANCE_NOTICE_DAYS). */
export function minStartDate(): string {
  return addDaysISO(ADVANCE_NOTICE_DAYS);
}

/** Latest date allowed as the end date for a request starting on `fromDate` given a per-type `maxDays` cap (inclusive). */
export function maxEndDate(fromDate: string, maxDays: number): string {
  return addDaysISO(maxDays - 1, fromDate);
}

/** Total calendar days (inclusive) between two ISO date strings. Returns 0 when toDate < fromDate. */
export function countDays(fromDate: string, toDate: string): number {
  const a = new Date(`${fromDate}T00:00`);
  const b = new Date(`${toDate}T00:00`);
  if (b < a) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
}

export type VacationRequest = {
  id: string;
  employeeId: string;
  employeeName: string;
  leaveType: LeaveType;
  fromDate: string;
  toDate: string;
  /** Working days (days off and holidays left out) when `daysBasis` is "working" — every record from Phase 6d. */
  days: number;
  /** Calendar days of the range, kept by the Phase 6d recount (lib/leave-rules.ts). */
  calendarDays?: number;
  daysBasis?: "working";
  reason: string;
  status: Status;
  submittedAt: string;
  decidedAt?: string;
  decisionNote?: string;
  withdrawnAt?: string;
};

export type LetterRequest = {
  id: string;
  /** Owner. Set on every record from Phase 6d; older records get it from the owner migration. */
  employeeId?: string;
  employeeName: string;
  letterType?: string;
  addressedTo: string;
  purpose: string;
  neededBy: string;
  status: Status;
  submittedAt: string;
  decidedAt?: string;
  decisionNote?: string;
  withdrawnAt?: string;
};

type Store = { vacations: VacationRequest[]; letters: LetterRequest[] };

const KEY = "opshub_hr_requests_v1";
const CHANGED = "opshub-hr-requests-changed";

function load(): Store {
  repairStoreIds();
  migrateRequestOwnersOnce();
  recountWorkingDaysOnce();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { vacations: [], letters: [] };
    const p = JSON.parse(raw) as Partial<Store>;
    return { vacations: p.vacations ?? [], letters: p.letters ?? [] };
  } catch { return { vacations: [], letters: [] }; }
}

function save(store: Store) {
  try { window.localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* unavailable */ }
  window.dispatchEvent(new Event(CHANGED));
}

export function loadHRRequests(): Store { return load(); }

export function addVacation(v: Omit<VacationRequest, "id" | "status" | "submittedAt">) {
  const store = load();
  save({ ...store, vacations: [{ ...v, id: uid("vac"), status: "pending", submittedAt: new Date().toISOString() }, ...store.vacations] });
}

/** Days of balance-consuming leave approved or pending (never declined or withdrawn) in a year. Pure. */
export function leaveDaysUsed(vacations: readonly VacationRequest[], employeeId: string, year: number): number {
  return vacations
    .filter(r =>
      r.employeeId === employeeId &&
      r.fromDate.startsWith(String(year)) &&
      r.status !== "rejected" && r.status !== "withdrawn" &&
      LEAVE_TYPE_INFO.find(t => t.key === r.leaveType)?.fromBalance
    )
    .reduce((sum, r) => sum + (r.days ?? countDays(r.fromDate, r.toDate)), 0);
}

/** Days of balance-consuming leave already approved or pending for an employee in a given year. */
export function annualLeaveUsed(employeeId: string, year: number): number {
  return leaveDaysUsed(load().vacations, employeeId, year);
}

export function addLetter(l: Omit<LetterRequest, "id" | "status" | "submittedAt" | "employeeId"> & { employeeId: string }) {
  const store = load();
  save({ ...store, letters: [{ ...l, id: uid("letter"), status: "pending", submittedAt: new Date().toISOString() }, ...store.letters] });
}

/**
 * Employee: withdraw their own leave or letter request while it is still waiting. Returns false
 * (and changes nothing) when it is not theirs or HR already decided.
 */
export function withdrawHR(kind: "vacation" | "letter", id: string, owner: { employeeId: string; employeeName: string }): boolean {
  const store = load();
  const list = kind === "vacation" ? store.vacations : store.letters;
  const target = list.find(r => r.id === id);
  if (!target || target.status !== "pending" || !isOwnRecord(target, owner)) return false;
  const patch = { status: "withdrawn" as const, withdrawnAt: new Date().toISOString() };
  save(kind === "vacation"
    ? { ...store, vacations: store.vacations.map(r => r.id === id ? { ...r, ...patch } : r) }
    : { ...store, letters: store.letters.map(r => r.id === id ? { ...r, ...patch } : r) });
  return true;
}

export function decideHR(
  kind: "vacation" | "letter",
  id: string,
  status: "approved" | "rejected",
  note?: string,
) {
  const store = load();
  const patch = { status, decidedAt: new Date().toISOString(), decisionNote: note?.trim() || undefined };
  save(kind === "vacation"
    ? { ...store, vacations: store.vacations.map(r => r.id === id ? { ...r, ...patch } : r) }
    : { ...store, letters:   store.letters.map(r => r.id === id ? { ...r, ...patch } : r) });
}

export function onHRRequestsChanged(callback: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) callback(); };
  window.addEventListener(CHANGED, callback);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(CHANGED, callback); window.removeEventListener("storage", onStorage); };
}
