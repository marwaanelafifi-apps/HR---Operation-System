import { describe, expect, it } from "vitest";
import type { ExcuseRequest } from "./requests-store";
import { leaveDaysUsed, type LetterRequest, type VacationRequest } from "./hr-requests-store";
import {
  DEFAULT_HISTORY_SORT, DEFAULT_QUEUE_SORT, EMPTY_REQUEST_FILTERS, canWithdraw, decisionAuditAction, decisionNoteError, withdrawAuditAction,
  filterRequestItems, requestCounts, requestDay, requestSummary, requestWhen, sortRequestItems, statusLabel,
  toRequestItems, toggleRequestSort,
} from "./hr-request-items";

const leave = (over: Partial<VacationRequest> = {}): VacationRequest => ({
  id: "v1", employeeId: "mona", employeeName: "Mona Adel", leaveType: "Annual", fromDate: "2026-12-14", toDate: "2026-12-16",
  days: 3, reason: "Family trip", status: "pending", submittedAt: "2026-12-01T08:00:00", ...over,
});
const excuse = (over: Partial<ExcuseRequest> = {}): ExcuseRequest => ({
  id: "e1", employeeName: "Ahmed Khalil", date: "2026-12-11", slot: "Morning", reason: "Doctor", status: "approved",
  submittedAt: "2026-12-10T09:00:00", hoursUsed: 1.5, fromTime: "09:00", toTime: "10:30", ...over,
});
const letter = (over: Partial<LetterRequest> = {}): LetterRequest => ({
  id: "l1", employeeName: "Ahmed Khalil", letterType: "Salary certificate", addressedTo: "CIB", purpose: "Bank loan",
  neededBy: "2026-12-20", status: "rejected", submittedAt: "2026-12-05T10:00:00", decisionNote: "Ask Finance", ...over,
});
const src = { vacations: [leave()], excuses: [excuse(), excuse({ id: "e2", isAutoDeducted: true, status: "approved" })], letters: [letter()] };

describe("request items", () => {
  it("keeps auto-deducted excuses out of HR's queue but in the employee's history", () => {
    expect(toRequestItems(src).map(i => i.data.id)).toEqual(["v1", "e1", "l1"]);
    expect(toRequestItems(src, { includeAutoDeducted: true })).toHaveLength(4);
  });
  it("describes each request without numeric dates", () => {
    const [l, e, t] = toRequestItems(src);
    expect(requestWhen(l)).toBe("14 – 16 Dec 2026");
    expect(requestWhen(e).replace(/ /g, " ")).toBe("11 Dec 2026 · 9:00 AM – 10:30 AM");
    expect(requestWhen(t)).toBe("Needed by 20 Dec 2026");
    expect(requestSummary(l)).toBe("Annual · 3 days");
    expect(requestSummary(e)).toBe("Arrive late · 1.5 hours");
    expect(requestSummary(t)).toBe("Salary certificate · Bank loan");
    expect(requestDay(t)).toBe("2026-12-05");
    expect(statusLabel("rejected")).toBe("Declined");
    expect(statusLabel("pending")).toBe("Waiting");
  });
  it("filters by type, status and search, and counts for the other filter", () => {
    const items = toRequestItems(src);
    expect(filterRequestItems(items, { ...EMPTY_REQUEST_FILTERS, kind: "excuse" }).map(i => i.data.id)).toEqual(["e1"]);
    expect(filterRequestItems(items, { ...EMPTY_REQUEST_FILTERS, status: "pending" }).map(i => i.data.id)).toEqual(["v1"]);
    expect(filterRequestItems(items, { ...EMPTY_REQUEST_FILTERS, search: "bank" }).map(i => i.data.id)).toEqual(["l1"]);
    expect(filterRequestItems(items, { ...EMPTY_REQUEST_FILTERS, search: "mona" }).map(i => i.data.id)).toEqual(["v1"]);
    const c = requestCounts(items, { ...EMPTY_REQUEST_FILTERS, status: "pending" });
    expect(c.status).toEqual({ all: 3, pending: 1, approved: 1, rejected: 1, withdrawn: 0 });
    expect(c.kind).toEqual({ all: 1, leave: 1, excuse: 0, letter: 0 });
  });
  it("sorts the queue by request day and the history by submission", () => {
    const items = toRequestItems(src);
    expect(sortRequestItems(items, DEFAULT_QUEUE_SORT).map(i => i.data.id)).toEqual(["v1", "e1", "l1"]);
    expect(sortRequestItems(items, DEFAULT_HISTORY_SORT).map(i => i.data.id)).toEqual(["e1", "l1", "v1"]);
    expect(sortRequestItems(items, { key: "status", dir: "asc" }).map(i => i.data.id)).toEqual(["v1", "e1", "l1"]);
    expect(sortRequestItems(items, { key: "employee", dir: "asc" }).map(i => i.data.employeeName)).toEqual(["Ahmed Khalil", "Ahmed Khalil", "Mona Adel"]);
    expect(toggleRequestSort(DEFAULT_QUEUE_SORT, "date")).toEqual({ key: "date", dir: "asc" });
    expect(toggleRequestSort(DEFAULT_QUEUE_SORT, "employee")).toEqual({ key: "employee", dir: "asc" });
  });
  it("requires a reason to decline, not to approve, and keeps the audit action names", () => {
    expect(decisionNoteError("rejected", "  ")).toMatch(/reason/);
    expect(decisionNoteError("rejected", "No cover that week")).toBeUndefined();
    expect(decisionNoteError("approved", "")).toBeUndefined();
    expect(decisionAuditAction("leave", "approved")).toBe("leave_approved");
    expect(decisionAuditAction("excuse", "rejected")).toBe("excuse_declined");
    expect(decisionAuditAction("letter", "rejected")).toBe("letter_declined");
  });
});

describe("withdraw (Phase 6d A1)", () => {
  const me = { employeeId: "mona", employeeName: "Mona Adel" };
  it("only the owner, only while waiting", () => {
    const [l] = toRequestItems({ vacations: [leave()], excuses: [], letters: [] });
    expect(canWithdraw(l, me)).toBe(true);
    expect(canWithdraw(l, { employeeId: "other", employeeName: "Mona Adel" })).toBe(false);
    const [decided] = toRequestItems({ vacations: [leave({ status: "approved" })], excuses: [], letters: [] });
    expect(canWithdraw(decided, me)).toBe(false);
  });
  it("legacy records without an id match by name", () => {
    const [e] = toRequestItems({ vacations: [], excuses: [excuse({ status: "pending", employeeName: "Mona Adel" })], letters: [] });
    expect(canWithdraw(e, me)).toBe(true);
    const [withId] = toRequestItems({ vacations: [], excuses: [excuse({ status: "pending", employeeId: "x", employeeName: "Mona Adel" })], letters: [] });
    expect(canWithdraw(withId, me)).toBe(false);
  });
  it("Withdrawn has its own label, filter and count", () => {
    const items = toRequestItems({ vacations: [leave({ status: "withdrawn" }), leave({ id: "v2" })], excuses: [], letters: [] });
    expect(statusLabel("withdrawn")).toBe("Withdrawn");
    const c = requestCounts(items, EMPTY_REQUEST_FILTERS);
    expect(c.status.withdrawn).toBe(1);
    expect(c.status.pending).toBe(1);
    expect(filterRequestItems(items, { ...EMPTY_REQUEST_FILTERS, status: "withdrawn" }).map(i => i.data.id)).toEqual(["v1"]);
    expect(withdrawAuditAction("letter")).toBe("letter_withdrawn");
  });
  it("withdrawn and declined leave never count against the balance", () => {
    const list = [
      leave({ id: "a", days: 3, status: "approved" }),
      leave({ id: "b", days: 2, status: "pending" }),
      leave({ id: "c", days: 4, status: "withdrawn" }),
      leave({ id: "d", days: 1, status: "rejected" }),
    ];
    expect(leaveDaysUsed(list, "mona", 2026)).toBe(5);
  });
});
