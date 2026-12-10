import { describe, expect, it } from "vitest";
import { ANY, filterUsers, isCustomRole, roleOptions, userChangeBlocked } from "./user-admin";

const owner = { id: "o1", name: "Karim", role: "CEO / Owner", status: "Active" };
const owner2 = { id: "o2", name: "Mona", role: "CEO / Owner", status: "Active" };
const broker = { id: "b1", name: "Ahmed", role: "Broker", status: "Active", email: "ahmed@x.com", department: "Sales" };
const ops = { id: "a1", name: "Youssef", role: "Operations Admin", status: "Inactive" };

describe("userChangeBlocked", () => {
  it("blocks deleting or deactivating yourself", () => {
    expect(userChangeBlocked(broker, { kind: "delete" }, "b1", [owner, broker])).toMatch(/own account/);
    expect(userChangeBlocked(broker, { kind: "update", role: "Broker", status: "Inactive" }, "b1", [owner, broker])).toMatch(/deactivate your own/);
    expect(userChangeBlocked(broker, { kind: "update", role: "Broker", status: "Active" }, "b1", [owner, broker])).toBeNull();
  });

  it("protects the last active CEO / Owner", () => {
    const people = [owner, broker];
    expect(userChangeBlocked(owner, { kind: "delete" }, "a1", people)).toMatch(/only active CEO/);
    expect(userChangeBlocked(owner, { kind: "update", role: "Broker", status: "Active" }, "a1", people)).toMatch(/only active CEO/);
    expect(userChangeBlocked(owner, { kind: "update", role: "CEO / Owner", status: "Active" }, "a1", people)).toBeNull();
  });

  it("allows it when another active owner exists", () => {
    expect(userChangeBlocked(owner, { kind: "delete" }, "o2", [owner, owner2])).toBeNull();
    expect(userChangeBlocked(owner, { kind: "delete" }, "o2", [owner, { ...owner2, status: "Inactive" }, owner2])).toBeNull();
  });

  it("allows ordinary changes to other people", () => {
    expect(userChangeBlocked(broker, { kind: "delete" }, "o1", [owner, broker])).toBeNull();
    expect(userChangeBlocked(ops, { kind: "update", role: "Broker", status: "Active" }, "o1", [owner, ops])).toBeNull();
  });
});

describe("filterUsers", () => {
  const people = [owner, broker, ops];
  it("filters by text, role and status", () => {
    expect(filterUsers(people, { q: "sales", role: ANY, status: ANY })).toEqual([broker]);
    expect(filterUsers(people, { q: "", role: "Operations Admin", status: ANY })).toEqual([ops]);
    expect(filterUsers(people, { q: "", role: ANY, status: "Active" })).toEqual([owner, broker]);
    expect(filterUsers(people, { q: "  ", role: ANY, status: ANY })).toHaveLength(3);
  });
});

describe("roles", () => {
  it("keeps a removed current role in the options", () => {
    expect(roleOptions(["Broker"], "Old Role")).toEqual(["Broker", "Old Role"]);
    expect(roleOptions(["Broker"], "Broker")).toEqual(["Broker"]);
  });
  it("marks roles added in Settings as custom", () => {
    expect(isCustomRole("Broker")).toBe(false);
    expect(isCustomRole("Team Leader")).toBe(true);
  });
});
