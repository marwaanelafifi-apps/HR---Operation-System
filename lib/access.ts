// Central access rules: which roles (or permission switches) may open each route in app/(app).
// Used by the app shell for BOTH the sidebar and the route guard, so a page can no longer be
// reachable just because it is missing from the sidebar. Unknown routes are denied.
//
// Prototype note: this runs in the browser against the switchable identity. The backend phase
// must enforce the same rules server-side against the signed-in session.

import { hasPermission, type PermissionKey } from "./permissions-store";

export const ROLE = {
  CEO: "CEO / Owner",
  SALES_MANAGER: "Sales Manager",
  BROKER: "Broker",
  MARKETEER: "Marketeer",
  OPS_ADMIN: "Operations Admin",
  FINANCE: "Finance",
} as const;

const { CEO, SALES_MANAGER, BROKER, MARKETEER, OPS_ADMIN, FINANCE } = ROLE;

export const ALL_SALES = [CEO, SALES_MANAGER, BROKER, MARKETEER] as const;
export const MANAGEMENT = [CEO, SALES_MANAGER] as const;
export const ADMIN_ROLES = [CEO, OPS_ADMIN] as const;
export const HR_ROLES = [CEO, OPS_ADMIN] as const;
export const FINANCE_ROLES = [CEO, FINANCE] as const;
/** Operations Admin opens Leads read-only (plus export). Finance has no Leads access (decisions after Phase 1). */
export const LEADS_ROLES = [...ALL_SALES, OPS_ADMIN] as const;
/** Decision 2: every default role opens Deals; what each one sees is filtered in lib/deals-access. */
export const DEALS_ROLES = [CEO, SALES_MANAGER, BROKER, MARKETEER, OPS_ADMIN, FINANCE] as const;
export const SALES_TARGET_ROLES = [CEO, SALES_MANAGER, FINANCE] as const;

export type AccessRule =
  | { roles: readonly string[] | "*" }
  | { permission: PermissionKey };

/** Every page under app/(app). Matching is by path prefix; the most specific entry wins.
 *  Redirect-only legacy routes are not listed: they redirect on the server before any guard runs —
 *  /settings → /hr?tab=office-schedule, /employees → /hr?tab=employees, /employees/[id] → /profile?employeeId=[id],
 *  /bookings → /meetings,
 *  /field-agents and /management/meetings → /client-lifecycle?tab=meetings,
 *  /management/requests → /client-lifecycle?tab=requests, /crm → /crm/tasks, /meetings/[id] → /meetings,
 *  /meetings/request → /meetings, /job-applications → /hr?tab=recruitment. */
export const ROUTE_ACCESS: ReadonlyArray<{ path: string; rule: AccessRule }> = [
  // Everyone signed in
  { path: "/",                     rule: { roles: "*" } },
  { path: "/chat",                 rule: { roles: "*" } },
  { path: "/notifications",        rule: { roles: "*" } },
  { path: "/profile",              rule: { roles: "*" } },
  { path: "/attendance",           rule: { roles: "*" } },
  { path: "/requests/excuse",      rule: { roles: "*" } },
  { path: "/office-supplies",      rule: { roles: "*" } },
  { path: "/announcements",        rule: { roles: "*" } },

  // Sales
  { path: "/crm/tasks",            rule: { roles: ALL_SALES } },
  { path: "/crm/requests",         rule: { roles: ALL_SALES } },
  { path: "/crm/history",          rule: { roles: ALL_SALES } },
  { path: "/meetings",             rule: { roles: ALL_SALES } },
  { path: "/leads",                rule: { roles: LEADS_ROLES } },
  { path: "/deals",                rule: { roles: DEALS_ROLES } },

  // Sales management
  { path: "/crm/performance",      rule: { roles: MANAGEMENT } },
  { path: "/client-lifecycle",     rule: { roles: MANAGEMENT } },
  { path: "/approvals",            rule: { permission: "approve_outside_meeting" } },
  { path: "/sales-target",         rule: { roles: SALES_TARGET_ROLES } },

  // People & operations
  { path: "/hr",                   rule: { roles: HR_ROLES } },
  { path: "/finance",              rule: { roles: FINANCE_ROLES } },
  { path: "/admin",                rule: { roles: ADMIN_ROLES } },
  { path: "/crm/settings",         rule: { roles: ADMIN_ROLES } },
];

function matches(pathname: string, path: string): boolean {
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(path + "/");
}

/** Most specific rule for a pathname, or null when the route is unknown. */
export function findRouteRule(pathname: string): AccessRule | null {
  let best: { path: string; rule: AccessRule } | null = null;
  for (const entry of ROUTE_ACCESS) {
    if (matches(pathname, entry.path) && (!best || entry.path.length > best.path.length)) best = entry;
  }
  return best?.rule ?? null;
}

export function ruleAllows(rule: AccessRule, role: string): boolean {
  if (!role) return false;
  if ("permission" in rule) return hasPermission(role, rule.permission);
  return rule.roles === "*" || rule.roles.includes(role);
}

/** Deny by default: unknown routes are not accessible. */
export function canAccessRoute(pathname: string, role: string): boolean {
  const rule = findRouteRule(pathname);
  return rule ? ruleAllows(rule, role) : false;
}

// ── Leads (decisions after Phase 1) ───────────────────────────────────────────

/** Operations Admin sees every lead with full numbers but cannot change anything:
 *  no status changes, actions, notes, assignment, asks, imports, new leads, edits or deals. */
export function isLeadsReadOnly(role: string): boolean {
  return role === OPS_ADMIN;
}

/** Lead CSV export is limited to Sales Manager, CEO / Owner and Operations Admin. */
export function canExportLeads(role: string): boolean {
  return role === CEO || role === SALES_MANAGER || role === OPS_ADMIN;
}
