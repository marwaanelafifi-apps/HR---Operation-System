import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VisitRequest } from "@/lib/requests-store";
import { computeNavBadges } from "./nav-badges";
import {
  LIVE_STALE_MS, approvalCounts, approvalOutcome, canStart, filterApprovals, groupByDay, isHttpUrl,
  kindCounts, liveLocationState, mapsPlaceName, meetingStatus, needsClosure, parseDateTime, requestKind,
} from "./meetings";

function visit(patch: Partial<VisitRequest> = {}): VisitRequest {
  return {
    id: "omr-1", employeeName: "A", employeeRole: "Broker", clientName: "C", clientNumber: "0100",
    date: "2026-12-08", time: "11:30", zone: "New Capital", projectName: "P", meetingLocation: "",
    notes: "", status: "approved", submittedAt: "", ...patch,
  };
}

describe("meeting rules", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 8, 10, 45)); });
  afterEach(() => { vi.useRealTimers(); });

  it("parses a local date and time", () => {
    expect(parseDateTime("2026-12-08", "11:30").getHours()).toBe(11);
    expect(parseDateTime("2026-12-08", "").getHours()).toBe(0);
  });

  it("needs closure: approved, today or earlier, not closed", () => {
    expect(needsClosure(visit())).toBe(true);
    expect(needsClosure(visit({ date: "2026-12-01" }))).toBe(true);
    expect(needsClosure(visit({ date: "2026-12-09" }))).toBe(false);
    expect(needsClosure(visit({ closed: true }))).toBe(false);
    expect(needsClosure(visit({ status: "pending" }))).toBe(false);
  });

  it("can start from one hour before the scheduled time, today only", () => {
    expect(canStart(visit())).toBe(true);                       // 45 min before
    expect(canStart(visit({ time: "11:46" }))).toBe(false);     // 61 min before
    expect(canStart(visit({ date: "2026-12-09" }))).toBe(false);
    expect(canStart(visit({ startedAt: "2026-12-08T08:00:00Z" }))).toBe(false);
    expect(canStart(visit({ status: "pending" }))).toBe(false);
    expect(canStart(visit({ closed: true }))).toBe(false);
  });

  it("accepts an explicit clock", () => {
    expect(canStart(visit(), new Date(2026, 11, 8, 10, 29))).toBe(false);
    expect(canStart(visit(), new Date(2026, 11, 8, 10, 30))).toBe(true);
  });
});

describe("meetingStatus", () => {
  const today = "2026-12-08";
  it.each([
    [{ closed: true }, "Closed", "neutral"],
    [{ status: "pending" as const }, "Waiting for approval", "warning"],
    [{ status: "rejected" as const }, "Declined", "danger"],
    [{ status: "cancelled" as const }, "Cancelled", "danger"],
    [{ status: "cancellation_pending" as const }, "Cancellation pending", "warning"],
    [{ status: "reschedule_pending" as const }, "Reschedule pending", "warning"],
    [{ startedAt: "2026-12-08T09:00:00Z" }, "In progress", "brand"],
    [{ date: "2026-12-07" }, "Needs closure", "warning"],
    [{ date: "2026-12-09" }, "Approved", "success"],
  ])("%o → %s", (patch, label, tone) => {
    expect(meetingStatus(visit(patch), today)).toEqual({ label, tone });
  });
});

describe("groupByDay", () => {
  const today = "2026-12-08";
  it("names today and tomorrow, dates the rest, keeps input order", () => {
    const items = [
      { id: 1, date: "2026-12-08" }, { id: 2, date: "2026-12-09" }, { id: 3, date: "2026-12-08" },
      { id: 4, date: "2026-12-12" }, { id: 5, date: "2026-12-01" },
    ];
    const groups = groupByDay(items, today);
    expect(groups.map(g => g.label)).toEqual(["Today", "Tomorrow", "Sat, Dec 12, 2026", "Tue, Dec 1, 2026"]);
    expect(groups[0].items.map(i => i.id)).toEqual([1, 3]);
    expect(groups[0].detail).toBe("Tue, Dec 8");
    expect(groups[2].detail).toBeUndefined();
  });

  it("handles month and year boundaries for tomorrow", () => {
    expect(groupByDay([{ date: "2027-01-01" }], "2026-12-31")[0].label).toBe("Tomorrow");
  });

  it("returns no groups for no items", () => {
    expect(groupByDay([], today)).toEqual([]);
  });
});

describe("liveLocationState", () => {
  const now = Date.parse("2026-12-08T10:00:00Z");
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it("is live only while the last reading is within the relay's stale threshold", () => {
    expect(liveLocationState({ updatedAt: ago(12_000), now }).state).toBe("live");
    expect(liveLocationState({ updatedAt: ago(LIVE_STALE_MS), now }).state).toBe("live");
    expect(liveLocationState({ updatedAt: ago(LIVE_STALE_MS + 1000), now }).state).toBe("stale");
  });

  it("says how old the reading is, never that the person is present", () => {
    const live = liveLocationState({ updatedAt: ago(12_000), now });
    expect(live.detail).toBe("Last reading 12s ago");
    const stale = liveLocationState({ updatedAt: ago(4 * 60_000), now });
    expect(stale.label).toBe("Location not updating");
    expect(stale.detail).toBe("Last reading 4m 0s ago");
    for (const s of [live, stale]) expect(`${s.label} ${s.detail}`).not.toMatch(/on site|present|arrived/i);
  });

  it("asks for consent when access is off or not granted yet", () => {
    expect(liveLocationState({ now, permission: "denied", updatedAt: ago(1000) }).state).toBe("consent");
    expect(liveLocationState({ now, permission: "prompt" }).state).toBe("consent");
  });

  it("is unavailable without support, after an error, or before any reading", () => {
    expect(liveLocationState({ now, supported: false, updatedAt: ago(1000) }).state).toBe("unavailable");
    expect(liveLocationState({ now, error: true }).label).toBe("Location unavailable");
    expect(liveLocationState({ now, permission: "granted" }).label).toBe("No location reading yet");
  });
});

describe("approvals queue", () => {
  const list = [
    visit({ id: "a", status: "pending", date: "2026-12-10", time: "10:00" }),
    visit({ id: "b", status: "pending", date: "2026-12-09", time: "16:00" }),
    visit({ id: "c", status: "reschedule_pending", date: "2026-12-11" }),
    visit({ id: "d", status: "cancellation_pending", date: "2026-12-12" }),
    visit({ id: "e", status: "approved", date: "2026-12-01" }),
    visit({ id: "f", status: "rejected", date: "2026-12-03" }),
    visit({ id: "g", status: "cancelled", date: "2026-12-02" }),
  ];

  it("derives kind and outcome from status", () => {
    expect(list.map(requestKind)).toEqual(["visit", "visit", "reschedule", "cancellation", "visit", "visit", "cancellation"]);
    expect(list.map(approvalOutcome)).toEqual(["waiting", "waiting", "waiting", "waiting", "approved", "declined", "approved"]);
  });

  it("filters by status and type; waiting is soonest first, decided newest first", () => {
    expect(filterApprovals(list, "waiting", "all").map(v => v.id)).toEqual(["b", "a", "c", "d"]);
    expect(filterApprovals(list, "waiting", "visit").map(v => v.id)).toEqual(["b", "a"]);
    expect(filterApprovals(list, "approved", "all").map(v => v.id)).toEqual(["g", "e"]);
    expect(filterApprovals(list, "approved", "cancellation").map(v => v.id)).toEqual(["g"]);
    expect(filterApprovals(list, "declined", "reschedule")).toEqual([]);
    expect(filterApprovals(list, "all", "all")).toHaveLength(7);
  });

  it("counts per status within a type, and per type within a status", () => {
    expect(approvalCounts(list, "all")).toEqual({ waiting: 4, approved: 2, declined: 1, all: 7 });
    expect(approvalCounts(list, "cancellation")).toEqual({ waiting: 1, approved: 1, declined: 0, all: 2 });
    expect(kindCounts(list, "waiting")).toEqual({ all: 4, visit: 2, reschedule: 1, cancellation: 1 });
  });

  it("keeps the sidebar badge equal to the Waiting count", () => {
    const badges = computeNavBadges({
      role: "CEO / Owner", employeeId: "x", visits: list, excuses: [], vacations: [], letters: [], leads: [], deals: [], chatUnread: 0,
    });
    expect(badges["/approvals"]?.count).toBe(approvalCounts(list, "all").waiting);
  });
});

describe("link helpers", () => {
  it("reads a place name from a Google Maps link", () => {
    expect(mapsPlaceName("https://www.google.com/maps/place/Midtown+East+Tower/@30.0,31.7")).toBe("Midtown East Tower");
    expect(mapsPlaceName("https://maps.app.goo.gl/abc")).toBeNull();
  });
  it("only treats http(s) values as links", () => {
    expect(isHttpUrl("https://maps.app.goo.gl/abc")).toBe(true);
    expect(isHttpUrl("Riviera Heights Sales Office")).toBe(false);
    expect(isHttpUrl(undefined)).toBe(false);
  });
});
