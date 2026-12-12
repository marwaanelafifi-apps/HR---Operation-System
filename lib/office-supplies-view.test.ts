import { describe, expect, it } from "vitest";
import type { OfficeSupplyRequest } from "./office-supplies-store";
import {
  EMPTY_SUPPLY_FILTERS, filterSupplies, hasSupplyFilters, itemsSummary, parseSupplyCost, parseSupplyTab,
  sortSupplies, statusNeedsCost, supplyCounts, supplyTabParam, validateSupplyItems, visibleSupplies,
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
    expect(supplyCounts(all)).toEqual({ all: 4, New: 1, "In Progress": 1, Done: 1, Cancelled: 1 });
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
    expect(parseSupplyCost("")).toEqual({ ok: true, cost: undefined });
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
