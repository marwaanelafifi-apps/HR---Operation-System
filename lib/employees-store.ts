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
  location: string;
  joined: string;
  birthDate?: string;   // ISO or "Mon YYYY" — used for the age-≥50 leave entitlement rule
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
        const canonical = ROLE_ALIASES[e.role];
        if (canonical) { migrated = true; return { ...e, role: canonical }; }
        return e;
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
