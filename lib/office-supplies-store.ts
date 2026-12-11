"use client";
import { localDateISO } from "./format";

import { uid } from "./ids";

export type SupplyStatus = "New" | "In Progress" | "Done" | "Cancelled";

export type SupplyItem = {
  name: string;
  quantity: string;
  notes: string;
};

export type OfficeSupplyRequest = {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeRole: string;
  items: SupplyItem[];
  urgency: "Normal" | "Urgent";
  status: SupplyStatus;
  cost?: number;          // EGP — set by admin when marking Done
  adminNote: string;
  updatedById: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
};

const KEY = "opshub_office_supplies_v1";
const EVENT = "opshub_office_supplies_changed";

function dispatch() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

export function onSuppliesChanged(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

export function loadRequests(): OfficeSupplyRequest[] {
  try { return JSON.parse(window.localStorage.getItem(KEY) ?? "[]"); }
  catch { return []; }
}

function save(reqs: OfficeSupplyRequest[]) {
  try { window.localStorage.setItem(KEY, JSON.stringify(reqs)); } catch { /* noop */ }
  dispatch();
}

export function submitRequest(
  employeeId: string,
  employeeName: string,
  employeeRole: string,
  items: SupplyItem[],
  urgency: "Normal" | "Urgent",
): OfficeSupplyRequest {
  const req: OfficeSupplyRequest = {
    id: uid("supply"),
    employeeId,
    employeeName,
    employeeRole,
    items,
    urgency,
    status: "New",
    adminNote: "",
    updatedById: "",
    updatedByName: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  save([req, ...loadRequests()]);
  return req;
}

export function updateRequestStatus(
  id: string,
  status: SupplyStatus,
  adminNote: string,
  updatedById: string,
  updatedByName: string,
  cost?: number,
) {
  const reqs = loadRequests().map(r =>
    r.id === id
      ? { ...r, status, adminNote, updatedById, updatedByName, cost: cost ?? r.cost, updatedAt: new Date().toISOString() }
      : r
  );
  save(reqs);
}

/** Returns total cost of Done requests within a date range (ISO date strings). */
export function supplyExpenses(from: string, to: string): number {
  return loadRequests()
    .filter(r => { const day = localDateISO(new Date(r.updatedAt)); return r.status === "Done" && r.cost != null && day >= from && day <= to; })
    .reduce((sum, r) => sum + (r.cost ?? 0), 0);
}

export function deleteRequest(id: string) {
  save(loadRequests().filter(r => r.id !== id));
}
