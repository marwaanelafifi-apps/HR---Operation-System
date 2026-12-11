// Command palette (Ctrl/Cmd+K) search. Pure: the component passes in store snapshots.
//
// Access is decided with the same rules as the rest of the app:
// - Pages: lib/nav-config visiblePages() → canAccessRoute().
// - Leads: only roles that may open /leads, and only the leads that role may see
//   (filterVisibleLeads, the rule behind getVisibleLeads).
// - Employees: only people whose profile the viewer may open (lib/profile-access: HR roles all,
//   a Sales Manager their team); the employee code is matched only for people-data roles.
// - Applications: only roles that may open /hr (HR Management).
// Prototype note: this runs in the browser; the backend phase must enforce it server-side.

import { canAccessRoute } from "./access";
import { visiblePages, type NavIconName } from "./nav-config";
import { filterVisibleLeads, isFullAccessRole, isMarketingRole, isSalesRole } from "./leads-store";
import { isPeopleDataRole, openableEmployees } from "./profile-access";

export type CommandGroup = "Pages" | "Leads" | "Employees" | "Applications";

export type CommandItem = {
  id: string;
  group: CommandGroup;
  label: string;
  hint?: string;
  href: string;
  icon: NavIconName | "lead" | "employee" | "application";
  /** Extra text matched by the search but not shown. */
  keywords?: string;
};

export type CommandSource = {
  role: string;
  employeeId: string;
  /** The viewer's name and department decide a Sales Manager's team (lib/profile-access). */
  employeeName?: string;
  department?: string;
  leads: ReadonlyArray<{ id: string; clientName: string; clientNumber: string; status: string; project?: string; interestType?: string; submittedById: string; assignedToId?: string | null }>;
  employees: ReadonlyArray<{ id: string; name: string; role: string; department: string; status?: string; title?: string; employeeCode?: string; manager?: string }>;
  applications: ReadonlyArray<{ id: string; fullName: string; jobTitle: string; status: string; email?: string }>;
};

export function buildCommandItems(src: CommandSource): CommandItem[] {
  const { role } = src;
  const items: CommandItem[] = visiblePages(role).map(p => ({
    id: `page:${p.href}`, group: "Pages", label: p.label, href: p.href, icon: p.icon,
  }));

  if (canAccessRoute("/leads", role)) {
    const leads = filterVisibleLeads([...src.leads], {
      employeeId: src.employeeId,
      isFullAccess: isFullAccessRole(role),
      isMarketing: isMarketingRole(role),
      isSales: isSalesRole(role),
    });
    for (const l of leads) {
      items.push({
        id: `lead:${l.id}`, group: "Leads", label: l.clientName,
        hint: [l.status, l.project || l.interestType].filter(Boolean).join(" · "),
        href: `/leads?lead=${encodeURIComponent(l.id)}`, icon: "lead",
        keywords: l.clientNumber.replace(/\D/g, ""),
      });
    }
  }

  const viewer = { employeeId: src.employeeId, employeeRole: role, employeeName: src.employeeName ?? "", department: src.department ?? "" };
  for (const e of openableEmployees(viewer, src.employees)) {
    if (e.id === src.employeeId) continue; // "My Profile" is already a page
    items.push({
      id: `employee:${e.id}`, group: "Employees", label: e.name,
      hint: [e.title || e.role, e.department, e.status === "Inactive" ? "Inactive" : ""].filter(Boolean).join(" · "),
      href: `/profile?employeeId=${encodeURIComponent(e.id)}`, icon: "employee",
      keywords: [e.role, isPeopleDataRole(role) ? e.employeeCode : ""].filter(Boolean).join(" "),
    });
  }

  if (canAccessRoute("/hr", role)) {
    for (const a of src.applications) {
      items.push({
        id: `application:${a.id}`, group: "Applications", label: a.fullName,
        hint: `${a.jobTitle} · ${a.status}`,
        href: `/hr?tab=recruitment&application=${encodeURIComponent(a.id)}`, icon: "application",
        keywords: [a.email, a.id.slice(-8)].filter(Boolean).join(" "),
      });
    }
  }

  return items;
}

const GROUP_ORDER: CommandGroup[] = ["Pages", "Leads", "Employees", "Applications"];

/**
 * Filters and ranks items for a query. Every word must match (label, hint or keywords).
 * Label-prefix matches rank first. An empty query shows the pages only.
 */
export function searchCommands(items: readonly CommandItem[], query: string, perGroup = 6): CommandItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items.filter(i => i.group === "Pages");
  const words = q.split(/\s+/);
  const digits = q.replace(/\D/g, "");

  const scored = items
    .map(item => {
      const label = item.label.toLowerCase();
      const hay = `${label} ${(item.hint ?? "").toLowerCase()} ${(item.keywords ?? "").toLowerCase()}`;
      const all = words.every(w => hay.includes(w)) || (digits.length >= 4 && (item.keywords ?? "").includes(digits));
      if (!all) return null;
      const score = label.startsWith(q) ? 0 : label.includes(q) ? 1 : 2;
      return { item, score };
    })
    .filter((x): x is { item: CommandItem; score: number } => x !== null);

  const out: CommandItem[] = [];
  for (const group of GROUP_ORDER) {
    const inGroup = scored.filter(s => s.item.group === group).sort((a, b) => a.score - b.score || a.item.label.localeCompare(b.item.label));
    out.push(...inGroup.slice(0, group === "Pages" ? 20 : perGroup).map(s => s.item));
  }
  return out;
}
