import { describe, expect, it } from "vitest";
import {
  EMERGENCY_BACKDATE_DAYS, LEAVE_WORKING_DAYS_FLAG, describeDaysOff, earliestLeaveStart, isEmergencyLeave, latestLeaveEnd, leaveTypeShort,
  leaveBalanceAround, migrateLeaveWorkingDays, overlapSummary, overlappingLeave, workingDaysIn,
} from "./leave-rules";
import { DEFAULT_SCHEDULE, type WorkSchedule } from "./work-schedule";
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

// Default schedule: Friday off, Saturday rule from DEFAULT_SCHEDULE. Dec 2026: Fri 11, 18, 25.
const schedule: WorkSchedule = { ...DEFAULT_SCHEDULE, saturdayOffRule: "none", holidays: [{ date: "2026-12-24", name: "Company day", kind: "civil" }] };

describe("working days (A5)", () => {
  it("leaves out the weekly day off and holidays, and says which", () => {
    const r = workingDaysIn("2026-12-20", "2026-12-26", schedule); // Sun – Sat
    expect(r.calendar).toBe(7);
    expect(r.working).toBe(5);
    expect(r.off.map(o => o.date)).toEqual(["2026-12-24", "2026-12-25"]);
    expect(r.off[0].reason).toBe("Company day");
    expect(r.off[1].reason).toBe("Weekly day off");
    expect(describeDaysOff(r.off)).toBe("Thu, Dec 24 (Company day), Fri, Dec 25 (day off)");
  });
  it("is zero for an empty or reversed range, or only days off", () => {
    expect(workingDaysIn("", "2026-12-20", schedule).working).toBe(0);
    expect(workingDaysIn("2026-12-21", "2026-12-20", schedule).calendar).toBe(0);
    expect(workingDaysIn("2026-12-25", "2026-12-25", schedule)).toMatchObject({ working: 0, calendar: 1 });
  });
  it("the latest last day runs over days off but stops before the next working day", () => {
    // From Tue 22: Tue, Wed (2) → Thu holiday, Fri off → Sat is the 3rd working day.
    expect(latestLeaveEnd("2026-12-22", 2, schedule)).toBe("2026-12-25");
    expect(latestLeaveEnd("2026-12-22", 3, schedule)).toBe("2026-12-26");
    expect(latestLeaveEnd("2026-12-20", 1, schedule)).toBe("2026-12-20");
  });
  it("Saturday rules count", () => {
    const allSat: WorkSchedule = { ...schedule, saturdayOffRule: "all" };
    expect(workingDaysIn("2026-12-20", "2026-12-26", allSat).working).toBe(4);
  });
});

function memoryStorage(init: Record<string, string> = {}) {
  const data = new Map(Object.entries(init));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v); },
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() { return data.size; },
  };
}

describe("working-day recount of existing leave", () => {
  const store = {
    vacations: [
      { id: "old", fromDate: "2026-12-20", toDate: "2026-12-26", days: 7 },
      { id: "new", fromDate: "2026-12-20", toDate: "2026-12-26", days: 5, calendarDays: 7, daysBasis: "working" },
    ],
    letters: [{ id: "l" }],
  };
  it("recounts calendar records once and keeps the old figure", () => {
    const s = memoryStorage({ opshub_hr_requests_v1: JSON.stringify(store) });
    expect(migrateLeaveWorkingDays(s, schedule)).toBe(1);
    const out = JSON.parse(s.getItem("opshub_hr_requests_v1")!);
    expect(out.vacations[0]).toMatchObject({ days: 5, calendarDays: 7, daysBasis: "working" });
    expect(out.vacations[1]).toEqual(store.vacations[1]);
    expect(out.letters).toEqual(store.letters);
    expect(s.getItem(LEAVE_WORKING_DAYS_FLAG)).toBeTruthy();
    expect(migrateLeaveWorkingDays(s, schedule)).toBeNull();
  });
  it("sets the flag on an empty browser", () => {
    const s = memoryStorage();
    expect(migrateLeaveWorkingDays(s, schedule)).toBe(0);
    expect(s.getItem(LEAVE_WORKING_DAYS_FLAG)).toBeTruthy();
  });
});

describe("approvals context (A7)", () => {
  const v = (id: string, fromDate: string, toDate: string, status = "approved", employeeId = "mona") => ({ id, employeeId, fromDate, toDate, status, leaveType: "Annual" });
  it("finds approved or waiting leave of the same person on any shared day", () => {
    const others = [
      v("a", "2026-12-10", "2026-12-14"),
      v("b", "2026-12-16", "2026-12-17", "pending"),
      v("c", "2026-12-14", "2026-12-14", "rejected"),
      v("d", "2026-12-14", "2026-12-15", "withdrawn"),
      v("e", "2026-12-14", "2026-12-15", "approved", "other"),
      v("self", "2026-12-14", "2026-12-16", "pending"),
    ];
    const hits = overlappingLeave({ id: "self", employeeId: "mona", fromDate: "2026-12-14", toDate: "2026-12-16" }, others);
    expect(hits.map(h => h.id)).toEqual(["a", "b"]);
    expect(overlapSummary(hits)).toEqual(["Annual leave 10 – 14 Dec 2026 (approved)", "Annual leave 16 – 17 Dec 2026 (waiting)"]);
    expect(overlappingLeave({ employeeId: "mona", fromDate: "2026-12-18", toDate: "2026-12-19" }, others)).toEqual([]);
  });
  it("balance before and after approving, and overdraw", () => {
    expect(leaveBalanceAround(21, 5, 3)).toEqual({ entitlement: 21, before: 16, after: 13, over: false });
    expect(leaveBalanceAround(15, 14, 3)).toMatchObject({ before: 1, after: -2, over: true });
  });
});
