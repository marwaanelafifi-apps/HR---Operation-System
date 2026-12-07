import { type Lead, type LeadsIdentity } from "./leads-store";
import { todayISO } from "./format";

export type SortKey = "createdAt" | "nextActionDate" | "starRating" | "status" | "assignee" | "clientName";
export type QuickFilter = "overdue" | "unassigned" | "urgent" | "today" | null;

/** A lead's next action is overdue if it has a date that is in the past. */
export function isOverdue(lead: Lead): boolean {
  if (!lead.nextActionDate) return false;
  return lead.nextActionDate.slice(0, 10) < todayISO();
}

/** Returns whether a lead matches the given quick filter. */
export function matchesQuickFilter(lead: Lead, filter: QuickFilter): boolean {
  if (filter === null) return true;
  if (filter === "overdue")    return isOverdue(lead);
  if (filter === "unassigned") return !lead.assignedToId;
  if (filter === "urgent")     return !!lead.assignmentUrgent;
  if (filter === "today")      return lead.nextActionDate?.slice(0, 10) === todayISO();
  return true;
}

/** Which quick filters are visible for a given identity. */
export function visibleQuickFilters(identity: LeadsIdentity): QuickFilter[] {
  const filters: QuickFilter[] = ["overdue", "today"];
  if (!identity.isSales && !identity.isMarketing) filters.push("unassigned");
  if (identity.isSales || identity.isManager || identity.isFullAccess) filters.push("urgent");
  return filters;
}

/** Sort a lead array by the given key and direction. Urgent leads always sort first. */
export function sortLeads(leads: Lead[], key: SortKey, dir: "asc" | "desc"): Lead[] {
  const d = dir === "asc" ? 1 : -1;
  return [...leads].sort((a, b) => {
    const aU = !!a.assignmentUrgent, bU = !!b.assignmentUrgent;
    if (aU !== bU) return aU ? -1 : 1;
    if (key === "clientName")  return d * a.clientName.localeCompare(b.clientName);
    if (key === "status")      return d * a.status.localeCompare(b.status);
    if (key === "assignee")    return d * (a.assignedToName ?? "").localeCompare(b.assignedToName ?? "");
    if (key === "starRating")  return d * ((a.starRating ?? 0) - (b.starRating ?? 0));
    if (key === "nextActionDate") {
      const aOver = isOverdue(a), bOver = isOverdue(b);
      if (aOver !== bOver) return aOver ? -1 : 1;
      return d * (a.nextActionDate ?? "9999").localeCompare(b.nextActionDate ?? "9999");
    }
    return d * a.createdAt.localeCompare(b.createdAt);
  });
}

/** Count quick-filter matches per category. */
export function quickFilterCounts(leads: Lead[]): Record<Exclude<QuickFilter, null>, number> {
  return {
    overdue:    leads.filter(l => isOverdue(l)).length,
    unassigned: leads.filter(l => !l.assignedToId).length,
    urgent:     leads.filter(l => !!l.assignmentUrgent).length,
    today:      leads.filter(l => l.nextActionDate?.slice(0, 10) === todayISO()).length,
  };
}
