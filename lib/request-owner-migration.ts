// Excuses, HR letters and excuse balances were keyed by the person's name. Two people with the
// same name shared their requests, and a rename orphaned them. From Phase 6d every new record
// carries `employeeId`, and this one-time migration fills it in on existing records:
//   - excuses, excuseBalances  `opshub-demo-requests-v1`
//   - letters                  `opshub_hr_requests_v1`
// A record is matched to the one employee whose name equals its `employeeName` (case and spacing
// ignored). No match, or two employees with that name: the record is left as it is (nothing is
// dropped) and reported under `REQUEST_OWNER_UNMATCHED_KEY`, shown in HR › Approvals.
// Readers use `isOwnRecord`: the id when the record has one, else the name (legacy fallback).
// Runs once per browser, behind `REQUEST_OWNER_MIGRATION_FLAG`; the flag is written last.

import type { KeyValueStorage } from "./request-id-migration";

export const REQUEST_OWNER_MIGRATION_FLAG = "opshub_request_owner_ids_v1";
export const REQUEST_OWNER_UNMATCHED_KEY = "opshub_request_owner_unmatched_v1";

export const OWNER_STORE_KEYS = {
  requests: "opshub-demo-requests-v1",
  hrRequests: "opshub_hr_requests_v1",
} as const;

export type OwnedRecord = { employeeName: string; employeeId?: string };
export type Person = { id: string; name: string };
export type UnmatchedRecord = { store: "excuses" | "excuseBalances" | "letters"; ref: string; employeeName: string; reason: "no match" | "several matches" };

export const normName = (n: string) => n.trim().replace(/\s+/g, " ").toLowerCase();

/** The one employee with this name, or why there is none. */
export function matchEmployee(name: string, people: readonly Person[]): { id: string } | { reason: UnmatchedRecord["reason"] } {
  const hits = people.filter(p => normName(p.name) === normName(name));
  if (hits.length === 1) return { id: hits[0].id };
  return { reason: hits.length === 0 ? "no match" : "several matches" };
}

/** Fills `employeeId` where it is missing and the name matches one person. Never drops a record. */
export function assignOwnerIds<T extends OwnedRecord>(
  records: readonly T[], people: readonly Person[], store: UnmatchedRecord["store"], refOf: (r: T) => string,
): { records: T[]; unmatched: UnmatchedRecord[]; matched: number } {
  const unmatched: UnmatchedRecord[] = [];
  let matched = 0;
  const out = records.map(r => {
    if (r.employeeId) return r;
    const m = matchEmployee(r.employeeName ?? "", people);
    if ("id" in m) { matched += 1; return { ...r, employeeId: m.id }; }
    unmatched.push({ store, ref: refOf(r), employeeName: r.employeeName ?? "", reason: m.reason });
    return r;
  });
  return { records: out, unmatched, matched };
}

/** Is this record the person's own? By id when the record has one; legacy records by name. */
export function isOwnRecord(r: OwnedRecord, me: { employeeId: string; employeeName: string }): boolean {
  if (r.employeeId) return r.employeeId === me.employeeId;
  return normName(r.employeeName ?? "") === normName(me.employeeName);
}

type Rec = OwnedRecord & { id?: string; month?: string; [k: string]: unknown };

function readObj(storage: KeyValueStorage, key: string): Record<string, unknown> | null {
  const raw = storage.getItem(key);
  if (!raw) return null;
  const v = JSON.parse(raw) as unknown;
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

const asRecs = (v: unknown): Rec[] => (Array.isArray(v) ? (v as Rec[]) : []);

/**
 * Runs the migration once. Returns `null` when it already ran, else what could not be matched.
 * A failure part-way leaves the flag unset; repeating is safe (records with an id are skipped).
 */
export function migrateRequestOwners(storage: KeyValueStorage, people: readonly Person[]): UnmatchedRecord[] | null {
  if (storage.getItem(REQUEST_OWNER_MIGRATION_FLAG)) return null;
  const unmatched: UnmatchedRecord[] = [];

  const req = readObj(storage, OWNER_STORE_KEYS.requests);
  if (req) {
    const ex = assignOwnerIds(asRecs(req.excuses), people, "excuses", r => String(r.id ?? ""));
    const bal = assignOwnerIds(asRecs(req.excuseBalances), people, "excuseBalances", r => `${r.employeeName} · ${String(r.month ?? "")}`);
    unmatched.push(...ex.unmatched, ...bal.unmatched);
    if (ex.matched || bal.matched) {
      storage.setItem(OWNER_STORE_KEYS.requests, JSON.stringify({
        ...req,
        ...(Array.isArray(req.excuses) ? { excuses: ex.records } : {}),
        ...(Array.isArray(req.excuseBalances) ? { excuseBalances: bal.records } : {}),
      }));
    }
  }

  const hr = readObj(storage, OWNER_STORE_KEYS.hrRequests);
  if (hr) {
    const lt = assignOwnerIds(asRecs(hr.letters), people, "letters", r => String(r.id ?? ""));
    unmatched.push(...lt.unmatched);
    if (lt.matched) storage.setItem(OWNER_STORE_KEYS.hrRequests, JSON.stringify({ ...hr, letters: lt.records }));
  }

  storage.setItem(REQUEST_OWNER_UNMATCHED_KEY, JSON.stringify(unmatched));
  storage.setItem(REQUEST_OWNER_MIGRATION_FLAG, new Date().toISOString());
  return unmatched;
}

/** What the migration could not match (empty before it ran or when everything matched). */
export function loadUnmatchedOwners(storage: KeyValueStorage): UnmatchedRecord[] {
  try {
    const raw = storage.getItem(REQUEST_OWNER_UNMATCHED_KEY);
    const v = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(v) ? (v as UnmatchedRecord[]) : [];
  } catch { return []; }
}
