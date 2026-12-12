// Who may see what about an employee (Phase 6d, decision A2). The one rule behind the profile,
// HR › Employees, the command palette and the employee CSV export. Pure, tested per role in
// profile-access.test.ts.
//
// - People data (salary, national ID, ID images, HR documents, address, birth date) is for
//   roles with the `hr_manage` switch only (`isPeopleDataRole`; CEO / Owner and Operations Admin by default).
// - A Sales Manager sees work information only (contact, role, department, joined, probation)
//   and only for their team: people in their department or who name them as manager.
// - Everyone sees their own profile; their own salary only when HR chose to show it.
// Prototype note: this runs in the browser; the backend phase must enforce it server-side.

import { ROLE } from "./access";
import { hasPermission } from "./permissions-store";

export type ProfileViewer = { employeeId: string; employeeRole: string; employeeName: string; department: string };
export type ProfileSubject = { id: string; name?: string; department: string; manager?: string; showSalaryToEmployee?: boolean };

/** self: own profile · people: full HR view · team: work info only · none: no access. */
export type ProfileLevel = "self" | "people" | "team" | "none";

/**
 * People-data roles: whoever has the `hr_manage` switch (Phase 6e; today CEO / Owner and Operations Admin).
 * A future HR role gets it in Settings › Roles; nothing else changes. Role names no longer decide.
 */
export function isPeopleDataRole(role: string): boolean {
  return !!role && hasPermission(role, "hr_manage");
}

const norm = (s?: string) => (s ?? "").trim().toLowerCase();

/** A Sales Manager's team: same department, or the person names them as direct manager. */
export function isOnTeamOf(viewer: ProfileViewer, subject: ProfileSubject): boolean {
  if (subject.id === viewer.employeeId) return false;
  return (!!viewer.department && norm(subject.department) === norm(viewer.department))
    || (!!subject.manager && norm(subject.manager) === norm(viewer.employeeName));
}

export function profileLevel(viewer: ProfileViewer, subject: ProfileSubject): ProfileLevel {
  if (!viewer.employeeRole) return "none";
  if (subject.id === viewer.employeeId) return "self";
  if (isPeopleDataRole(viewer.employeeRole)) return "people";
  if (viewer.employeeRole === ROLE.SALES_MANAGER && isOnTeamOf(viewer, subject)) return "team";
  return "none";
}

export type ProfileAccess = {
  level: ProfileLevel;
  canOpen: boolean;
  /** Edit, documents review, probation, activity log, sign-in tools. */
  hrTools: boolean;
  /** Salary on the page (self: only when HR shared it). */
  salary: boolean;
  /** National ID, ID images and HR documents. */
  idAndDocuments: boolean;
  /** Address, birth date, employee code. */
  personal: boolean;
  /** Attendance and request records. */
  records: boolean;
};

export function profileAccess(viewer: ProfileViewer, subject: ProfileSubject): ProfileAccess {
  const level = profileLevel(viewer, subject);
  const people = level === "people";
  const self = level === "self";
  return {
    level,
    canOpen: level !== "none",
    hrTools: people,
    salary: people || (self && subject.showSalaryToEmployee === true),
    idAndDocuments: people || self,
    personal: people || self,
    records: people || self,
  };
}

/** Employees whose profile this viewer may open (palette, lists, export). */
export function openableEmployees<T extends ProfileSubject>(viewer: ProfileViewer, employees: readonly T[]): T[] {
  return employees.filter(e => profileAccess(viewer, e).canOpen);
}

// ── CSV export of the employee list ──────────────────────────────────────────

type ExportEmployee = ProfileSubject & {
  name: string; role: string; status: string; email?: string; phone?: string; joined?: string; title?: string;
  employeeCode?: string; address?: string; location?: string; salary?: number; nationalId?: string; probationEndDate?: string;
};

const WORK_COLUMNS = ["Name", "Job title", "Role", "Department", "Status", "Email", "Phone", "Joined", "Probation ends"] as const;
const PEOPLE_COLUMNS = ["Employee code", "Address", "Monthly salary (EGP)", "National ID"] as const;

/**
 * Header and rows for the employee CSV: only rows the viewer may open, and the people-data columns
 * only for people-data roles. A Sales Manager's export holds their team's work information.
 */
export function employeeExport(viewer: ProfileViewer, employees: readonly ExportEmployee[]): { headers: string[]; rows: (string | number)[][] } {
  const full = isPeopleDataRole(viewer.employeeRole);
  const headers = [...WORK_COLUMNS, ...(full ? PEOPLE_COLUMNS : [])];
  const rows = openableEmployees(viewer, employees).map(e => {
    const work = [e.name, e.title ?? "", e.role, e.department, e.status, e.email ?? "", e.phone ?? "", e.joined ?? "", e.probationEndDate ?? ""];
    return full ? [...work, e.employeeCode ?? "", e.address || e.location || "", e.salary ?? "", e.nationalId ?? ""] : work;
  });
  return { headers, rows };
}
