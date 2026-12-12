import { describe, expect, it } from "vitest";
import { employeeExport, isOnTeamOf, isPeopleDataRole, openableEmployees, profileAccess, profileLevel } from "./profile-access";

const viewer = (employeeRole: string, department: string, employeeId = "me", employeeName = "Me Person") => ({ employeeId, employeeRole, employeeName, department });

const broker = { id: "ahmed", name: "Ahmed Khalil", role: "Broker", status: "Active", department: "Sales", email: "a@x", phone: "0100", joined: "2023-01-01",
  salary: 9000, nationalId: "29801011234567", address: "Giza", employeeCode: "EMP-7" };
const finance = { id: "layla", name: "Layla Hassan", role: "Finance", status: "Active", department: "Finance", salary: 20000 };
const managed = { id: "lina", name: "Lina Samy", role: "Marketeer", status: "Active", department: "Marketing", manager: "Omar Nasser" };
const all = [broker, finance, managed];

describe("people-data roles", () => {
  it("roles with the hr_manage switch only (Phase 6e); a role's name decides nothing", () => {
    expect(isPeopleDataRole("CEO / Owner")).toBe(true);
    expect(isPeopleDataRole("Operations Admin")).toBe(true);
    // A custom HR role gets people data once hr_manage is switched on in Settings › Roles, not by its name.
    for (const r of ["Sales Manager", "Finance", "Broker", "Marketeer", "", "Chrome Admin", "HR Officer", "Human Resources"]) expect(isPeopleDataRole(r)).toBe(false);
  });
});

describe("profile access per role", () => {
  it("CEO / Owner and Operations Admin see everything", () => {
    for (const role of ["CEO / Owner", "Operations Admin"]) {
      const a = profileAccess(viewer(role, "Executive"), broker);
      expect(a).toEqual({ level: "people", canOpen: true, hrTools: true, salary: true, idAndDocuments: true, personal: true, records: true });
    }
  });
  it("a custom role named HR sees nothing extra until it has hr_manage", () => {
    expect(profileAccess(viewer("HR Officer", "Operations"), finance).level).toBe("none");
  });
  it("Sales Manager: work information for their team only", () => {
    const sm = viewer("Sales Manager", "Sales", "omar", "Omar Nasser");
    const a = profileAccess(sm, broker);
    expect(a).toEqual({ level: "team", canOpen: true, hrTools: false, salary: false, idAndDocuments: false, personal: false, records: false });
    expect(profileLevel(sm, managed)).toBe("team"); // names Omar as manager
    expect(profileLevel(sm, finance)).toBe("none");
    expect(isOnTeamOf(sm, { id: "omar", department: "Sales" })).toBe(false); // never themselves
  });
  it("Finance, Broker and Marketeer cannot open anyone else", () => {
    for (const [role, dept] of [["Finance", "Finance"], ["Broker", "Sales"], ["Marketeer", "Marketing"]]) {
      expect(profileLevel(viewer(role, dept), broker)).toBe("none");
      expect(profileAccess(viewer(role, dept), finance).canOpen).toBe(false);
    }
  });
  it("own profile: documents and records, salary only when HR shared it", () => {
    const me = viewer("Broker", "Sales", "ahmed", "Ahmed Khalil");
    expect(profileAccess(me, broker)).toMatchObject({ level: "self", hrTools: false, salary: false, idAndDocuments: true, records: true });
    expect(profileAccess(me, { ...broker, showSalaryToEmployee: true }).salary).toBe(true);
  });
  it("nobody without a role", () => {
    expect(profileLevel(viewer("", ""), broker)).toBe("none");
  });
});

describe("palette and export", () => {
  it("lists only openable employees", () => {
    expect(openableEmployees(viewer("Sales Manager", "Sales", "omar", "Omar Nasser"), all).map(e => e.id)).toEqual(["ahmed", "lina"]);
    expect(openableEmployees(viewer("Broker", "Sales", "ahmed", "Ahmed Khalil"), all).map(e => e.id)).toEqual(["ahmed"]);
    expect(openableEmployees(viewer("Operations Admin", "Operations"), all)).toHaveLength(3);
  });
  it("people-data columns only for people-data roles", () => {
    const full = employeeExport(viewer("CEO / Owner", "Executive"), all);
    expect(full.headers).toContain("Monthly salary (EGP)");
    expect(full.headers).toContain("National ID");
    expect(full.rows[0]).toContain(9000);
    expect(full.rows[0]).toContain("29801011234567");
    const team = employeeExport(viewer("Sales Manager", "Sales", "omar", "Omar Nasser"), all);
    expect(team.headers).not.toContain("Monthly salary (EGP)");
    expect(team.headers).not.toContain("National ID");
    expect(team.rows).toHaveLength(2);
    expect(team.rows.flat()).not.toContain(9000);
    expect(team.rows.flat()).not.toContain("Giza");
    expect(employeeExport(viewer("Finance", "Finance", "layla", "Layla Hassan"), all).rows.map(r => r[0])).toEqual(["Layla Hassan"]);
  });
});
