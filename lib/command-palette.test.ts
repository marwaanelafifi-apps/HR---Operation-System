import { describe, expect, it } from "vitest";
import { canAccessRoute, ROLE } from "./access";
import { buildCommandItems, searchCommands, type CommandSource } from "./command-palette";

const data: Omit<CommandSource, "role" | "employeeId"> = {
  leads: [
    { id: "l1", clientName: "Mona Adel",   clientNumber: "01151234076", status: "Fresh",     submittedById: "mkt", assignedToId: null },
    { id: "l2", clientName: "Hany Saleh",  clientNumber: "01009998877", status: "Contacted", submittedById: "mkt", assignedToId: "broker-1" },
    { id: "l3", clientName: "Sara Fathy",  clientNumber: "01223334455", status: "New",       submittedById: "other", assignedToId: "broker-2" },
  ],
  employees: [
    { id: "e1", name: "Layla Hassan", role: "Finance", department: "Finance" },
    { id: "e2", name: "Omar Nasser",  role: "Sales Manager", department: "Sales" },
  ],
  applications: [
    { id: "app-1", fullName: "Nour Ibrahim", jobTitle: "Broker", status: "New" },
  ],
};

const items = (role: string, employeeId = "x") => buildCommandItems({ ...data, role, employeeId });
const ids = (role: string, group: string, employeeId?: string) =>
  items(role, employeeId).filter(i => i.group === group).map(i => i.id);

describe("command palette access filtering", () => {
  it("only offers pages the role can open", () => {
    for (const role of Object.values(ROLE)) {
      for (const page of items(role).filter(i => i.group === "Pages")) {
        expect(canAccessRoute(page.href, role), `${role} → ${page.href}`).toBe(true);
      }
    }
    expect(ids(ROLE.BROKER, "Pages")).not.toContain("page:/admin");
    expect(ids(ROLE.CEO, "Pages")).toContain("page:/admin");
  });

  it("offers nothing to a guest", () => {
    expect(items("")).toEqual([]);
  });

  it("Broker: only leads assigned to them; no employees or applications", () => {
    expect(ids(ROLE.BROKER, "Leads", "broker-1")).toEqual(["lead:l2"]);
    expect(ids(ROLE.BROKER, "Employees", "broker-1")).toEqual([]);
    expect(ids(ROLE.BROKER, "Applications", "broker-1")).toEqual([]);
  });

  it("Marketeer: only leads they submitted", () => {
    expect(ids(ROLE.MARKETEER, "Leads", "mkt")).toEqual(["lead:l1", "lead:l2"]);
  });

  it("Sales Manager: every lead, their team's profiles only, no applications (no HR access)", () => {
    expect(ids(ROLE.SALES_MANAGER, "Leads")).toHaveLength(3);
    expect(ids(ROLE.SALES_MANAGER, "Employees")).toEqual([]); // no department given: no team
    const sm = buildCommandItems({ ...data, role: ROLE.SALES_MANAGER, employeeId: "x", employeeName: "Hana Ibrahim", department: "Sales" });
    expect(sm.filter(i => i.group === "Employees").map(i => i.id)).toEqual(["employee:e2"]);
    expect(sm.filter(i => i.group === "Applications")).toEqual([]);
  });

  it("never lists the viewer among Employees; codes match only for people-data roles", () => {
    expect(ids(ROLE.CEO, "Employees", "e1")).toEqual(["employee:e2"]);
    const withCode = { ...data, employees: [{ id: "e3", name: "Rania Maged", role: "Operations Admin", department: "Sales", employeeCode: "EMP-42" }] };
    const ceo = buildCommandItems({ ...withCode, role: ROLE.CEO, employeeId: "x" });
    expect(searchCommands(ceo, "EMP-42").map(i => i.id)).toContain("employee:e3");
    const sm = buildCommandItems({ ...withCode, role: ROLE.SALES_MANAGER, employeeId: "x", employeeName: "Hana", department: "Sales" });
    expect(searchCommands(sm, "EMP-42").map(i => i.id)).not.toContain("employee:e3");
  });

  it("Finance: no leads at all (no Leads access), no HR records", () => {
    expect(ids(ROLE.FINANCE, "Leads")).toEqual([]);
    expect(ids(ROLE.FINANCE, "Employees")).toEqual([]);
  });

  it("Operations Admin and CEO: leads, employees and applications", () => {
    for (const role of [ROLE.OPS_ADMIN, ROLE.CEO]) {
      expect(ids(role, "Leads")).toHaveLength(3);
      expect(ids(role, "Employees")).toEqual(["employee:e1", "employee:e2"]);
      expect(ids(role, "Applications")).toEqual(["application:app-1"]);
    }
  });

  it("links records to pages the role can open", () => {
    for (const role of Object.values(ROLE)) {
      for (const item of items(role, "broker-1")) {
        const path = item.href.split("?")[0];
        expect(canAccessRoute(path, role), `${role} → ${item.href}`).toBe(true);
      }
    }
  });
});

describe("searchCommands", () => {
  const all = items(ROLE.CEO);

  it("shows pages only for an empty query", () => {
    expect(searchCommands(all, "").every(i => i.group === "Pages")).toBe(true);
  });

  it("matches every word, case-insensitive, across label and hint", () => {
    expect(searchCommands(all, "mona").map(i => i.id)).toEqual(["lead:l1"]);
    expect(searchCommands(all, "omar sales").map(i => i.id)).toEqual(["employee:e2"]);
  });

  it("finds a lead by phone digits", () => {
    expect(searchCommands(all, "0100 999").map(i => i.id)).toContain("lead:l2");
    expect(searchCommands(all, "9998877").map(i => i.id)).toEqual(["lead:l2"]);
  });

  it("ranks label-prefix matches first within a group", () => {
    const r = searchCommands(all, "lea").filter(i => i.group === "Pages").map(i => i.label);
    expect(r[0]).toBe("Leads");
  });
});
