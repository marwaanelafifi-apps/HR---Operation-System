import { describe, expect, it } from "vitest";
import type { VisitRequest } from "./requests-store";
import { filterTeamMeetings, fmtDuration, meetingMatchesSearch, parseLifecycleTab } from "./client-lifecycle";

describe("parseLifecycleTab", () => {
  it("accepts the four tabs and falls back to requests", () => {
    expect(parseLifecycleTab("deals")).toBe("deals");
    expect(parseLifecycleTab("targets")).toBe("targets");
    expect(parseLifecycleTab("meetings")).toBe("meetings");
    expect(parseLifecycleTab("bogus")).toBe("requests");
    expect(parseLifecycleTab(null)).toBe("requests");
  });
});

const visit = (o: Partial<VisitRequest>): VisitRequest => ({
  id: "v", employeeName: "Ahmed Khalil", employeeRole: "Broker", clientName: "C", clientNumber: "", date: "2026-12-08",
  time: "10:00", zone: "Z", projectName: "P", notes: "", status: "approved", submittedAt: "", ...o,
} as VisitRequest);

describe("filterTeamMeetings", () => {
  const people = [{ id: "ahmed-khalil", name: "Ahmed Khalil" }, { id: "sara-adel", name: "Sara Adel" }];
  const list = [
    visit({ id: "a", date: "2026-12-07", time: "09:00" }),
    visit({ id: "b", date: "2026-12-08", time: "11:00", status: "pending" }),
    visit({ id: "c", date: "2026-12-08", time: "15:00", employeeName: "Sara Adel " }),
  ];
  it("sorts newest first by date then time", () => {
    expect(filterTeamMeetings(list, { agentId: "all", status: "all" }, people).map(m => m.id)).toEqual(["c", "b", "a"]);
  });
  it("filters by agent name (trimmed) and raw status", () => {
    expect(filterTeamMeetings(list, { agentId: "sara-adel", status: "all" }, people).map(m => m.id)).toEqual(["c"]);
    expect(filterTeamMeetings(list, { agentId: "ahmed-khalil", status: "pending" }, people).map(m => m.id)).toEqual(["b"]);
  });
  it("shows nothing for an agent who is not in the list", () => {
    expect(filterTeamMeetings(list, { agentId: "ghost", status: "all" }, people)).toEqual([]);
  });
});

describe("filterTeamMeetings: search and date range", () => {
  const people = [{ id: "ahmed-khalil", name: "Ahmed Khalil" }];
  const list = [
    visit({ id: "a", date: "2026-12-01", clientName: "Mona Fathy", clientNumber: "0100 123 4567", projectName: "Midtown", zone: "New Capital" }),
    visit({ id: "b", date: "2026-12-05", clientName: "Omar Said", clientNumber: "01155550000", projectName: "Badya", zone: "October" }),
    visit({ id: "c", date: "2026-12-09", clientName: "Hana Ali", clientNumber: "", projectName: "Midtown Sky", zone: "New Capital", meetingLocation: "Club house" }),
  ];
  const f = (o: Partial<{ q: string; from: string; to: string }>) =>
    filterTeamMeetings(list, { agentId: "all", status: "all", ...o }, people).map(m => m.id);

  it("searches client, salesperson, project, zone and place, case-insensitive", () => {
    expect(f({ q: "midtown" })).toEqual(["c", "a"]);
    expect(f({ q: "OMAR" })).toEqual(["b"]);
    expect(f({ q: "ahmed" })).toEqual(["c", "b", "a"]);
    expect(f({ q: "club" })).toEqual(["c"]);
    expect(f({ q: "october" })).toEqual(["b"]);
  });
  it("matches the phone by digits only, from 3 digits", () => {
    expect(f({ q: "123 45" })).toEqual(["a"]);
    expect(f({ q: "01" })).toEqual([]);
  });
  it("keeps an inclusive date range, either end optional", () => {
    expect(f({ from: "2026-12-05" })).toEqual(["c", "b"]);
    expect(f({ to: "2026-12-05" })).toEqual(["b", "a"]);
    expect(f({ from: "2026-12-05", to: "2026-12-05" })).toEqual(["b"]);
    expect(f({ from: "", to: "" })).toEqual(["c", "b", "a"]);
  });
  it("combines search, range, salesperson and status", () => {
    expect(f({ q: "midtown", from: "2026-12-02" })).toEqual(["c"]);
    expect(filterTeamMeetings(list, { agentId: "ahmed-khalil", status: "rejected", q: "midtown" }, people)).toEqual([]);
  });
  it("blank search matches everything", () => {
    expect(meetingMatchesSearch(list[0], "   ")).toBe(true);
    expect(meetingMatchesSearch(list[0], undefined)).toBe(true);
  });
});

describe("fmtDuration", () => {
  const start = "2026-12-08T10:00:00Z";
  it("formats minutes and hours", () => {
    expect(fmtDuration(start, "2026-12-08T10:00:30Z")).toBe("<1m");
    expect(fmtDuration(start, "2026-12-08T10:25:00Z")).toBe("25m");
    expect(fmtDuration(start, "2026-12-08T11:05:00Z")).toBe("1h 5m");
  });
  it("counts to now while the meeting is open", () => {
    expect(fmtDuration(start, null, Date.parse("2026-12-08T10:42:00Z"))).toBe("42m");
  });
});
