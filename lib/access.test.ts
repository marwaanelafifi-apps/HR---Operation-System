import { describe, expect, it } from "vitest";
import { canAccessRoute, canExportLeads, findRouteRule, isLeadsReadOnly, ROLE } from "./access";

describe("canAccessRoute", () => {
  it("lets every role open Home but matches '/' exactly", () => {
    for (const role of Object.values(ROLE)) expect(canAccessRoute("/", role)).toBe(true);
    expect(findRouteRule("/unknown-page")).toBeNull();
  });

  it("denies unknown routes and empty roles", () => {
    expect(canAccessRoute("/unknown-page", ROLE.CEO)).toBe(false);
    expect(canAccessRoute("/", "")).toBe(false);
  });

  it("blocks a Broker from admin-only pages opened directly", () => {
    expect(canAccessRoute("/settings", ROLE.BROKER)).toBe(false);
    expect(canAccessRoute("/admin", ROLE.BROKER)).toBe(false);
    expect(canAccessRoute("/hr", ROLE.BROKER)).toBe(false);
    expect(canAccessRoute("/finance", ROLE.BROKER)).toBe(false);
    expect(canAccessRoute("/crm/performance", ROLE.BROKER)).toBe(false);
  });

  it("lets a Broker open their own sales pages, including nested routes", () => {
    expect(canAccessRoute("/crm/tasks", ROLE.BROKER)).toBe(true);
    expect(canAccessRoute("/meetings/m-123", ROLE.BROKER)).toBe(true);
    expect(canAccessRoute("/deals", ROLE.BROKER)).toBe(true);
    expect(canAccessRoute("/leads", ROLE.BROKER)).toBe(true);
  });

  it("uses the most specific rule (/crm/performance is stricter than /crm/tasks)", () => {
    expect(canAccessRoute("/crm/tasks", ROLE.BROKER)).toBe(true);
    expect(canAccessRoute("/crm/performance", ROLE.BROKER)).toBe(false);
    expect(canAccessRoute("/crm/performance", ROLE.SALES_MANAGER)).toBe(true);
  });

  it("treats /crm/settings as a redirect-only legacy route (CRM Task Rules is Settings › CRM Task Rules)", () => {
    // The page redirects to /admin?tab=task-rules on the server; it has no rule of its own.
    expect(canAccessRoute("/crm/settings", ROLE.OPS_ADMIN)).toBe(false);
    expect(canAccessRoute("/admin", ROLE.OPS_ADMIN)).toBe(true);
  });

  it("keeps Finance out of Leads entirely; Ops Admin may open it", () => {
    expect(canAccessRoute("/crm/tasks", ROLE.FINANCE)).toBe(false);
    expect(canAccessRoute("/leads", ROLE.FINANCE)).toBe(false);
    expect(canAccessRoute("/leads", ROLE.OPS_ADMIN)).toBe(true);
    expect(canAccessRoute("/deals", ROLE.FINANCE)).toBe(true);
  });

  it("gates /approvals on the approve_outside_meeting switch (defaults)", () => {
    expect(canAccessRoute("/approvals", ROLE.CEO)).toBe(true);
    expect(canAccessRoute("/approvals", ROLE.SALES_MANAGER)).toBe(true);
    expect(canAccessRoute("/approvals", ROLE.BROKER)).toBe(false);
  });
});

describe("lead contact rules", () => {
  it("makes Leads read-only for Ops Admin only", () => {
    expect(isLeadsReadOnly(ROLE.OPS_ADMIN)).toBe(true);
    for (const role of [ROLE.CEO, ROLE.SALES_MANAGER, ROLE.BROKER, ROLE.MARKETEER]) expect(isLeadsReadOnly(role)).toBe(false);
  });

  it("limits CSV export to Sales Manager, CEO and Ops Admin", () => {
    expect([ROLE.CEO, ROLE.SALES_MANAGER, ROLE.OPS_ADMIN].every(canExportLeads)).toBe(true);
    expect([ROLE.BROKER, ROLE.MARKETEER, ROLE.FINANCE].some(canExportLeads)).toBe(false);
  });
});
