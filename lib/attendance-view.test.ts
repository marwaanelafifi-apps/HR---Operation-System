import { describe, expect, it } from "vitest";
import type { DayRecord } from "./attendance-store";
import type { CRMDeduction } from "./crm-store";
import {
  adjustmentsOn, attendanceCsvRows, ATTENDANCE_CSV_HEADER, calendarDay, dayStatus, delayMinutesFor, hoursWorked, isFutureDay,
  locationView, mapRecords, monthStats, netDaysLabel, ownRecord, parseAttendanceTab, parseFinanceTab, payrollTotals, recordFor,
  monthCalendar, shiftMonth, unattributedDaySet, sortSummary, stampSource, workingDaysSoFar, summaryRow, summaryTotals, unattributedDays, withTab, workedLabel,
} from "./attendance-view";
import { DEFAULT_SCHEDULE, offDaysInMonth } from "./work-schedule";

const S = DEFAULT_SCHEDULE; // shift 11:00, Friday off, 2nd and 4th Saturday off; ¼ day at 15 min, ½ at 30, 1 day above 30 (Phase 6e table)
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
    expect(s.presentOnDaysOff).toBe(1);
    expect(s.late).toBe(2);
    expect(s.lateMinTotal).toBe(80);
    expect(s.delayDeductDays).toBe(1.25);
    // past working days 1..9 without the Friday: 1,2,3,5,6,7,8,9 → 8; 5 have no check-in. Today (10) is still open.
    expect(s.absent).toBe(5);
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
  const off = offDaysInMonth(2026, 11, S);
  const hol = (ds: string) => (ds === "2026-12-24" ? "Holiday X" : null);
  it("writes one row per day with the screen's words, delay and adjustments", () => {
    const records: Record<number, DayRecord> = { 2: rec(2, 11, 20, 19) };
    const rows = attendanceCsvRows("Sara Ali", records, 2026, 11, off, hol, S, [adj("2026-12-02", 0.5), adj("2026-12-02", 1, "bonus")], NOW);
    expect(rows).toHaveLength(31);
    expect(rows.every(r => r.length === ATTENDANCE_CSV_HEADER.length)).toBe(true);
    expect(rows[1]).toEqual(["Sara Ali", "2026-12-02", "Wed", "11:20 AM", "7:00 PM", "7.67", "20", "¼ day", "0.5", "1", "Deducted"]);
    expect(rows[0][10]).toBe("Absent");
    expect(rows[3][10]).toBe("Day off"); // Friday 4 Dec
    expect(rows[9][10]).toBe("Today");
    expect(rows[20][10]).toBe(""); // future
    expect(rows[23][10]).toBe("Holiday (Holiday X)");
  });
  it("says No record instead of Absent when nothing names the person", () => {
    const rows = attendanceCsvRows("Badr", {}, 2026, 11, off, hol, S, [], NOW, true);
    expect(rows[0][10]).toBe("No record");
    const some = attendanceCsvRows("Badr", { 2: rec(2, 11, 0) }, 2026, 11, off, hol, S, [], NOW, new Set([1]));
    expect(some[0][10]).toBe("No record");
    expect(some[2][10]).toBe("Absent");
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
    expect(calendarDay(3, 2026, 11, {}, off, null, S, [], NOW, true).kind).toBe("unknown"); // no stamps this month: not "absent"
  });

  it("carries the delay deduction and the day's adjustments", () => {
    const c = cell(2, rec(2, 11, 35, 19), null, [adj("2026-12-02", 0.5), adj("2026-12-02", 1, "bonus"), adj("2026-12-03", 2)]);
    expect(c).toMatchObject({ delay: 35, delayDeduct: 1, deductionDays: 0.5, bonusDays: 1 });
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

describe("who a stamp belongs to", () => {
  const mine = { at: at(2, 11), distance: 10, waived: false, employeeId: "sara" };
  const theirs = { at: at(2, 19), distance: 10, waived: false, employeeId: "omar" };
  const legacy = { at: at(3, 11), distance: 10, waived: false };

  it("Finance credits only stamps that name the person", () => {
    expect(recordFor({ checkIn: mine, checkOut: theirs, deductionNote: "traffic", earlyNote: "x" }, "sara")).toEqual({ checkIn: mine, deductionNote: "traffic" });
    expect(recordFor({ checkIn: legacy }, "sara")).toEqual({});
  });

  it("the own page keeps older stamps that name nobody, never someone else's", () => {
    expect(ownRecord({ checkIn: legacy }, "sara")).toEqual({ checkIn: legacy });
    expect(ownRecord({ checkIn: theirs }, "sara")).toEqual({});
  });

  it("counts days with unattributed stamps and maps a month", () => {
    const month = { 2: { checkIn: mine }, 3: { checkIn: legacy }, 4: {} };
    expect(unattributedDays(month)).toBe(1);
    expect(mapRecords(month, r => recordFor(r, "sara"))).toEqual({ 2: { checkIn: mine }, 3: {}, 4: {} });
  });

  it("describes the source without claiming presence for field stamps", () => {
    expect(stampSource({ at: at(2, 11), distance: 42.4, accuracy: 17.6, waived: false })).toBe("42 m from the office, ±18 m");
    expect(stampSource({ at: at(2, 11), distance: null, waived: true })).toBe("Location check waived by admin");
    expect(stampSource({ at: at(2, 11), distance: null, waived: false, kind: "field", meetingZone: "New Cairo", projectName: "Palm Hills" }))
      .toBe("Field at New Cairo · Palm Hills; office location not checked");
  });
});

describe("tabs", () => {
  it("parses ?tab= and keeps other parameters", () => {
    expect(parseAttendanceTab("month")).toBe("month");
    expect(parseAttendanceTab("x")).toBe("today");
    expect(parseFinanceTab("supplies", ["attendance", "supplies"])).toBe("supplies");
    expect(parseFinanceTab("attendance", ["supplies"])).toBe("supplies");
    expect(parseFinanceTab(null, [])).toBeNull();
    expect(withTab("employee=sara&tab=attendance", "supplies")).toBe("employee=sara&tab=supplies");
  });
});

describe("all-employees summary", () => {
  const off = offDaysInMonth(2026, 11, S);
  const rowA = summaryRow({ id: "a", name: "Amal", role: "Broker" }, { 2: rec(2, 11, 35, 19) }, [adj("2026-12-03", 1), adj("2026-12-05", 0.25, "bonus")], 2026, 11, off, S, NOW);
  const rowB = summaryRow({ id: "b", name: "Badr", role: "Finance" }, {}, [], 2026, 11, off, S, NOW);

  it("builds a row from the person's records and adjustments", () => {
    expect(rowA).toMatchObject({ present: 1, late: 1, deduction: 2, bonus: 0.25, net: 1.75 });
    expect(rowB).toMatchObject({ present: 0, late: 0, absent: null, deduction: 0, net: 0 }); // no records at all → absences unknown, nothing invented
  });

  it("sorts by any column, name breaks ties, and totals", () => {
    expect(sortSummary([rowB, rowA], { key: "name", dir: "asc" }).map(r => r.id)).toEqual(["a", "b"]);
    expect(sortSummary([rowA, rowB], { key: "net", dir: "asc" }).map(r => r.id)).toEqual(["b", "a"]);
    expect(sortSummary([rowA, rowB], { key: "net", dir: "desc" }).map(r => r.id)).toEqual(["a", "b"]);
    expect(summaryTotals([rowA, rowB])).toMatchObject({ present: 1, late: 1, deduction: 2, bonus: 0.25, net: 1.75 });
  });
});

describe("month helpers", () => {
  const off = offDaysInMonth(2026, 11, S);
  it("builds every cell with holiday names", () => {
    const cells = monthCalendar(2026, 11, {}, off, ds => (ds === "2026-12-24" ? "Holiday X" : null), S, [], NOW);
    expect(cells).toHaveLength(31);
    expect(cells[23]).toMatchObject({ kind: "holiday", holidayName: "Holiday X" });
    expect(cells[3].kind).toBe("day-off");
  });
  it("counts working days so far and steps months", () => {
    expect(workingDaysSoFar(2026, 11, off, NOW)).toBe(9); // 1–10 Dec minus Friday 4
    expect(workingDaysSoFar(2026, 10, offDaysInMonth(2026, 10, S), NOW)).toBeGreaterThan(20); // November, all of it
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
  });
});

describe("days whose stamp names nobody", () => {
  const off = offDaysInMonth(2026, 11, S);
  it("are neither credited nor charged as absences", () => {
    const named = (iso: string) => ({ at: iso, distance: 5, waived: false, employeeId: "sara" });
    const raw: Record<number, DayRecord> = { 1: { checkIn: { at: at(1, 11), distance: 5, waived: false } }, 2: { checkIn: named(at(2, 10, 50)), checkOut: named(at(2, 19)) } };
    const unknown = unattributedDaySet(raw);
    expect([...unknown]).toEqual([1]);
    const mine = { 1: {}, 2: raw[2] };
    expect(monthStats(mine, 2026, 11, off, S, NOW).absent).toBe(1);
    expect(monthStats(mine, 2026, 11, off, S, NOW, unknown).absent).toBe(0);
    expect(monthCalendar(2026, 11, mine, off, () => null, S, [], NOW, unknown)[0].kind).toBe("unknown");
  });
  it("totals say unknown when any person is unknown, and today stays marked", () => {
    const a = summaryRow({ id: "a", name: "A", role: "Broker" }, { 2: rec(2, 10, 50, 19) }, [], 2026, 11, off, S, NOW);
    const b = summaryRow({ id: "b", name: "B", role: "Broker" }, {}, [], 2026, 11, off, S, NOW);
    expect(summaryTotals([a]).absent).toBe(a.absent);
    expect(summaryTotals([a, b]).absent).toBeNull();
    expect(calendarDay(10, 2026, 11, rec(10, 10, 50), off, null, S, [], NOW)).toMatchObject({ kind: "present", isToday: true });
  });
});
