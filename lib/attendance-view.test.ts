import { describe, expect, it } from "vitest";
import type { DayRecord } from "./attendance-store";
import type { CRMDeduction } from "./crm-store";
import {
  adjustmentsOn, attendanceCsvRows, ATTENDANCE_CSV_HEADER, calendarDay, dayStatus, delayMinutesFor, hoursWorked, isFutureDay,
  locationView, monthStats, netDaysLabel, payrollTotals, workedLabel,
} from "./attendance-view";
import { DEFAULT_SCHEDULE, isDayOff, offDaysInMonth } from "./work-schedule";

const S = DEFAULT_SCHEDULE; // shift 11:00, Friday off, 2nd and 4th Saturday off; ¼ day at 15 min, ½ at 30, 1 at 60
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).toISOString(); // December 2026
const stamp = (iso: string) => ({ at: iso, distance: 20, waived: false });
const rec = (day: number, inH: number, inM = 0, outH?: number): DayRecord => ({
  checkIn: stamp(at(day, inH, inM)),
  ...(outH !== undefined ? { checkOut: stamp(at(day, outH)) } : {}),
});
const NOW = new Date(2026, 11, 10, 15, 0); // Thursday 10 Dec 2026

function adj(date: string, days: number, kind?: "deduction" | "bonus"): CRMDeduction {
  return { id: `${date}-${days}-${kind}`, employeeId: "e1", employeeName: "E", date, deductionDays: days, reason: "r", extraTaskId: "", kind };
}

describe("single-day helpers", () => {
  it("delay, hours and the worked label", () => {
    expect(delayMinutesFor({}, S)).toBe(0);
    expect(delayMinutesFor(rec(1, 11, 20), S)).toBe(20);
    expect(delayMinutesFor(rec(1, 10, 50), S)).toBe(0);
    expect(hoursWorked(rec(1, 11, 0))).toBe(0);
    expect(hoursWorked(rec(1, 11, 0, 18))).toBe(7);
    expect(workedLabel({})).toBe("—");
    expect(workedLabel({ checkIn: stamp(at(1, 11, 0)), checkOut: stamp(at(1, 18, 5)) })).toBe("7h 05m");
  });

  it("a late check-in on a day off is not late", () => {
    expect(delayMinutesFor(rec(4, 13), S)).toBe(0); // Friday
  });

  it("future days compare local calendar dates", () => {
    expect(isFutureDay("2026-12-10", NOW)).toBe(false);
    expect(isFutureDay("2026-12-11", NOW)).toBe(true);
    expect(isFutureDay("2026-12-11", new Date(2026, 11, 11, 0, 30))).toBe(false); // just after local midnight
  });

  it("day status", () => {
    expect(dayStatus({}, false, false, S)).toBe("weekend");
    expect(dayStatus({}, true, true, S)).toBe("future");
    expect(dayStatus({}, true, false, S)).toBe("absent");
    expect(dayStatus(rec(1, 11, 20), true, false, S)).toBe("late");
    expect(dayStatus(rec(1, 10, 55), true, false, S)).toBe("present");
  });
});

describe("monthStats", () => {
  const off = offDaysInMonth(2026, 11, S);

  it("knows the December 2026 days off", () => {
    expect([...off].sort((a, b) => a - b)).toEqual([4, 11, 12, 18, 25, 26]);
  });

  it("counts present, late and absent up to today only", () => {
    const records: Record<number, DayRecord> = {};
    for (let d = 1; d <= 31; d++) records[d] = {};
    records[1] = rec(1, 10, 55, 19); // on time, 8h05 → hours ~8.08
    records[2] = rec(2, 11, 20, 19); // 20 min late → ¼ day
    records[3] = rec(3, 12, 0, 18);  // 60 min late → 1 day
    records[4] = rec(4, 13, 0, 15);  // Friday: present, never late
    records[15] = rec(15, 11, 40);   // future: ignored
    const s = monthStats(records, 2026, 11, off, S, NOW);
    expect(s.present).toBe(4);
    expect(s.late).toBe(2);
    expect(s.lateMinTotal).toBe(80);
    expect(s.delayDeductDays).toBe(1.25);
    // working days 1..10 without the Friday: 1,2,3,5,6,7,8,9,10 → 9; 6 of them have no check-in
    expect(s.absent).toBe(6);
    expect(s.hoursTotal).toBeCloseTo(8 + 1 / 12 + 7 + 40 / 60 + 6 + 2, 5);
  });
});

describe("payroll totals", () => {
  const entries = [adj("2026-12-02", 0.5), adj("2026-12-03", 1, "deduction"), adj("2026-12-05", 0.25, "bonus")];

  it("adds manager and late deductions, subtracts bonuses", () => {
    expect(payrollTotals(entries, 1.25)).toEqual({ managerDeduction: 1.5, delayDeduction: 1.25, deduction: 2.75, bonus: 0.25, net: 2.5 });
    expect(payrollTotals([], 0)).toEqual({ managerDeduction: 0, delayDeduction: 0, deduction: 0, bonus: 0, net: 0 });
    expect(payrollTotals([adj("2026-12-01", 2, "bonus")], 0.25).net).toBe(-1.75);
  });

  it("splits one day's adjustments; legacy entries without a kind are deductions", () => {
    const day = adjustmentsOn([...entries, adj("2026-12-02", 1, "bonus")], "2026-12-02");
    expect(day.deductions.map(d => d.deductionDays)).toEqual([0.5]);
    expect(day.bonuses.map(d => d.deductionDays)).toEqual([1]);
  });

  it("labels the net balance with a sign", () => {
    expect(netDaysLabel(1.5)).toBe("−1.5d");
    expect(netDaysLabel(-0.5)).toBe("+0.5d");
    expect(netDaysLabel(0)).toBe("0");
    expect(netDaysLabel(0, "—")).toBe("—");
  });
});

describe("attendanceCsvRows", () => {
  it("writes one row per day with status, delay and deduction", () => {
    const records: Record<number, DayRecord> = { 2: rec(2, 11, 20, 19) };
    const rows = attendanceCsvRows("Sara Ali", records, 2026, 11, d => isDayOff(d, S), S, NOW);
    expect(rows).toHaveLength(31);
    expect(rows.every(r => r.length === ATTENDANCE_CSV_HEADER.length)).toBe(true);
    expect(rows[1]).toEqual(["Sara Ali", "2026-12-02", "Wed", "11:20 AM", "7:00 PM", "7.67", "20", "¼ day", "Late"]);
    expect(rows[0][8]).toBe("Absent");
    expect(rows[3][8]).toBe("Weekend"); // Friday 4 Dec
    expect(rows[20][8]).toBe(""); // future
  });
});

describe("calendarDay", () => {
  const off = offDaysInMonth(2026, 11, S);
  const cell = (day: number, r: DayRecord = {}, holiday: string | null = null, adjs: CRMDeduction[] = []) =>
    calendarDay(day, 2026, 11, r, off, holiday, S, adjs, NOW);

  it("names every kind of day", () => {
    expect(cell(1, rec(1, 10, 55, 19)).kind).toBe("present");
    expect(cell(2, rec(2, 11, 20)).kind).toBe("late");
    expect(cell(3).kind).toBe("absent");
    expect(cell(4).kind).toBe("day-off");
    expect(cell(4, rec(4, 13)).kind).toBe("present"); // worked on a day off: never late
    expect(cell(7, {}, "Some holiday").kind).toBe("holiday");
    expect(cell(10).kind).toBe("today"); // still open, not absent
    expect(cell(14).kind).toBe("future");
  });

  it("carries the delay deduction and the day's adjustments", () => {
    const c = cell(2, rec(2, 11, 35, 19), null, [adj("2026-12-02", 0.5), adj("2026-12-02", 1, "bonus"), adj("2026-12-03", 2)]);
    expect(c).toMatchObject({ delay: 35, delayDeduct: 0.5, deductionDays: 0.5, bonusDays: 1 });
    expect(c.hours).toBeCloseTo(7 + 25 / 60, 5);
  });
});

describe("locationView", () => {
  const now = new Date(2026, 11, 10, 11, 0);
  const reading = (minsAgo: number) => ({ at: new Date(now.getTime() - minsAgo * 60_000).toISOString(), accuracy: 18, distance: 42 });

  it("asks before the first reading and while reading", () => {
    expect(locationView({ permission: "prompt", busy: false, failure: null, reading: null, now }).state).toBe("asking");
    expect(locationView({ permission: "unknown", busy: false, failure: null, reading: null, now }).state).toBe("asking");
    expect(locationView({ permission: "granted", busy: true, failure: null, reading: null, now }).title).toBe("Checking your location…");
  });

  it("says when location is allowed without claiming a position", () => {
    const v = locationView({ permission: "granted", busy: false, failure: null, reading: null, now });
    expect(v.state).toBe("allowed");
    expect(v.detail).not.toMatch(/m from the office/);
  });

  it("a fresh reading is shown with its age; an old one is stale", () => {
    const fresh = locationView({ permission: "granted", busy: false, failure: null, reading: reading(1), now });
    expect(fresh).toMatchObject({ state: "allowed" });
    expect(fresh.detail).toBe("42 m from the office, ±18 m, 1 min ago.");
    const old = locationView({ permission: "granted", busy: false, failure: null, reading: reading(125), now });
    expect(old.state).toBe("stale");
    expect(old.detail).toMatch(/^Read 2 h 5 min ago .*does not show where you are now/);
  });

  it("denied and unavailable win over an old reading", () => {
    expect(locationView({ permission: "denied", busy: false, failure: null, reading: null, now }).state).toBe("denied");
    expect(locationView({ permission: "granted", busy: false, failure: "denied", reading: reading(200), now }).state).toBe("denied");
    expect(locationView({ permission: "granted", busy: false, failure: "timeout", reading: null, now }).state).toBe("unavailable");
    expect(locationView({ permission: "unsupported", busy: false, failure: null, reading: null, now }).state).toBe("unavailable");
  });
});
