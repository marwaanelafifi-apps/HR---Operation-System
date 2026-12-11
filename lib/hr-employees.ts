// HR › Employees list and the profile's probation card. Pure rules, tested in hr-employees.test.ts.
// Reads the employee store's shape; never writes it.

import type { Employee } from "./employees-store";
import { fmtDateGB, localDateISO, parseLocalDate } from "./format";

// ── Probation ────────────────────────────────────────────────────────────────

/**
 * none: no probation date · on: running, more than 7 days left · ending: 0–7 days left ·
 * ended: the date passed and no outcome is recorded (HR has to decide) · decided: outcome recorded.
 */
export type ProbationState = "none" | "on" | "ending" | "ended" | "decided";

export function daysUntil(iso: string, now: Date = new Date()): number {
  const today = parseLocalDate(localDateISO(now));
  return Math.round((parseLocalDate(iso).getTime() - today.getTime()) / 86_400_000);
}

export function probationState(emp: Pick<Employee, "probationEndDate" | "probationOutcome">, now: Date = new Date()): ProbationState {
  if (!emp.probationEndDate) return "none";
  if (emp.probationOutcome) return "decided";
  const d = daysUntil(emp.probationEndDate, now);
  if (d < 0) return "ended";
  return d <= 7 ? "ending" : "on";
}

/** Badge text, or null when there is nothing to flag. "Probation ends in 3 days", "Probation ended 2 days ago". */
export function probationLabel(emp: Pick<Employee, "probationEndDate" | "probationOutcome">, now: Date = new Date()): string | null {
  const st = probationState(emp, now);
  if (st === "none" || st === "decided" || !emp.probationEndDate) return null;
  const d = daysUntil(emp.probationEndDate, now);
  if (st === "ended") return `Probation ended ${-d} day${d === -1 ? "" : "s"} ago`;
  if (d === 0) return "Probation ends today";
  if (st === "ending") return `Probation ends in ${d} day${d === 1 ? "" : "s"}`;
  return `On probation until ${fmtDateGB(emp.probationEndDate)}`;
}

export const PROBATION_OUTCOMES = ["Confirmed", "Extended", "Let go"] as const;
export type ProbationOutcome = (typeof PROBATION_OUTCOMES)[number];

// ── List ─────────────────────────────────────────────────────────────────────

export type ProbationFilter = "all" | "on" | "due" | "none";
export const PROBATION_FILTER_LABEL: Record<ProbationFilter, string> = {
  all: "Any probation",
  on: "On probation",
  due: "Decision due (ends in 7 days or ended)",
  none: "Not on probation",
};

export type EmployeeFilters = { search: string; department: string; role: string; status: string; probation: ProbationFilter };
export const EMPTY_EMPLOYEE_FILTERS: EmployeeFilters = { search: "", department: "All", role: "All", status: "All", probation: "all" };

export function hasEmployeeFilters(f: EmployeeFilters): boolean {
  return !!f.search.trim() || f.department !== "All" || f.role !== "All" || f.status !== "All" || f.probation !== "all";
}

export function filterEmployees(list: Employee[], f: EmployeeFilters, now: Date = new Date()): Employee[] {
  const q = f.search.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  return list.filter(e => {
    if (f.department !== "All" && e.department !== f.department) return false;
    if (f.role !== "All" && e.role !== f.role) return false;
    if (f.status !== "All" && e.status !== f.status) return false;
    if (f.probation !== "all") {
      const st = probationState(e, now);
      if (f.probation === "on" && !(st === "on" || st === "ending" || st === "ended")) return false;
      if (f.probation === "due" && !(st === "ending" || st === "ended")) return false;
      if (f.probation === "none" && !(st === "none" || st === "decided")) return false;
    }
    if (!q) return true;
    return [e.name, e.email, e.title ?? "", e.employeeCode ?? "", e.role, e.department].join(" ").toLowerCase().includes(q)
      || (digits.length >= 3 && (e.phone ?? "").replace(/\D/g, "").includes(digits));
  });
}

export type EmployeeSortKey = "name" | "role" | "department" | "status" | "joined" | "probation";
export type EmployeeSort = { key: EmployeeSortKey; dir: "asc" | "desc" };
export const DEFAULT_EMPLOYEE_SORT: EmployeeSort = { key: "name", dir: "asc" };

const PROBATION_RANK: Record<ProbationState, number> = { ended: 0, ending: 1, on: 2, decided: 3, none: 4 };

export function sortEmployees(list: Employee[], sort: EmployeeSort, now: Date = new Date()): Employee[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  const cmp = (a: Employee, b: Employee): number => {
    switch (sort.key) {
      case "name": return a.name.localeCompare(b.name);
      case "role": return a.role.localeCompare(b.role);
      case "department": return (a.department ?? "").localeCompare(b.department ?? "");
      case "status": return a.status.localeCompare(b.status);
      case "joined": return (a.joined ?? "").localeCompare(b.joined ?? "");
      case "probation": {
        const r = PROBATION_RANK[probationState(a, now)] - PROBATION_RANK[probationState(b, now)];
        return r || (a.probationEndDate ?? "").localeCompare(b.probationEndDate ?? "");
      }
    }
  };
  return [...list].sort((a, b) => sign * cmp(a, b) || a.name.localeCompare(b.name));
}

export function toggleEmployeeSort(current: EmployeeSort, key: EmployeeSortKey): EmployeeSort {
  if (current.key === key) return { key, dir: current.dir === "asc" ? "desc" : "asc" };
  return { key, dir: key === "joined" ? "desc" : "asc" };
}

/** Options for a filter select: the known list plus anything employees actually have, once each. */
export function optionsFrom(known: readonly string[], values: (string | undefined)[]): string[] {
  const out = [...known];
  for (const v of values) if (v && !out.includes(v)) out.push(v);
  return out;
}

/** Hiring date as shown everywhere: "5 Dec 2026"; free-text legacy values are shown as stored. */
export function joinedLabel(joined: string | undefined): string {
  if (!joined) return "—";
  return /^\d{4}-\d{2}-\d{2}$/.test(joined) ? fmtDateGB(joined) : joined;
}

// ── Add employee ─────────────────────────────────────────────────────────────

export type NewEmployeeForm = {
  name: string; role: string; department: string; title: string; employeeCode: string;
  email: string; phone: string; address: string; joined: string; manager: string; salary: string;
};
export type NewEmployeeErrors = Partial<Record<keyof NewEmployeeForm, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Name, role and department are required and chosen on purpose (no silent Broker / Sales
 * default, like Recruitment's onboarding). Email and phone are optional but must look right,
 * and an email or employee code already on file is refused.
 */
export function validateNewEmployee(f: NewEmployeeForm, existing: Pick<Employee, "email" | "employeeCode">[]): NewEmployeeErrors {
  const e: NewEmployeeErrors = {};
  if (!f.name.trim()) e.name = "Enter the employee's full name.";
  if (!f.role) e.role = "Choose a role. It decides what this person can see.";
  if (!f.department) e.department = "Choose a department.";
  const email = f.email.trim().toLowerCase();
  if (email && !EMAIL_RE.test(email)) e.email = "Enter an email like name@company.com.";
  else if (email && existing.some(x => x.email?.trim().toLowerCase() === email)) e.email = "Another employee already uses this email.";
  const digits = f.phone.replace(/\D/g, "");
  if (f.phone.trim() && (digits.length < 10 || digits.length > 15)) e.phone = "Enter a phone number with 10 to 15 digits.";
  const code = f.employeeCode.trim().toLowerCase();
  if (code && existing.some(x => x.employeeCode?.trim().toLowerCase() === code)) e.employeeCode = "This employee code is already taken.";
  if (f.salary.trim() && !(Number(f.salary) >= 0)) e.salary = "Enter the monthly salary as a number.";
  return e;
}

/**
 * Edit profile: the name stays required; email, phone, code and salary follow the same checks as
 * Add employee, ignoring the employee's own current email and code.
 */
export function validateProfileEdit(
  f: Pick<NewEmployeeForm, "name" | "email" | "phone" | "employeeCode" | "salary">,
  self: Pick<Employee, "id">,
  others: Pick<Employee, "id" | "email" | "employeeCode">[],
): NewEmployeeErrors {
  const e = validateNewEmployee({ ...f, role: "x", department: "x", title: "", address: "", joined: "", manager: "" }, others.filter(o => o.id !== self.id));
  return e;
}
