import { describe, expect, it } from "vitest";
import { canAccessRoute, ROLE } from "./access";
import {
  ALL_NAV_ITEMS, NAV_GROUPS, activeNavItem, bottomNavItems, breadcrumbsFor, visibleNavGroups, visiblePages,
} from "./nav-config";
import { computeNavBadges } from "./nav-badges";

const hrefs = (role: string) => visibleNavGroups(role).flatMap(g => g.items.map(i => i.href));
const groups = (role: string) => visibleNavGroups(role).map(g => g.label);

describe("sidebar IA", () => {
  it("puts Home first, then My Work · Sales · Sales Management · People & Operations", () => {
    expect(NAV_GROUPS[0].items[0].href).toBe("/");
    expect(NAV_GROUPS.map(g => g.label)).toEqual([null, "My Work", "Sales", "Sales Management", "People & Operations"]);
  });

  it("lists every route only once", () => {
    const all = ALL_NAV_ITEMS.map(i => i.href);
    expect(new Set(all).size).toBe(all.length);
  });

  it("only links to routes that have an access rule (unknown routes are denied)", () => {
    for (const item of ALL_NAV_ITEMS) {
      expect(canAccessRoute(item.href, ROLE.CEO) || Object.values(ROLE).some(r => canAccessRoute(item.href, r)), item.href).toBe(true);
    }
  });
});

describe("visibleNavGroups (filtered by lib/access only)", () => {
  it("shows a role exactly the items canAccessRoute allows", () => {
    for (const role of Object.values(ROLE)) {
      const expected = ALL_NAV_ITEMS.filter(i => canAccessRoute(i.href, role)).map(i => i.href);
      expect(hrefs(role), role).toEqual(expected);
    }
  });

  it("gives a guest (no role yet) nothing", () => {
    expect(visibleNavGroups("")).toEqual([]);
  });

  it("Broker: Home, My Work and Sales only", () => {
    expect(groups(ROLE.BROKER)).toEqual([null, "My Work", "Sales"]);
    expect(hrefs(ROLE.BROKER)).toContain("/leads");
    expect(hrefs(ROLE.BROKER)).not.toContain("/crm/performance");
    expect(hrefs(ROLE.BROKER)).not.toContain("/hr");
  });

  it("Finance: no Leads or Daily Tasks; Deals, Sales Targets and Finance", () => {
    const h = hrefs(ROLE.FINANCE);
    expect(h).not.toContain("/leads");
    expect(h).not.toContain("/crm/tasks");
    expect(h).toEqual(expect.arrayContaining(["/deals", "/sales-target", "/finance"]));
    expect(h).not.toContain("/hr");
  });

  it("Operations Admin: Leads (read-only), HR, Settings; no Team Performance", () => {
    const h = hrefs(ROLE.OPS_ADMIN);
    expect(h).toEqual(expect.arrayContaining(["/leads", "/hr", "/admin"]));
    expect(h).not.toContain("/crm/settings"); // CRM Task Rules is a Settings tab now
    expect(h).not.toContain("/crm/performance");
    expect(h).not.toContain("/finance");
  });

  it("Sales Manager: Sales Management group with Meeting Approvals; no HR or Settings", () => {
    expect(groups(ROLE.SALES_MANAGER)).toContain("Sales Management");
    expect(hrefs(ROLE.SALES_MANAGER)).toContain("/approvals");
    expect(hrefs(ROLE.SALES_MANAGER)).not.toContain("/hr");
    expect(hrefs(ROLE.SALES_MANAGER)).not.toContain("/admin");
  });

  it("CEO / Owner sees every group", () => {
    expect(groups(ROLE.CEO)).toEqual([null, "My Work", "Sales", "Sales Management", "People & Operations"]);
  });

  it("Marketeer: no Sales Management or People & Operations", () => {
    expect(groups(ROLE.MARKETEER)).toEqual([null, "My Work", "Sales"]);
  });
});

describe("active item and breadcrumbs", () => {
  it("picks the most specific item for nested routes", () => {
    expect(activeNavItem("/crm/tasks")?.href).toBe("/crm/tasks");
    expect(activeNavItem("/meetings/m-1")?.href).toBe("/meetings");
    expect(activeNavItem("/")?.href).toBe("/");
    expect(activeNavItem("/nowhere")).toBeUndefined();
  });

  it("builds group › page breadcrumbs", () => {
    expect(breadcrumbsFor("/leads")).toEqual(["Sales", "Leads"]);
    expect(breadcrumbsFor("/")).toEqual(["Home"]);
    expect(breadcrumbsFor("/notifications")).toEqual(["Notifications"]);
  });

  it("includes extra pages (Notifications, Announcements) in visiblePages for every role", () => {
    for (const role of Object.values(ROLE)) expect(visiblePages(role).map(p => p.href)).toContain("/notifications");
  });
});

describe("mobile bottom nav", () => {
  it("is for brokers only: Home, Leads, Daily Tasks, Meetings", () => {
    expect(bottomNavItems(ROLE.BROKER).map(i => i.href)).toEqual(["/", "/leads", "/crm/tasks", "/meetings"]);
    for (const role of [ROLE.CEO, ROLE.SALES_MANAGER, ROLE.FINANCE, ROLE.OPS_ADMIN, ROLE.MARKETEER]) {
      expect(bottomNavItems(role)).toEqual([]);
    }
  });
});

describe("nav badges", () => {
  const base = {
    employeeId: "me", chatUnread: 0, visits: [], excuses: [], vacations: [], letters: [], leads: [], deals: [],
  };

  it("counts waiting meeting approvals only for roles that can open /approvals", () => {
    const visits = [{ status: "pending" }, { status: "reschedule_pending" }, { status: "approved" }];
    expect(computeNavBadges({ ...base, role: ROLE.SALES_MANAGER, visits })["/approvals"]?.count).toBe(2);
    expect(computeNavBadges({ ...base, role: ROLE.BROKER, visits })["/approvals"]).toBeUndefined();
  });

  it("counts pending HR requests for HR roles", () => {
    const b = computeNavBadges({ ...base, role: ROLE.OPS_ADMIN, excuses: [{ status: "pending" }], vacations: [{ status: "pending" }], letters: [{ status: "approved" }] });
    expect(b["/hr"]?.count).toBe(2);
  });

  it("Leads: managers see unassigned fresh leads, brokers their unopened urgent leads, Ops Admin nothing", () => {
    const leads = [
      { status: "Fresh", assignedToId: null },
      { status: "New", assignedToId: "me", assignmentUrgent: true },
      { status: "New", assignedToId: "me", assignmentUrgent: true, assignmentViewed: true },
      { status: "New", assignedToId: "other", assignmentUrgent: true },
    ];
    expect(computeNavBadges({ ...base, role: ROLE.SALES_MANAGER, leads })["/leads"]?.count).toBe(1);
    expect(computeNavBadges({ ...base, role: ROLE.BROKER, leads })["/leads"]?.count).toBe(1);
    expect(computeNavBadges({ ...base, role: ROLE.OPS_ADMIN, leads })["/leads"]).toBeUndefined();
  });
});

describe("navigation context", () => {
  it("files someone else's profile under HR", async () => {
    const { contextBreadcrumbs, navContextPath } = await import("./nav-config");
    expect(navContextPath("/profile", "mona", "karim")).toBe("/hr");
    expect(navContextPath("/profile", "karim", "karim")).toBe("/profile");
    expect(navContextPath("/profile", null, "karim")).toBe("/profile");
    expect(contextBreadcrumbs("/profile", "mona", "karim")).toEqual(["People & Operations", "HR", "Employee profile"]);
    expect(contextBreadcrumbs("/profile", null, "karim")).toEqual(["My Work", "My Profile"]);
  });
});

describe("profile context without HR access (Phase 6d A2)", () => {
  it("a Sales Manager on a team member's profile gets no HR breadcrumb or active HR item", async () => {
    const { contextBreadcrumbs, navContextPath } = await import("./nav-config");
    expect(navContextPath("/profile", "ahmed", "omar", false)).toBe(""); // Phase 6e: no item marked, not "My Profile"
    const { activeNavItem } = await import("./nav-config");
    expect(activeNavItem("")).toBeUndefined();
    expect(contextBreadcrumbs("/profile", "ahmed", "omar", false)).toEqual(["Employee profile"]);
    expect(navContextPath("/profile", "ahmed", "karim", true)).toBe("/hr");
  });
});
