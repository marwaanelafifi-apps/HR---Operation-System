import { describe, expect, it } from "vitest";
import type { DayRecord } from "./attendance-store";
import { summaryRow } from "./attendance-view";
import {
  coverRestCheck, coverRestExcuse, dayPay, excuseMinutes, excuseMinutesLeft, minutesLabel, monthEndPlan, monthEndPreview,
  type ExcuseLike, type MonthEndCandidate,
} from "./excuse-payroll";
import { applyMonthEnd, applyMonthEndForAll, activeAllocations, closePayroll, isPayrollClosed, monthEndMinutes, reopenPayroll, undoMonthEnd } from "./payroll-store";
import { DEFAULT_SCHEDULE, offDaysInMonth } from "./work-schedule";

const S = DEFAULT_SCHEDULE; // 11:00–19:00, Fri off, 2nd/4th Sat off; 15 → ¼, 30 → ½, 31+ → 1 day
const at = (ds: string, h: number, m: number) => { const [y, mo, d] = ds.split("-").map(Number); return new Date(y, mo - 1, d, h, m).toISOString(); };
const stamp = (ds: string, h: number, m: number) => ({ at: at(ds, h, m), employeeId: "a", distance: 10, waived: false });
const rec = (ds: string, inH: number, inM: number, outH = 19, outM = 0): DayRecord => ({ checkIn: stamp(ds, inH, inM), checkOut: stamp(ds, outH, outM) });
const ex = (date: string, fromTime: string, toTime: string, status = "approved", slot: "Morning" | "Evening" = "Morning"): ExcuseLike =>
  ({ date, slot, fromTime, toTime, hoursUsed: 0, status });
const LATER = new Date(2026, 11, 20, 12, 0); // the days below are over
const MON = "2026-12-14"; // Monday, after the early-leave start date

describe("excuse allowance (4 h a month, exact minutes)", () => {
  const list = [
    ex("2026-12-03", "11:00", "11:45"),            // 45 approved
    ex("2026-12-07", "11:00", "12:00", "pending"), // 60 pending
    ex("2026-12-08", "11:00", "12:00", "rejected"),
    ex("2026-12-09", "11:00", "12:00", "withdrawn"),
    ex("2026-11-30", "11:00", "13:00"),            // other month
  ];
  it("counts approved and pending in the month, never declined or withdrawn", () => {
    expect(excuseMinutes(list[0])).toBe(45);
    expect(excuseMinutesLeft(list, "2026-12")).toBe(240 - 105);
    expect(excuseMinutesLeft(list, "2026-11")).toBe(120);
    expect(excuseMinutesLeft(list, "2027-01")).toBe(240);
  });
  it("subtracts month-end hours and never goes below zero", () => {
    expect(excuseMinutesLeft(list, "2026-12", 100)).toBe(35);
    expect(excuseMinutesLeft(list, "2026-12", 500)).toBe(0);
  });
  it("legacy records without times use their hours", () => {
    expect(excuseMinutes({ hoursUsed: 1.5 })).toBe(90);
  });
  it("formats minutes", () => {
    expect(minutesLabel(45)).toBe("45 min");
    expect(minutesLabel(60)).toBe("1 h");
    expect(minutesLabel(150)).toBe("2 h 30 min");
  });
});

describe("coverage: only the overlap with the late / early window cancels minutes", () => {
  const day = "2026-12-07";
  const r = rec(day, 11, 45); // 45 min late → 1 day
  it("no excuse → deducted by the table", () => {
    const p = dayPay(day, r, S, { excuses: [], monthEnd: [] }, LATER);
    expect(p.deduction).toBe(1);
    expect(p.state).toBe("deducted");
  });
  it("a full approved excuse → Excused", () => {
    const p = dayPay(day, r, S, { excuses: [ex(day, "11:00", "11:45")], monthEnd: [] }, LATER);
    expect(p).toMatchObject({ deduction: 0, state: "excused" });
  });
  it("an afternoon excuse does not cover a morning delay", () => {
    const p = dayPay(day, r, S, { excuses: [ex(day, "14:00", "15:00")], monthEnd: [] }, LATER);
    expect(p).toMatchObject({ deduction: 1, state: "deducted" });
  });
  it("a planned excuse shorter than the lateness leaves the rest to the table (partly excused)", () => {
    const p = dayPay(day, r, S, { excuses: [ex(day, "11:00", "11:30")], monthEnd: [] }, LATER);
    expect(p.windows[0]).toMatchObject({ approved: 30, uncovered: 15, deduction: 0.25, state: "partly-excused" });
  });
  it("pending minutes are not deducted while HR decides", () => {
    const p = dayPay(day, r, S, { excuses: [ex(day, "11:00", "11:45", "pending")], monthEnd: [] }, LATER);
    expect(p).toMatchObject({ deduction: 0, state: "pending" });
  });
  it("a declined excuse: the deduction applies", () => {
    const p = dayPay(day, r, S, { excuses: [ex(day, "11:00", "11:45", "rejected")], monthEnd: [] }, LATER);
    expect(p).toMatchObject({ deduction: 1, state: "deducted" });
  });
  it("overlapping excuses are counted once", () => {
    const p = dayPay(day, r, S, { excuses: [ex(day, "11:00", "11:30"), ex(day, "11:15", "11:40")], monthEnd: [] }, LATER);
    expect(p.windows[0]).toMatchObject({ approved: 40, uncovered: 5, deduction: 0 });
  });
  it("an excuse without times covers its hours from shift start", () => {
    const legacy: ExcuseLike = { date: day, slot: "Morning", hoursUsed: 0.5, status: "approved" };
    expect(dayPay(day, r, S, { excuses: [legacy], monthEnd: [] }, LATER).windows[0]).toMatchObject({ approved: 30, uncovered: 15 });
  });
});

describe("same-day choice", () => {
  const day = MON;
  const r = rec(day, 11, 45);
  const sameDay = new Date(2026, 11, 14, 13, 0);
  it("uncovered minutes on the day itself need a decision, and nothing is deducted yet", () => {
    const p = dayPay(day, r, S, undefined, sameDay);
    expect(p.windows[0]).toMatchObject({ state: "needs-decision", deduction: 0, wouldDeduct: 1 });
  });
  it("accepting the deduction applies it at once", () => {
    expect(dayPay(day, { ...r, lateChoice: "deduct" }, S, undefined, sameDay)).toMatchObject({ deduction: 1, state: "deducted" });
  });
  it("using excuse hours (a pending excuse for the window) holds the deduction", () => {
    const p = dayPay(day, r, S, { excuses: [ex(day, "11:00", "11:45", "pending")], monthEnd: [] }, sameDay);
    expect(p).toMatchObject({ deduction: 0, state: "pending" });
  });
  it("decide later expires at the end of the day: the normal deduction applies", () => {
    expect(dayPay(day, r, S, undefined, new Date(2026, 11, 15, 0, 1))).toMatchObject({ deduction: 1, state: "deducted" });
  });
  it("cover the rest: the excuse fills exactly the uncovered part, if the hours allow", () => {
    const p = dayPay(day, r, S, { excuses: [ex(day, "11:00", "11:30")], monthEnd: [] }, sameDay);
    const w = p.windows[0];
    expect(w.state).toBe("needs-decision");
    expect(coverRestExcuse(w)).toEqual({ slot: "Morning", fromTime: "11:30", toTime: "11:45", minutes: 15 });
    expect(coverRestCheck(w.uncovered, 60)).toEqual({ ok: true });
    expect(coverRestCheck(w.uncovered, 10)).toEqual({ ok: false, reason: "You need 15 min but have 10 min of excuse time left this month." });
  });
});

describe("early leave", () => {
  it("is deducted by the same table from 12 Dec 2026 on", () => {
    const p = dayPay(MON, rec(MON, 11, 0, 18, 30), S, undefined, LATER); // 30 min early → ½ day
    expect(p.windows).toHaveLength(1);
    expect(p.windows[0]).toMatchObject({ kind: "early", minutes: 30, deduction: 0.5 });
  });
  it("is never deducted before that day", () => {
    expect(dayPay("2026-12-07", rec("2026-12-07", 11, 0, 18, 0), S, undefined, LATER).deduction).toBe(0);
  });
  it("an Evening excuse covers it", () => {
    const p = dayPay(MON, rec(MON, 11, 0, 18, 30), S, { excuses: [ex(MON, "18:30", "19:00", "approved", "Evening")], monthEnd: [] }, LATER);
    expect(p).toMatchObject({ deduction: 0, state: "excused" });
  });
  it("late and early on one day add up (no cap)", () => {
    expect(dayPay(MON, rec(MON, 11, 45, 18, 15), S, undefined, LATER).deduction).toBe(2);
  });
});

describe("month end: unused hours cancel deductions oldest first", () => {
  const c = (date: string, uncovered: number, kind: "late" | "early" = "late"): MonthEndCandidate => ({ date, kind, uncovered, deduction: [0, 0.25, 0.5, 1][uncovered >= 31 ? 3 : uncovered >= 30 ? 2 : uncovered >= 15 ? 1 : 0] });
  it("45 min late → 1 day; applying 15 min leaves 30 → ½ day; applying 45 min → nothing", () => {
    expect(monthEndPlan([c("2026-12-03", 45)], 15, S)).toMatchObject({ appliedMinutes: 15, before: 1, after: 0.5 });
    expect(monthEndPlan([c("2026-12-03", 45)], 45, S)).toMatchObject({ appliedMinutes: 45, before: 1, after: 0 });
  });
  it("never applies more than the hours left, oldest first, late before early", () => {
    const plan = monthEndPlan([c("2026-12-09", 60), c("2026-12-02", 40, "early"), c("2026-12-02", 20)], 70, S);
    expect(plan.allocations).toEqual([
      { date: "2026-12-02", kind: "late", minutes: 20 },
      { date: "2026-12-02", kind: "early", minutes: 40 },
      { date: "2026-12-09", kind: "late", minutes: 10 },
    ]);
    expect(plan.appliedMinutes).toBe(70);
    expect(plan.after).toBe(1); // the 9th is partly covered: 50 min left → still 1 day
  });
  it("a partly covered deduction is reduced, not removed", () => {
    expect(monthEndPlan([c("2026-12-03", 45)], 16, S)).toMatchObject({ appliedMinutes: 16, before: 1, after: 0.25 }); // 29 min left → ¼ day
  });
  it("skips windows with nothing deducted and says it plainly", () => {
    const plan = monthEndPlan([c("2026-12-03", 10), c("2026-12-04", 300)], 180, S);
    expect(plan.allocations).toEqual([{ date: "2026-12-04", kind: "late", minutes: 180 }]);
    expect(monthEndPreview("Ahmed", plan)).toBe("Ahmed: 3 h unused, 5 h of deductions → 3 h cancelled, 2 h still deducted");
  });
});

function mem() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}
const finance = { employeeId: "f", employeeName: "Fin" };

describe("month-end runs, undo and payroll close", () => {
  it("applies, undoes until close, and close / reopen lock the month", () => {
    const st = mem();
    const run = applyMonthEnd({ employeeId: "a", employeeName: "Amal", month: "2026-12", allocations: [{ date: "2026-12-03", kind: "late", minutes: 45 }] }, finance, st)!;
    expect(run.minutes).toBe(45);
    expect(monthEndMinutes("a", "2026-12", st)).toBe(45);
    expect(undoMonthEnd(run.id, finance, st)).toBe(true);
    expect(activeAllocations("a", "2026-12", st)).toEqual([]);
    expect(undoMonthEnd(run.id, finance, st)).toBe(false); // already undone

    const again = applyMonthEnd({ employeeId: "a", employeeName: "Amal", month: "2026-12", allocations: [{ date: "2026-12-03", kind: "late", minutes: 15 }] }, finance, st)!;
    expect(closePayroll("2026-12", finance, st)).toBe(true);
    expect(isPayrollClosed("2026-12", st)).toBe(true);
    expect(undoMonthEnd(again.id, finance, st)).toBe(false);
    expect(applyMonthEnd({ employeeId: "b", employeeName: "Bo", month: "2026-12", allocations: [{ date: "2026-12-04", kind: "late", minutes: 30 }] }, finance, st)).toBeNull();
    expect(closePayroll("2026-12", finance, st)).toBe(false); // already closed
    expect(reopenPayroll("2026-12", { employeeId: "ceo", employeeName: "CEO" }, st)).toBe(true);
    expect(undoMonthEnd(again.id, finance, st)).toBe(true);
  });
  it("bulk apply makes one run per person with something to apply; other months are ignored", () => {
    const st = mem();
    const runs = applyMonthEndForAll([
      { employeeId: "a", employeeName: "Amal", month: "2026-12", allocations: [{ date: "2026-12-03", kind: "late", minutes: 20 }] },
      { employeeId: "b", employeeName: "Bo", month: "2026-12", allocations: [] },
      { employeeId: "c", employeeName: "Cy", month: "2026-12", allocations: [{ date: "2026-11-30", kind: "late", minutes: 20 }] },
    ], finance, st);
    expect(runs.map(r => r.employeeId)).toEqual(["a"]);
  });
});

describe("Finance net pay follows every rule", () => {
  const off = offDaysInMonth(2026, 11, S);
  const records = { 7: rec("2026-12-07", 11, 45), 8: rec("2026-12-08", 11, 30), 14: rec(MON, 11, 0, 18, 30) }; // 1 + ½ + ½ (early)
  const person = { id: "a", name: "Amal", role: "Broker" };
  it("deducts late arrivals and early leave by the table", () => {
    expect(summaryRow(person, records, [], 2026, 11, off, S, LATER).net).toBe(2);
  });
  it("approved excuses and month-end hours lower it; pending holds it; declined does not", () => {
    const pay = {
      excuses: [ex("2026-12-07", "11:00", "11:30"), ex("2026-12-08", "11:00", "11:30", "pending"), ex(MON, "18:30", "19:00", "rejected", "Evening")],
      monthEnd: [{ date: "2026-12-07", kind: "late" as const, minutes: 15 }],
    };
    // 7th: 45 − 30 approved − 15 month end = 0 · 8th: pending → 0 · 14th early declined → ½
    expect(summaryRow(person, records, [], 2026, 11, off, S, LATER, undefined, pay).net).toBe(0.5);
  });
});
