// Sidebar information architecture (AUDIT.md §9, approved): Home first, then
// My Work · Sales · Sales Management · People & Operations.
//
// WHO sees an item is never decided here: every item is filtered through
// canAccessRoute() from lib/access.ts, the same rule the route guard uses.
// This file only says WHERE a page sits and what it is called.
//
// Pure (no React), so it can be unit-tested; icons are referenced by name and mapped
// to lucide components in components/shell/nav-icons.ts.

import { canAccessRoute, ROLE } from "./access";

export type NavIconName =
  | "home" | "attendance" | "requests" | "chat" | "supplies" | "profile"
  | "tasks" | "leads" | "client-requests" | "meetings" | "history" | "deals"
  | "performance" | "pipeline" | "approvals" | "targets"
  | "hr" | "finance" | "admin"
  | "notifications" | "announcements" | "more";

export type NavItem = { href: string; label: string; icon: NavIconName };
export type NavGroup = { id: string; label: string | null; items: NavItem[] };

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    id: "home",
    label: null,
    items: [{ href: "/", label: "Home", icon: "home" }],
  },
  {
    id: "my-work",
    label: "My Work",
    items: [
      { href: "/attendance",       label: "Attendance",      icon: "attendance" },
      { href: "/requests",         label: "My Requests",     icon: "requests" },
      { href: "/chat",             label: "Chats",           icon: "chat" },
      { href: "/office-supplies",  label: "Office Supplies", icon: "supplies" },
      { href: "/profile",          label: "My Profile",      icon: "profile" },
    ],
  },
  {
    id: "sales",
    label: "Sales",
    items: [
      { href: "/crm/tasks",    label: "Daily Tasks",     icon: "tasks" },
      { href: "/leads",        label: "Leads",           icon: "leads" },
      { href: "/crm/requests", label: "Client Requests", icon: "client-requests" },
      { href: "/meetings",     label: "Meetings",        icon: "meetings" },
      { href: "/deals",        label: "Deals",           icon: "deals" },
      // /crm/history redirects to /crm/tasks?tab=history (Phase 5)
    ],
  },
  {
    id: "sales-management",
    label: "Sales Management",
    items: [
      { href: "/crm/performance",  label: "Team Performance",  icon: "performance" },
      { href: "/client-lifecycle", label: "Team Pipeline",     icon: "pipeline" },
      { href: "/approvals",        label: "Meeting Approvals", icon: "approvals" },
      { href: "/sales-target",     label: "Sales Targets",     icon: "targets" },
    ],
  },
  {
    id: "people-ops",
    label: "People & Operations",
    items: [
      { href: "/hr",           label: "HR",              icon: "hr" },
      { href: "/finance",      label: "Finance",         icon: "finance" },
      { href: "/admin",        label: "Settings",        icon: "admin" },
    ],
  },
];

/** Pages that are reachable (bell, Home, palette) but deliberately not in the sidebar. */
export const EXTRA_PAGES: readonly NavItem[] = [
  { href: "/notifications", label: "Notifications", icon: "notifications" },
  { href: "/announcements", label: "Announcements", icon: "announcements" },
];

export const ALL_NAV_ITEMS: readonly NavItem[] = NAV_GROUPS.flatMap(g => g.items);

/** Sidebar groups the role may see. Empty groups are dropped. */
export function visibleNavGroups(role: string): NavGroup[] {
  return NAV_GROUPS
    .map(g => ({ ...g, items: g.items.filter(it => canAccessRoute(it.href, role)) }))
    .filter(g => g.items.length > 0);
}

/** Every page the role may open (sidebar items first, then the extra pages). */
export function visiblePages(role: string): NavItem[] {
  return [...ALL_NAV_ITEMS, ...EXTRA_PAGES].filter(it => canAccessRoute(it.href, role));
}

function matches(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

/** The nav item a pathname belongs to: the most specific href wins. */
export function activeNavItem(pathname: string, items: readonly NavItem[] = [...ALL_NAV_ITEMS, ...EXTRA_PAGES]): NavItem | undefined {
  return items
    .filter(i => matches(pathname, i.href))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

/** Breadcrumb trail for the top bar: [group label?, page label]. */
export function breadcrumbsFor(pathname: string): string[] {
  const item = activeNavItem(pathname);
  if (!item) return [];
  const group = NAV_GROUPS.find(g => g.items.includes(item));
  return group?.label ? [group.label, item.label] : [item.label];
}

// ── Mobile bottom nav (brokers) ───────────────────────────────────────────────

/** A broker's most-used pages. "More" (the full menu) is appended by the component. */
export const BROKER_BOTTOM_NAV: readonly NavItem[] = [
  { href: "/",          label: "Home",        icon: "home" },
  { href: "/leads",     label: "Leads",       icon: "leads" },
  { href: "/crm/tasks", label: "Daily Tasks", icon: "tasks" },
  { href: "/meetings",  label: "Meetings",    icon: "meetings" },
];

/** Bottom nav items for a role, or [] when the role gets no bottom nav. */
export function bottomNavItems(role: string): NavItem[] {
  if (role !== ROLE.BROKER) return [];
  return BROKER_BOTTOM_NAV.filter(it => canAccessRoute(it.href, role));
}

/**
 * The page a route belongs to in the sidebar and breadcrumbs. HR opening someone else's
 * profile (`/profile?employeeId=<other>`) is HR work, not "My Profile".
 */
/**
 * Which sidebar item is "current": HR on someone else's profile; nothing at all when the viewer cannot
 * open HR (a Sales Manager on a team member's profile is not on "My Profile", Phase 6e A4).
 */
export function navContextPath(pathname: string, viewedEmployeeId: string | null, selfId: string, canOpenHR = true): string {
  const other = pathname === "/profile" && !!viewedEmployeeId && viewedEmployeeId !== selfId;
  if (!other) return pathname;
  return canOpenHR ? "/hr" : "";
}

/** Breadcrumbs, with "Employee profile" added when HR is on someone else's profile. */
export function contextBreadcrumbs(pathname: string, viewedEmployeeId: string | null, selfId: string, canOpenHR = true): string[] {
  const other = pathname === "/profile" && !!viewedEmployeeId && viewedEmployeeId !== selfId;
  // A Sales Manager on a team member's profile: no HR context to point back to.
  if (other && !canOpenHR) return ["Employee profile"];
  const path = navContextPath(pathname, viewedEmployeeId, selfId, canOpenHR);
  return path === pathname ? breadcrumbsFor(pathname) : [...breadcrumbsFor(path), "Employee profile"];
}
