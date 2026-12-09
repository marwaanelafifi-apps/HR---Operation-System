import { describe, expect, it } from "vitest";
import { STORE_IDS_MIGRATION_FLAG, STORE_KEYS, migrateDuplicateStoreIds } from "./store-id-migration";
import { dedupeIds, type KeyValueStorage } from "./request-id-migration";
import { uid } from "./ids";

function memoryStorage(initial: Record<string, unknown> = {}): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, String(v)); },
    key: (i) => [...data.keys()][i] ?? null,
    get length() { return data.size; },
  };
}

const read = <T>(s: { data: Map<string, string> }, k: string): T => JSON.parse(s.data.get(k) ?? "null") as T;

/** Deterministic id factory for assertions. */
function counterIds() {
  let n = 0;
  return (prefix: string) => `${prefix}-new${++n}`;
}

describe("dedupeIds with a scope", () => {
  it("treats the same id in different scopes as distinct", () => {
    const docs = [
      { id: "doc-custom-1", employeeId: "a" },
      { id: "doc-custom-1", employeeId: "b" },
      { id: "doc-custom-1", employeeId: "a" },
    ];
    const { records, renames } = dedupeIds(docs, () => "doc-custom-x", (d) => d.employeeId);
    expect(records.map((d) => d.id)).toEqual(["doc-custom-1", "doc-custom-1", "doc-custom-x"]);
    expect(renames).toHaveLength(1);
    expect(renames[0].record.employeeId).toBe("a");
  });

  it("without a scope still requires globally unique ids", () => {
    const { renames } = dedupeIds([{ id: "x" }, { id: "x" }], () => "y");
    expect(renames).toEqual([{ oldId: "x", newId: "y", record: { id: "y" } }]);
  });
});

describe("migrateDuplicateStoreIds", () => {
  it("renames only duplicates in every store and keeps order and fields", () => {
    const storage = memoryStorage({
      [STORE_KEYS.hrRequests]: {
        vacations: [{ id: "vac-1", days: 2 }, { id: "vac-1", days: 3 }, { id: "vac-2", days: 1 }],
        letters: [{ id: "letter-9", purpose: "Bank" }, { id: "letter-9", purpose: "Visa" }],
      },
      [STORE_KEYS.announcements]: [{ id: "ann-5", title: "A" }, { id: "ann-5", title: "B" }],
      [STORE_KEYS.departments]: [{ id: "dept-7", name: "One", memberIds: [] }, { id: "dept-7", name: "Two", memberIds: ["x"] }],
      [STORE_KEYS.employeeDocs]: [
        { id: "doc-custom-3", employeeId: "e1", name: "Passport" },
        { id: "doc-custom-3", employeeId: "e2", name: "Visa" },
        { id: "doc-custom-3", employeeId: "e1", name: "Licence" },
      ],
    });
    const res = migrateDuplicateStoreIds(storage, counterIds());
    expect(res).not.toBeNull();

    const hr = read<{ vacations: { id: string; days: number }[]; letters: { id: string; purpose: string }[] }>(storage, STORE_KEYS.hrRequests);
    expect(hr.vacations).toEqual([{ id: "vac-1", days: 2 }, { id: "vac-new1", days: 3 }, { id: "vac-2", days: 1 }]);
    expect(hr.letters).toEqual([{ id: "letter-9", purpose: "Bank" }, { id: "letter-new2", purpose: "Visa" }]);

    expect(read<{ id: string }[]>(storage, STORE_KEYS.announcements).map((a) => a.id)).toEqual(["ann-5", "ann-new3"]);
    expect(read<{ id: string; name: string }[]>(storage, STORE_KEYS.departments))
      .toEqual([{ id: "dept-7", name: "One", memberIds: [] }, { id: "dept-new4", name: "Two", memberIds: ["x"] }]);
    expect(read<{ id: string; name: string }[]>(storage, STORE_KEYS.employeeDocs).map((d) => `${d.name}:${d.id}`))
      .toEqual(["Passport:doc-custom-3", "Visa:doc-custom-3", "Licence:doc-custom-new5"]);
    expect(storage.data.get(STORE_IDS_MIGRATION_FLAG)).toBeTruthy();
  });

  it("gives a renamed chat group a copy of the thread it showed, under its new id", () => {
    const thread = [{ id: "msg-1", conversationId: "grp-1", text: "hi", readBy: ["a"] }];
    const storage = memoryStorage({
      [STORE_KEYS.conversations]: [
        { id: "grp-1", kind: "group", name: "Sales" },
        { id: "grp-1", kind: "group", name: "Ops" },
        { id: "dm-a-b", kind: "direct", name: "" },
      ],
      "opshub_chat_messages_v1_grp-1": thread,
    });
    const res = migrateDuplicateStoreIds(storage, counterIds());
    expect(res?.conversations.map((r) => r.newId)).toEqual(["grp-new1"]);

    const convs = read<{ id: string; name: string }[]>(storage, STORE_KEYS.conversations);
    expect(convs.map((c) => `${c.name}:${c.id}`)).toEqual(["Sales:grp-1", "Ops:grp-new1", ":dm-a-b"]);
    // The original thread is untouched; the renamed group gets the same messages under its id.
    expect(read(storage, "opshub_chat_messages_v1_grp-1")).toEqual(thread);
    expect(read(storage, "opshub_chat_messages_v1_grp-new1"))
      .toEqual([{ id: "msg-1", conversationId: "grp-new1", text: "hi", readBy: ["a"] }]);
  });

  it("leaves an announcement's departmentId on the department that kept the id", () => {
    const anns = [{ id: "ann-1", audience: "department", departmentId: "dept-7" }];
    const storage = memoryStorage({
      [STORE_KEYS.departments]: [{ id: "dept-7", name: "One" }, { id: "dept-7", name: "Two" }],
      [STORE_KEYS.announcements]: anns,
    });
    migrateDuplicateStoreIds(storage, counterIds());
    expect(read(storage, STORE_KEYS.announcements)).toEqual(anns);
    expect(read<{ id: string; name: string }[]>(storage, STORE_KEYS.departments)[0]).toEqual({ id: "dept-7", name: "One" });
  });

  it("writes nothing but the flag when there are no duplicates or no stores", () => {
    const hr = JSON.stringify({ vacations: [{ id: "vac-1" }], letters: [] });
    const storage = memoryStorage({ [STORE_KEYS.hrRequests]: hr });
    const res = migrateDuplicateStoreIds(storage, counterIds());
    expect(Object.values(res ?? {}).every((r) => r.length === 0)).toBe(true);
    expect(storage.data.get(STORE_KEYS.hrRequests)).toBe(hr);
    expect([...storage.data.keys()].sort()).toEqual([STORE_IDS_MIGRATION_FLAG, STORE_KEYS.hrRequests].sort());
  });

  it("runs once: returns null and changes nothing when the flag is set", () => {
    const anns = JSON.stringify([{ id: "ann-1" }, { id: "ann-1" }]);
    const storage = memoryStorage({ [STORE_IDS_MIGRATION_FLAG]: "2026-12-09", [STORE_KEYS.announcements]: anns });
    expect(migrateDuplicateStoreIds(storage, counterIds())).toBeNull();
    expect(storage.data.get(STORE_KEYS.announcements)).toBe(anns);
  });

  it("is safe to repeat after a partial run, and new uid() ids never clash", () => {
    const storage = memoryStorage({ [STORE_KEYS.announcements]: [{ id: "ann-1" }, { id: "ann-1" }, { id: "ann-1" }] });
    migrateDuplicateStoreIds(storage);
    storage.data.delete(STORE_IDS_MIGRATION_FLAG);
    const again = migrateDuplicateStoreIds(storage);
    expect(again?.announcements).toEqual([]);
    const ids = read<{ id: string }[]>(storage, STORE_KEYS.announcements).map((a) => a.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids.slice(1).every((id) => /^ann-\d+-[0-9a-z]+$/.test(id))).toBe(true);
  });

  it("uid() gives distinct ids in the same millisecond (the bug being repaired)", () => {
    const ids = Array.from({ length: 200 }, () => uid("vac"));
    expect(new Set(ids).size).toBe(200);
  });
});
