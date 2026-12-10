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
});
