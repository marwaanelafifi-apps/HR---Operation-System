"use client";
import { logAuditEvent } from "./audit-log";
import { uid } from "./ids";
import {
  applyNote, applyStatusChange, applyWithdraw, costChangeDetails, supplyExpenseTotal,
  type Actor, type SupplyChange,
} from "./office-supplies-view";

/** "Withdrawn" (Phase 7 A1) is set only by the requester, while the request is New. */
export type SupplyStatus = "New" | "In Progress" | "Done" | "Cancelled" | "Withdrawn";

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
  cost?: number;          // EGP — required when marking Done (0 = from stock); the latest Done's cost
  /** Latest time it was marked Done: the day Finance counts the cost on (older records: updatedAt). */
  doneAt?: string;
  withdrawnAt?: string;
  /** The office team's note, visible to the requester. */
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

function apply(id: string, change: (r: OfficeSupplyRequest) => SupplyChange): SupplyChange {
  const all = loadRequests();
  const cur = all.find(r => r.id === id);
  if (!cur) return { ok: false, error: "This request no longer exists." };
  const res = change(cur);
  if (res.ok) save(all.map(r => (r.id === id ? res.req : r)));
  return res;
}

/** Office team: change the status. Done needs a cost; every cost change is audit-logged (old → new). */
export function updateRequestStatus(id: string, status: SupplyStatus, by: Actor, cost?: number): SupplyChange {
  const res = apply(id, r => applyStatusChange(r, status, by, new Date().toISOString(), cost));
  if (res.ok && res.costChange) {
    logAuditEvent({
      category: "admin", action: "supply_cost_changed", actorId: by.id, actorName: by.name,
      subjectId: res.req.employeeId, subjectName: res.req.employeeName,
      description: "Office supplies cost recorded", details: costChangeDetails(res.costChange),
    });
  }
  return res;
}

/** Requester: withdraw their own request while it is still New. */
export function withdrawSupplyRequest(id: string, by: Actor): SupplyChange {
  const res = apply(id, r => applyWithdraw(r, by.id, by.name, new Date().toISOString()));
  if (res.ok) {
    logAuditEvent({
      category: "admin", action: "supply_withdrawn", actorId: by.id, actorName: by.name,
      subjectId: res.req.employeeId, subjectName: res.req.employeeName, description: "Office supplies request withdrawn",
    });
  }
  return res;
}

/** Office team: set or clear the note the requester sees. */
export function setSupplyNote(id: string, note: string, by: Actor): SupplyChange {
  return apply(id, r => applyNote(r, note, by, new Date().toISOString()));
}

/** Total cost of Done requests within a date range (ISO date strings), each at its latest cost. */
export function supplyExpenses(from: string, to: string): number {
  return supplyExpenseTotal(loadRequests(), from, to);
}

export function deleteRequest(id: string) {
  save(loadRequests().filter(r => r.id !== id));
}
