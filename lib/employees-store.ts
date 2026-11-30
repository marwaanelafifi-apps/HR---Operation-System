// Employees — persisted to localStorage, seeded from mock-data

import { employees as SEED_EMPLOYEES } from "@/lib/mock-data";

const EMPLOYEES_KEY = "opshub_employees";

export type Employee = {
  id: string;
  name: string;
  role: string;
  department: string;
  status: string;
  email: string;
  location: string;  // office/zone label kept for backward compat
  joined: string;
  title?: string;        // Job title e.g. "Senior Broker"
  employeeCode?: string; // HR code e.g. "EMP-001"
  salary?: number;              // Monthly salary in EGP
  showSalaryToEmployee?: boolean; // Admin-controlled: show salary on employee's own profile
  phone?: string;
  address?: string;      // Full residential/work address
  manager?: string;      // Direct manager name
  nationalId?: string;
  birthDate?: string;    // ISO or "Mon YYYY" — age-≥50 leave entitlement rule
  password?: string;     // Prototype only — stored in localStorage, never sent to a server
  hasUserAccount?: boolean; // true = was explicitly created/linked via Users tab
  createdAt?: string;
  lastSeen?: string;
};

export const ROLES_LIST = ["CEO / Owner", "Finance", "Sales Manager", "Broker", "Operations Admin", "Marketeer"] as const;
export const DEPARTMENTS_LIST = ["Executive", "Finance", "Sales", "Operations", "Marketing"] as const;
export const STATUS_LIST = ["Active", "Inactive"] as const;

// Migrate legacy role names to the canonical set used by permissions/nav
const ROLE_ALIASES: Record<string, string> = {
  "CEO": "CEO / Owner",
  "Finance Analyst": "Finance",
};

// Legacy employee IDs that were removed from the mock set in the user-switcher trim.
const REMOVED_EMPLOYEE_IDS = new Set(["mostafa-raed", "maya-ali", "ibrahim-fouad", "dina-farouk"]);

export function loadEmployees(): Employee[] {
  if (typeof window === "undefined") return SEED_EMPLOYEES as Employee[];
  try {
    const raw = localStorage.getItem(EMPLOYEES_KEY);
    if (!raw) return SEED_EMPLOYEES as Employee[];
    const parsed = JSON.parse(raw) as Employee[];
    let migrated = false;
    const result = parsed
      .filter(e => {
        if (REMOVED_EMPLOYEE_IDS.has(e.id)) { migrated = true; return false; }
        return true;
      })
      .map(e => {
        let updated = e;
        const canonical = ROLE_ALIASES[e.role];
        if (canonical) { migrated = true; updated = { ...updated, role: canonical }; }
        // Auto-mark employees with emails as having user accounts (covers seeded demo data)
        if (updated.hasUserAccount === undefined && updated.email) {
          migrated = true; updated = { ...updated, hasUserAccount: true };
        }
        // Backfill password from seed data if missing (allows login after seed changes)
        if (!updated.password) {
          const seed = (SEED_EMPLOYEES as Employee[]).find(s => s.id === updated.id);
          if (seed?.password) { migrated = true; updated = { ...updated, password: seed.password }; }
        }
        return updated;
      });
    if (migrated) saveEmployees(result);
    return result;
  } catch { return SEED_EMPLOYEES as Employee[]; }
}

export function saveEmployees(emps: Employee[]) {
  localStorage.setItem(EMPLOYEES_KEY, JSON.stringify(emps));
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
}

/** Auto-generate next available EMP-XXX code based on existing employees. */
export function generateEmployeeCode(): string {
  const emps = loadEmployees();
  const nums = emps
    .map(e => e.employeeCode?.match(/^EMP-(\d+)$/)?.[1])
    .filter(Boolean)
    .map(Number);
  const next = nums.length > 0 ? Math.max(...nums) + 1 : 1;
  return `EMP-${String(next).padStart(3, "0")}`;
}

export function addEmployee(data: Omit<Employee, "id">): Employee {
  const emps = loadEmployees();
  const base = slugify(data.name);
  let id = base;
  let i = 2;
  while (emps.find(e => e.id === id)) id = `${base}-${i++}`;
  const emp: Employee = { ...data, id, createdAt: new Date().toISOString() };
  saveEmployees([...emps, emp]);
  return emp;
}

export function updateEmployee(id: string, changes: Partial<Omit<Employee, "id">>) {
  const emps = loadEmployees().map(e => e.id === id ? { ...e, ...changes } : e);
  saveEmployees(emps);
}

export function deleteEmployee(id: string) {
  saveEmployees(loadEmployees().filter(e => e.id !== id));
}

const SESSION_KEY = "opshub_session";

export function authenticateUser(email: string, password: string): Employee | null {
  const emps = loadEmployees();
  const emp = emps.find(e =>
    e.hasUserAccount &&
    e.email?.toLowerCase() === email.toLowerCase() &&
    e.password === password
  );
  return emp ?? null;
}

export function setSession(employeeId: string) {
  if (typeof window !== "undefined") localStorage.setItem(SESSION_KEY, employeeId);
}

export function getSession(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(SESSION_KEY) || null;
}

export function clearSession() {
  if (typeof window !== "undefined") localStorage.removeItem(SESSION_KEY);
}
