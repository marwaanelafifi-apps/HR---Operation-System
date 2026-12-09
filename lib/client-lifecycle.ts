// Pure rules for Team Pipeline (/client-lifecycle). Tested in client-lifecycle.test.ts.
import type { VisitRequest } from "./requests-store";

export type LifecycleTab = "requests" | "meetings" | "deals" | "targets";

export const LIFECYCLE_TABS: { key: LifecycleTab; label: string }[] = [
  { key: "requests", label: "Requests" },
  { key: "meetings", label: "Meetings" },
  { key: "deals",    label: "Deals" },
  { key: "targets",  label: "Sales targets" },
];

export const DEFAULT_LIFECYCLE_TAB: LifecycleTab = "requests";

/** `?tab=` value → tab; anything unknown falls back to Requests. */
export function parseLifecycleTab(q: string | null | undefined): LifecycleTab {
  return LIFECYCLE_TABS.some(t => t.key === q) ? (q as LifecycleTab) : DEFAULT_LIFECYCLE_TAB;
}

/** Status filter for team meetings: raw store statuses, labelled like My meetings. */
export const MEETING_STATUS_FILTERS: { value: string; label: string }[] = [
  { value: "all",                  label: "All statuses" },
  { value: "pending",              label: "Waiting for approval" },
  { value: "approved",             label: "Approved" },
  { value: "rejected",             label: "Declined" },
  { value: "reschedule_pending",   label: "Reschedule pending" },
  { value: "cancellation_pending", label: "Cancellation pending" },
  { value: "cancelled",            label: "Cancelled" },
];

export type TeamMeetingFilter = {
  agentId: string;  // employee id or "all"
  status: string;   // raw store status or "all"
  q?: string;       // search text
  from?: string;    // YYYY-MM-DD or "" (inclusive)
  to?: string;      // YYYY-MM-DD or "" (inclusive)
};

const digitsOnly = (s: string) => s.replace(/\D/g, "");

/** Search text matches client, phone (3+ digits), salesperson, project, zone or place. */
export function meetingMatchesSearch(m: VisitRequest, q: string | undefined): boolean {
  const needle = (q ?? "").trim().toLowerCase();
  if (!needle) return true;
  const hay = [m.clientName, m.employeeName, m.projectName, m.zone, m.meetingLocation].join(" ").toLowerCase();
  if (hay.includes(needle)) return true;
  const d = digitsOnly(needle);
  return d.length >= 3 && digitsOnly(String(m.clientNumber ?? "")).includes(d);
}

/**
 * Team meetings for one agent (or "all"), one raw status (or "all"), a search and an inclusive
 * date range, newest first. Visits store the agent's name only, so the agent is matched by name.
 */
export function filterTeamMeetings(
  meetings: VisitRequest[],
  filter: TeamMeetingFilter,
  people: ReadonlyArray<{ id: string; name: string }>,
): VisitRequest[] {
  const agent = filter.agentId === "all" ? null : people.find(p => p.id === filter.agentId);
  return meetings
    .filter(m => {
      if (filter.agentId !== "all" && (!agent || agent.name.trim() !== String(m.employeeName ?? "").trim())) return false;
      if (filter.status !== "all" && String(m.status ?? "").toLowerCase().trim() !== filter.status) return false;
      if (filter.from && m.date < filter.from) return false;
      if (filter.to && m.date > filter.to) return false;
      return meetingMatchesSearch(m, filter.q);
    })
    .sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? ""));
}

/** Meeting length so far (or in total once closed): "<1m", "25m", "1h 5m". */
export function fmtDuration(startedAt: string, closedAt?: string | null, now: number = Date.now()): string {
  const end = closedAt ? new Date(closedAt).getTime() : now;
  const mins = Math.floor((end - new Date(startedAt).getTime()) / 60000);
  if (mins < 1) return "<1m";
  return mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
}
