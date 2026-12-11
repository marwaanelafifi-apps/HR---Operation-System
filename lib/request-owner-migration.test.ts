import { describe, expect, it } from "vitest";
import {
  OWNER_STORE_KEYS, REQUEST_OWNER_MIGRATION_FLAG, REQUEST_OWNER_UNMATCHED_KEY, assignOwnerIds, isOwnRecord, loadUnmatchedOwners,
  matchEmployee, migrateRequestOwners,
} from "./request-owner-migration";

const people = [
  { id: "ahmed-khalil", name: "Ahmed Khalil" },
  { id: "nour-adel", name: "Nour Adel" },
  { id: "sara-1", name: "Sara Adel" },
  { id: "sara-2", name: "Sara Adel" },
];

function memoryStorage(init: Record<string, string> = {}) {
  const data = new Map(Object.entries(init));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v); },
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() { return data.size; },
    dump: (k: string) => JSON.parse(data.get(k) ?? "null"),
  };
}

describe("matchEmployee", () => {
  it("matches one person, ignoring case and spacing", () => {
    expect(matchEmployee("  ahmed   KHALIL ", people)).toEqual({ id: "ahmed-khalil" });
  });
  it("reports no match and several matches", () => {
    expect(matchEmployee("Mona Zaki", people)).toEqual({ reason: "no match" });
    expect(matchEmployee("Sara Adel", people)).toEqual({ reason: "several matches" });
  });
});

describe("assignOwnerIds", () => {
  it("fills ids, keeps existing ids and never drops a record", () => {
    const recs = [
      { id: "a", employeeName: "Ahmed Khalil" },
      { id: "b", employeeName: "Ghost Person" },
      { id: "c", employeeName: "Someone", employeeId: "kept" },
    ];
    const r = assignOwnerIds(recs, people, "excuses", x => x.id);
    expect(r.records).toHaveLength(3);
    expect(r.records.map(x => x.employeeId)).toEqual(["ahmed-khalil", undefined, "kept"]);
    expect(r.matched).toBe(1);
    expect(r.unmatched).toEqual([{ store: "excuses", ref: "b", employeeName: "Ghost Person", reason: "no match" }]);
  });
});

describe("isOwnRecord", () => {
  const me = { employeeId: "ahmed-khalil", employeeName: "Ahmed Khalil" };
  it("uses the id when the record has one", () => {
    expect(isOwnRecord({ employeeId: "ahmed-khalil", employeeName: "Renamed" }, me)).toBe(true);
    expect(isOwnRecord({ employeeId: "other", employeeName: "Ahmed Khalil" }, me)).toBe(false);
  });
  it("falls back to the name for legacy records", () => {
    expect(isOwnRecord({ employeeName: "ahmed khalil" }, me)).toBe(true);
    expect(isOwnRecord({ employeeName: "Nour Adel" }, me)).toBe(false);
  });
});

describe("migrateRequestOwners", () => {
  const requests = {
    visits: [{ id: "v1", employeeName: "Ahmed Khalil" }],
    excuses: [
      { id: "e1", employeeName: "Ahmed Khalil" },
      { id: "e2", employeeName: "Sara Adel" },
    ],
    excuseBalances: [{ employeeName: "Nour Adel", month: "2026-12" }],
  };
  const hr = { vacations: [{ id: "vac", employeeId: "nour-adel" }], letters: [{ id: "l1", employeeName: "Nour Adel" }, { id: "l2", employeeName: "Gone" }] };

  it("fills ids in both stores, reports what it could not match and sets the flag", () => {
    const s = memoryStorage({ [OWNER_STORE_KEYS.requests]: JSON.stringify(requests), [OWNER_STORE_KEYS.hrRequests]: JSON.stringify(hr) });
    const unmatched = migrateRequestOwners(s, people);
    expect(unmatched?.map(u => u.ref)).toEqual(["e2", "l2"]);
    const req = s.dump(OWNER_STORE_KEYS.requests);
    expect(req.excuses.map((e: { employeeId?: string }) => e.employeeId)).toEqual(["ahmed-khalil", undefined]);
    expect(req.excuseBalances[0].employeeId).toBe("nour-adel");
    expect(req.visits).toEqual(requests.visits); // untouched
    const h = s.dump(OWNER_STORE_KEYS.hrRequests);
    expect(h.letters).toHaveLength(2);
    expect(h.letters[0].employeeId).toBe("nour-adel");
    expect(h.vacations).toEqual(hr.vacations);
    expect(s.getItem(REQUEST_OWNER_MIGRATION_FLAG)).toBeTruthy();
    expect(loadUnmatchedOwners(s)).toHaveLength(2);
  });

  it("runs once", () => {
    const s = memoryStorage({ [OWNER_STORE_KEYS.requests]: JSON.stringify(requests) });
    expect(migrateRequestOwners(s, people)).not.toBeNull();
    expect(migrateRequestOwners(s, people)).toBeNull();
  });

  it("handles empty storage and keeps an empty report", () => {
    const s = memoryStorage();
    expect(migrateRequestOwners(s, people)).toEqual([]);
    expect(s.getItem(REQUEST_OWNER_UNMATCHED_KEY)).toBe("[]");
  });
});
