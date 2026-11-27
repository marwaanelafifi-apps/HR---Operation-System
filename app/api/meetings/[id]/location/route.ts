import { NextRequest, NextResponse } from "next/server";

// Live-location relay for meeting GPS tracking.
// POST  — the agent's device (web demo now, mobile app later) pushes a position.
// GET   — the admin's browser reads the latest position + recent trail.
//
// Prototype storage: an in-memory Map on the server process. This makes tracking
// work ACROSS devices (phone + laptop) as long as they hit the same server.
// For production, swap `store` for Redis (already in compose) using the same
// key shape — the request/response contract does not change.

export const dynamic = "force-dynamic";

type TrailPoint = { lat: number; lng: number; at: string };
type LiveLoc = { lat: number; lng: number; accuracy?: number; updatedAt: string; trail: TrailPoint[] };

// Survives across requests within one server process; resets on restart.
const g = globalThis as unknown as { __opshubLive?: Map<string, LiveLoc> };
const store: Map<string, LiveLoc> = g.__opshubLive ?? (g.__opshubLive = new Map());

// A meeting is considered "offline" (GPS gap) if no ping arrived recently.
const STALE_MS = 90_000;
const MAX_TRAIL = 80;

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as { lat?: unknown; lng?: unknown; accuracy?: unknown } | null;
  if (!body || typeof body.lat !== "number" || typeof body.lng !== "number" || !Number.isFinite(body.lat) || !Number.isFinite(body.lng)) {
    return NextResponse.json({ error: "lat and lng (numbers) are required" }, { status: 400 });
  }
  const now = new Date().toISOString();
  const prev = store.get(id);
  const trail = [...(prev?.trail ?? []), { lat: body.lat, lng: body.lng, at: now }].slice(-MAX_TRAIL);
  const accuracy = typeof body.accuracy === "number" && Number.isFinite(body.accuracy) ? body.accuracy : undefined;
  store.set(id, { lat: body.lat, lng: body.lng, accuracy, updatedAt: now, trail });
  return NextResponse.json({ ok: true, updatedAt: now });
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const loc = store.get(id);
  if (!loc) return NextResponse.json({ location: null, stale: true, ageMs: null });
  const ageMs = Date.now() - new Date(loc.updatedAt).getTime();
  return NextResponse.json({ location: loc, stale: ageMs > STALE_MS, ageMs });
}
