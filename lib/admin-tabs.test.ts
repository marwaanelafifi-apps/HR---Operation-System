import { describe, expect, it } from "vitest";
import { ADMIN_TABS, adminTabQuery, parseAdminTab, visibleAdminTabs } from "./admin-tabs";

describe("admin tabs", () => {
  it("lists nine tabs with unique keys, CRM Task Rules and Company included", () => {
    const keys = ADMIN_TABS.map(t => t.key);
    expect(new Set(keys).size).toBe(9);
    expect(keys).toContain("company");
    expect(keys).toContain("task-rules");
    expect(keys[0]).toBe("users");
  });

  it("hides Zones without the manage_zones switch", () => {
    expect(visibleAdminTabs(true).map(t => t.key)).toContain("zones");
    expect(visibleAdminTabs(false).map(t => t.key)).not.toContain("zones");
    // Phase 8 A1: Company only with users_manage.
    expect(visibleAdminTabs(true).map(t => t.key)).not.toContain("company");
    expect(visibleAdminTabs(true, true).map(t => t.key)).toContain("company");
    expect(parseAdminTab("company", visibleAdminTabs(true, false))).toBe("users");
  });

  it("parses ?tab= against the visible tabs, falling back to the first", () => {
    const all = visibleAdminTabs(true);
    const noZones = visibleAdminTabs(false);
    expect(parseAdminTab("permissions", all)).toBe("permissions");
    expect(parseAdminTab("task-rules", all)).toBe("task-rules");
    expect(parseAdminTab("zones", noZones)).toBe("users");
    expect(parseAdminTab("bogus", all)).toBe("users");
    expect(parseAdminTab(null, all)).toBe("users");
  });

  it("keeps other params and drops linkEmployee when leaving Users", () => {
    expect(adminTabQuery("tab=users&linkEmployee=x", "users")).toBe("tab=users&linkEmployee=x");
    expect(adminTabQuery("tab=users&linkEmployee=x", "permissions")).toBe("tab=permissions");
    expect(adminTabQuery("foo=1", "audit")).toBe("foo=1&tab=audit");
  });
});
