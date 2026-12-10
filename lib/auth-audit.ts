// Auth audit trail — a tamper-evident-ish localStorage log so full-access users can review
// every credential event (link issued, password set, login success/failure). Prototype only.

import { uid } from "./ids";

const KEY = "opshub_auth_audit";
const MAX_EVENTS = 500;

export type AuthAction =
  | "welcome_token_issued"
  | "welcome_token_consumed"
  | "password_set_by_admin"
  | "password_set_by_user"
  | "login_success"
  | "login_failed"
  | "session_expired"
  | "session_ended_inactive"
  | "forced_change_required"
  | "reset_link_issued";

export type AuthEvent = {
  id: string;
  at: string;              // ISO timestamp
  employeeId: string;
  employeeName?: string;
  action: AuthAction;
  actorId?: string;        // who performed the action (admin for admin-set, employee for self)
  actorName?: string;
  details?: string;        // short freeform note (e.g. "via /change-password")
};

function read(): AuthEvent[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AuthEvent[]) : [];
  } catch { return []; }
}

function write(events: AuthEvent[]) {
  if (typeof window === "undefined") return;
  const trimmed = events.slice(-MAX_EVENTS);
  localStorage.setItem(KEY, JSON.stringify(trimmed));
}

export function logAuthEvent(evt: Omit<AuthEvent, "id" | "at">): void {
  const full: AuthEvent = {
    ...evt,
    id: uid("auth"),
    at: new Date().toISOString(),
  };
  write([...read(), full]);
}

export function loadAuthEvents(employeeId?: string): AuthEvent[] {
  const all = read();
  const filtered = employeeId ? all.filter(e => e.employeeId === employeeId) : all;
  // newest-first
  return [...filtered].reverse();
}

export function describeAction(action: AuthAction): string {
  switch (action) {
    case "welcome_token_issued":   return "Welcome link issued";
    case "welcome_token_consumed": return "Welcome link consumed";
    case "password_set_by_admin":  return "Password set by admin";
    case "password_set_by_user":   return "Password changed by user";
    case "login_success":          return "Signed in";
    case "login_failed":           return "Failed sign-in";
    case "session_expired":        return "Session expired";
    case "session_ended_inactive": return "Signed out: account deactivated";
    case "forced_change_required": return "Forced password change required";
    case "reset_link_issued":      return "Password reset link issued";
  }
}
