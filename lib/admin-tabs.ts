// Settings (/admin) tabs. Pure rules, tested in admin-tabs.test.ts.
// Keys are stable: notifications and profiles link to `/admin?tab=users&linkEmployee=<id>`.

export type AdminTab =
  | "users" | "permissions" | "departments" | "audit"
  | "zones" | "locks" | "projects" | "task-rules" | "company";

export type AdminTabDef = { key: AdminTab; label: string; description: string };

/** In display order: people and access first, then field operations and CRM rules. */
export const ADMIN_TABS: readonly AdminTabDef[] = [
  { key: "users",       label: "Users",              description: "Who can sign in, their role and status." },
  { key: "permissions", label: "Roles",              description: "What each role can see and do." },
  { key: "departments", label: "Departments",        description: "Groups used to target announcements." },
  { key: "audit",       label: "Audit Trail",        description: "Who changed what, and when." },
  { key: "zones",       label: "Zones",              description: "Areas offered in the outside meeting form." },
  { key: "locks",       label: "Locks",              description: "Attendance location bypasses and locked assessments." },
  { key: "projects",    label: "Projects in Market", description: "Every Projects in Market assessment the team submitted." },
  { key: "task-rules",  label: "CRM Task Rules",     description: "Daily targets, assessment fields and custom tasks." },
  { key: "company",     label: "Company",            description: "The contact candidates and new employees see on the public pages." },
];

/**
 * Tabs this viewer may open. Zones follow the Roles switch "Manage zones"; Company (Phase 8 A1)
 * follows "Manage sign-ins" (`users_manage`: CEO / Owner and Operations Admin by default).
 */
export function visibleAdminTabs(canManageZones: boolean, canManageCompany = false): AdminTabDef[] {
  return ADMIN_TABS.filter(t => (t.key !== "zones" || canManageZones) && (t.key !== "company" || canManageCompany));
}

/** `?tab=` value → a tab the viewer may open; unknown or hidden falls back to the first visible tab. */
export function parseAdminTab(q: string | null | undefined, visible: readonly AdminTabDef[]): AdminTab {
  const hit = visible.find(t => t.key === q);
  return (hit ?? visible[0] ?? ADMIN_TABS[0]).key;
}

/**
 * Query string after switching to `tab`: keeps unrelated params, drops one-shot params that
 * belong to the previous tab (`linkEmployee` opens the Users form once).
 */
export function adminTabQuery(current: string, tab: AdminTab): string {
  const params = new URLSearchParams(current);
  params.set("tab", tab);
  if (tab !== "users") params.delete("linkEmployee");
  return params.toString();
}
