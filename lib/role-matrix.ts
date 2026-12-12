// Pure rules for Settings › Roles. Tested in role-matrix.test.ts.
import { DEFAULT_ROLES, PERMISSION_DEFS, type PermissionKey } from "./permissions-store";

export type PermissionMatrix = Record<string, Record<string, boolean>>;
type Def = (typeof PERMISSION_DEFS)[number];

/** Areas shown as row groups in the matrix, in screen order. Every permission sits in exactly one. */
export const PERMISSION_GROUPS: { label: string; keys: PermissionKey[] }[] = [
  { label: "Requests", keys: ["submit_outside_meeting", "submit_excuse", "submit_leave"] },
  { label: "Approvals", keys: ["approve_outside_meeting"] },
  { label: "HR and payroll", keys: ["hr_manage", "salary_view", "payroll_manage", "payroll_close", "payroll_reopen"] },
  { label: "Attendance and zones", keys: ["view_team_attendance", "manage_zones", "unlock_attendance"] },
  { label: "Sign-ins", keys: ["users_manage"] },
  { label: "Leads", keys: ["manage_all_leads", "view_lead_timeline", "view_lead_rating"] },
  { label: "Office Supplies", keys: ["supplies_view_all", "supplies_manage", "supplies_view_cost"] },
];

export function groupedPermissions(): { label: string; defs: Def[] }[] {
  return PERMISSION_GROUPS.map(g => ({ label: g.label, defs: g.keys.map(k => PERMISSION_DEFS.find(d => d.key === k)!).filter(Boolean) }));
}

/** The six roles the app ships with: their pages are fixed in code, so they cannot be renamed or deleted. */
export function isBuiltInRole(role: string): boolean {
  return (DEFAULT_ROLES as readonly string[]).includes(role);
}

export const ROLE_NAME_MAX = 40;

/** Problem with a proposed role name, or null. `except` is the role being renamed. */
export function roleNameError(name: string, roles: readonly string[], except?: string): string | null {
  const n = name.trim();
  if (!n) return "Enter a role name.";
  if (n.length > ROLE_NAME_MAX) return `Keep it under ${ROLE_NAME_MAX} characters.`;
  if (roles.some(r => r !== except && r.toLowerCase() === n.toLowerCase())) return `There is already a role called "${n}".`;
  return null;
}

const noPermissions = () => Object.fromEntries(PERMISSION_DEFS.map(p => [p.key, false]));

export function addRoleTo(perms: PermissionMatrix, role: string): PermissionMatrix {
  return { ...perms, [role]: noPermissions() };
}

export function renameRoleIn(perms: PermissionMatrix, from: string, to: string): PermissionMatrix {
  const next: PermissionMatrix = {};
  for (const [r, v] of Object.entries(perms)) next[r === from ? to : r] = v;
  return next;
}

export function removeRoleFrom(perms: PermissionMatrix, role: string): PermissionMatrix {
  const next = { ...perms };
  delete next[role];
  return next;
}

/** Number of switches that differ between the saved and edited matrices. */
export function changedSwitches(saved: PermissionMatrix, edited: PermissionMatrix): number {
  let n = 0;
  for (const role of Object.keys(edited)) {
    for (const p of PERMISSION_DEFS) if (!!saved[role]?.[p.key] !== !!edited[role]?.[p.key]) n++;
  }
  return n;
}
