import { describe, expect, it } from "vitest";
import { salesProgressForPeriod, MONTHLY_SALES_TARGET_EGP, QUARTERLY_SALES_TARGET_EGP, YEARLY_SALES_TARGET_EGP, type Deal } from "./deals-store";
import {
  dealsInPeriod, pctOf, periodMonths, periodRange, periodTitle, progressTone, quarterOf,
  rankByAchievement, targetForPeriod, teamTotals, totalsOf,
} from "./sales-targets";

describe("periods", () => {
  it("maps each period to its months", () => {
    expect(periodMonths("month", 4)).toEqual([4]);
    expect(periodMonths("Q1", 4)).toEqual([0, 1, 2]);
    expect(periodMonths("Q4", 0)).toEqual([9, 10, 11]);
    expect(periodMonths("year", 0)).toHaveLength(12);
  });
  it("gives inclusive calendar ranges, leap years included", () => {
    expect(periodRange("month", 2028, 1)).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(periodRange("Q2", 2026, 0)).toEqual({ from: "2026-04-01", to: "2026-06-30" });
    expect(periodRange("Q4", 2026, 0)).toEqual({ from: "2026-10-01", to: "2026-12-31" });
    expect(periodRange("year", 2026, 5)).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });
  it("titles and targets", () => {
    expect(periodTitle("month", 2026, 11)).toBe("December 2026");
    expect(periodTitle("Q3", 2026, 0)).toBe("Q3 2026");
    expect(periodTitle("year", 2026, 0)).toBe("Full year 2026");
    expect(targetForPeriod("month")).toBe(MONTHLY_SALES_TARGET_EGP);
    expect(targetForPeriod("Q2")).toBe(QUARTERLY_SALES_TARGET_EGP);
    expect(targetForPeriod("year")).toBe(YEARLY_SALES_TARGET_EGP);
    expect(quarterOf(0)).toBe("Q1");
    expect(quarterOf(11)).toBe("Q4");
  });
});

describe("totals", () => {
  it("pctOf is rounded and not capped", () => {
    expect(pctOf(5, 10)).toBe(50);
    expect(pctOf(13, 10)).toBe(130);
    expect(pctOf(1, 3)).toBe(33);
    expect(pctOf(5, 0)).toBe(0);
  });
  it("remaining stops at 0 and the excess shows as above", () => {
    expect(totalsOf(4, 10)).toEqual({ achieved: 4, target: 10, remaining: 6, above: 0, pct: 40 });
    expect(totalsOf(12, 10)).toEqual({ achieved: 12, target: 10, remaining: 0, above: 2, pct: 120 });
  });
  it("team totals sum volumes and targets", () => {
    const t = teamTotals([{ value: 30, target: 50 }, { value: 70, target: 50 }, { value: 0, target: 50 }]);
    expect(t).toEqual({ achieved: 100, target: 150, remaining: 50, above: 0, pct: 67 });
    expect(teamTotals([])).toEqual({ achieved: 0, target: 0, remaining: 0, above: 0, pct: 0 });
  });
  it("tones by threshold", () => {
    expect([100, 99, 60, 59, 30, 29, 0].map(progressTone)).toEqual(["success", "brand", "brand", "warning", "warning", "danger", "danger"]);
  });
});

describe("rankByAchievement", () => {
  const row = (employeeId: string, value: number, target = 100) => ({ employeeId, employeeName: employeeId.toUpperCase(), value, target, pct: 0 });
  it("sorts by % achieved, then volume, then name", () => {
    const ranked = rankByAchievement([row("c", 20), row("a", 150), row("b", 60, 50), row("d", 20)]);
    expect(ranked.map(r => r.employeeId)).toEqual(["a", "b", "c", "d"]);
    expect(ranked.map(r => r.pct)).toEqual([150, 120, 20, 20]);
  });
  it("shares a rank on an exact tie", () => {
    const ranked = rankByAchievement([row("a", 50), row("b", 50), row("c", 10)]);
    expect(ranked.map(r => r.rank)).toEqual([1, 1, 3]);
  });
});

describe("which deals count", () => {
  const deal = (id: string, o: Partial<Deal>): Deal => ({
    id, unitPrice: 1_000_000, dealStatus: "Reservation", reservationDate: "2026-12-05", contractDate: "",
    parties: [{ role: "Sales", employeeId: "ahmed", employeeName: "Ahmed", pct: 0, amount: 0 }], ...o,
  } as unknown as Deal);
  const deals = [
    deal("res", {}),
    deal("contract", { dealStatus: "Contract", reservationDate: "2026-11-20", contractDate: "2026-12-02" }),
    deal("paid-prev-month", { dealStatus: "Paid", reservationDate: "2026-11-03" }),
    deal("cancelled", { dealStatus: "Cancelled" }),
    deal("pending", { dealStatus: "Pending approval" }),
  ];
  const people = [{ id: "ahmed", name: "Ahmed" }];

  it("excludes cancelled and pending-approval deals and dates by contract, else reservation", () => {
    expect(dealsInPeriod(deals, "month", 2026, 11).map(d => d.id)).toEqual(["res", "contract"]);
    expect(dealsInPeriod(deals, "Q4", 2026, 0).map(d => d.id)).toEqual(["res", "contract", "paid-prev-month"]);
    expect(dealsInPeriod(deals, "Q3", 2026, 0)).toEqual([]);
  });
  it("agrees with salesProgressForPeriod on volume", () => {
    const [ahmed] = salesProgressForPeriod(deals, "month", 2026, 11, people);
    expect(ahmed.value).toBe(2_000_000);
    expect(rankByAchievement([ahmed])[0].pct).toBe(pctOf(2_000_000, MONTHLY_SALES_TARGET_EGP));
  });
});
