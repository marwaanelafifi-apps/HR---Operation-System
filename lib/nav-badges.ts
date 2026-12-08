// Count badges for sidebar items. Pure: the shell passes in the store snapshots.
// A badge only shows where the count is something the viewer can act on.

import { canAccessRoute, isLeadsReadOnly, MANAGEMENT } from "./access";
import { MEETING_WAITING_STATUSES } from "./meetings";

export type NavBadge = { count: number; tone: "neutral" | "attention"; label: string };

type Status = string;

export type NavBadgeInput = {
  role: string;
  employeeId: string;
  visits: ReadonlyArray<{ status: Status }>;
  excuses: ReadonlyArray<{ status: Status }>;
  vacations: ReadonlyArray<{ status: Status }>;
  letters: ReadonlyArray<{ status: Status }>;
  leads: ReadonlyArray<{ status: string; assignedToId?: string | null; assignmentUrgent?: boolean; assignmentViewed?: boolean }>;
  deals: ReadonlyArray<{ dealStatus: string }>;
  chatUnread: number;
};

// The Approvals page's "Waiting" filter uses the same set, so the badge and the queue agree.
const MEETING_WAITING = MEETING_WAITING_STATUSES;

export function computeNavBadges(input: NavBadgeInput): Record<string, NavBadge> {
  const { role } = input;
  const out: Record<string, NavBadge> = {};
  const can = (href: string) => canAccessRoute(href, role);

  if (can("/chat") && input.chatUnread > 0) {
    out["/chat"] = { count: input.chatUnread, tone: "neutral", label: "unread messages" };
  }

  if (can("/approvals")) {
    const n = input.visits.filter(v => MEETING_WAITING.has(v.status)).length;
    if (n > 0) out["/approvals"] = { count: n, tone: "attention", label: "meetings waiting for approval" };
  }

  if (can("/hr")) {
    const n = [...input.excuses, ...input.vacations, ...input.letters].filter(r => r.status === "pending").length;
    if (n > 0) out["/hr"] = { count: n, tone: "attention", label: "HR requests waiting for a decision" };
  }

  if (can("/leads") && !isLeadsReadOnly(role)) {
    if ((MANAGEMENT as readonly string[]).includes(role)) {
      const n = input.leads.filter(l => l.status === "Fresh" && !l.assignedToId).length;
      if (n > 0) out["/leads"] = { count: n, tone: "neutral", label: "fresh leads not assigned yet" };
    } else {
      const n = input.leads.filter(l => l.assignedToId === input.employeeId && l.assignmentUrgent && !l.assignmentViewed).length;
      if (n > 0) out["/leads"] = { count: n, tone: "attention", label: "urgent leads to open" };
    }
  }

  if (can("/deals")) {
    const n = input.deals.filter(d => d.dealStatus === "Pending approval").length;
    if (n > 0) out["/deals"] = { count: n, tone: "attention", label: "deals awaiting approval" };
  }

  return out;
}

/** "9+" style display. */
export function badgeText(count: number): string {
  return count > 9 ? "9+" : String(count);
}
