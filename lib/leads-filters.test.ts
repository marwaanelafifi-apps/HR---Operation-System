import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  isOverdue, matchesQuickFilter, visibleQuickFilters, sortLeads, quickFilterCounts,
} from "./leads-filters";
import type { Lead, LeadsIdentity } from "./leads-store";

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeLead(id: string, overrides: Partial<Lead> = {}): Lead {
  return {
    id, clientName: "Client " + id, clientNumber: "0100" + id,
    interestType: "Buy", interestDetails: "", budget: "", unitType: "",
    source: "Cold Call", channel: "Marketing Organic",
    submittedById: "mkt-1", submittedByName: "Marketer",
    assignedToId: "default-broker", assignedToName: "Default Broker",
    status: "Fresh", starRating: 0,
    leadDate: "2026-12-01", notes: "",
    lastActionType: null, lastActionDate: null,
    createdAt: "2026-12-01T10:00:00Z",
    ...overrides,
  } as Lead;
}

function makeIdentity(overrides: Partial<LeadsIdentity> = {}): LeadsIdentity {
  return {
    employeeId: "emp-1", employeeName: "Test User", employeeRole: "Sales Manager",
    team: "Marketing Organic", isFullAccess: false, isManager: true, isMarketing: false, isSales: false,
    ...overrides,
  };
}

// ── isOverdue ─────────────────────────────────────────────────────────────────

describe("isOverdue", () => {
  beforeEach(() => {
    // Pin "today" to 2026-12-15 for all tests in this block
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00"));
  });
  afterEach(() => vi.useRealTimers());

  it("returns false when no nextActionDate", () => {
    expect(isOverdue(makeLead("a", { nextActionDate: undefined }))).toBe(false);
  });

  it("returns true when nextActionDate is before today", () => {
    expect(isOverdue(makeLead("b", { nextActionDate: "2026-12-14" }))).toBe(true);
    expect(isOverdue(makeLead("c", { nextActionDate: "2026-11-01" }))).toBe(true);
  });

  it("returns false when nextActionDate is today", () => {
    expect(isOverdue(makeLead("d", { nextActionDate: "2026-12-15" }))).toBe(false);
  });

  it("returns false when nextActionDate is in the future", () => {
    expect(isOverdue(makeLead("e", { nextActionDate: "2026-12-16" }))).toBe(false);
    expect(isOverdue(makeLead("f", { nextActionDate: "2027-01-01" }))).toBe(false);
  });
});

// ── matchesQuickFilter ────────────────────────────────────────────────────────

describe("matchesQuickFilter", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00"));
  });
  afterEach(() => vi.useRealTimers());

  it("null filter always returns true", () => {
    expect(matchesQuickFilter(makeLead("x"), null)).toBe(true);
  });

  it("overdue: true only for past nextActionDate", () => {
    expect(matchesQuickFilter(makeLead("a", { nextActionDate: "2026-12-14" }), "overdue")).toBe(true);
    expect(matchesQuickFilter(makeLead("b", { nextActionDate: "2026-12-15" }), "overdue")).toBe(false);
    expect(matchesQuickFilter(makeLead("c", { nextActionDate: undefined }), "overdue")).toBe(false);
  });

  it("unassigned: true when assignedToId is falsy", () => {
    expect(matchesQuickFilter(makeLead("a", { assignedToId: undefined }), "unassigned")).toBe(true);
    expect(matchesQuickFilter(makeLead("b", { assignedToId: "" }), "unassigned")).toBe(true);
    expect(matchesQuickFilter(makeLead("c", { assignedToId: "broker-1" }), "unassigned")).toBe(false);
  });

  it("urgent: true only when assignmentUrgent is set", () => {
    expect(matchesQuickFilter(makeLead("a", { assignmentUrgent: true }), "urgent")).toBe(true);
    expect(matchesQuickFilter(makeLead("b", { assignmentUrgent: false }), "urgent")).toBe(false);
    expect(matchesQuickFilter(makeLead("c"), "urgent")).toBe(false);
  });

  it("today: true when nextActionDate matches today", () => {
    expect(matchesQuickFilter(makeLead("a", { nextActionDate: "2026-12-15" }), "today")).toBe(true);
    expect(matchesQuickFilter(makeLead("b", { nextActionDate: "2026-12-14" }), "today")).toBe(false);
    expect(matchesQuickFilter(makeLead("c", { nextActionDate: "2026-12-16" }), "today")).toBe(false);
  });
});

// ── visibleQuickFilters ───────────────────────────────────────────────────────

describe("visibleQuickFilters — per role", () => {
  it("manager sees all 4 filters including unassigned", () => {
    const id = makeIdentity({ isManager: true, isSales: false });
    const filters = visibleQuickFilters(id);
    expect(filters).toContain("overdue");
    expect(filters).toContain("unassigned");
    expect(filters).toContain("urgent");
    expect(filters).toContain("today");
  });

  it("broker (isSales=true) does NOT see unassigned", () => {
    const id = makeIdentity({ isManager: false, isSales: true, isFullAccess: false });
    const filters = visibleQuickFilters(id);
    expect(filters).not.toContain("unassigned");
    expect(filters).toContain("urgent");
  });

  it("marketer (isMarketing=true, isSales=false) does not see unassigned, does not see urgent", () => {
    const id = makeIdentity({ isManager: false, isSales: false, isMarketing: true, isFullAccess: false });
    const filters = visibleQuickFilters(id);
    expect(filters).not.toContain("unassigned");
    expect(filters).not.toContain("urgent");
    expect(filters).toContain("overdue");
    expect(filters).toContain("today");
  });

  it("CEO (isFullAccess=true) sees all 4 filters", () => {
    const id = makeIdentity({ isFullAccess: true, isManager: false, isSales: false });
    const filters = visibleQuickFilters(id);
    expect(filters).toContain("unassigned");
    expect(filters).toContain("urgent");
  });
});

// ── sortLeads ─────────────────────────────────────────────────────────────────

describe("sortLeads", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00"));
  });
  afterEach(() => vi.useRealTimers());

  const alpha   = makeLead("a", { clientName: "Alpha", status: "Fresh", createdAt: "2026-11-01T00:00:00Z", starRating: 3 });
  const beta    = makeLead("b", { clientName: "Beta",  status: "Won",   createdAt: "2026-12-01T00:00:00Z", starRating: 5 });
  const gamma   = makeLead("g", { clientName: "Gamma", status: "Contacted", createdAt: "2026-10-01T00:00:00Z", starRating: 1 });

  it("sorts by clientName asc", () => {
    const sorted = sortLeads([gamma, alpha, beta], "clientName", "asc");
    expect(sorted.map(l => l.clientName)).toEqual(["Alpha", "Beta", "Gamma"]);
  });

  it("sorts by clientName desc", () => {
    const sorted = sortLeads([alpha, beta, gamma], "clientName", "desc");
    expect(sorted.map(l => l.clientName)).toEqual(["Gamma", "Beta", "Alpha"]);
  });

  it("sorts by status asc", () => {
    const sorted = sortLeads([beta, gamma, alpha], "status", "asc");
    expect(sorted.map(l => l.status)).toEqual(["Contacted", "Fresh", "Won"]);
  });

  it("sorts by createdAt desc (default) — newest first", () => {
    const sorted = sortLeads([alpha, gamma, beta], "createdAt", "desc");
    expect(sorted[0].clientName).toBe("Beta");
    expect(sorted[2].clientName).toBe("Gamma");
  });

  it("sorts by starRating desc — highest first", () => {
    const sorted = sortLeads([gamma, alpha, beta], "starRating", "desc");
    expect(sorted[0].starRating).toBe(5);
  });

  it("urgent leads always sort to top regardless of key", () => {
    const urgent  = makeLead("u", { clientName: "Zzz", assignmentUrgent: true });
    const normal  = makeLead("n", { clientName: "Aaa" });
    const sorted  = sortLeads([normal, urgent], "clientName", "asc");
    expect(sorted[0].id).toBe("u");
  });

  it("overdue nextAction leads sort before future ones within nextActionDate key", () => {
    const overdue = makeLead("od", { nextActionDate: "2026-12-10" });
    const future  = makeLead("ft", { nextActionDate: "2026-12-20" });
    const sorted  = sortLeads([future, overdue], "nextActionDate", "asc");
    expect(sorted[0].id).toBe("od");
  });
});

// ── quickFilterCounts ─────────────────────────────────────────────────────────

describe("quickFilterCounts", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T12:00:00"));
  });
  afterEach(() => vi.useRealTimers());

  it("counts each category correctly", () => {
    const leads = [
      makeLead("1", { nextActionDate: "2026-12-14" }),               // overdue
      makeLead("2", { assignedToId: undefined }),                      // unassigned
      makeLead("3", { assignmentUrgent: true }),                       // urgent
      makeLead("4", { nextActionDate: "2026-12-15" }),               // today
      makeLead("5", { nextActionDate: "2026-12-16" }),               // none of the above
    ];
    const counts = quickFilterCounts(leads);
    expect(counts.overdue).toBe(1);
    expect(counts.unassigned).toBe(1);
    expect(counts.urgent).toBe(1);
    expect(counts.today).toBe(1);
  });

  it("returns zeros for an empty array", () => {
    const counts = quickFilterCounts([]);
    expect(counts.overdue).toBe(0);
    expect(counts.unassigned).toBe(0);
    expect(counts.urgent).toBe(0);
    expect(counts.today).toBe(0);
  });
});
