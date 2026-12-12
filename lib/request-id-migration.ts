// One-time repair for request ids that collided.
//
// Before Phase 5b, `addVisit` / `addExcuse` built ids from `Date.now()`, so records created in
// the same millisecond (the demo seed does this) share an id. Every write that matches by id
// then hits all of them. This migration gives each duplicate after the first a fresh id and
// points the records that refer to it at the new id:
//   - attendance stamps (`meetingId` in `opshub-demo-attendance-YYYY-MM-DD`), matched to the
//     right visit by day, zone and project;
//   - notification read state (`visit-<id>` / `excuse-<id>` in `opshub_notif_read_<employeeId>`):
//     a read duplicate stays read under its new id.
// Records are only renamed, never dropped. Audit entries do not store request ids, and the
// live-location relay is in server memory (90 s stale threshold), so neither needs a rewrite.
// Runs once per browser, behind `REQUEST_IDS_MIGRATION_FLAG`.

import type { ExcuseRequest, VisitRequest } from "./requests-store";

export const REQUEST_IDS_MIGRATION_FLAG = "opshub_request_ids_migrated_v1";

// Old per-day keys and, since Phase 6e, per-person keys (`opshub-demo-attendance:<employeeId>:<date>`).
const ATTENDANCE_KEY = /^opshub-demo-attendance(?:-|:[^:]+:)(\d{4}-\d{2}-\d{2})$/;
const NOTIF_READ_PREFIX = "opshub_notif_read_";

export type IdRename<T> = { oldId: string; newId: string; record: T };

/** The storage calls the migration needs (window.localStorage, or a fake in tests). */
export type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "key" | "length">;

/**
 * Keeps the first record with each id and gives every later duplicate a new id from `makeId`.
 * New ids never clash with an existing id. Order and every other field are unchanged.
 * `scopeOf` limits "duplicate" to records in the same scope (for stores that match records
 * by a compound key such as employee + id); without it ids must be unique across the list.
 */
export function dedupeIds<T extends { id: string }>(
  records: T[],
  makeId: () => string,
  scopeOf?: (record: T) => string,
): { records: T[]; renames: IdRename<T>[] } {
  const taken = new Set(records.map((r) => r.id));
  const kept = new Set<string>();
  const renames: IdRename<T>[] = [];
  const out = records.map((r) => {
    const k = scopeOf ? `${scopeOf(r)}\u0000${r.id}` : r.id;
    if (!kept.has(k)) {
      kept.add(k);
      return r;
    }
    let id = makeId();
    while (taken.has(id)) id = makeId();
    taken.add(id);
    const next = { ...r, id };
    renames.push({ oldId: r.id, newId: id, record: next });
    return next;
  });
  return { records: out, renames };
}

type StampRef = { meetingId?: string; meetingZone?: string; projectName?: string };

/**
 * Which visit an attendance stamp meant, when several visits shared its `meetingId`.
 * `group` is every visit (after renaming) that had that id. Returns the id to store, or
 * `undefined` to leave the stamp unchanged (no unique match, or it already points right).
 */
export function resolveStampMeetingId(stamp: StampRef, day: string, group: VisitRequest[]): string | undefined {
  if (!stamp.meetingId || group.length < 2) return undefined;
  const matches = group.filter((v) =>
    v.date === day
    && (stamp.meetingZone === undefined || v.zone === stamp.meetingZone)
    && (stamp.projectName === undefined || v.projectName === stamp.projectName),
  );
  if (matches.length !== 1) return undefined;
  return matches[0].id === stamp.meetingId ? undefined : matches[0].id;
}

/** Adds `<prefix>-<newId>` to a read-id list for every renamed record whose old id was read. */
export function remapReadIds(
  readIds: string[],
  renames: { prefix: "visit" | "excuse"; oldId: string; newId: string }[],
): string[] {
  const set = new Set(readIds);
  const before = set.size;
  for (const r of renames) {
    if (set.has(`${r.prefix}-${r.oldId}`)) set.add(`${r.prefix}-${r.newId}`);
  }
  return set.size === before ? readIds : [...set];
}

export type RequestIdMigrationResult = {
  visitRenames: IdRename<VisitRequest>[];
  excuseRenames: IdRename<ExcuseRequest>[];
  stampsUpdated: number;
};

type RawStore = { visits?: VisitRequest[]; excuses?: ExcuseRequest[]; [k: string]: unknown };

/**
 * Runs the repair once. Returns `null` when it already ran (flag set). The flag is written
 * last, so a failure part-way leaves it unset and the next load tries again. Repeating is
 * safe because only duplicates are renamed; a reference not yet updated keeps pointing at
 * the first record with its id, exactly as it did before the repair.
 */
export function migrateDuplicateRequestIds(
  storage: KeyValueStorage,
  storeKey: string,
  makeId: (kind: "visit" | "excuse") => string,
): RequestIdMigrationResult | null {
  if (storage.getItem(REQUEST_IDS_MIGRATION_FLAG)) return null;
  const result: RequestIdMigrationResult = { visitRenames: [], excuseRenames: [], stampsUpdated: 0 };

  const raw = storage.getItem(storeKey);
  if (raw) {
    const parsed = JSON.parse(raw) as RawStore;
    const visits = Array.isArray(parsed.visits) ? parsed.visits : [];
    const excuses = Array.isArray(parsed.excuses) ? parsed.excuses : [];
    const v = dedupeIds(visits, () => makeId("visit"));
    const e = dedupeIds(excuses, () => makeId("excuse"));
    result.visitRenames = v.renames;
    result.excuseRenames = e.renames;

    if (v.renames.length || e.renames.length) {
      storage.setItem(storeKey, JSON.stringify({ ...parsed, visits: v.records, excuses: e.records }));

      // Every visit that had a duplicated id, grouped by that original id.
      const groups = new Map<string, VisitRequest[]>();
      const dupIds = new Set(v.renames.map((r) => r.oldId));
      v.records.forEach((rec, i) => {
        const original = visits[i].id;
        if (dupIds.has(original)) groups.set(original, [...(groups.get(original) ?? []), rec]);
      });

      const keys: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k) keys.push(k);
      }

      for (const k of keys) {
        const day = ATTENDANCE_KEY.exec(k)?.[1];
        if (day && groups.size) {
          const record = JSON.parse(storage.getItem(k) ?? "{}") as Record<string, StampRef | unknown>;
          let touched = false;
          for (const slot of ["checkIn", "checkOut"] as const) {
            const stamp = record[slot] as StampRef | undefined;
            const group = stamp?.meetingId ? groups.get(stamp.meetingId) : undefined;
            const next = stamp && group ? resolveStampMeetingId(stamp, day, group) : undefined;
            if (stamp && next) {
              record[slot] = { ...stamp, meetingId: next };
              touched = true;
              result.stampsUpdated++;
            }
          }
          if (touched) storage.setItem(k, JSON.stringify(record));
        }

        if (k.startsWith(NOTIF_READ_PREFIX)) {
          const ids = JSON.parse(storage.getItem(k) ?? "[]") as unknown;
          if (Array.isArray(ids)) {
            const next = remapReadIds(ids as string[], [
              ...v.renames.map((r) => ({ prefix: "visit" as const, oldId: r.oldId, newId: r.newId })),
              ...e.renames.map((r) => ({ prefix: "excuse" as const, oldId: r.oldId, newId: r.newId })),
            ]);
            if (next !== ids) storage.setItem(k, JSON.stringify(next));
          }
        }
      }
    }
  }

  storage.setItem(REQUEST_IDS_MIGRATION_FLAG, new Date().toISOString());
  return result;
}
