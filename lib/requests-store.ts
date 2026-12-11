// Demo request store (site visits and excuses), kept in this browser only.
// A real backend phase replaces this with server records and role-checked approvals.

import { excuseRequests, outsideMeetingRequests } from "@/lib/mock-data";
import { uid } from "@/lib/ids";
import { migrateDuplicateRequestIds } from "@/lib/request-id-migration";
import { loadEmployees } from "@/lib/employees-store";
import { isOwnRecord, migrateRequestOwners } from "@/lib/request-owner-migration";

/** `withdrawn`: the employee took back their own pending excuse (Phase 6d); visits never use it. */
export type Status = "pending" | "approved" | "rejected" | "cancellation_pending" | "cancelled" | "reschedule_pending" | "withdrawn";

export type VisitRequest = {
  id: string;
  employeeName: string;
  employeeRole: string;
  clientName: string;
  clientNumber: string;
  date: string;
  time: string;
  zone: string;
  projectName: string;
  meetingLocation: string;
  notes: string;
  status: Status;
  submittedAt: string;
  createdDate?: string;  // ISO YYYY-MM-DD the request was submitted (set on new requests)
  leadId?: string;       // optional link to a Lead record
  decidedAt?: string;
  decisionNote?: string;
  // Employee's requested check-in location for the meeting day
  checkInPreference?: "office" | "field";
  // Set by approver: which attendance action uses the meeting zone instead of the office
  // Default: checkIn=false (always office), checkOut=true (site checkout)
  attendanceOverride?: { checkIn: boolean; checkOut: boolean };
  // Broker's field confirmation stamp (check-in or check-out from meeting zone)
  fieldCheckIn?: { at: string; confirmed: boolean };
  // Live meeting: set when broker taps Start (30 min before meeting time)
  startedAt?: string;
  // Broker's live GPS position — updated on every geolocation change while meeting is active
  liveLocation?: { lat: number; lng: number; updatedAt: string; accuracy?: number };
  // Trail of recent positions (most recent last) for the live tracking map
  liveTrail?: { lat: number; lng: number; at: string }[];
  // GPS snapshot when the broker started the meeting
  startLocation?: { lat: number; lng: number; accuracy?: number };
  // GPS snapshot when the broker closed the meeting
  closeLocation?: { lat: number; lng: number; accuracy?: number };
  // Post-meeting closure (required before end-of-day checkout)
  closed?: boolean;
  closedAt?: string;
  outcomeNotes?: string;
  // Checkout source: "office" = returned to office first; "field" = checked out from meeting location
  checkOutSource?: "office" | "field";
  // Set when the employee requests to cancel an approved (not-yet-started) meeting
  cancelReason?: string;
  cancelRequestedAt?: string;
  // Set when the employee requests to reschedule
  rescheduleDate?: string;   // YYYY-MM-DD
  rescheduleTime?: string;   // HH:MM
  rescheduleReason?: string;
  rescheduleRequestedAt?: string;
  /** @deprecated kept for backward compat with records created before the simplification */
  transportationCost?: number;
  /** @deprecated kept for backward compat */
  receipts?: string[];
};

export type ExcuseRequest = {
  id: string;
  /** Owner. Set on every record from Phase 6d; older records get it from the owner migration. */
  employeeId?: string;
  employeeName: string;
  date: string;
  slot: "Morning" | "Evening";
  reason: string;
  status: Status;
  submittedAt: string;
  hoursUsed: number;
  fromTime?: string; // HH:MM
  toTime?: string;   // HH:MM
  decidedAt?: string;
  decisionNote?: string;
  isAutoDeducted?: boolean; // auto-deducted from delay, not user-requested
  autoApproved?: boolean;  // approved automatically (≤30 min rule)
  withdrawnAt?: string;    // ISO, when the employee withdrew it
};

export type ExcuseBalance = {
  employeeId?: string;
  employeeName: string;
  month: string; // YYYY-MM
  totalHours: number; // 4 hours per month
  usedHours: number;
  autoDeductedHours: number;
};

type Store = { visits: VisitRequest[]; excuses: ExcuseRequest[]; excuseBalances: ExcuseBalance[] };

const key = "opshub-demo-requests-v1";
const changed = "opshub-requests-changed";

const seed = (): Store => {
  const today = new Date();
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  return {
    visits: outsideMeetingRequests.map((r) => ({ ...r })),
    excuses: excuseRequests.map((r) => ({ ...r })),
    excuseBalances: [
      { employeeId: "ahmed-khalil", employeeName: "Ahmed Khalil", month: currentMonth, totalHours: 4, usedHours: 2, autoDeductedHours: 0 },
    ],
  };
};

/** Repairs ids that collided before ids came from uid() (see lib/request-id-migration.ts). */
let idsRepaired = false;
function repairDuplicateIds() {
  if (idsRepaired) return;
  idsRepaired = true;
  try {
    migrateDuplicateRequestIds(window.localStorage, key, (kind) => uid(kind === "visit" ? "omr" : "exc"));
  } catch { /* storage unavailable or unreadable: retried on the next page load */ }
}

/**
 * Fills `employeeId` on excuses, balances and letters that only had a name (once per browser,
 * lib/request-owner-migration.ts). Also called by the HR requests store.
 */
let ownersMigrated = false;
export function migrateRequestOwnersOnce() {
  if (ownersMigrated || typeof window === "undefined") return;
  ownersMigrated = true;
  try {
    const unmatched = migrateRequestOwners(window.localStorage, loadEmployees().map(e => ({ id: e.id, name: e.name })));
    if (unmatched?.length) console.warn(`[OpsHub] ${unmatched.length} request record(s) could not be matched to an employee; they stay under their name.`, unmatched);
  } catch { /* storage unavailable or unreadable: retried on the next page load */ }
}

/** Who a record belongs to: the signed-in person, by id (legacy records by name). */
export type RequestOwner = { employeeId: string; employeeName: string };

export function loadRequests(): Store {
  try {
    repairDuplicateIds();
    migrateRequestOwnersOnce();
    const raw = window.localStorage.getItem(key);
    if (!raw) return seed();
    const parsed = JSON.parse(raw) as Partial<Store>;
    return { visits: parsed.visits ?? [], excuses: parsed.excuses ?? [], excuseBalances: parsed.excuseBalances ?? [] };
  } catch {
    return seed();
  }
}

function save(store: Store) {
  try { window.localStorage.setItem(key, JSON.stringify(store)); } catch { /* storage unavailable */ }
  window.dispatchEvent(new Event(changed));
}

export const nowLabel = () => new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date());

export function addVisit(visit: Omit<VisitRequest, "id" | "status" | "submittedAt">) {
  const store = loadRequests();
  const _d = new Date(); const _cd = `${_d.getFullYear()}-${String(_d.getMonth()+1).padStart(2,"0")}-${String(_d.getDate()).padStart(2,"0")}`;
  save({ ...store, visits: [{ ...visit, id: uid("omr"), status: "pending", submittedAt: nowLabel(), createdDate: _cd }, ...store.visits] });
}

export function addExcuse(excuse: Omit<ExcuseRequest, "id" | "status" | "submittedAt" | "employeeId"> & { employeeId: string; hoursUsed?: number; delayMinutes?: number }) {
  const store = loadRequests();
  const { delayMinutes: explicitDelay, ...rest } = excuse;
  // Derive minutes from from/to times if not explicitly supplied
  let mins = explicitDelay;
  if (mins === undefined && excuse.fromTime && excuse.toTime) {
    const [fh, fm] = excuse.fromTime.split(":").map(Number);
    const [th, tm] = excuse.toTime.split(":").map(Number);
    mins = Math.max(0, (th * 60 + tm) - (fh * 60 + fm));
  }
  const autoApproved = typeof mins === "number" && mins <= 30;
  const status: Status = autoApproved ? "approved" : "pending";
  save({ ...store, excuses: [{ ...rest, id: uid("exc"), status, submittedAt: nowLabel(), hoursUsed: excuse.hoursUsed ?? 1, ...(autoApproved ? { autoApproved: true } : {}) }, ...store.excuses] });
}

export function decide(
  kind: "visit" | "excuse",
  id: string,
  status: Exclude<Status, "pending">,
  note?: string,
  attendanceOverride?: { checkIn: boolean; checkOut: boolean }
) {
  const store = loadRequests();
  const patch = {
    status,
    decidedAt: nowLabel(),
    decisionNote: note?.trim() || undefined,
    ...(kind === "visit" && attendanceOverride !== undefined ? { attendanceOverride } : {}),
  };
  save(kind === "visit"
    ? { ...store, visits: store.visits.map((r) => (r.id === id ? { ...r, ...patch } : r)) }
    : { ...store, excuses: store.excuses.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
}

/**
 * Employee: withdraw their own excuse while it is still waiting. Returns false (and changes
 * nothing) when it is not theirs or HR already decided.
 */
export function withdrawExcuse(id: string, owner: RequestOwner): boolean {
  const store = loadRequests();
  const target = store.excuses.find(r => r.id === id);
  if (!target || target.status !== "pending" || !isOwnRecord(target, owner)) return false;
  save({ ...store, excuses: store.excuses.map(r => (r.id === id ? { ...r, status: "withdrawn" as Status, withdrawnAt: new Date().toISOString() } : r)) });
  return true;
}

/** Employee: request a reschedule for an approved, not-yet-started meeting. Goes to admin for approval; approved = new date/time applied. */
export function requestReschedule(id: string, newDate: string, newTime: string, reason: string) {
  const store = loadRequests();
  save({
    ...store,
    visits: store.visits.map((r) =>
      r.id === id
        ? { ...r, status: "reschedule_pending" as Status, rescheduleDate: newDate, rescheduleTime: newTime, rescheduleReason: reason.trim(), rescheduleRequestedAt: nowLabel() }
        : r
    ),
  });
}

/** Admin: approve a reschedule request — apply new date/time and revert status to approved. */
export function approveReschedule(id: string) {
  const store = loadRequests();
  save({
    ...store,
    visits: store.visits.map((r) =>
      r.id === id && r.rescheduleDate && r.rescheduleTime
        ? { ...r, status: "approved" as Status, date: r.rescheduleDate, time: r.rescheduleTime, decidedAt: nowLabel(), rescheduleDate: undefined, rescheduleTime: undefined, rescheduleReason: undefined, rescheduleRequestedAt: undefined }
        : r
    ),
  });
}

/** Employee: request cancellation of an approved, not-yet-started meeting. Requires a reason; goes to admin for approval. */
export function requestCancellation(id: string, reason: string) {
  const store = loadRequests();
  save({
    ...store,
    visits: store.visits.map((r) =>
      r.id === id
        ? { ...r, status: "cancellation_pending" as Status, cancelReason: reason.trim(), cancelRequestedAt: nowLabel() }
        : r
    ),
  });
}

/** Admin: permanently delete a visit record. */
export function deleteVisit(id: string) {
  const store = loadRequests();
  save({ ...store, visits: store.visits.filter(v => v.id !== id) });
}

/** Close an approved site visit with mandatory outcome notes. Optionally records checkout source and closing GPS. */
export function closeVisit(id: string, outcomeNotes: string, checkOutSource?: "office" | "field", closeLoc?: { lat: number; lng: number; accuracy?: number }) {
  const store = loadRequests();
  save({
    ...store,
    visits: store.visits.map((r) =>
      r.id === id
        ? { ...r, closed: true, closedAt: nowLabel(), outcomeNotes: outcomeNotes.trim(), liveLocation: undefined, checkOutSource, ...(closeLoc ? { closeLocation: closeLoc } : {}) }
        : r
    ),
  });
}

/** Mark a meeting as started and begin live location tracking. Optionally stores starting GPS. */
export function startMeeting(id: string, startLoc?: { lat: number; lng: number; accuracy?: number }) {
  const store = loadRequests();
  save({ ...store, visits: store.visits.map((r) => r.id === id ? { ...r, startedAt: new Date().toISOString(), ...(startLoc ? { startLocation: startLoc } : {}) } : r) });
}

/** Update the live GPS position of an active meeting, keeping a short position trail. */
export function updateLiveLocation(id: string, lat: number, lng: number, accuracy?: number) {
  const store = loadRequests();
  const now = new Date().toISOString();
  save({
    ...store,
    visits: store.visits.map((r) => {
      if (r.id !== id) return r;
      const trail = [...(r.liveTrail ?? []), { lat, lng, at: now }].slice(-50);
      return { ...r, liveLocation: { lat, lng, updatedAt: now, accuracy }, liveTrail: trail };
    }),
  });
}

/** Approved site visits for this user that are today-or-earlier and not yet closed. */
export function openVisitsForUser(employeeName: string): VisitRequest[] {
  const _d = new Date(); const today = `${_d.getFullYear()}-${String(_d.getMonth()+1).padStart(2,"0")}-${String(_d.getDate()).padStart(2,"0")}`;
  const { visits } = loadRequests();
  return visits.filter((v) => v.employeeName === employeeName && v.status === "approved" && v.date <= today && !v.closed);
}

/**
 * Returns today's approved field visits that override attendance location.
 * Default (no override set by admin): checkOut=true, checkIn=false.
 * Admin can flip either flag when approving the request.
 *   checkIn visit  → broker checks IN from the meeting zone (not the office)
 *   checkOut visit → broker checks OUT from the meeting zone (not the office)
 */
export function getTodayFieldVisits(employeeName: string): {
  checkIn: VisitRequest | null;
  checkOut: VisitRequest | null;
} {
  const _d2 = new Date(); const today = `${_d2.getFullYear()}-${String(_d2.getMonth()+1).padStart(2,"0")}-${String(_d2.getDate()).padStart(2,"0")}`;
  const { visits } = loadRequests();
  const todayApproved = visits.filter(
    (v) => v.employeeName === employeeName && v.status === "approved" && v.date === today
  );
  return {
    checkIn:  todayApproved.find((v) =>
      v.attendanceOverride?.checkIn === true ||
      (v.attendanceOverride === undefined && v.checkInPreference === "field")
    ) ?? null,
    checkOut: todayApproved.find((v) => v.attendanceOverride === undefined || v.attendanceOverride.checkOut) ?? null,
  };
}

/** Mark a site visit's field check-in confirmed (either the check-in or check-out action). */
export function confirmFieldCheckIn(visitId: string) {
  const store = loadRequests();
  save({
    ...store,
    visits: store.visits.map((v) =>
      v.id === visitId ? { ...v, fieldCheckIn: { at: new Date().toISOString(), confirmed: true } } : v
    ),
  });
}

/** Get the owner's excuse balance for the current month. Creates one if missing. */
export function getExcuseBalance(owner: RequestOwner): ExcuseBalance {
  const today = new Date();
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const store = loadRequests();

  let balance = store.excuseBalances.find((b) => isOwnRecord(b, owner) && b.month === currentMonth);
  if (!balance) {
    balance = { employeeId: owner.employeeId, employeeName: owner.employeeName, month: currentMonth, totalHours: 4, usedHours: 0, autoDeductedHours: 0 };
    save({ ...store, excuseBalances: [...store.excuseBalances, balance] });
  }
  return balance;
}

/** Remaining hours available (not used + not auto-deducted). */
export function getRemainingExcuseHours(owner: RequestOwner): number {
  const balance = getExcuseBalance(owner);
  return balance.totalHours - balance.usedHours - balance.autoDeductedHours;
}

/** Excuse hours left in one month ("YYYY-MM"); a month with no balance yet has the full 4 hours. Reads only. */
export function excuseHoursLeftIn(owner: RequestOwner, month: string): number {
  const b = loadRequests().excuseBalances.find(x => isOwnRecord(x, owner) && x.month === month);
  return b ? b.totalHours - b.usedHours - b.autoDeductedHours : 4;
}

/** Auto-deduct delay minutes from excuse balance. */
export function autoDeductDelay(owner: RequestOwner, delayMinutes: number): number {
  const store = loadRequests();
  const balance = getExcuseBalance(owner);
  const delayHours = delayMinutes / 60;
  const remaining = getRemainingExcuseHours(owner);
  const deductHours = Math.min(delayHours, remaining);

  if (deductHours > 0) {
    const updated = store.excuseBalances.map((b) =>
      isOwnRecord(b, owner) && b.month === balance.month
        ? { ...b, autoDeductedHours: b.autoDeductedHours + deductHours }
        : b
    );
    save({ ...store, excuseBalances: updated });
    return deductHours;
  }
  return 0;
}

export function pendingCount() {
  const { visits, excuses } = loadRequests();
  return visits.filter((r) => r.status === "pending").length + excuses.filter((r) => r.status === "pending").length;
}

/** Runs the callback when requests change in this tab or another tab. Returns an unsubscribe function. */
export function onRequestsChanged(callback: () => void) {
  const onStorage = (event: StorageEvent) => { if (event.key === key) callback(); };
  window.addEventListener(changed, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(changed, callback);
    window.removeEventListener("storage", onStorage);
  };
}
