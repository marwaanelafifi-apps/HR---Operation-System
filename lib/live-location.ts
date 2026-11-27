// Client helpers for the live-location relay (app/api/meetings/[id]/location).
// Device-agnostic: the web demo uses these now; the future mobile app calls the
// same two endpoints over HTTP, so no backend rework is needed when it ships.

export type TrailPoint = { lat: number; lng: number; at: string };
export type RemoteLive = { lat: number; lng: number; accuracy?: number; updatedAt: string; trail: TrailPoint[] };

/** Push the agent's current GPS position to the server. Silent on failure (next tick retries). */
export async function postLiveLocation(meetingId: string, lat: number, lng: number, accuracy?: number): Promise<boolean> {
  try {
    const res = await fetch(`/api/meetings/${meetingId}/location`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lat, lng, accuracy }),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Read the latest position + trail for a meeting (admin live view). */
export async function fetchLiveLocation(meetingId: string): Promise<{ location: RemoteLive | null; stale: boolean; ageMs: number | null }> {
  try {
    const res = await fetch(`/api/meetings/${meetingId}/location`, { cache: "no-store" });
    if (!res.ok) return { location: null, stale: true, ageMs: null };
    return (await res.json()) as { location: RemoteLive | null; stale: boolean; ageMs: number | null };
  } catch {
    return { location: null, stale: true, ageMs: null };
  }
}
