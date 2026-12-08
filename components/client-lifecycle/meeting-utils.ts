// Pure display helpers for Team Pipeline > Meetings, shared by the list and the details modal.

export function isGoogleMapsUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    return h === "google.com" || h === "maps.google.com" || h === "maps.app.goo.gl" || h === "goo.gl" || h.endsWith(".google.com");
  } catch { return false; }
}

export function extractPlaceName(url: string): string {
  try {
    const m = url.match(/\/place\/([^/@?]+)/);
    if (m) return decodeURIComponent(m[1].replace(/\+/g, " "));
  } catch { /* ignore */ }
  return "Open in Maps";
}

export function fmtDuration(startedAt: string, closedAt?: string | null): string {
  const end = closedAt ? new Date(closedAt).getTime() : Date.now();
  const mins = Math.floor((end - new Date(startedAt).getTime()) / 60000);
  if (mins < 1) return "<1m";
  return mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

export function statusTone(s: string): "success" | "warning" | "danger" | "default" {
  const v = s?.toLowerCase();
  if (v === "approved") return "success";
  if (v === "pending" || v === "reschedule_pending") return "warning";
  if (v === "rejected" || v === "cancelled") return "danger";
  if (v === "cancellation_pending") return "warning";
  return "default";
}

export function statusLabel(s: string): string {
  const map: Record<string, string> = {
    approved: "Approved",
    pending: "Pending",
    rejected: "Rejected",
    cancelled: "Cancelled",
    reschedule_pending: "Reschedule Pending",
    cancellation_pending: "Cancellation Pending",
  };
  return map[s?.toLowerCase()] ?? s;
}
