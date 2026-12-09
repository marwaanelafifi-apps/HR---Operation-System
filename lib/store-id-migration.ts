// One-time repair for record ids that collided in the remaining stores.
//
// Until Phase 6a these stores built ids from `Date.now()`, so two records created in the same
// millisecond share an id and every write that matches by id hits both:
//   - vacations / letters        `opshub_hr_requests_v1`         (`vac-`, `letter-`)
//   - announcements              `opshub_announcements_v1`       (`ann-`)
//   - departments                `opshub_departments_v1`         (`dept-`)
//   - chat conversations         `opshub_chat_conversations_v1`  (`grp-`)
//   - employee documents         `opshub_employee_docs_v1`       (`doc-custom-`, per employee)
// Meeting zones also used `Date.now()`, but they live in component state only (never stored),
// so there is nothing to repair.
//
// Same pattern as `opshub_request_ids_migrated_v1` (lib/request-id-migration.ts): the first
// record with an id keeps it, every later duplicate gets a fresh id, nothing is dropped.
// References:
//   - an announcement's `departmentId` keeps pointing at the department that kept the id, which
//     is the one `find()` already resolved it to, so it is left unchanged;
//   - a renamed chat group gets a copy of the message thread it showed before (both groups read
//     the same `opshub_chat_messages_v1_<id>` key, so it cannot be split by owner), with each
//     message's `conversationId` set to the new id;
//   - documents are matched by employee + id, so only duplicates within one employee are renamed;
//   - vacations, letters and announcements are not referenced by id anywhere else.
// Runs once per browser, behind `STORE_IDS_MIGRATION_FLAG`; the flag is written last.

import { uid } from "./ids";
import { dedupeIds, type IdRename, type KeyValueStorage } from "./request-id-migration";

export const STORE_IDS_MIGRATION_FLAG = "opshub_store_ids_migrated_v1";

export const STORE_KEYS = {
  hrRequests: "opshub_hr_requests_v1",
  announcements: "opshub_announcements_v1",
  departments: "opshub_departments_v1",
  conversations: "opshub_chat_conversations_v1",
  employeeDocs: "opshub_employee_docs_v1",
} as const;

const chatMessagesKey = (conversationId: string) => `opshub_chat_messages_v1_${conversationId}`;

type WithId = { id: string; [k: string]: unknown };

export type StoreIdMigrationResult = {
  vacations: IdRename<WithId>[];
  letters: IdRename<WithId>[];
  announcements: IdRename<WithId>[];
  departments: IdRename<WithId>[];
  conversations: IdRename<WithId>[];
  employeeDocs: IdRename<WithId>[];
};

function readJson(storage: KeyValueStorage, key: string): unknown {
  const raw = storage.getItem(key);
  return raw ? (JSON.parse(raw) as unknown) : undefined;
}

function asRecords(v: unknown): WithId[] {
  return Array.isArray(v) ? (v as WithId[]) : [];
}

/** Dedupes a top-level array store in place; returns the renames. */
function repairArray(
  storage: KeyValueStorage,
  key: string,
  makeId: () => string,
  scopeOf?: (r: WithId) => string,
): IdRename<WithId>[] {
  const list = readJson(storage, key);
  if (!Array.isArray(list)) return [];
  const { records, renames } = dedupeIds(asRecords(list), makeId, scopeOf);
  if (renames.length) storage.setItem(key, JSON.stringify(records));
  return renames;
}

/**
 * Runs the repair once. Returns `null` when it already ran. A failure part-way leaves the flag
 * unset, and repeating is safe: only remaining duplicates are renamed.
 */
export function migrateDuplicateStoreIds(
  storage: KeyValueStorage,
  makeId: (prefix: string) => string = uid,
): StoreIdMigrationResult | null {
  if (storage.getItem(STORE_IDS_MIGRATION_FLAG)) return null;
  const result: StoreIdMigrationResult = {
    vacations: [], letters: [], announcements: [], departments: [], conversations: [], employeeDocs: [],
  };

  // Vacations and letters share one object store.
  const hr = readJson(storage, STORE_KEYS.hrRequests);
  if (hr && typeof hr === "object" && !Array.isArray(hr)) {
    const store = hr as Record<string, unknown>;
    const v = dedupeIds(asRecords(store.vacations), () => makeId("vac"));
    const l = dedupeIds(asRecords(store.letters), () => makeId("letter"));
    result.vacations = v.renames;
    result.letters = l.renames;
    if (v.renames.length || l.renames.length) {
      storage.setItem(STORE_KEYS.hrRequests, JSON.stringify({
        ...store,
        ...(Array.isArray(store.vacations) ? { vacations: v.records } : {}),
        ...(Array.isArray(store.letters) ? { letters: l.records } : {}),
      }));
    }
  }

  result.announcements = repairArray(storage, STORE_KEYS.announcements, () => makeId("ann"));
  result.departments = repairArray(storage, STORE_KEYS.departments, () => makeId("dept"));
  result.employeeDocs = repairArray(
    storage, STORE_KEYS.employeeDocs, () => makeId("doc-custom"), (d) => String(d.employeeId ?? ""),
  );

  result.conversations = repairArray(
    storage, STORE_KEYS.conversations,
    () => makeId("grp"),
  );
  for (const r of result.conversations) {
    const thread = readJson(storage, chatMessagesKey(r.oldId));
    if (Array.isArray(thread)) {
      const copy = asRecords(thread).map((m) => ({ ...m, conversationId: r.newId }));
      storage.setItem(chatMessagesKey(r.newId), JSON.stringify(copy));
    }
  }

  storage.setItem(STORE_IDS_MIGRATION_FLAG, new Date().toISOString());
  return result;
}

let repaired = false;

/** Called by each affected store before it reads; the repair itself runs once per browser. */
export function repairStoreIds(): void {
  if (repaired || typeof window === "undefined") return;
  repaired = true;
  try {
    migrateDuplicateStoreIds(window.localStorage);
  } catch { /* storage unavailable or unreadable: retried on the next page load */ }
}
