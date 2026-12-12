// Shared attendance localStorage helpers — used by Attendance, Meetings, Finance and the profile.

import { loadIdentity } from "./identity-store";

export type AttendanceStamp = {
  at: string;
  /** Who stamped (Phase 6d). Records are kept per day on this device, so older stamps carry no person. */
  employeeId?: string;
  distance: number | null;
  accuracy?: number | null;
  waived: boolean;
  kind?: "office" | "field";
  meetingId?: string;
  meetingZone?: string;
  projectName?: string;
  lat?: number;
  lng?: number;
};

/** `lateChoice` / `earlyChoice`: "deduct" once the person accepted the deduction for that window (Phase 6e). */
export type DayRecord = {
  checkIn?: AttendanceStamp;
  checkOut?: AttendanceStamp;
  deductionNote?: string;
  earlyNote?: string;
  lateChoice?: "deduct";
  earlyChoice?: "deduct";
};

export const ATTENDANCE_CHANGED = "opshub-attendance-changed";

// Storage (Phase 6e, A3): one record per person per day, `opshub-demo-attendance:<employeeId>:<YYYY-MM-DD>`,
// so two people on one browser never overwrite each other. The old per-day key
// `opshub-demo-attendance-<YYYY-MM-DD>` now holds only stamps that name nobody (made before Phase 6d);
// they stay unattributed. A call without an employee id means the signed-in person (the frozen Home
// dashboard relies on that).

const LEGACY_PREFIX = "opshub-demo-attendance-";
const LEGACY_KEY = /^opshub-demo-attendance-(\d{4}-\d{2}-\d{2})$/;
export const ATTENDANCE_PER_PERSON_FLAG = "opshub_attendance_per_person_v1";

const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** Old per-day key: since Phase 6e only stamps that name nobody live here. */
export function attendanceDayKey(dateStr?: string): string {
  return `${LEGACY_PREFIX}${dateStr ?? todayStr()}`;
}

export function attendancePersonKey(employeeId: string, dateStr?: string): string {
  return `opshub-demo-attendance:${employeeId}:${dateStr ?? todayStr()}`;
}

function currentEmployeeId(): string {
  try { return loadIdentity().employeeId; } catch { return ""; }
}

function readJSON(key: string): DayRecord {
  try { return JSON.parse(window.localStorage.getItem(key) ?? "{}") as DayRecord; } catch { return {}; }
}

/** Stamps on this device that name nobody (old records), for one day. */
export function readUnattributedRecord(dateStr?: string): DayRecord {
  const r = readJSON(attendanceDayKey(dateStr));
  const out: DayRecord = {};
  if (r.checkIn && !r.checkIn.employeeId) { out.checkIn = r.checkIn; if (r.deductionNote) out.deductionNote = r.deductionNote; }
  if (r.checkOut && !r.checkOut.employeeId) { out.checkOut = r.checkOut; if (r.earlyNote) out.earlyNote = r.earlyNote; }
  return out;
}

/** Only this person's own record (Finance). */
export function readPersonRecord(employeeId: string, dateStr?: string): DayRecord {
  migrateAttendanceOnce();
  return employeeId ? readJSON(attendancePersonKey(employeeId, dateStr)) : {};
}

/**
 * The person's own page: their record, with old stamps that name nobody filling a missing check-in or
 * check-out (they were made on this device before stamps carried a name).
 */
export function readAttendanceRecord(dateStr?: string, employeeId: string = currentEmployeeId()): DayRecord {
  const own = readPersonRecord(employeeId, dateStr);
  const old = readUnattributedRecord(dateStr);
  return {
    ...own,
    ...(!own.checkIn && old.checkIn ? { checkIn: old.checkIn, ...(old.deductionNote && !own.deductionNote ? { deductionNote: old.deductionNote } : {}) } : {}),
    ...(!own.checkOut && old.checkOut ? { checkOut: old.checkOut, ...(old.earlyNote && !own.earlyNote ? { earlyNote: old.earlyNote } : {}) } : {}),
  };
}

/**
 * Saves the person's record. A stamp that names nobody (an old one shown on the own page) is never
 * moved into the person's record: it stays where it was, unattributed.
 */
export function writeAttendanceRecord(record: DayRecord, dateStr?: string, employeeId: string = currentEmployeeId()) {
  if (!employeeId) return;
  const own: DayRecord = { ...record };
  if (own.checkIn && !own.checkIn.employeeId) delete own.checkIn;
  if (own.checkOut && !own.checkOut.employeeId) delete own.checkOut;
  const key = attendancePersonKey(employeeId, dateStr);
  try {
    if (Object.keys(own).length) window.localStorage.setItem(key, JSON.stringify(own));
    else window.localStorage.removeItem(key);
  } catch { /* storage unavailable */ }
  window.dispatchEvent(new Event(ATTENDANCE_CHANGED));
}

function monthDates(year: number, month: number): string[] {
  const days = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: days }, (_, i) => `${year}-${String(month + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`);
}

/** One person's records for a month (Finance: only stamps made by them). */
export function loadPersonMonth(employeeId: string, year: number, month: number): Record<number, DayRecord> {
  const out: Record<number, DayRecord> = {};
  monthDates(year, month).forEach((ds, i) => { out[i + 1] = readPersonRecord(employeeId, ds); });
  return out;
}

/** The own page's month: the person's records plus old stamps that name nobody. */
export function loadOwnMonth(employeeId: string, year: number, month: number): Record<number, DayRecord> {
  const out: Record<number, DayRecord> = {};
  monthDates(year, month).forEach((ds, i) => { out[i + 1] = readAttendanceRecord(ds, employeeId); });
  return out;
}

/** Old stamps that name nobody, for a month (Finance shows them as "No record" for everyone). */
export function loadUnattributedMonth(year: number, month: number): Record<number, DayRecord> {
  const out: Record<number, DayRecord> = {};
  monthDates(year, month).forEach((ds, i) => { out[i + 1] = readUnattributedRecord(ds); });
  return out;
}

type KeyedStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

/**
 * One-time move (flag `opshub_attendance_per_person_v1`): each stamp in an old per-day record goes to the
 * record of the person it names (with its note); stamps that name nobody stay in the old key. If the
 * person already has a stamp of that kind for the day, theirs is kept and the old one stays where it was.
 * Returns how many stamps moved.
 */
export function migrateAttendancePerPerson(storage: KeyedStorage): number {
  if (storage.getItem(ATTENDANCE_PER_PERSON_FLAG)) return 0;
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && LEGACY_KEY.test(k)) keys.push(k); }
  let moved = 0;
  for (const k of keys) {
    const ds = LEGACY_KEY.exec(k)![1];
    let rec: DayRecord;
    try { rec = JSON.parse(storage.getItem(k) ?? "{}") as DayRecord; } catch { continue; }
    const rest: DayRecord = { ...rec };
    const parts: [("checkIn" | "checkOut"), ("deductionNote" | "earlyNote")][] = [["checkIn", "deductionNote"], ["checkOut", "earlyNote"]];
    for (const [stampKey, noteKey] of parts) {
      const stamp = rec[stampKey];
      if (!stamp?.employeeId) continue;
      const pk = attendancePersonKey(stamp.employeeId, ds);
      let target: DayRecord = {};
      try { target = JSON.parse(storage.getItem(pk) ?? "{}") as DayRecord; } catch { /* start fresh */ }
      if (target[stampKey]) continue;
      target = { ...target, [stampKey]: stamp, ...(rec[noteKey] ? { [noteKey]: rec[noteKey] } : {}) };
      storage.setItem(pk, JSON.stringify(target));
      delete rest[stampKey];
      delete rest[noteKey];
      moved++;
    }
    if (rest.checkIn || rest.checkOut) storage.setItem(k, JSON.stringify(rest));
    else storage.removeItem(k);
  }
  storage.setItem(ATTENDANCE_PER_PERSON_FLAG, new Date().toISOString());
  return moved;
}

let migrated = false;
function migrateAttendanceOnce() {
  if (migrated || typeof window === "undefined") return;
  migrated = true;
  try { migrateAttendancePerPerson(window.localStorage); } catch { /* retried on the next page load */ }
}

/** Every-day records of the signed-in person on this device (legacy name; prefer loadOwnMonth). */
export function loadMonthRecords(year: number, month: number): Record<number, DayRecord> {
  return loadOwnMonth(currentEmployeeId(), year, month);
}

/** Record a field checkout from a closed outside meeting. Returns false if already checked out. */
export function recordMeetingCheckOut(
  meetingId: string,
  meetingZone: string,
  projectName: string,
  lat?: number,
  lng?: number,
  employeeId?: string,
): boolean {
  const record = readAttendanceRecord(undefined, employeeId ?? currentEmployeeId());
  if (record.checkOut) return false;
  writeAttendanceRecord({
    ...record,
    checkOut: {
      at: new Date().toISOString(),
      distance: null,
      accuracy: null,
      waived: false,
      kind: "field",
      employeeId,
      meetingId,
      meetingZone,
      projectName,
      lat,
      lng,
    },
  }, undefined, employeeId ?? currentEmployeeId());
  return true;
}
