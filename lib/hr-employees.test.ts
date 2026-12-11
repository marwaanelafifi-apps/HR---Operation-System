import { describe, expect, it } from "vitest";
import type { Employee } from "./employees-store";
import {
  DEFAULT_EMPLOYEE_SORT, EMPTY_EMPLOYEE_FILTERS, filterEmployees, hasEmployeeFilters, joinedLabel, optionsFrom,
  probationLabel, probationState, sortEmployees, toggleEmployeeSort, validateNewEmployee, validateProfileEdit, type NewEmployeeForm,
} from "./hr-employees";

const now = new Date("2026-12-11T12:00:00");
const emp = (over: Partial<Employee> = {}): Employee => ({
  id: "x", name: "X", role: "Broker", department: "Sales", status: "Active", email: "x@example.com", location: "", joined: "2026-01-01", ...over,
});

describe("probation", () => {
  it("derives the state from the end date and the recorded outcome", () => {
    expect(probationState(emp(), now)).toBe("none");
    expect(probationState(emp({ probationEndDate: "2027-01-30" }), now)).toBe("on");
    expect(probationState(emp({ probationEndDate: "2026-12-18" }), now)).toBe("ending");
    expect(probationState(emp({ probationEndDate: "2026-12-11" }), now)).toBe("ending");
    expect(probationState(emp({ probationEndDate: "2026-12-09" }), now)).toBe("ended");
    expect(probationState(emp({ probationEndDate: "2026-12-09", probationOutcome: "Confirmed" }), now)).toBe("decided");
  });
  it("labels it in words with an unambiguous date", () => {
    expect(probationLabel(emp({ probationEndDate: "2027-01-30" }), now)).toBe("On probation until 30 Jan 2027");
    expect(probationLabel(emp({ probationEndDate: "2026-12-14" }), now)).toBe("Probation ends in 3 days");
    expect(probationLabel(emp({ probationEndDate: "2026-12-12" }), now)).toBe("Probation ends in 1 day");
    expect(probationLabel(emp({ probationEndDate: "2026-12-11" }), now)).toBe("Probation ends today");
    expect(probationLabel(emp({ probationEndDate: "2026-12-09" }), now)).toBe("Probation ended 2 days ago");
    expect(probationLabel(emp({ probationEndDate: "2026-12-09", probationOutcome: "Extended" }), now)).toBeNull();
  });
});

describe("employee list", () => {
  const a = emp({ id: "a", name: "Mona Adel", role: "Marketeer", department: "Marketing", joined: "2026-11-02", probationEndDate: "2027-02-02", phone: "0100 123 4567" });
  const b = emp({ id: "b", name: "Ahmed Khalil", role: "Broker", department: "Sales", joined: "2025-03-01", employeeCode: "EMP-007" });
  const c = emp({ id: "c", name: "Youssef Tarek", role: "Operations Admin", department: "Operations", status: "Inactive", joined: "2026-09-10", probationEndDate: "2026-12-10" });
  const ids = (xs: Employee[]) => xs.map(x => x.id);

  it("filters by search (name, code, phone digits), department, role, status and probation", () => {
    expect(ids(filterEmployees([a, b, c], { ...EMPTY_EMPLOYEE_FILTERS, search: "emp-007" }, now))).toEqual(["b"]);
    expect(ids(filterEmployees([a, b, c], { ...EMPTY_EMPLOYEE_FILTERS, search: "1234567" }, now))).toEqual(["a"]);
    expect(ids(filterEmployees([a, b, c], { ...EMPTY_EMPLOYEE_FILTERS, department: "Sales" }, now))).toEqual(["b"]);
    expect(ids(filterEmployees([a, b, c], { ...EMPTY_EMPLOYEE_FILTERS, status: "Inactive" }, now))).toEqual(["c"]);
    expect(ids(filterEmployees([a, b, c], { ...EMPTY_EMPLOYEE_FILTERS, probation: "on" }, now))).toEqual(["a", "c"]);
    expect(ids(filterEmployees([a, b, c], { ...EMPTY_EMPLOYEE_FILTERS, probation: "due" }, now))).toEqual(["c"]);
    expect(ids(filterEmployees([a, b, c], { ...EMPTY_EMPLOYEE_FILTERS, probation: "none" }, now))).toEqual(["b"]);
    expect(hasEmployeeFilters(EMPTY_EMPLOYEE_FILTERS)).toBe(false);
    expect(hasEmployeeFilters({ ...EMPTY_EMPLOYEE_FILTERS, role: "Broker" })).toBe(true);
  });
  it("sorts by each column; probation puts decisions due first", () => {
    expect(ids(sortEmployees([a, b, c], DEFAULT_EMPLOYEE_SORT, now))).toEqual(["b", "a", "c"]);
    expect(ids(sortEmployees([a, b, c], { key: "joined", dir: "desc" }, now))).toEqual(["a", "c", "b"]);
    expect(ids(sortEmployees([a, b, c], { key: "probation", dir: "asc" }, now))).toEqual(["c", "a", "b"]);
    expect(ids(sortEmployees([a, b, c], { key: "department", dir: "asc" }, now))).toEqual(["a", "c", "b"]);
    expect(toggleEmployeeSort(DEFAULT_EMPLOYEE_SORT, "name")).toEqual({ key: "name", dir: "desc" });
    expect(toggleEmployeeSort(DEFAULT_EMPLOYEE_SORT, "joined")).toEqual({ key: "joined", dir: "desc" });
  });
  it("builds filter options and hiring-date labels", () => {
    expect(optionsFrom(["Sales", "Finance"], ["Sales", "Legal", undefined, "Legal"])).toEqual(["Sales", "Finance", "Legal"]);
    expect(joinedLabel("2026-03-04")).toBe("4 Mar 2026");
    expect(joinedLabel("Jan 2024")).toBe("Jan 2024");
    expect(joinedLabel(undefined)).toBe("—");
  });
});

describe("add employee", () => {
  const blank: NewEmployeeForm = { name: "", role: "", department: "", title: "", employeeCode: "", email: "", phone: "", address: "", joined: "", manager: "", salary: "" };
  const existing = [{ email: "ahmed@b.com", employeeCode: "EMP-007" }];
  it("requires a name and a deliberate role and department", () => {
    expect(Object.keys(validateNewEmployee(blank, existing)).sort()).toEqual(["department", "name", "role"]);
    expect(validateNewEmployee({ ...blank, name: "Nada", role: "Broker", department: "Sales" }, existing)).toEqual({});
  });
  it("checks email, phone, duplicates and salary", () => {
    const ok = { ...blank, name: "Nada", role: "Broker", department: "Sales" };
    expect(validateNewEmployee({ ...ok, email: "nada@" }, existing).email).toMatch(/like/);
    expect(validateNewEmployee({ ...ok, email: " AHMED@b.com" }, existing).email).toMatch(/already/);
    expect(validateNewEmployee({ ...ok, phone: "0100" }, existing).phone).toMatch(/digits/);
    expect(validateNewEmployee({ ...ok, phone: "+20 100 123 4567" }, existing).phone).toBeUndefined();
    expect(validateNewEmployee({ ...ok, employeeCode: "emp-007" }, existing).employeeCode).toMatch(/taken/);
    expect(validateNewEmployee({ ...ok, salary: "abc" }, existing).salary).toMatch(/number/);
  });
});

describe("edit profile", () => {
  const others = [{ id: "me", email: "me@b.com", employeeCode: "EMP-001" }, { id: "x", email: "x@b.com", employeeCode: "EMP-002" }];
  const f = { name: "Me", email: "me@b.com", phone: "", employeeCode: "EMP-001", salary: "" };
  it("keeps the name required and ignores the employee's own email and code", () => {
    expect(validateProfileEdit(f, { id: "me" }, others)).toEqual({});
    expect(validateProfileEdit({ ...f, name: "" }, { id: "me" }, others).name).toBeDefined();
    expect(validateProfileEdit({ ...f, email: "x@b.com" }, { id: "me" }, others).email).toMatch(/already/);
    expect(validateProfileEdit({ ...f, employeeCode: "EMP-002" }, { id: "me" }, others).employeeCode).toMatch(/taken/);
  });
});
