import { describe, expect, it } from "vitest";
import { canAccessRoute, ROLE, ROUTE_ACCESS } from "./access";
import { LEGACY_REDIRECTS } from "./legacy-redirects";

describe("legacy redirects", () => {
  it("never shadows a live route", () => {
    for (const r of LEGACY_REDIRECTS) {
      expect(ROUTE_ACCESS.some(a => a.path === r.source)).toBe(false);
    }
  });

  it("points at pages the CEO / Owner can open", () => {
    for (const r of LEGACY_REDIRECTS) {
      const path = r.destination.split("?")[0];
      expect(canAccessRoute(path, ROLE.CEO), r.source).toBe(true);
    }
  });

  it("sends CRM Task Rules to its Settings tab", () => {
    expect(LEGACY_REDIRECTS.find(r => r.source === "/crm/settings")?.destination).toBe("/admin?tab=task-rules");
  });

  it("sends the old HR & Attendance page to Attendance or My Requests (Home links keep working)", () => {
    const old = LEGACY_REDIRECTS.filter(r => r.source === "/requests/excuse");
    expect(old.map(r => r.destination)).toEqual(["/attendance", "/requests"]);
    expect(old[0].has).toEqual([{ type: "query", key: "tab", value: "attendance" }]);
    expect(canAccessRoute("/requests", ROLE.BROKER)).toBe(true);
  });
});

