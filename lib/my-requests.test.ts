import { describe, expect, it } from "vitest";
import { MY_REQUESTS_TABS, parseMyRequestsTab, visibleMyRequestsTabs } from "./my-requests";

describe("My requests tabs", () => {
  it("offers three request types and the history", () => {
    expect(MY_REQUESTS_TABS.map(t => t.key)).toEqual(["leave", "excuse", "letter", "history"]);
  });
  it("hides leave and excuse when the role's switches are off", () => {
    const none = visibleMyRequestsTabs(() => false);
    expect(none.map(t => t.key)).toEqual(["letter", "history"]);
    expect(visibleMyRequestsTabs(k => k === "submit_excuse").map(t => t.key)).toEqual(["excuse", "letter", "history"]);
  });
  it("reads ?tab=, keeps the old 'vacation' name and falls back to the first visible tab", () => {
    const all = visibleMyRequestsTabs(() => true);
    expect(parseMyRequestsTab("vacation", all)).toBe("leave");
    expect(parseMyRequestsTab("history", all)).toBe("history");
    expect(parseMyRequestsTab("attendance", all)).toBe("leave");
    expect(parseMyRequestsTab(null, all)).toBe("leave");
    expect(parseMyRequestsTab("excuse", visibleMyRequestsTabs(() => false))).toBe("letter");
  });
});

import { excuseDuration, excuseErrors, excuseMonth, leaveErrors, letterErrors, missingList } from "./my-requests";

describe("request forms", () => {
  it("validates leave against notice, type limit and reason", () => {
    const ok = { leaveType: "Annual", fromDate: "2026-12-14", toDate: "2026-12-15", reason: "Trip" };
    expect(leaveErrors(ok, { minDate: "2026-12-13", maxDays: 4, days: 2 })).toEqual({});
    expect(Object.keys(leaveErrors({ leaveType: "", fromDate: "", toDate: "", reason: "" }, { minDate: "2026-12-13", maxDays: 4, days: 0 })).sort())
      .toEqual(["fromDate", "leaveType", "reason", "toDate"]);
    expect(leaveErrors({ ...ok, fromDate: "2026-12-12" }, { minDate: "2026-12-13", maxDays: 4, days: 4 }).fromDate).toBe("The earliest start is 13 Dec 2026 (2 days' notice).");
    expect(leaveErrors({ ...ok, toDate: "2026-12-20" }, { minDate: "2026-12-13", maxDays: 4, days: 7 }).toDate).toMatch(/at most 4/);
  });
  it("counts excuse hours in half hours and never more than the balance", () => {
    // Phase 6e: exact minutes, sent at least one day before, hours of the excuse day's own month.
    expect(excuseDuration("09:00", "10:40")).toEqual({ minutes: 100, hours: 1.6667 });
    const day = { today: "2026-12-10", dayOff: (ds: string) => (ds === "2026-12-12" ? "Day off" : null) };
    const left = (m: string) => (m === "2026-12" ? 120 : 240);
    const f = { date: "2026-12-11", slot: "Morning", fromTime: "09:00", toTime: "12:00", reason: "Doctor" };
    expect(excuseErrors(f, left, day).toTime).toBe("This needs 3 h but you have 2 h left in December 2026. Shorten it or ask HR.");
    expect(excuseErrors({ ...f, toTime: "11:00" }, left, day)).toEqual({});
    expect(excuseErrors({ ...f, toTime: "09:45" }, left, day)).toEqual({}); // 45 min, exact
    expect(excuseErrors({ ...f, toTime: "09:10" }, left, day).toTime).toBe("Make it at least 15 minutes.");
    expect(excuseErrors({ ...f, toTime: "08:00" }, left, day).toTime).toMatch(/after the start/);
    // no same-day, past or backdated planned excuses
    expect(excuseErrors({ ...f, toTime: "11:00", date: "2026-12-10" }, left, day).date).toMatch(/^Send a planned excuse at least one day before/);
    expect(excuseErrors({ ...f, toTime: "11:00", date: "2026-11-30" }, left, day).date).toMatch(/^Send a planned excuse/);
    expect(excuseErrors({ ...f, toTime: "11:00", date: "2026-12-12" }, left, day).date).toBe("Day off: no shift that day, so no excuse is needed.");
    // next month's day is checked against next month's hours
    expect(excuseErrors({ ...f, date: "2027-01-03" }, left, day)).toEqual({});
  });
  it("validates letters", () => {
    expect(letterErrors({ letterType: "Salary certificate", addressedTo: "CIB", purpose: "Loan", neededBy: "2026-12-20" }, "2026-12-11")).toEqual({});
    expect(letterErrors({ letterType: "", addressedTo: "", purpose: "", neededBy: "2026-12-01" }, "2026-12-11").neededBy).toMatch(/today or a later/);
  });
  it("derives the excuse month and reset date from today (not hard-coded)", () => {
    expect(excuseMonth("2026-12-11")).toEqual({ month: "December 2026", resets: "1 Jan 2027" });
    expect(excuseMonth("2026-11-30")).toEqual({ month: "November 2026", resets: "1 Dec 2026" });
  });
  it("names the missing fields in order", () => {
    expect(missingList({ reason: "x", leaveType: "y" }, { leaveType: "leave type", fromDate: "first day", reason: "reason" })).toBe("leave type, reason");
  });
});
