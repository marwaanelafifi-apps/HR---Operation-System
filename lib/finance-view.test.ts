import { describe, expect, it } from "vitest";
import { expensePeriods, recentFulfilled } from "./finance-view";
import { closeChecks, financeQuery, parseFinanceMonth, salaryRows } from "./finance-view";
import type { OfficeSupplyRequest } from "./office-supplies-store";

describe("expensePeriods", () => {
  it("gives local inclusive ranges for today, month, quarter and year", () => {
    const p = expensePeriods(new Date(2026, 10, 30, 23, 30)); // 30 Nov 2026, late evening
    expect(p.map(x => [x.label, x.from, x.to])).toEqual([
      ["Today", "2026-11-30", "2026-11-30"],
      ["Nov 2026", "2026-11-01", "2026-11-30"],
      ["Q4 2026", "2026-10-01", "2026-12-31"],
      ["Year 2026", "2026-01-01", "2026-12-31"],
    ]);
    expect(expensePeriods(new Date(2026, 1, 3))[2]).toMatchObject({ label: "Q1 2026", from: "2026-01-01", to: "2026-03-31" });
  });
});

describe("recentFulfilled", () => {
  const req = (id: string, status: OfficeSupplyRequest["status"], updatedAt: string, cost?: number): OfficeSupplyRequest => ({
    id, employeeId: "e", employeeName: "E", employeeRole: "Broker", items: [], urgency: "Normal", status, cost,
    adminNote: "", updatedById: "", updatedByName: "", createdAt: "2026-12-01T08:00:00Z", updatedAt,
  });
  it("keeps done requests with a cost, newest first", () => {
    const list = [req("a", "Done", "2026-12-02T10:00:00Z", 100), req("b", "Done", "2026-12-05T10:00:00Z", 0), req("c", "Done", "2026-12-04T10:00:00Z"), req("d", "New", "2026-12-06T10:00:00Z", 50)];
    expect(recentFulfilled(list).map(r => r.id)).toEqual(["b", "a"]);
    expect(recentFulfilled(list, 1).map(r => r.id)).toEqual(["b"]);
  });
});

describe("Finance URL state (person and month)", () => {
  const now = new Date(2026, 11, 12);
  it("reads ?month=, never a future or broken month", () => {
    expect(parseFinanceMonth("2026-10", now)).toEqual({ year: 2026, month: 9 });
    expect(parseFinanceMonth("2027-01", now)).toEqual({ year: 2026, month: 11 });
    expect(parseFinanceMonth("2026-13", now)).toEqual({ year: 2026, month: 11 });
    expect(parseFinanceMonth(null, now)).toEqual({ year: 2026, month: 11 });
  });
  it("writes employee and month and keeps the tab", () => {
    expect(financeQuery("tab=attendance", "ahmed-khalil", 2026, 10)).toBe("tab=attendance&employee=ahmed-khalil&month=2026-11");
    expect(financeQuery("tab=attendance&employee=x", "", 2026, 0)).toBe("tab=attendance&month=2026-01");
  });
});

describe("Salaries and month-end checks", () => {
  const people = [
    { id: "a", name: "Amal", role: "Broker", department: "Sales", status: "Active", salary: 12000 },
    { id: "b", name: "Bo", role: "Finance", department: "Finance", status: "Active" },
    { id: "c", name: "Cy", role: "Broker", department: "Sales", status: "Inactive", salary: 9000 },
  ];
  it("one row per person, newest salary change from the audit trail, missing shown as null, inactive last", () => {
    const rows = salaryRows(people, [
      { action: "salary_changed", subjectId: "a", at: "2026-12-01T10:00:00Z", actorName: "Ops" },
      { action: "salary_changed", subjectId: "a", at: "2026-12-05T10:00:00Z", actorName: "CEO" },
      { action: "other", subjectId: "b", at: "2026-12-06T10:00:00Z" },
    ]);
    expect(rows.map(r => r.id)).toEqual(["a", "b", "c"]);
    expect(rows[0]).toMatchObject({ salary: 12000, changedAt: "2026-12-05T10:00:00Z", changedBy: "CEO" });
    expect(rows[1]).toMatchObject({ salary: null, changedAt: null });
  });
  it("flags missing salaries and waiting days before Close payroll", () => {
    expect(closeChecks([{ name: "Amal", salary: 1, pendingDays: 0 }])).toEqual([]);
    const out = closeChecks([{ name: "Amal", salary: null, pendingDays: 2 }, { name: "Bo", salary: 5, pendingDays: 1 }]);
    expect(out[0]).toBe("Salary not set by HR: Amal.");
    expect(out[1]).toMatch(/^3 day\(s\) still waiting .*Amal, Bo/);
  });
});
