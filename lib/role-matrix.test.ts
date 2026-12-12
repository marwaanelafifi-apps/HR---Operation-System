import { describe, expect, it } from "vitest";
import { PERMISSION_DEFS } from "./permissions-store";
import { addRoleTo, changedSwitches, groupedPermissions, isBuiltInRole, PERMISSION_GROUPS, removeRoleFrom, renameRoleIn, roleNameError } from "./role-matrix";

describe("role matrix", () => {
  it("puts every permission in exactly one group", () => {
    const keys = PERMISSION_GROUPS.flatMap(g => g.keys);
    expect([...keys].sort()).toEqual(PERMISSION_DEFS.map(p => p.key).sort());
    expect(new Set(keys).size).toBe(keys.length);
    expect(groupedPermissions().every(g => g.defs.length === PERMISSION_GROUPS.find(x => x.label === g.label)!.keys.length)).toBe(true);
  });

  it("locks the built-in roles", () => {
    expect(isBuiltInRole("CEO / Owner")).toBe(true);
    expect(isBuiltInRole("Team Leader")).toBe(false);
  });

  it("validates role names", () => {
    const roles = ["Broker", "Team Leader"];
    expect(roleNameError("  ", roles)).toMatch(/Enter/);
    expect(roleNameError("broker", roles)).toMatch(/already/);
    expect(roleNameError("Team Leader", roles, "Team Leader")).toBeNull();
    expect(roleNameError("x".repeat(41), roles)).toMatch(/under/);
    expect(roleNameError("Coordinator", roles)).toBeNull();
  });

  it("adds, renames and removes roles without touching other rows", () => {
    const base = { Broker: { submit_leave: true } };
    const added = addRoleTo(base, "Team Leader");
    expect(Object.values(added["Team Leader"]).every(v => v === false)).toBe(true);
    expect(added.Broker).toBe(base.Broker);
    const renamed = renameRoleIn(added, "Team Leader", "Lead");
    expect(Object.keys(renamed)).toEqual(["Broker", "Lead"]);
    expect(removeRoleFrom(renamed, "Lead")).toEqual(base);
  });

  it("counts changed switches", () => {
    const saved = { Broker: { submit_leave: true } };
    expect(changedSwitches(saved, { Broker: { submit_leave: true } })).toBe(0);
    expect(changedSwitches(saved, { Broker: { submit_leave: false, manage_zones: true } })).toBe(2);
  });
});

describe("users_manage (Phase 7 A3)", () => {
  it("is on for CEO / Owner and Operations Admin only, replacing the role-name list", async () => {
    const { DEFAULT_PERMISSIONS, hasPermission } = await import("./permissions-store");
    const on = Object.entries(DEFAULT_PERMISSIONS).filter(([, p]) => p.users_manage).map(([r]) => r).sort();
    expect(on).toEqual(["CEO / Owner", "Operations Admin"]);
    expect(hasPermission("Sales Manager", "users_manage")).toBe(false);
    expect(hasPermission("Finance", "users_manage")).toBe(false);
    expect(hasPermission("A custom role", "users_manage")).toBe(false);
  });
  it("sits in the Sign-ins group of the matrix", () => {
    expect(PERMISSION_GROUPS.find(g => g.keys.includes("users_manage"))?.label).toBe("Sign-ins");
  });
});
