// Employee Profile rules (pure, tested in employee-profile.test.ts). Stores are read, never reshaped.

import type { Employee } from "./employees-store";
import type { DocStatus, EmployeeDocument } from "./employee-documents-store";
import type { EquipmentItem } from "./equipment-store";
import type { AuditEntry } from "./audit-log";
import type { CRMDeduction } from "./crm-store";
import { daysUntil } from "./hr-employees";

export type ProfileTab = "overview" | "documents" | "attendance" | "requests" | "probation" | "activity";

export const PROFILE_TABS: readonly { key: ProfileTab; label: string; hrOnly?: boolean }[] = [
  { key: "overview", label: "Overview" },
  { key: "documents", label: "Documents" },
  { key: "attendance", label: "Attendance" },
  { key: "requests", label: "Requests" },
  { key: "probation", label: "Probation", hrOnly: true },
  { key: "activity", label: "Activity", hrOnly: true },
];

/**
 * Tabs for this viewer: the person themselves never sees Probation decisions or the HR activity
 * log; a Sales Manager on a team member's profile (`workOnly`) sees the Overview only.
 */
export function profileTabs(hrView: boolean, workOnly = false) {
  if (workOnly) return PROFILE_TABS.filter(t => t.key === "overview");
  return PROFILE_TABS.filter(t => hrView || !t.hrOnly);
}

export function parseProfileTab(q: string | null | undefined, hrView: boolean, workOnly = false): ProfileTab {
  return profileTabs(hrView, workOnly).find(t => t.key === q)?.key ?? "overview";
}

/** The query string with `tab` set (Overview is the default, so it drops `tab`); other params kept. */
export function profileTabQuery(current: string, tab: ProfileTab): string {
  const p = new URLSearchParams(current);
  if (tab === "overview") p.delete("tab"); else p.set("tab", tab);
  return p.toString();
}

/** "Not requested" (never "Pending", which read as if something had been asked for). */
export const DOC_STATUS_LABEL: Record<DocStatus, string> = {
  pending: "Not requested",
  requested: "Requested",
  employee_submitted: "Waiting for HR review",
  received: "Received",
};
export const DOC_STATUS_TONE: Record<DocStatus, "neutral" | "warning" | "info" | "success"> = {
  pending: "neutral", requested: "warning", employee_submitted: "info", received: "success",
};

export function docProgress(docs: EmployeeDocument[]) {
  const required = docs.filter(d => d.required);
  return {
    received: docs.filter(d => d.status === "received").length,
    total: docs.length,
    requiredReceived: required.filter(d => d.status === "received").length,
    requiredTotal: required.length,
    toRequest: docs.filter(d => d.status === "pending").length,
    toReview: docs.filter(d => d.status === "employee_submitted").length,
    withEmployee: docs.filter(d => d.status === "requested").length,
  };
}

/** Sign-in state in words (HR only). */
export function accountStatus(emp: Employee, hasLogin: boolean, linkExpired: boolean, now: Date = new Date()): string {
  if (hasLogin) return emp.mustChangePassword ? "Can sign in · must change the password first" : "Can sign in";
  if (emp.welcomeToken && emp.welcomeTokenCreatedAt) {
    const age = Math.floor((now.getTime() - new Date(emp.welcomeTokenCreatedAt).getTime()) / 86_400_000);
    const ago = age === 0 ? "today" : `${age} day${age === 1 ? "" : "s"} ago`;
    return linkExpired ? `Welcome link expired (sent ${ago})` : `Welcome link sent ${ago}, not used yet`;
  }
  return "No sign-in account yet";
}

/** This month's deductions and bonuses in days (legacy records without `kind` are deductions). */
export function monthAdjustments(list: CRMDeduction[]): { deduction: number; bonus: number } {
  return {
    deduction: list.filter(d => d.kind !== "bonus").reduce((s, d) => s + d.deductionDays, 0),
    bonus: list.filter(d => d.kind === "bonus").reduce((s, d) => s + d.deductionDays, 0),
  };
}

export type ProbationDecision = "Confirmed" | "Extended" | "Let go";

/** Extending needs a new end date after today; the other outcomes need nothing extra. */
export function probationDecisionError(decision: ProbationDecision | null, newEnd: string, now: Date = new Date()): string | undefined {
  if (!decision) return "Choose an outcome.";
  if (decision === "Extended" && (!newEnd || daysUntil(newEnd, now) <= 0)) return "Pick the new end date (after today).";
  return undefined;
}

export type ActivityItem = { at: string; text: string };

/** What happened to this person, newest first: documents, equipment, probation and the audit trail. */
export function profileActivity(emp: Employee, docs: EmployeeDocument[], equipment: EquipmentItem[], audit: AuditEntry[]): ActivityItem[] {
  const out: ActivityItem[] = [];
  for (const d of docs) {
    if (d.requestedAt) out.push({ at: d.requestedAt, text: `${d.name} requested${d.requestedBy ? ` by ${d.requestedBy}` : ""}` });
    if (d.submittedAt) out.push({ at: d.submittedAt, text: `${d.name} submitted by ${emp.name}` });
    if (d.receivedAt) out.push({ at: d.receivedAt, text: `${d.name} received${d.receivedBy ? ` by ${d.receivedBy}` : ""}` });
  }
  for (const e of equipment) out.push({ at: e.assignedAt, text: `${e.name} assigned by ${e.assignedBy}` });
  if (emp.probationDecidedAt && emp.probationOutcome) {
    out.push({ at: emp.probationDecidedAt, text: `Probation: ${emp.probationOutcome}${emp.probationDecidedBy ? ` (by ${emp.probationDecidedBy})` : ""}` });
  }
  for (const a of audit) {
    if (a.subjectId === emp.id || (!a.subjectId && a.subjectName === emp.name)) {
      out.push({ at: a.at, text: `${a.description}${a.actorName ? ` (by ${a.actorName})` : ""}` });
    }
  }
  return out.filter(x => !Number.isNaN(new Date(x.at).getTime())).sort((a, b) => b.at.localeCompare(a.at));
}

/** Who may create sign-in accounts and reissue welcome links from a profile (unchanged rule, moved here). */
export const LOGIN_MANAGER_ROLES: readonly string[] = ["CEO / Owner", "Sales Manager", "Operations Admin", "Finance"];
