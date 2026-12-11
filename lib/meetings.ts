// Pure rules for outside (client) meetings. No React, no storage: unit-tested in meetings.test.ts.

import type { Status, VisitRequest } from "@/lib/requests-store";
import { addDaysISO, elapsedAgo, fmtWeekdayDate, fmtWeekdayDateYear, localDateISO, todayISO } from "@/lib/format";

export function parseDateTime(date: string, time: string) { return new Date(`${date}T${time || "00:00"}`); }

/** Approved, dated today or earlier, and not closed yet. */
export function needsClosure(v: VisitRequest, today: string = todayISO()) {
  return v.status === "approved" && v.date <= today && !v.closed;
}

/** Start opens one hour before the scheduled time, on the meeting day, once approved. */
export const START_WINDOW_MINUTES = 60;

export function canStart(v: VisitRequest, now: Date = new Date()): boolean {
  if (v.status !== "approved" || v.date !== localDateISO(now) || v.closed || v.startedAt) return false;
  const windowStart = parseDateTime(v.date, v.time).getTime() - START_WINDOW_MINUTES * 60 * 1000;
  return now.getTime() >= windowStart;
}

// ── Status shown on a meeting ────────────────────────────────────────────────

export type MeetingTone = "success" | "warning" | "danger" | "info" | "neutral" | "brand";

export function meetingStatus(v: VisitRequest, today: string = todayISO()): { label: string; tone: MeetingTone } {
  if (v.closed) return { label: "Closed", tone: "neutral" };
  switch (v.status) {
    case "cancellation_pending": return { label: "Cancellation pending", tone: "warning" };
    case "cancelled": return { label: "Cancelled", tone: "danger" };
    case "reschedule_pending": return { label: "Reschedule pending", tone: "warning" };
    case "pending": return { label: "Waiting for approval", tone: "warning" };
    case "rejected": return { label: "Declined", tone: "danger" };
    case "withdrawn": return { label: "Withdrawn", tone: "neutral" }; // excuses only; never set on a meeting
    case "approved":
      if (v.startedAt) return { label: "In progress", tone: "brand" };
      if (needsClosure(v, today)) return { label: "Needs closure", tone: "warning" };
      return { label: "Approved", tone: "success" };
  }
}

// ── Agenda grouping ──────────────────────────────────────────────────────────

export type DayGroup<T> = { date: string; label: string; detail?: string; items: T[] };

/** Groups items by `date`, keeping the input order. Today and Tomorrow are named; other days show the date. */
export function groupByDay<T extends { date: string }>(items: readonly T[], today: string = todayISO()): DayGroup<T>[] {
  const tomorrow = addDaysISO(1, today);
  const groups: DayGroup<T>[] = [];
  const byDate = new Map<string, DayGroup<T>>();
  for (const item of items) {
    let g = byDate.get(item.date);
    if (!g) {
      g = item.date === today ? { date: item.date, label: "Today", detail: fmtWeekdayDate(item.date), items: [] }
        : item.date === tomorrow ? { date: item.date, label: "Tomorrow", detail: fmtWeekdayDate(item.date), items: [] }
        : { date: item.date, label: fmtWeekdayDateYear(item.date), items: [] };
      byDate.set(item.date, g);
      groups.push(g);
    }
    g.items.push(item);
  }
  return groups;
}

// ── Live location, shown honestly ────────────────────────────────────────────

/** Same threshold as the relay (app/api/meetings/[id]/location). */
export const LIVE_STALE_MS = 90_000;

export type GeoPermission = "granted" | "prompt" | "denied" | "unknown";
export type LiveLocationState = "consent" | "live" | "stale" | "unavailable";

/**
 * What we can honestly say about a started meeting's location. A reading only proves where the
 * device was at that moment; no state here claims the person is at the meeting.
 */
export function liveLocationState(input: {
  updatedAt?: string;
  now: number;
  permission?: GeoPermission;
  supported?: boolean;
  error?: boolean;
}): { state: LiveLocationState; label: string; detail: string } {
  const { updatedAt, now, permission = "unknown", supported = true, error = false } = input;
  if (!supported) return { state: "unavailable", label: "Location unavailable", detail: "This device can't share its location." };
  if (permission === "denied") return { state: "consent", label: "Location access is off", detail: "Allow location for this site to share it again." };
  if (!updatedAt) {
    if (permission === "prompt") return { state: "consent", label: "Waiting for permission", detail: "Accept the browser's location prompt to share it." };
    if (error) return { state: "unavailable", label: "Location unavailable", detail: "The device hasn't returned a reading." };
    return { state: "unavailable", label: "No location reading yet", detail: "Waiting for the first reading." };
  }
  const age = now - new Date(updatedAt).getTime();
  if (age <= LIVE_STALE_MS) return { state: "live", label: "Location shared", detail: `Last reading ${elapsedAgo(updatedAt, now)}` };
  return { state: "stale", label: "Location not updating", detail: `Last reading ${elapsedAgo(updatedAt, now)}` };
}

// ── Approvals queue ──────────────────────────────────────────────────────────

/** Statuses that wait for a manager. Also drives the sidebar badge (lib/nav-badges.ts). */
export const MEETING_WAITING_STATUSES: ReadonlySet<string> = new Set<Status>(["pending", "cancellation_pending", "reschedule_pending"]);

export type ApprovalKind = "visit" | "reschedule" | "cancellation";
export type ApprovalStatusFilter = "waiting" | "approved" | "declined" | "all";
export type ApprovalTypeFilter = "all" | ApprovalKind;

export function requestKind(v: Pick<VisitRequest, "status">): ApprovalKind {
  if (v.status === "reschedule_pending") return "reschedule";
  if (v.status === "cancellation_pending" || v.status === "cancelled") return "cancellation";
  return "visit";
}

/** Approved covers an approved visit and an approved cancellation (status "cancelled"). */
export function approvalOutcome(v: Pick<VisitRequest, "status">): Exclude<ApprovalStatusFilter, "all"> {
  if (MEETING_WAITING_STATUSES.has(v.status)) return "waiting";
  if (v.status === "rejected") return "declined";
  return "approved";
}

/** Waiting requests come soonest meeting first; decided ones newest meeting first. */
export function filterApprovals<T extends VisitRequest>(visits: readonly T[], status: ApprovalStatusFilter, type: ApprovalTypeFilter): T[] {
  const out = visits.filter(v => (status === "all" || approvalOutcome(v) === status) && (type === "all" || requestKind(v) === type));
  const key = (v: T) => `${v.date}T${v.time || "00:00"}`;
  return status === "waiting"
    ? out.sort((a, b) => key(a).localeCompare(key(b)))
    : out.sort((a, b) => key(b).localeCompare(key(a)));
}

export function approvalCounts(visits: readonly VisitRequest[], type: ApprovalTypeFilter): Record<ApprovalStatusFilter, number> {
  const scoped = type === "all" ? visits : visits.filter(v => requestKind(v) === type);
  const counts = { waiting: 0, approved: 0, declined: 0, all: scoped.length };
  for (const v of scoped) counts[approvalOutcome(v)]++;
  return counts;
}

export function kindCounts(visits: readonly VisitRequest[], status: ApprovalStatusFilter): Record<ApprovalTypeFilter, number> {
  const scoped = status === "all" ? visits : visits.filter(v => approvalOutcome(v) === status);
  const counts = { all: scoped.length, visit: 0, reschedule: 0, cancellation: 0 };
  for (const v of scoped) counts[requestKind(v)]++;
  return counts;
}

/** Google Maps place name from a link, for a readable label. */
export function mapsPlaceName(url: string): string | null {
  const m = url.match(/\/place\/([^/@?]+)/);
  if (!m) return null;
  try { return decodeURIComponent(m[1].replace(/\+/g, " ")); } catch { return null; }
}

export function isHttpUrl(s: string | undefined): s is string {
  return !!s && /^https?:\/\//i.test(s.trim());
}
