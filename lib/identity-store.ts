// Global identity — who the app is acting as.
//
// The identity always comes from the logged-in session (`opshub_session`). The only exception is
// demo mode (NEXT_PUBLIC_DEMO_MODE=true): a CEO / Owner session may "view as" another employee via
// the identity switcher, stored under `opshub_current_user_id`. Outside demo mode, or for any other
// role, that stored value is ignored.

import { getSession, loadEmployees } from "./employees-store";
import { isDemoMode } from "./demo-mode";

const KEY = "opshub_current_user_id";
export const IDENTITY_EVENT = "opshub-identity-changed";

/** The only role that may use the identity switcher (and only in demo mode). */
export const SWITCHER_ROLE = "CEO / Owner";

export type GlobalIdentity = {
  employeeId: string;
  employeeName: string;
  employeeRole: string;
  department: string;
};

/** No one signed in (SSR, before hydration, or no session). Has no role, so it can open nothing. */
export const GUEST_IDENTITY: GlobalIdentity = {
  employeeId: "",
  employeeName: "",
  employeeRole: "",
  department: "",
};

/** Whether the signed-in user may switch identity. */
export function canUseIdentitySwitcher(demoMode: boolean, sessionRole: string | null | undefined): boolean {
  return demoMode && sessionRole === SWITCHER_ROLE;
}

/** Which employee id the app acts as. Pure, so it can be tested. */
export function resolveIdentityId(opts: {
  demoMode: boolean;
  sessionId: string | null;
  sessionRole: string | null | undefined;
  switchedId: string | null;
}): string | null {
  if (!opts.sessionId) return null;
  if (opts.switchedId && canUseIdentitySwitcher(opts.demoMode, opts.sessionRole)) return opts.switchedId;
  return opts.sessionId;
}

/** Role of the employee who is actually signed in (not the "view as" identity). */
export function loadSessionRole(): string | null {
  if (typeof window === "undefined") return null;
  const sid = getSession();
  if (!sid) return null;
  return loadEmployees().find(e => e.id === sid)?.role ?? null;
}

export function loadIdentity(): GlobalIdentity {
  if (typeof window === "undefined") return GUEST_IDENTITY;
  const employees = loadEmployees();
  const sessionId = getSession();
  const id = resolveIdentityId({
    demoMode: isDemoMode(),
    sessionId,
    sessionRole: employees.find(e => e.id === sessionId)?.role,
    switchedId: localStorage.getItem(KEY),
  });
  const emp = id ? employees.find(e => e.id === id) : undefined;
  if (!emp) return GUEST_IDENTITY;
  return { employeeId: emp.id, employeeName: emp.name, employeeRole: emp.role, department: emp.department };
}

/** Records the "view as" identity. Only honoured in demo mode for a CEO / Owner session. */
export function saveIdentity(id: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, id);
  window.dispatchEvent(new CustomEvent(IDENTITY_EVENT));
}
