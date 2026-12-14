// Live tracking page (/tracking/[id]): what can honestly be said about a meeting's location.
// A reading proves only where the phone was at that moment, never that the person is at the meeting.

import { liveLocationState, type LiveLocationState } from "@/lib/meetings";
import { canAccessRoute } from "@/lib/access";
import { hasPermission } from "@/lib/permissions-store";
import { isOwnRecord } from "@/lib/request-owner-migration";

export type TrackingState = LiveLocationState | "ended" | "not_started" | "not_found";

export type TrackingView = { state: TrackingState; label: string; detail: string };

export function trackingView(input: {
  found: boolean;
  started: boolean;
  closed: boolean;
  updatedAt?: string;
  now: number;
}): TrackingView {
  const { found, started, closed, updatedAt, now } = input;
  if (!found && !updatedAt) return { state: "not_found", label: "Meeting not found", detail: "This link does not match a meeting on this device." };
  if (closed) return { state: "ended", label: "Meeting ended", detail: updatedAt ? "Sharing stopped when the meeting was closed. The map shows the last reading." : "Sharing stopped when the meeting was closed." };
  if (found && !started && !updatedAt) return { state: "not_started", label: "Not started yet", detail: "Location is shared only after the agent taps Start on the meeting." };
  const s = liveLocationState({ updatedAt, now });
  if (s.state === "live") return { state: "live", label: "Sharing location", detail: s.detail };
  if (s.state === "stale") return { state: "stale", label: "Not updating", detail: `${s.detail}. The phone may be offline, or location was turned off.` };
  return { state: "unavailable", label: "No reading yet", detail: "The agent's phone has not sent a location yet." };
}


/**
 * Who may watch a meeting's live location: managers who see the team's meetings (Team Pipeline),
 * meeting approvers, and the agent themselves. Everyone else, and anyone signed out, is refused.
 */
export function canViewTracking(
  viewer: { employeeId: string; employeeName: string; role: string },
  visit: { employeeId?: string; employeeName: string } | null,
): boolean {
  if (!viewer.employeeId) return false;
  if (canAccessRoute("/client-lifecycle", viewer.role) || hasPermission(viewer.role, "approve_outside_meeting")) return true;
  return !!visit && isOwnRecord(visit, viewer);
}

/** "within about 20 m" (rounded so it doesn't read more exact than GPS is). */
export function accuracyText(accuracy?: number): string {
  if (typeof accuracy !== "number" || !Number.isFinite(accuracy)) return "accuracy unknown";
  const r = accuracy < 100 ? Math.max(5, Math.round(accuracy / 5) * 5) : Math.round(accuracy / 50) * 50;
  return `within about ${r} m`;
}
