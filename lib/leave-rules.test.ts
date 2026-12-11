import { describe, expect, it } from "vitest";
import { EMERGENCY_BACKDATE_DAYS, earliestLeaveStart, isEmergencyLeave, leaveTypeShort } from "./leave-rules";
import { leaveErrors } from "./my-requests";

describe("emergency leave (A4)", () => {
  it("is the casual type, shown as Emergency", () => {
    expect(isEmergencyLeave("Casual")).toBe(true);
    expect(isEmergencyLeave("Annual")).toBe(false);
    expect(leaveTypeShort("Casual")).toBe("Emergency");
    expect(leaveTypeShort("Annual")).toBe("Annual");
  });
  it("may start up to 3 days back; annual keeps 2 days' notice", () => {
    expect(EMERGENCY_BACKDATE_DAYS).toBe(3);
    expect(earliestLeaveStart("Casual", "2026-12-11")).toBe("2026-12-08");
    expect(earliestLeaveStart("Annual", "2026-12-11")).toBe("2026-12-13");
    expect(earliestLeaveStart("Annual", "2026-12-30")).toBe("2027-01-01");
  });
  it("validates the back-dating limit and asks for a reason", () => {
    const opts = { minDate: "2026-12-08", maxDays: 4, days: 1 };
    const today = { leaveType: "Casual", fromDate: "2026-12-11", toDate: "2026-12-11", reason: "Burst pipe at home" };
    expect(leaveErrors(today, opts)).toEqual({});
    expect(leaveErrors({ ...today, fromDate: "2026-12-08", toDate: "2026-12-08" }, opts)).toEqual({});
    expect(leaveErrors({ ...today, fromDate: "2026-12-07", toDate: "2026-12-07" }, opts).fromDate)
      .toBe("Emergency leave can start at most 3 days back: the earliest is 8 Dec 2026.");
    expect(leaveErrors({ ...today, reason: " " }, opts).reason).toBe("Emergency leave needs a reason: say what happened.");
  });
  it("annual leave still refuses a start inside the notice period", () => {
    const f = { leaveType: "Annual", fromDate: "2026-12-11", toDate: "2026-12-11", reason: "Trip" };
    expect(leaveErrors(f, { minDate: "2026-12-13", maxDays: 4, days: 1 }).fromDate).toMatch(/2 days' notice/);
  });
});
