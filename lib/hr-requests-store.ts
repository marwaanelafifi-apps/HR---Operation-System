// Vacation and HR letter requests — stored in this browser only.

export type Status = "pending" | "approved" | "rejected";

// ── Egyptian leave types (Labor Law No. 12/2003) ──────────────────────────────
export type LeaveType =
  | "Annual"      // إجازة سنوية — 21 days/year (< 10 yrs service), 30 days (≥ 10 yrs)
  | "Casual"      // إجازة عارضة — counted from annual balance, max 6 consecutive days, max 15 days/yr
  | "Sick"        // إجازة مرضية — requires medical certificate
  | "Unpaid";     // إجازة بدون مرتب — manager discretion, no balance consumed

export interface LeaveTypeInfo {
  key: LeaveType;
  labelEn: string;
  labelAr: string;
  description: string;
  requiresDoc: boolean;
  fromBalance: boolean;
}

export const LEAVE_TYPE_INFO: LeaveTypeInfo[] = [
  {
    key: "Annual",
    labelEn: "Annual Leave",
    labelAr: "إجازة سنوية",
    description: "15 days in the first year · 21 days/year (< 10 yrs service) · 30 days/year (≥ 10 yrs). Must be requested at least 2 days in advance.",
    requiresDoc: false,
    fromBalance: true,
  },
  {
    key: "Casual",
    labelEn: "Casual / Emergency",
    labelAr: "إجازة عارضة",
    description: "Up to 6 consecutive days, max 15 days/year. Deducted from annual balance. For urgent personal matters.",
    requiresDoc: false,
    fromBalance: true,
  },
  {
    key: "Sick",
    labelEn: "Sick Leave",
    labelAr: "إجازة مرضية",
    description: "Up to 6 months full pay, then 6 months half pay. A medical certificate is required.",
    requiresDoc: true,
    fromBalance: false,
  },
  {
    key: "Unpaid",
    labelEn: "Unpaid Leave",
    labelAr: "إجازة بدون مرتب",
    description: "No salary for the duration. Subject to manager and HR approval.",
    requiresDoc: false,
    fromBalance: false,
  },
];

/** Minimum calendar days advance notice required when submitting a leave request. */
export const ADVANCE_NOTICE_DAYS = 2;

/** Maximum calendar days per single leave request. */
export const MAX_DAYS_PER_REQUEST = 4;

/** Annual leave entitlement in days based on completed years of service (Egyptian Labor Law No. 12/2003). */
export function annualLeaveEntitlement(joinedDateStr: string): number {
  if (!joinedDateStr) return 21;
  const joined = new Date(`${joinedDateStr}T00:00`);
  const now = new Date();
  const yearsCompleted = Math.floor(
    (now.getTime() - joined.getTime()) / (365.25 * 24 * 60 * 60 * 1000)
  );
  if (yearsCompleted < 1) return 15;   // first year
  if (yearsCompleted < 10) return 21;  // 1–9 years
  return 30;                           // 10+ years
}

/** Fallback entitlement when join date is unknown. */
export const ANNUAL_LEAVE_ENTITLEMENT = 21;

/** Earliest date an employee may select as a leave start date (today + ADVANCE_NOTICE_DAYS). */
export function minStartDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + ADVANCE_NOTICE_DAYS);
  return d.toISOString().slice(0, 10);
}

/** Latest date allowed as the end date for a request starting on `fromDate` (inclusive, capped at MAX_DAYS_PER_REQUEST). */
export function maxEndDate(fromDate: string): string {
  const d = new Date(`${fromDate}T00:00`);
  d.setDate(d.getDate() + MAX_DAYS_PER_REQUEST - 1);
  return d.toISOString().slice(0, 10);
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
  days: number;
  reason: string;
  status: Status;
  submittedAt: string;
  decidedAt?: string;
  decisionNote?: string;
};

export type LetterRequest = {
  id: string;
  employeeName: string;
  letterType: string;
  addressedTo: string;
  purpose: string;
  neededBy: string;
  status: Status;
  submittedAt: string;
  decidedAt?: string;
  decisionNote?: string;
};

type Store = { vacations: VacationRequest[]; letters: LetterRequest[] };

const KEY = "opshub_hr_requests_v1";
const CHANGED = "opshub-hr-requests-changed";

function load(): Store {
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
  save({ ...store, vacations: [{ ...v, id: `vac-${Date.now()}`, status: "pending", submittedAt: new Date().toISOString() }, ...store.vacations] });
}

/** Days of balance-consuming leave already approved or pending for an employee in a given year. */
export function annualLeaveUsed(employeeId: string, year: number): number {
  return load().vacations
    .filter(r =>
      r.employeeId === employeeId &&
      r.fromDate.startsWith(String(year)) &&
      r.status !== "rejected" &&
      LEAVE_TYPE_INFO.find(t => t.key === r.leaveType)?.fromBalance
    )
    .reduce((sum, r) => sum + (r.days ?? countDays(r.fromDate, r.toDate)), 0);
}

export function addLetter(l: Omit<LetterRequest, "id" | "status" | "submittedAt">) {
  const store = load();
  save({ ...store, letters: [{ ...l, id: `letter-${Date.now()}`, status: "pending", submittedAt: new Date().toISOString() }, ...store.letters] });
}

export function decideHR(
  kind: "vacation" | "letter",
  id: string,
  status: Exclude<Status, "pending">,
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
