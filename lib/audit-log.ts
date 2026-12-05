// Unified audit log covering admin, HR, recruitment, CRM and leads actions.
// Security/auth events are bridged from auth-audit.ts automatically — no double-logging needed.

import { loadAuthEvents, describeAction, type AuthEvent } from "./auth-audit";

const KEY = "opshub_audit_log";
const MAX_EVENTS = 2000;

export type AuditCategory = "auth" | "hr" | "recruitment" | "admin" | "crm" | "leads" | "documents";

export type AuditEntry = {
  id: string;
  at: string;
  category: AuditCategory;
  action: string;
  actorId?: string;
  actorName?: string;
  subjectId?: string;
  subjectName?: string;
  description: string;
  details?: string;
};

function read(): AuditEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const p = JSON.parse(raw);
    return Array.isArray(p) ? (p as AuditEntry[]) : [];
  } catch { return []; }
}

function write(entries: AuditEntry[]) {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(KEY, JSON.stringify(entries.slice(-MAX_EVENTS))); } catch { /* storage unavailable */ }
}

export function logAuditEvent(evt: Omit<AuditEntry, "id" | "at">): void {
  const full: AuditEntry = {
    ...evt,
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
  };
  write([...read(), full]);
}

function bridgeAuth(evt: AuthEvent): AuditEntry {
  const selfActor = !evt.actorId || evt.actorId === evt.employeeId;
  return {
    id: evt.id,
    at: evt.at,
    category: "auth",
    action: evt.action,
    actorId: selfActor ? evt.employeeId : evt.actorId,
    actorName: selfActor ? evt.employeeName : evt.actorName,
    subjectId: evt.employeeId,
    // Only show subject when a different person (admin) acted on behalf of the employee.
    // For self-actions (sign-in, own password change) the actor IS the subject — no repeat.
    subjectName: selfActor ? undefined : evt.employeeName,
    description: describeAction(evt.action),
    details: evt.details,
  };
}

export type AuditFilter = {
  category?: AuditCategory | "all";
  search?: string;
  from?: string;        // ISO date YYYY-MM-DD
  to?: string;          // ISO date YYYY-MM-DD
  employeeId?: string;  // filter by subject OR actor
};

export function loadAuditLog(filter?: AuditFilter): AuditEntry[] {
  const own = read();
  const auth = loadAuthEvents().map(bridgeAuth);

  const seen = new Set<string>();
  const all: AuditEntry[] = [];
  for (const e of [...own, ...auth]) {
    if (!seen.has(e.id)) { seen.add(e.id); all.push(e); }
  }

  let result = all;

  if (filter?.category && filter.category !== "all") {
    result = result.filter(e => e.category === filter.category);
  }
  if (filter?.from) {
    const ms = new Date(filter.from + "T00:00:00").getTime();
    result = result.filter(e => new Date(e.at).getTime() >= ms);
  }
  if (filter?.to) {
    const ms = new Date(filter.to + "T23:59:59").getTime();
    result = result.filter(e => new Date(e.at).getTime() <= ms);
  }
  if (filter?.search) {
    const q = filter.search.toLowerCase();
    result = result.filter(e =>
      e.actorName?.toLowerCase().includes(q) ||
      e.subjectName?.toLowerCase().includes(q) ||
      e.description.toLowerCase().includes(q) ||
      e.details?.toLowerCase().includes(q)
    );
  }
  if (filter?.employeeId) {
    const eid = filter.employeeId;
    result = result.filter(e => e.actorId === eid || e.subjectId === eid);
  }

  return result.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}
