import { describe, expect, it } from "vitest";
import type { OfficeSupplyRequest } from "./office-supplies-store";
import {
  COST_REQUIRED, EMPTY_SUPPLY_FILTERS, SUPPLY_NOTE_MAX, applyNote, applyStatusChange, applyWithdraw, canWithdrawSupply,
  costChangeDetails, filterSupplies, hasSupplyFilters, isClosedSupply, itemsSummary, parseSupplyCost, parseSupplyTab,
  sortSupplies, statusNeedsCost, supplyCounts, supplyExpenseDay, supplyExpenseTotal, supplyTabParam, validateSupplyItems,
  visibleSupplies,
} from "./office-supplies-view";

function req(p: Partial<OfficeSupplyRequest> & { id: string }): OfficeSupplyRequest {
  return {
    employeeId: "ahmed-khalil", employeeName: "Ahmed Khalil", employeeRole: "Broker",
    items: [{ name: "Pens", quantity: "10", notes: "" }], urgency: "Normal", status: "New",
    adminNote: "", updatedById: "", updatedByName: "", createdAt: "2026-12-01T09:00:00.000Z", updatedAt: "2026-12-01T09:00:00.000Z",
    ...p,
  };
}

const all = [
  req({ id: "a", createdAt: "2026-12-03T09:00:00.000Z" }),
  req({ id: "b", employeeId: "nour-adel", employeeName: "Nour Adel", urgency: "Urgent", status: "In Progress", items: [{ name: "Stapler", quantity: "1", notes: "heavy duty" }], createdAt: "2026-12-05T09:00:00.000Z" }),
  req({ id: "c", status: "Done", cost: 350, items: [{ name: "A4 paper", quantity: "2", notes: "" }], createdAt: "2026-12-01T09:00:00.000Z" }),
  req({ id: "d", employeeId: "nour-adel", employeeName: "Nour Adel", status: "Cancelled", createdAt: "2026-12-02T09:00:00.000Z" }),
];

describe("office supplies: visibility and counts", () => {
  it("shows everyone's requests only with supplies_view_all", () => {
    expect(visibleSupplies(all, "ahmed-khalil", false).map(r => r.id)).toEqual(["a", "c"]);
    expect(visibleSupplies(all, "ahmed-khalil", true)).toHaveLength(4);
  });
  it("counts per status tab", () => {
    expect(supplyCounts(all)).toEqual({ all: 4, New: 1, "In Progress": 1, Done: 1, Cancelled: 1, Withdrawn: 0 });
  });
  it("tab in the URL round-trips; unknown opens All", () => {
    expect(parseSupplyTab("in-progress")).toBe("In Progress");
    expect(supplyTabParam("In Progress")).toBe("in-progress");
    expect(parseSupplyTab("done")).toBe("Done");
    expect(parseSupplyTab("nope")).toBe("all");
    expect(supplyTabParam("all")).toBeNull();
  });
});

describe("office supplies: filters and sort", () => {
  it("filters by tab, urgency, requester and search (items, notes, requester)", () => {
    expect(filterSupplies(all, { ...EMPTY_SUPPLY_FILTERS, tab: "Done" }).map(r => r.id)).toEqual(["c"]);
    expect(filterSupplies(all, { ...EMPTY_SUPPLY_FILTERS, urgency: "Urgent" }).map(r => r.id)).toEqual(["b"]);
    expect(filterSupplies(all, { ...EMPTY_SUPPLY_FILTERS, requester: "nour-adel" }).map(r => r.id)).toEqual(["b", "d"]);
    expect(filterSupplies(all, { ...EMPTY_SUPPLY_FILTERS, search: "HEAVY" }).map(r => r.id)).toEqual(["b"]);
    expect(filterSupplies(all, { ...EMPTY_SUPPLY_FILTERS, search: "nour" }).map(r => r.id)).toEqual(["b", "d"]);
    expect(hasSupplyFilters(EMPTY_SUPPLY_FILTERS)).toBe(false);
    expect(hasSupplyFilters({ ...EMPTY_SUPPLY_FILTERS, tab: "Done" })).toBe(false);
    expect(hasSupplyFilters({ ...EMPTY_SUPPLY_FILTERS, urgency: "Urgent" })).toBe(true);
  });
  it("sorts by each column; ties newest first", () => {
    expect(sortSupplies(all, "submitted", "desc").map(r => r.id)).toEqual(["b", "a", "d", "c"]);
    expect(sortSupplies(all, "status", "asc").map(r => r.id)).toEqual(["a", "b", "c", "d"]);
    expect(sortSupplies(all, "urgency", "desc")[0].id).toBe("b");
    expect(sortSupplies(all, "cost", "desc")[0].id).toBe("c");
    expect(sortSupplies(all, "requester", "asc").map(r => r.id)).toEqual(["a", "c", "b", "d"]);
  });
  it("summarises items with quantities", () => {
    expect(itemsSummary([{ name: "Pens", quantity: "10", notes: "" }, { name: "Tape", quantity: "1", notes: "" }, { name: "Clips", quantity: "3", notes: "" }]))
      .toBe("Pens ×10, Tape +1 more");
  });
});

describe("office supplies: form and cost", () => {
  it("drops empty rows, names half-filled ones", () => {
    const ok = validateSupplyItems([{ name: " Pens ", quantity: "10", notes: "" }, { name: "", quantity: "1", notes: "" }]);
    expect(ok.error).toBeNull();
    expect(ok.items).toEqual([{ name: "Pens", quantity: "10", notes: "" }]);
    const bad = validateSupplyItems([{ name: "", quantity: "2", notes: "blue" }, { name: "Tape", quantity: "", notes: "" }]);
    expect(bad.error).toBe("2 items need a name and a quantity.");
    expect(bad.rowErrors).toEqual([{ name: "Name the item." }, { quantity: "Say how many." }]);
    expect(validateSupplyItems([{ name: "", quantity: "1", notes: "" }]).error).toBe("Add at least one item.");
  });
  it("cost: empty allowed, numbers rounded to piastres, negatives and text refused", () => {
    expect(parseSupplyCost("")).toEqual({ ok: false, error: COST_REQUIRED });
    expect(parseSupplyCost("  ")).toEqual({ ok: false, error: COST_REQUIRED });
    expect(parseSupplyCost("0")).toEqual({ ok: true, cost: 0 });
    expect(parseSupplyCost("1,250.555")).toEqual({ ok: true, cost: 1250.56 });
    expect(parseSupplyCost("-5")).toEqual({ ok: false, error: "The cost cannot be negative." });
    expect(parseSupplyCost("abc").ok).toBe(false);
  });
  it("only a move into Done asks for the cost", () => {
    expect(statusNeedsCost("Done", "In Progress")).toBe(true);
    expect(statusNeedsCost("Done", "Done")).toBe(false);
    expect(statusNeedsCost("Cancelled", "New")).toBe(false);
  });
});

describe("office supplies: Phase 7 A1 changes", () => {
  const office = { id: "youssef-tarek", name: "Youssef Tarek" };
  const T1 = "2026-12-10T10:00:00.000Z";
  const T2 = "2026-12-12T10:00:00.000Z";

  it("Done needs a cost; 0 (from stock) is allowed", () => {
    const r = req({ id: "x", status: "In Progress" });
    expect(applyStatusChange(r, "Done", office, T1)).toEqual({ ok: false, error: COST_REQUIRED });
    expect(applyStatusChange(r, "Done", office, T1, -1).ok).toBe(false);
    const done = applyStatusChange(r, "Done", office, T1, 0);
    expect(done.ok && done.req.cost).toBe(0);
    expect(done.ok && done.req.doneAt).toBe(T1);
    expect(done.ok && done.costChange).toEqual({ from: undefined, to: 0 });
  });

  it("other statuses change at once and keep the cost; the requester's Withdrawn is not a choice", () => {
    const r = req({ id: "x", status: "Done", cost: 350, doneAt: T1 });
    const back = applyStatusChange(r, "In Progress", office, T2);
    expect(back.ok && back.req).toMatchObject({ status: "In Progress", cost: 350, updatedByName: "Youssef Tarek" });
    expect(back.ok && back.costChange).toBeNull();
    expect(applyStatusChange(r, "Withdrawn", office, T2).ok).toBe(false);
    expect(applyStatusChange(req({ id: "w", status: "Withdrawn" }), "New", office, T2).ok).toBe(false);
  });

  it("marked Done again: the latest cost and day replace the old ones, and the change is reported", () => {
    const r = req({ id: "x", status: "In Progress", cost: 350, doneAt: T1 });
    const again = applyStatusChange(r, "Done", office, T2, 400);
    expect(again.ok && again.req).toMatchObject({ cost: 400, doneAt: T2 });
    expect(again.ok && again.costChange).toEqual({ from: 350, to: 400 });
    expect(costChangeDetails({ from: 350, to: 400 })).toBe("350 EGP → 400 EGP");
    expect(costChangeDetails({ from: undefined, to: 1250.5 })).toBe("none → 1,250.5 EGP");
    // The same cost again is not a change.
    const same = applyStatusChange(req({ id: "y", status: "Done", cost: 400 }), "Done", office, T2, 400);
    expect(same.ok && same.costChange).toBeNull();
  });

  it("Finance counts each Done request once, at its latest cost, on its latest Done day", () => {
    const reqs = [
      req({ id: "a", status: "Done", cost: 400, doneAt: "2026-12-12T08:00:00.000Z", updatedAt: "2026-12-12T09:00:00.000Z" }),
      req({ id: "b", status: "Done", cost: 100, updatedAt: "2026-11-30T09:00:00.000Z" }), // older record: no doneAt
      req({ id: "c", status: "In Progress", cost: 999, doneAt: "2026-12-05T08:00:00.000Z" }), // moved back: not counted
      req({ id: "d", status: "Done", cost: 0, doneAt: "2026-12-03T08:00:00.000Z" }),
    ];
    expect(supplyExpenseTotal(reqs, "2026-12-01", "2026-12-31")).toBe(400);
    expect(supplyExpenseTotal(reqs, "2026-11-01", "2026-11-30")).toBe(100);
    expect(supplyExpenseDay(reqs[0])).toBe("2026-12-12");
  });

  it("only the requester withdraws, and only while New", () => {
    const mine = req({ id: "x" });
    expect(canWithdrawSupply(mine, "ahmed-khalil")).toBe(true);
    expect(canWithdrawSupply(mine, "nour-adel")).toBe(false);
    expect(canWithdrawSupply(mine, "")).toBe(false);
    expect(canWithdrawSupply(req({ id: "y", status: "In Progress" }), "ahmed-khalil")).toBe(false);
    const w = applyWithdraw(mine, "ahmed-khalil", "Ahmed Khalil", T1);
    expect(w.ok && w.req).toMatchObject({ status: "Withdrawn", withdrawnAt: T1 });
    expect(applyWithdraw(mine, "nour-adel", "Nour Adel", T1).ok).toBe(false);
    expect(applyWithdraw(req({ id: "z", status: "Done" }), "ahmed-khalil", "Ahmed Khalil", T1).ok).toBe(false);
    expect(isClosedSupply("Withdrawn")).toBe(true);
    expect(isClosedSupply("New")).toBe(false);
  });

  it("the office team's note is trimmed, limited and can be cleared", () => {
    const r = req({ id: "x", adminNote: "old" });
    const n = applyNote(r, "  Arriving Thursday  ", office, T1);
    expect(n.ok && n.req.adminNote).toBe("Arriving Thursday");
    const cleared = applyNote(r, "   ", office, T1);
    expect(cleared.ok && cleared.req.adminNote).toBe("");
    expect(applyNote(r, "x".repeat(SUPPLY_NOTE_MAX + 1), office, T1).ok).toBe(false);
  });

  it("Withdrawn has its own tab and sorts after Cancelled", () => {
    expect(parseSupplyTab("withdrawn")).toBe("Withdrawn");
    expect(supplyTabParam("Withdrawn")).toBe("withdrawn");
    const s = sortSupplies([req({ id: "w", status: "Withdrawn" }), req({ id: "c", status: "Cancelled" })], "status", "asc");
    expect(s.map(r => r.id)).toEqual(["c", "w"]);
  });
});
