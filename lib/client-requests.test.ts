import { describe, expect, it } from "vitest";
import type { CRMRequest } from "./crm-store";
import {
  DEFAULT_REQUEST_SORT, EMPTY_REQUEST_FILTER, dayTargetStatus, filterRequests, groupByDate, isFiltered,
  matchesSearch, nextSort, parseBudget, peopleOnTarget, requestTargetStatus, requestsPerDay, sortRequests,
  visibleRequests,
} from "./client-requests";

const TODAY = "2026-12-08";

let n = 0;
function req(p: Partial<CRMRequest>): CRMRequest {
  n++;
  return {
    id: `r${n}`, employeeId: "ahmed", employeeName: "Ahmed Khalil", date: TODAY,
    clientName: `Client ${n}`, clientNumber: "01012000000", leadSource: "Referral", budget: "2M EGP",
    feedback: "", submittedAt: `${p.date ?? TODAY}T09:${String(n % 60).padStart(2, "0")}:00.000Z`, ...p,
  };
}

const A = req({ id: "a", employeeId: "ahmed", employeeName: "Ahmed Khalil", date: "2026-12-06", clientName: "Yousef Attia", clientNumber: "01012000013", leadSource: "Instagram Ad", budget: "3M EGP", feedback: "Requested payment plan details." });
const B = req({ id: "b", employeeId: "ahmed", employeeName: "Ahmed Khalil", date: "2026-12-06", clientName: "dina Osman", budget: "EGP 2,500,000" });
const C = req({ id: "c", employeeId: "ahmed", employeeName: "Ahmed Khalil", date: "2026-12-06", clientName: "Karim Nabil", budget: "unknown" });
const D = req({ id: "d", employeeId: "hana", employeeName: "Hana Ibrahim", date: "2026-12-07", clientName: "Tamer Shafik", budget: "750K" });
const E = req({ id: "e", employeeId: "hana", employeeName: "Hana Ibrahim", date: TODAY, clientName: "Salma Ragheb", leadSource: "WhatsApp Campaign", budget: "5M EGP" });
const ALL = [A, B, C, D, E];
const perDay = requestsPerDay(ALL);
const statusOf = (r: CRMRequest) => requestTargetStatus(r, perDay, 3, TODAY);

describe("visibleRequests", () => {
  it("shows a broker or marketeer only their own requests", () => {
    expect(visibleRequests(ALL, "hana", false).map(r => r.id)).toEqual(["d", "e"]);
  });
  it("shows managers the whole team", () => {
    expect(visibleRequests(ALL, "omar", true)).toHaveLength(5);
  });
});

describe("daily target status", () => {
  it("is On target once the person reaches the target that day", () => {
    expect(dayTargetStatus(3, 3, "2026-12-01", TODAY)).toBe("On target");
    expect(dayTargetStatus(4, 3, TODAY, TODAY)).toBe("On target");
  });
  it("is In progress today and Missed target on a past day below target", () => {
    expect(dayTargetStatus(1, 3, TODAY, TODAY)).toBe("In progress");
    expect(dayTargetStatus(2, 3, "2026-12-07", TODAY)).toBe("Missed target");
  });
  it("counts per person per day, not across the team", () => {
    expect(statusOf(A)).toBe("On target");      // Ahmed: 3 on Dec 6
    expect(statusOf(D)).toBe("Missed target");  // Hana: 1 on Dec 7
    expect(statusOf(E)).toBe("In progress");    // Hana: 1 today
  });
  it("counts people on target today", () => {
    const today = [req({ employeeId: "x" }), req({ employeeId: "x" }), req({ employeeId: "x" }), req({ employeeId: "y" })];
    expect(peopleOnTarget(today, ["x", "y", "z"], 3, TODAY)).toBe(1);
  });
});

describe("filterRequests", () => {
  it("returns everything with the empty filter", () => {
    expect(filterRequests(ALL, EMPTY_REQUEST_FILTER, statusOf)).toHaveLength(5);
  });
  it("filters by salesperson, status and an inclusive date range", () => {
    expect(filterRequests(ALL, { ...EMPTY_REQUEST_FILTER, agentId: "hana" }, statusOf).map(r => r.id)).toEqual(["d", "e"]);
    expect(filterRequests(ALL, { ...EMPTY_REQUEST_FILTER, status: "Missed target" }, statusOf).map(r => r.id)).toEqual(["d"]);
    expect(filterRequests(ALL, { ...EMPTY_REQUEST_FILTER, from: "2026-12-07", to: TODAY }, statusOf).map(r => r.id)).toEqual(["d", "e"]);
    expect(filterRequests(ALL, { ...EMPTY_REQUEST_FILTER, to: "2026-12-06" }, statusOf).map(r => r.id)).toEqual(["a", "b", "c"]);
  });
  it("combines filters", () => {
    expect(filterRequests(ALL, { ...EMPTY_REQUEST_FILTER, agentId: "ahmed", q: "karim" }, statusOf).map(r => r.id)).toEqual(["c"]);
  });
});

describe("matchesSearch", () => {
  it("matches client, salesperson, source, budget and feedback, ignoring case", () => {
    expect(matchesSearch(A, "yousef")).toBe(true);
    expect(matchesSearch(A, "AHMED")).toBe(true);
    expect(matchesSearch(A, "instagram")).toBe(true);
    expect(matchesSearch(A, "payment plan")).toBe(true);
    expect(matchesSearch(A, "3m")).toBe(true);
    expect(matchesSearch(A, "nobody")).toBe(false);
  });
  it("matches phone digits whatever the formatting, from 3 digits", () => {
    expect(matchesSearch(A, "2000013")).toBe(true);
    expect(matchesSearch(A, "0101 200 0013")).toBe(true);
    expect(matchesSearch(A, "13")).toBe(false);
  });
});

describe("parseBudget", () => {
  it("reads the formats people type", () => {
    expect(parseBudget("4M EGP")).toBe(4_000_000);
    expect(parseBudget("EGP 2,500,000")).toBe(2_500_000);
    expect(parseBudget("750K")).toBe(750_000);
    expect(parseBudget("1.5 million")).toBe(1_500_000);
    expect(parseBudget("unknown")).toBeNull();
  });
});

describe("sortRequests", () => {
  const ids = (rs: CRMRequest[]) => rs.map(r => r.id);
  it("defaults to newest first", () => {
    expect(ids(sortRequests(ALL, DEFAULT_REQUEST_SORT, statusOf))[0]).toBe("e");
    expect(ids(sortRequests(ALL, DEFAULT_REQUEST_SORT, statusOf)).slice(-3).sort()).toEqual(["a", "b", "c"]);
  });
  it("sorts clients case-insensitively", () => {
    expect(ids(sortRequests(ALL, { key: "client", dir: "asc" }, statusOf))).toEqual(["b", "c", "e", "d", "a"]);
  });
  it("sorts budget by amount with unreadable budgets last in both directions", () => {
    expect(ids(sortRequests(ALL, { key: "budget", dir: "desc" }, statusOf))).toEqual(["e", "a", "b", "d", "c"]);
    expect(ids(sortRequests(ALL, { key: "budget", dir: "asc" }, statusOf))).toEqual(["d", "b", "a", "e", "c"]);
  });
  it("sorts status from missed to on target", () => {
    expect(ids(sortRequests(ALL, { key: "status", dir: "asc" }, statusOf))[0]).toBe("d");
  });
  it("does not change the input", () => {
    const copy = [...ALL];
    sortRequests(ALL, { key: "client", dir: "desc" }, statusOf);
    expect(ALL).toEqual(copy);
  });
});

describe("nextSort / isFiltered / groupByDate", () => {
  it("flips the active column and starts new columns in their natural direction", () => {
    expect(nextSort({ key: "date", dir: "desc" }, "date")).toEqual({ key: "date", dir: "asc" });
    expect(nextSort({ key: "date", dir: "desc" }, "client")).toEqual({ key: "client", dir: "asc" });
    expect(nextSort({ key: "client", dir: "asc" }, "budget")).toEqual({ key: "budget", dir: "desc" });
  });
  it("knows when a filter is active, relative to the default salesperson", () => {
    expect(isFiltered(EMPTY_REQUEST_FILTER)).toBe(false);
    expect(isFiltered({ ...EMPTY_REQUEST_FILTER, agentId: "omar" }, "omar")).toBe(false);
    expect(isFiltered({ ...EMPTY_REQUEST_FILTER, agentId: "all" }, "omar")).toBe(true);
    expect(isFiltered({ ...EMPTY_REQUEST_FILTER, q: "  " })).toBe(false);
  });
  it("groups a date-sorted list by day", () => {
    const g = groupByDate(sortRequests(ALL, DEFAULT_REQUEST_SORT, statusOf));
    expect(g.map(x => [x.date, x.items.length])).toEqual([[TODAY, 1], ["2026-12-07", 1], ["2026-12-06", 3]]);
  });
});
