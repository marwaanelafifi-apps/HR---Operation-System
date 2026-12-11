import { describe, expect, it } from "vitest";
import type { Employee } from "./employees-store";
import type { EmployeeDocument } from "./employee-documents-store";
import type { AuditEntry } from "./audit-log";
import type { CRMDeduction } from "./crm-store";
import {
  DOC_STATUS_LABEL, accountStatus, docProgress, monthAdjustments, parseProfileTab, probationDecisionError, profileTabQuery, profileActivity, profileTabs,
} from "./employee-profile";

const now = new Date("2026-12-11T12:00:00");
const emp = (over: Partial<Employee> = {}): Employee => ({ id: "ahmed", name: "Ahmed Khalil", role: "Broker", department: "Sales", status: "Active", email: "a@b.c", location: "", joined: "2023-01-01", ...over });
const doc = (over: Partial<EmployeeDocument> = {}): EmployeeDocument => ({ id: "d", employeeId: "ahmed", name: "CV", nameAr: "", required: true, status: "pending", ...over });

describe("employee profile", () => {
  it("hides probation and activity from the person themselves", () => {
    expect(profileTabs(false).map(t => t.key)).toEqual(["overview", "documents", "attendance", "requests"]);
    expect(profileTabs(true)).toHaveLength(6);
    expect(parseProfileTab("probation", false)).toBe("overview");
    expect(parseProfileTab("probation", true)).toBe("probation");
  });
  it("names document states plainly and counts progress", () => {
    expect(DOC_STATUS_LABEL.pending).toBe("Not requested");
    const p = docProgress([doc(), doc({ id: "2", status: "received" }), doc({ id: "3", required: false, status: "employee_submitted" }), doc({ id: "4", status: "requested" })]);
    expect(p).toMatchObject({ received: 1, total: 4, requiredReceived: 1, requiredTotal: 3, toRequest: 1, toReview: 1, withEmployee: 1 });
  });
  it("describes the sign-in account", () => {
    expect(accountStatus(emp({ mustChangePassword: true }), true, false, now)).toMatch(/must change/);
    expect(accountStatus(emp({ welcomeToken: "t", welcomeTokenCreatedAt: "2026-12-09T09:00:00" }), false, false, now)).toBe("Welcome link sent 2 days ago, not used yet");
    expect(accountStatus(emp({ welcomeToken: "t", welcomeTokenCreatedAt: "2026-11-01T09:00:00" }), false, true, now)).toMatch(/^Welcome link expired/);
    expect(accountStatus(emp(), false, false, now)).toBe("No sign-in account yet");
  });
  it("sums deductions and bonuses (legacy records count as deductions)", () => {
    const list = [{ deductionDays: 0.5 }, { deductionDays: 1, kind: "deduction" }, { deductionDays: 0.25, kind: "bonus" }] as CRMDeduction[];
    expect(monthAdjustments(list)).toEqual({ deduction: 1.5, bonus: 0.25 });
  });
  it("needs a new future end date to extend probation", () => {
    expect(probationDecisionError(null, "", now)).toMatch(/outcome/);
    expect(probationDecisionError("Confirmed", "", now)).toBeUndefined();
    expect(probationDecisionError("Extended", "", now)).toMatch(/new end date/);
    expect(probationDecisionError("Extended", "2026-12-11", now)).toMatch(/new end date/);
    expect(probationDecisionError("Extended", "2027-03-11", now)).toBeUndefined();
  });
  it("collects activity newest first, only about this person", () => {
    const audit = [
      { id: "1", at: "2026-12-10T10:00:00", category: "hr", action: "x", subjectId: "ahmed", description: "Leave approved", actorName: "Karim" },
      { id: "2", at: "2026-12-10T11:00:00", category: "hr", action: "x", subjectId: "mona", description: "Other person" },
    ] as AuditEntry[];
    const items = profileActivity(emp(), [doc({ requestedAt: "2026-12-01T09:00:00", requestedBy: "Rania" })], [], audit);
    expect(items.map(i => i.text)).toEqual(["Leave approved (by Karim)", "CV requested by Rania"]);
  });
});

describe("profile tab in the URL (Phase 6d A8)", () => {
  it("sets ?tab= and keeps employeeId; Overview drops it", () => {
    expect(profileTabQuery("employeeId=ahmed", "documents")).toBe("employeeId=ahmed&tab=documents");
    expect(profileTabQuery("employeeId=ahmed&tab=documents", "overview")).toBe("employeeId=ahmed");
    expect(profileTabQuery("", "requests")).toBe("tab=requests");
  });
  it("falls back to Overview for unknown or hidden tabs", () => {
    expect(parseProfileTab("nope", true)).toBe("overview");
    expect(parseProfileTab("documents", false, true)).toBe("overview"); // Sales Manager's team view
    expect(parseProfileTab("documents", false)).toBe("documents");
    expect(profileTabs(false, true).map(t => t.key)).toEqual(["overview"]);
  });
});
