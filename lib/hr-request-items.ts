// Leave, excuse and HR-letter requests as one list: HR › Approvals (review queue) and My requests
// (history). Pure rules, tested in hr-request-items.test.ts. Store shapes and keys are unchanged;
// this file only reads them.

import type { ExcuseRequest } from "./requests-store";
import type { LetterRequest, VacationRequest } from "./hr-requests-store";
import { fmtDateGB, fmtDateRange, localDateISO, timeLabel } from "./format";
import { leaveTypeShort } from "./leave-rules";

export type RequestKind = "leave" | "excuse" | "letter";

export type HRRequestItem =
  | { kind: "leave"; data: VacationRequest }
  | { kind: "excuse"; data: ExcuseRequest }
  | { kind: "letter"; data: LetterRequest };

export const KIND_LABEL: Record<RequestKind, string> = { leave: "Leave", excuse: "Excuse", letter: "HR letter" };

/** Status wording used everywhere (StatusPill maps Waiting / Approved / Declined / Cancelled to tones). */
export const STATUS_LABEL: Record<string, string> = {
  pending: "Waiting",
  approved: "Approved",
  rejected: "Declined",
  cancellation_pending: "Cancel pending",
  cancelled: "Cancelled",
  reschedule_pending: "Reschedule pending",
  withdrawn: "Withdrawn",
};

export function statusLabel(status: string): string {
  return STATUS_LABEL[status] ?? status;
}

export function itemKey(item: HRRequestItem): string {
  return `${item.kind}-${item.data.id}`;
}

/**
 * Every request as one list. `includeAutoDeducted` keeps excuses the system took from the balance
 * for a late arrival: they belong in the employee's own history, never in HR's review queue.
 */
export function toRequestItems(
  src: { vacations: VacationRequest[]; excuses: ExcuseRequest[]; letters: LetterRequest[] },
  opts: { includeAutoDeducted?: boolean } = {},
): HRRequestItem[] {
  return [
    ...src.vacations.map(data => ({ kind: "leave" as const, data })),
    ...src.excuses.filter(e => opts.includeAutoDeducted || !e.isAutoDeducted).map(data => ({ kind: "excuse" as const, data })),
    ...src.letters.map(data => ({ kind: "letter" as const, data })),
  ];
}

/** The calendar day a request is about: leave start, excuse day, letter submitted day. */
export function requestDay(item: HRRequestItem): string {
  if (item.kind === "leave") return item.data.fromDate;
  if (item.kind === "excuse") return item.data.date;
  return localDateISO(new Date(item.data.submittedAt));
}

/** "5 – 8 Dec 2026", "11 Dec 2026 · 9:00 AM – 10:30 AM", "Needed by 20 Dec 2026". Never numeric. */
export function requestWhen(item: HRRequestItem): string {
  if (item.kind === "leave") return fmtDateRange(item.data.fromDate, item.data.toDate);
  if (item.kind === "excuse") {
    const e = item.data;
    const time = e.fromTime ? ` · ${timeLabel(e.fromTime)}${e.toTime ? ` – ${timeLabel(e.toTime)}` : ""}` : "";
    return `${fmtDateGB(e.date)}${time}`;
  }
  return item.data.neededBy ? `Needed by ${fmtDateGB(item.data.neededBy)}` : `Sent ${fmtDateGB(item.data.submittedAt)}`;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** One line about what was asked: "Annual · 3 days", "Morning slot · 1.5 hours", "Salary certificate · Bank". */
export function requestSummary(item: HRRequestItem): string {
  if (item.kind === "leave") return `${leaveTypeShort(item.data.leaveType)} · ${plural(item.data.days, "day")}`;
  if (item.kind === "excuse") {
    const h = item.data.hoursUsed ?? 1;
    return `${item.data.slot === "Morning" ? "Arrive late" : "Leave early"} · ${plural(h, "hour")}${item.data.isAutoDeducted ? " (automatic)" : ""}`;
  }
  return `${item.data.letterType ?? "Letter"} · ${item.data.purpose}`;
}

export function requestReason(item: HRRequestItem): string {
  if (item.kind === "letter") return item.data.purpose;
  return item.data.reason;
}

// ── Filters, counts and sorting ──────────────────────────────────────────────

export type StatusFilter = "pending" | "approved" | "rejected" | "withdrawn" | "all";
export type KindFilter = RequestKind | "all";
export type RequestFilters = { kind: KindFilter; status: StatusFilter; search: string };

export const EMPTY_REQUEST_FILTERS: RequestFilters = { kind: "all", status: "all", search: "" };

export function filterRequestItems(items: HRRequestItem[], f: RequestFilters): HRRequestItem[] {
  const q = f.search.trim().toLowerCase();
  return items.filter(i =>
    (f.kind === "all" || i.kind === f.kind)
    && (f.status === "all" || i.data.status === f.status)
    && (!q || [i.data.employeeName, requestSummary(i), requestReason(i), KIND_LABEL[i.kind]].join(" ").toLowerCase().includes(q)),
  );
}

/** Counts for the filter controls: statuses follow the kind filter, kinds follow the status filter. */
export function requestCounts(items: HRRequestItem[], f: RequestFilters) {
  const byKind = filterRequestItems(items, { ...f, kind: "all" });
  const byStatus = filterRequestItems(items, { ...f, status: "all" });
  const count = <T,>(xs: T[], pred: (x: T) => boolean) => xs.filter(pred).length;
  return {
    status: {
      all: byStatus.length,
      pending: count(byStatus, i => i.data.status === "pending"),
      approved: count(byStatus, i => i.data.status === "approved"),
      rejected: count(byStatus, i => i.data.status === "rejected"),
      withdrawn: count(byStatus, i => i.data.status === "withdrawn"),
    } as Record<StatusFilter, number>,
    kind: {
      all: byKind.length,
      leave: count(byKind, i => i.kind === "leave"),
      excuse: count(byKind, i => i.kind === "excuse"),
      letter: count(byKind, i => i.kind === "letter"),
    } as Record<KindFilter, number>,
  };
}

export type RequestSortKey = "type" | "employee" | "date" | "submitted" | "status";
export type RequestSort = { key: RequestSortKey; dir: "asc" | "desc" };
/** HR's queue opened with the latest request day first; it still does. */
export const DEFAULT_QUEUE_SORT: RequestSort = { key: "date", dir: "desc" };
/** An employee's own history: newest submission first. */
export const DEFAULT_HISTORY_SORT: RequestSort = { key: "submitted", dir: "desc" };

const STATUS_ORDER = ["pending", "cancellation_pending", "reschedule_pending", "approved", "rejected", "withdrawn", "cancelled"];

export function sortRequestItems(items: HRRequestItem[], sort: RequestSort): HRRequestItem[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  const cmp = (a: HRRequestItem, b: HRRequestItem): number => {
    switch (sort.key) {
      case "type": return KIND_LABEL[a.kind].localeCompare(KIND_LABEL[b.kind]);
      case "employee": return a.data.employeeName.localeCompare(b.data.employeeName);
      case "date": return requestDay(a).localeCompare(requestDay(b));
      case "submitted": return a.data.submittedAt.localeCompare(b.data.submittedAt);
      case "status": return STATUS_ORDER.indexOf(a.data.status) - STATUS_ORDER.indexOf(b.data.status);
    }
  };
  return [...items].sort((a, b) => sign * cmp(a, b) || b.data.submittedAt.localeCompare(a.data.submittedAt));
}

export function toggleRequestSort(current: RequestSort, key: RequestSortKey): RequestSort {
  if (current.key === key) return { key, dir: current.dir === "asc" ? "desc" : "asc" };
  return { key, dir: key === "date" || key === "submitted" ? "desc" : "asc" };
}

// ── Withdraw ─────────────────────────────────────────────────────────────────

/** The person may withdraw their own request only while it is still waiting for HR. */
export function canWithdraw(item: HRRequestItem, me: { employeeId: string; employeeName: string }): boolean {
  if (item.data.status !== "pending") return false;
  const d = item.data as { employeeId?: string; employeeName: string };
  return d.employeeId ? d.employeeId === me.employeeId : d.employeeName.trim().toLowerCase() === me.employeeName.trim().toLowerCase();
}

/** Audit action key for a withdrawal: `leave_withdrawn`, `excuse_withdrawn`, `letter_withdrawn`. */
export function withdrawAuditAction(kind: RequestKind): string {
  return `${kind}_withdrawn`;
}

// ── Decisions ────────────────────────────────────────────────────────────────

/** Declining needs a reason the employee can read (approving takes an optional note). */
export function decisionNoteError(decision: "approved" | "rejected", note: string): string | undefined {
  if (decision === "rejected" && note.trim().length < 3) return "Write a short reason. The employee sees it with the decision.";
  return undefined;
}

/** Audit action key, unchanged from the old inline approvals table. */
export function decisionAuditAction(kind: RequestKind, decision: "approved" | "rejected"): string {
  const base = kind === "excuse" ? "excuse" : kind === "leave" ? "leave" : "letter";
  return `${base}_${decision === "approved" ? "approved" : "declined"}`;
}
