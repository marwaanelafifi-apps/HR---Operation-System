// Global identity — who is currently logged in (prototype switcher)

import { loadEmployees } from "./employees-store";

const KEY = "opshub_current_user_id";
export const IDENTITY_EVENT = "opshub-identity-changed";

export type GlobalIdentity = {
  employeeId: string;
  employeeName: string;
  employeeRole: string;
  department: string;
};

const FALLBACK: GlobalIdentity = {
  employeeId: "ahmed-khalil",
  employeeName: "Ahmed Khalil",
  employeeRole: "Broker",
  department: "Sales",
};

export function loadIdentity(): GlobalIdentity {
  if (typeof window === "undefined") return FALLBACK;
  const id = localStorage.getItem(KEY) || "ahmed-khalil";
  const emp = loadEmployees().find(e => e.id === id);
  if (!emp) return FALLBACK;
  return { employeeId: emp.id, employeeName: emp.name, employeeRole: emp.role, department: emp.department };
}

export function saveIdentity(id: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, id);
  window.dispatchEvent(new CustomEvent(IDENTITY_EVENT));
}
