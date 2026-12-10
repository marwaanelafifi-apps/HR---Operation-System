// Role-based permissions — persisted to localStorage

const PERMISSIONS_KEY = "opshub_role_permissions";
const ROLES_KEY = "opshub_roles";

export const DEFAULT_ROLES = [
  "CEO / Owner", "Finance", "Sales Manager", "Broker", "Operations Admin", "Marketeer",
] as const;

// Keep the const tuple for type compatibility with existing code
export const ROLES = DEFAULT_ROLES;
export type OpsRole = typeof DEFAULT_ROLES[number];

/** Load the live roles list (may include user-added roles) */
export function loadRoles(): string[] {
  if (typeof window === "undefined") return [...DEFAULT_ROLES];
  try {
    const raw = localStorage.getItem(ROLES_KEY);
    if (!raw) return [...DEFAULT_ROLES];
    return JSON.parse(raw) as string[];
  } catch { return [...DEFAULT_ROLES]; }
}

export function saveRoles(roles: string[]) {
  localStorage.setItem(ROLES_KEY, JSON.stringify(roles));
}

// Every switch is enforced somewhere; `appliesTo` names the screen it controls (shown in Admin › Roles).
export const PERMISSION_DEFS = [
  { key: "submit_outside_meeting", label: "Submit outside meeting request",    appliesTo: "Client Meetings › New request" },
  { key: "submit_excuse",          label: "Submit excuse request",             appliesTo: "HR & Attendance › Excuse Request" },
  { key: "submit_leave",           label: "Submit leave request",              appliesTo: "HR & Attendance › Vacation Request" },
  { key: "approve_outside_meeting",label: "Approve outside meeting requests",  appliesTo: "Meeting Approvals page" },
  { key: "approve_excuse",         label: "Approve excuse requests",           appliesTo: "HR › Approvals (excuse rows)" },
  { key: "view_team_attendance",   label: "View team attendance",              appliesTo: "Finance › Employees Attendance" },
  { key: "manage_zones",           label: "Manage zones",                      appliesTo: "Settings › Zones" },
  { key: "unlock_attendance",      label: "Unlock employee attendance",        appliesTo: "Settings › Locks › Attendance" },
  // CRM / Leads
  { key: "manage_all_leads",       label: "Manage all leads (edit & delete any lead)", appliesTo: "Leads › Edit lead, delete column" },
  { key: "view_lead_timeline",     label: "View lead timeline log",            appliesTo: "Leads › lead detail" },
  { key: "view_lead_rating",       label: "View lead rating (sales feedback)", appliesTo: "Leads › lead detail" },
  // Office Supplies
  { key: "supplies_view_all",      label: "Office Supplies — view all requests",     appliesTo: "Office Supplies" },
  { key: "supplies_manage",        label: "Office Supplies — update status & delete", appliesTo: "Office Supplies" },
  { key: "supplies_view_cost",     label: "Office Supplies — view request cost",     appliesTo: "Office Supplies" },
] as const;

export type PermissionKey = typeof PERMISSION_DEFS[number]["key"];

// Defaults mirror the access each role had before these switches were enforced (Phase 1):
// Sales Manager approves outside meetings, Operations Admin approves excuses and manages
// zones and attendance locks, Finance sees team attendance in the Finance page.
export const DEFAULT_PERMISSIONS: Record<string, Record<string, boolean>> = {
  "CEO / Owner":      { submit_outside_meeting: true,  submit_excuse: true,  submit_leave: true,  approve_outside_meeting: true,  approve_excuse: true,  view_team_attendance: true,  manage_zones: true,  unlock_attendance: true,  manage_all_leads: true,  view_lead_timeline: true,  view_lead_rating: true,  supplies_view_all: true,  supplies_manage: true,  supplies_view_cost: true  },
  "Finance":          { submit_outside_meeting: false, submit_excuse: true,  submit_leave: true,  approve_outside_meeting: false, approve_excuse: false, view_team_attendance: true, manage_zones: false, unlock_attendance: false, manage_all_leads: false, view_lead_timeline: false, view_lead_rating: false, supplies_view_all: true,  supplies_manage: true,  supplies_view_cost: true  },
  "Sales Manager":    { submit_outside_meeting: true,  submit_excuse: true,  submit_leave: true,  approve_outside_meeting: true, approve_excuse: true,  view_team_attendance: true,  manage_zones: false, unlock_attendance: false, manage_all_leads: true,  view_lead_timeline: true,  view_lead_rating: true,  supplies_view_all: true,  supplies_manage: true,  supplies_view_cost: true  },
  "Broker":           { submit_outside_meeting: true,  submit_excuse: true,  submit_leave: true,  approve_outside_meeting: false, approve_excuse: false, view_team_attendance: false, manage_zones: false, unlock_attendance: false, manage_all_leads: false, view_lead_timeline: false, view_lead_rating: true,  supplies_view_all: false, supplies_manage: false, supplies_view_cost: false },
  "Operations Admin": { submit_outside_meeting: false, submit_excuse: true,  submit_leave: true,  approve_outside_meeting: false, approve_excuse: true, view_team_attendance: false, manage_zones: true, unlock_attendance: true, manage_all_leads: false, view_lead_timeline: false, view_lead_rating: false, supplies_view_all: true,  supplies_manage: true,  supplies_view_cost: true  },
  "Marketeer":        { submit_outside_meeting: false, submit_excuse: true,  submit_leave: true,  approve_outside_meeting: false, approve_excuse: false, view_team_attendance: false, manage_zones: false, unlock_attendance: false, manage_all_leads: false, view_lead_timeline: false, view_lead_rating: true,  supplies_view_all: false, supplies_manage: false, supplies_view_cost: false },
};

export function loadPermissions(): Record<string, Record<string, boolean>> {
  if (typeof window === "undefined") return DEFAULT_PERMISSIONS;
  try {
    const raw = localStorage.getItem(PERMISSIONS_KEY);
    const saved = raw ? (JSON.parse(raw) as Record<string, Record<string, boolean>>) : {};
    const roles = loadRoles();
    const merged: Record<string, Record<string, boolean>> = {};
    for (const role of roles) {
      // Merge defaults (if a default role) with saved overrides
      merged[role] = { ...(DEFAULT_PERMISSIONS[role] ?? {}), ...(saved[role] ?? {}) };
    }
    return merged;
  } catch { return DEFAULT_PERMISSIONS; }
}

export function savePermissions(perms: Record<string, Record<string, boolean>>) {
  localStorage.setItem(PERMISSIONS_KEY, JSON.stringify(perms));
}

/** Check if a role has a specific permission */
export function hasPermission(role: string, key: PermissionKey): boolean {
  const perms = loadPermissions();
  return perms[role]?.[key] ?? DEFAULT_PERMISSIONS[role]?.[key] ?? false;
}
