import { describe, expect, it } from "vitest";
import {
  REQUEST_IDS_MIGRATION_FLAG,
  dedupeIds,
  migrateDuplicateRequestIds,
  remapReadIds,
  resolveStampMeetingId,
  type KeyValueStorage,
} from "./request-id-migration";
import type { ExcuseRequest, VisitRequest } from "./requests-store";
import { uid } from "./ids";

const STORE = "opshub-demo-requests-v1";

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, String(v)); },
    key: (i) => [...data.keys()][i] ?? null,
    get length() { return data.size; },
  };
}

function visit(p: Partial<VisitRequest>): VisitRequest {
  return {
    id: "omr-1", employeeName: "Ahmed Khalil", employeeRole: "Broker", clientName: "Client",
    clientNumber: "0100", date: "2026-12-08", time: "11:00", zone: "New Capital",
    projectName: "Midtown", meetingLocation: "", notes: "", status: "pending", submittedAt: "", ...p,
  };
}

function excuse(p: Partial<ExcuseRequest>): ExcuseRequest {
  return { id: "exc-1", employeeName: "Nour Adel", date: "2026-12-08", slot: "Morning", reason: "", status: "pending", submittedAt: "", hoursUsed: 1, ...p };
}

/** The shape the demo seed produced: three visits added in the same millisecond. */
function collidedStorage() {
  const visits = [
    visit({ id: "omr-1733", clientName: "Tarek Fahim", employeeName: "Nour Adel", date: "2026-12-10", zone: "Mostakbal City", projectName: "Azure" }),
    visit({ id: "omr-1733", clientName: "Noura Elshamy", date: "2026-12-09", zone: "6th of October", projectName: "Riviera" }),
    visit({ id: "omr-1733", clientName: "Walid Elbadry", date: "2026-12-08", zone: "New Capital", projectName: "Midtown", status: "approved" }),
    visit({ id: "omr-001", clientName: "Seed" }),
  ];
  const excuses = [excuse({ id: "exc-9" }), excuse({ id: "exc-9", employeeName: "Adam Wael" }), excuse({ id: "exc-2" })];
  return memoryStorage({
    [STORE]: JSON.stringify({ visits, excuses, excuseBalances: [{ employeeName: "Ahmed Khalil", month: "2026-12" }] }),
    "opshub-demo-attendance-2026-12-08": JSON.stringify({
      checkIn: { at: "x", distance: null, waived: false },
      checkOut: { at: "y", distance: null, waived: false, kind: "field", meetingId: "omr-1733", meetingZone: "New Capital", projectName: "Midtown" },
    }),
    "opshub-demo-attendance-2026-12-09": JSON.stringify({
      checkOut: { at: "z", distance: null, waived: false, kind: "field", meetingId: "omr-1733", meetingZone: "6th of October", projectName: "Riviera" },
    }),
    "opshub_notif_read_ahmed-khalil": JSON.stringify(["visit-omr-1733", "excuse-exc-9", "lead-1"]),
  });
}

const counter = () => { let n = 0; return (kind: "visit" | "excuse") => `${kind === "visit" ? "omr" : "exc"}-new-${++n}`; };

describe("dedupeIds", () => {
  it("keeps the first record with an id and renames the later ones", () => {
    const rows = [{ id: "a", n: 1 }, { id: "a", n: 2 }, { id: "b", n: 3 }, { id: "a", n: 4 }];
    let i = 0;
    const { records, renames } = dedupeIds(rows, () => `fresh-${++i}`);
    expect(records.map((r) => r.id)).toEqual(["a", "fresh-1", "b", "fresh-2"]);
    expect(records.map((r) => r.n)).toEqual([1, 2, 3, 4]);
    expect(renames.map((r) => [r.oldId, r.newId])).toEqual([["a", "fresh-1"], ["a", "fresh-2"]]);
  });

  it("never hands out an id that already exists", () => {
    const ids = ["x", "b"];
    const { records } = dedupeIds([{ id: "a" }, { id: "a" }, { id: "b" }], () => ids.shift() ?? "z");
    expect(records.map((r) => r.id)).toEqual(["a", "x", "b"]);
    const again = dedupeIds([{ id: "a" }, { id: "a" }, { id: "b" }], (() => { const q = ["b", "c"]; return () => q.shift() ?? "d"; })());
    expect(again.records.map((r) => r.id)).toEqual(["a", "c", "b"]);
  });

  it("returns the same records when nothing collides", () => {
    const rows = [{ id: "a" }, { id: "b" }];
    const { records, renames } = dedupeIds(rows, () => "never");
    expect(records).toEqual(rows);
    expect(renames).toEqual([]);
  });
});

describe("resolveStampMeetingId", () => {
  const group = [visit({ id: "omr-1", date: "2026-12-08", zone: "A" }), visit({ id: "omr-2", date: "2026-12-08", zone: "B" })];
  it("points the stamp at the visit with the same day, zone and project", () => {
    expect(resolveStampMeetingId({ meetingId: "omr-1", meetingZone: "B", projectName: "Midtown" }, "2026-12-08", group)).toBe("omr-2");
  });
  it("leaves the stamp alone when it already matches, or the match is ambiguous", () => {
    expect(resolveStampMeetingId({ meetingId: "omr-1", meetingZone: "A" }, "2026-12-08", group)).toBeUndefined();
    expect(resolveStampMeetingId({ meetingId: "omr-1" }, "2026-12-08", group)).toBeUndefined();
    expect(resolveStampMeetingId({ meetingId: "omr-1", meetingZone: "B" }, "2026-12-01", group)).toBeUndefined();
  });
});

describe("remapReadIds", () => {
  it("keeps a read duplicate read under its new id", () => {
    expect(remapReadIds(["visit-a", "lead-1"], [{ prefix: "visit", oldId: "a", newId: "b" }])).toEqual(["visit-a", "lead-1", "visit-b"]);
  });
  it("returns the same array when nothing applies", () => {
    const ids = ["lead-1"];
    expect(remapReadIds(ids, [{ prefix: "visit", oldId: "a", newId: "b" }])).toBe(ids);
  });
});

describe("migrateDuplicateRequestIds", () => {
  it("leaves no duplicate ids and loses no records or fields", () => {
    const storage = collidedStorage();
    const before = JSON.parse(storage.getItem(STORE)!);
    migrateDuplicateRequestIds(storage, STORE, counter());
    const after = JSON.parse(storage.getItem(STORE)!);

    for (const list of [after.visits, after.excuses] as { id: string }[][]) {
      expect(new Set(list.map((r) => r.id)).size).toBe(list.length);
    }
    expect(after.visits).toHaveLength(before.visits.length);
    expect(after.excuses).toHaveLength(before.excuses.length);
    expect(after.excuseBalances).toEqual(before.excuseBalances);
    // Same records in the same order, only the id changed.
    const strip = (r: { id: string }) => ({ ...r, id: undefined });
    expect(after.visits.map(strip)).toEqual(before.visits.map(strip));
    expect(after.excuses.map(strip)).toEqual(before.excuses.map(strip));
    // The first record keeps its id.
    expect(after.visits[0].id).toBe("omr-1733");
    expect(after.visits[3].id).toBe("omr-001");
  });

  it("keeps attendance stamps pointing at the visit they were made for", () => {
    const storage = collidedStorage();
    migrateDuplicateRequestIds(storage, STORE, counter());
    const { visits } = JSON.parse(storage.getItem(STORE)!) as { visits: VisitRequest[] };
    const byId = new Map(visits.map((v) => [v.id, v]));

    const day8 = JSON.parse(storage.getItem("opshub-demo-attendance-2026-12-08")!);
    const day9 = JSON.parse(storage.getItem("opshub-demo-attendance-2026-12-09")!);
    expect(byId.get(day8.checkOut.meetingId)?.clientName).toBe("Walid Elbadry");
    expect(byId.get(day9.checkOut.meetingId)?.clientName).toBe("Noura Elshamy");
    // Stamps without a meeting are untouched.
    expect(day8.checkIn).toEqual({ at: "x", distance: null, waived: false });
  });

  it("keeps renamed notifications read", () => {
    const storage = collidedStorage();
    const res = migrateDuplicateRequestIds(storage, STORE, counter())!;
    const read = new Set(JSON.parse(storage.getItem("opshub_notif_read_ahmed-khalil")!) as string[]);
    for (const r of res.visitRenames) expect(read.has(`visit-${r.newId}`)).toBe(true);
    for (const r of res.excuseRenames) expect(read.has(`excuse-${r.newId}`)).toBe(true);
    expect(read.has("lead-1")).toBe(true);
  });

  it("runs once, behind its flag", () => {
    const storage = collidedStorage();
    expect(migrateDuplicateRequestIds(storage, STORE, counter())).not.toBeNull();
    expect(storage.getItem(REQUEST_IDS_MIGRATION_FLAG)).toBeTruthy();
    const snapshot = storage.getItem(STORE);
    expect(migrateDuplicateRequestIds(storage, STORE, counter())).toBeNull();
    expect(storage.getItem(STORE)).toBe(snapshot);
  });

  it("sets the flag on a browser with no stored requests", () => {
    const storage = memoryStorage();
    expect(migrateDuplicateRequestIds(storage, STORE, counter())).toEqual({ visitRenames: [], excuseRenames: [], stampsUpdated: 0 });
    expect(storage.getItem(REQUEST_IDS_MIGRATION_FLAG)).toBeTruthy();
    expect(storage.getItem(STORE)).toBeNull();
  });

  it("works with real uid() ids", () => {
    const storage = collidedStorage();
    migrateDuplicateRequestIds(storage, STORE, (k) => uid(k === "visit" ? "omr" : "exc"));
    const { visits } = JSON.parse(storage.getItem(STORE)!) as { visits: VisitRequest[] };
    expect(new Set(visits.map((v) => v.id)).size).toBe(visits.length);
  });
});

describe("uid for request ids", () => {
  it("differs for records created in the same millisecond", () => {
    const ids = Array.from({ length: 500 }, () => uid("omr"));
    expect(new Set(ids).size).toBe(500);
  });
});
