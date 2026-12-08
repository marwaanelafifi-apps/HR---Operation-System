import { describe, expect, it } from "vitest";
import type { CRMRequest } from "./crm-store";
import type { VisitRequest } from "./requests-store";
import { filterTeamMeetings, filterTeamRequests, fmtDuration, parseLifecycleTab } from "./client-lifecycle";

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

describe("filterTeamRequests", () => {
  const req = (id: string, employeeId: string, submittedAt: string) => ({ id, employeeId, submittedAt } as CRMRequest);
  const list = [req("1", "a", "2026-12-07T10:00:00Z"), req("2", "b", "2026-12-08T09:00:00Z"), req("3", "a", "2026-12-08T12:00:00Z")];
  it("filters by agent id and sorts by submission, newest first", () => {
    expect(filterTeamRequests(list, "all").map(r => r.id)).toEqual(["3", "2", "1"]);
    expect(filterTeamRequests(list, "a").map(r => r.id)).toEqual(["3", "1"]);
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
