// Settings › Audit Trail: stats, tone and CSV. Tested in audit-view.test.ts.
import type { AuditCategory, AuditEntry } from "./audit-log";
import { toCsv } from "./csv";
import { fmtDateGB, fmtTimeShort } from "./format";

export const AUDIT_CATEGORY_LABEL: Record<AuditCategory, string> = {
  auth: "Security", hr: "HR", recruitment: "Recruitment", admin: "Settings", crm: "CRM", leads: "Leads", documents: "Documents", payroll: "Payroll",
};

const DAY = 86_400_000;
const HR_DECISIONS = new Set(["leave_approved", "leave_declined", "excuse_approved", "excuse_declined", "outside_meeting_approved", "outside_meeting_declined"]);

export function auditStats(entries: readonly AuditEntry[], now: number = Date.now()) {
  const age = (e: AuditEntry) => now - new Date(e.at).getTime();
  return {
    total: entries.length,
    today: entries.filter(e => age(e) < DAY).length,
    failedLogins7d: entries.filter(e => e.action === "login_failed" && age(e) < 7 * DAY).length,
    hrDecisions: entries.filter(e => HR_DECISIONS.has(e.action)).length,
  };
}

/** Semantic tone of an event: a failure or removal, a success, or neither. */
export function auditTone(action: string): "danger" | "success" | "neutral" {
  if (action === "login_failed" || action.includes("declined") || action.includes("rejected") || action.endsWith("_deleted")) return "danger";
  if (action === "login_success" || action.includes("approved") || action.includes("accepted") || action === "employee_created" || action === "employee_onboarded") return "success";
  return "neutral";
}

export function auditWhen(iso: string): string {
  return `${fmtDateGB(iso)}, ${fmtTimeShort(iso)}`;
}

/** Spreadsheet-safe CSV (formula cells neutralised by lib/csv). */
export function auditCsv(entries: readonly AuditEntry[]): string {
  return toCsv(
    ["Time", "Category", "Event", "Actor", "Subject", "Details"],
    entries.map(e => [auditWhen(e.at), AUDIT_CATEGORY_LABEL[e.category] ?? e.category, e.description, e.actorName ?? "", e.subjectName ?? "", e.details ?? ""]),
  );
}
