import { describe, expect, it } from "vitest";
import { expensePeriods, recentFulfilled } from "./finance-view";
import { financeQuery, parseFinanceMonth } from "./finance-view";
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
