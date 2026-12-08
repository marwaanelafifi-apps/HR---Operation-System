// Pure rules for Team Pipeline (/client-lifecycle). Tested in client-lifecycle.test.ts.
import type { CRMRequest } from "./crm-store";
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

/**
 * Team meetings for one agent (or "all") and one raw status (or "all"), newest first.
 * Visits store the agent's name only, so the agent is matched by name.
 */
export function filterTeamMeetings(
  meetings: VisitRequest[],
  filter: { agentId: string; status: string },
  people: ReadonlyArray<{ id: string; name: string }>,
): VisitRequest[] {
  const agent = filter.agentId === "all" ? null : people.find(p => p.id === filter.agentId);
  return meetings
    .filter(m => {
      if (filter.agentId !== "all" && (!agent || agent.name.trim() !== String(m.employeeName ?? "").trim())) return false;
      if (filter.status !== "all" && String(m.status ?? "").toLowerCase().trim() !== filter.status) return false;
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? ""));
}

/** Client requests for one agent (or "all"), most recently submitted first. */
export function filterTeamRequests(requests: CRMRequest[], agentId: string): CRMRequest[] {
  return requests
    .filter(r => agentId === "all" || r.employeeId === agentId)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

/** Meeting length so far (or in total once closed): "<1m", "25m", "1h 5m". */
export function fmtDuration(startedAt: string, closedAt?: string | null, now: number = Date.now()): string {
  const end = closedAt ? new Date(closedAt).getTime() : now;
  const mins = Math.floor((end - new Date(startedAt).getTime()) / 60000);
  if (mins < 1) return "<1m";
  return mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
}
