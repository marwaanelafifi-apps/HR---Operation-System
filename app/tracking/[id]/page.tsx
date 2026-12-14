"use client";

import { use, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Crosshair, MapPin, Navigation } from "lucide-react";
import mark from "@/app/icon.png";
import { loadRequests, onRequestsChanged, type VisitRequest } from "@/lib/requests-store";
import { fetchLiveLocation, type RemoteLive } from "@/lib/live-location";
import { getSession, loadEmployees } from "@/lib/employees-store";
import { sessionGate } from "@/lib/sign-in";
import { PRODUCT_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { accuracyText, canViewTracking, trackingView, type TrackingState } from "@/lib/tracking-view";
import { Button } from "@/components/ui/button";
import { StatePanel } from "@/components/public/public-ui";
import { PublicHeader, usePublicTheme } from "@/components/public/public-frame";

// Live location of a started outside meeting, for managers, approvers and the agent. Reads the
// relay (cross-device) and falls back to this browser's store. A reading only shows where the
// phone was at that moment: the page never says the agent is at the meeting.

type LeafletMap = {
  setView: (c: [number, number], z: number) => LeafletMap;
  panTo: (c: [number, number], opts?: object) => void;
  on: (event: string, fn: () => void) => void;
  invalidateSize: () => void;
};
type LeafletMarker = { setLatLng: (c: [number, number]) => LeafletMarker; setIcon: (i: unknown) => void; addTo: (m: LeafletMap) => LeafletMarker };
type LeafletCircle = { setLatLng: (c: [number, number]) => LeafletCircle; setRadius: (r: number) => void; addTo: (m: LeafletMap) => LeafletCircle };
type LeafletPolyline = { setLatLngs: (c: [number, number][]) => void; addTo: (m: LeafletMap) => LeafletPolyline };

/** The parts of the Leaflet global (loaded from the CDN at runtime) this page uses. */
type LeafletGlobal = {
  map: (el: HTMLElement, opts?: object) => LeafletMap;
  tileLayer: (url: string, opts?: object) => { addTo: (m: LeafletMap) => unknown };
  control: { zoom: (opts: object) => { addTo: (m: LeafletMap) => unknown } };
  divIcon: (opts: object) => unknown;
  marker: (c: [number, number], opts?: { icon?: unknown }) => LeafletMarker;
  circle: (c: [number, number], opts?: object) => LeafletCircle;
  polyline: (c: [number, number][], opts?: object) => LeafletPolyline;
};

declare global {
  interface Window { L?: LeafletGlobal }
}

type Access = "checking" | "signed_out" | "denied" | "ok";

const PILL: Record<TrackingState, string> = {
  live: "border-emerald-300 bg-success-50 text-success-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  stale: "border-amber-300 bg-warning-50 text-warning-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200",
  unavailable: "border bg-surface-page text-secondary",
  consent: "border bg-surface-page text-secondary",
  not_started: "border bg-surface-page text-secondary",
  ended: "border bg-surface-page text-secondary",
  not_found: "border bg-surface-page text-secondary",
};

/** Marker HTML: brand colour while live, neutral otherwise (colours from CSS variables). */
function markerHtml(live: boolean) {
  const fill = live ? "var(--brand-700)" : "var(--control-off)";
  return `<div style="position:relative;width:40px;height:40px">
    ${live ? `<div class="opshub-pulse" style="position:absolute;inset:0;border-radius:9999px;background:${fill};opacity:.25"></div>` : ""}
    <div style="position:absolute;inset:6px;border-radius:9999px;background:${fill};border:3px solid var(--surface-card);box-shadow:var(--shadow-md)"></div>
  </div>`;
}

export default function TrackingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  usePublicTheme();
  const mapHostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<LeafletMarker | null>(null);
  const circleRef = useRef<LeafletCircle | null>(null);
  const trailRef = useRef<LeafletPolyline | null>(null);
  const [follow, setFollow] = useState(true);
  const followRef = useRef(true);
  followRef.current = follow;

  const [access, setAccess] = useState<Access>("checking");
  const [visit, setVisit] = useState<VisitRequest | null>(null);
  const [remote, setRemote] = useState<RemoteLive | null>(null);
  const [mapState, setMapState] = useState<"loading" | "ready" | "failed">("loading");
  const [now, setNow] = useState(() => Date.now());

  // Signed in, and allowed to see this meeting (managers, approvers, the agent).
  useEffect(() => {
    const sid = getSession();
    const employees = loadEmployees();
    if (sessionGate(sid, employees) !== "ok") { setAccess("signed_out"); return; }
    const me = employees.find(e => e.id === sid)!;
    const v = loadRequests().visits.find(x => x.id === id) ?? null;
    setAccess(canViewTracking({ employeeId: me.id, employeeName: me.name, role: me.role }, v) ? "ok" : "denied");
  }, [id]);

  // The visit (same-device fallback + header info), kept in sync with the store.
  useEffect(() => {
    if (access !== "ok") return;
    const read = () => setVisit(loadRequests().visits.find(v => v.id === id) ?? null);
    read();
    return onRequestsChanged(read);
  }, [id, access]);

  // Poll the relay for the live position (works across devices).
  useEffect(() => {
    if (access !== "ok") return;
    let active = true;
    const tick = async () => {
      const { location } = await fetchLiveLocation(id);
      if (active && location) setRemote(location);
    };
    tick();
    const t = setInterval(tick, 4000);
    return () => { active = false; clearInterval(t); };
  }, [id, access]);

  // The reading's age is shown live.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Effective location: prefer the relay (cross-device), fall back to the local store (same-device demo).
  const loc = useMemo<RemoteLive | null>(() => {
    if (remote) return remote;
    if (visit?.liveLocation) {
      return { lat: visit.liveLocation.lat, lng: visit.liveLocation.lng, accuracy: visit.liveLocation.accuracy, updatedAt: visit.liveLocation.updatedAt, trail: visit.liveTrail ?? [] };
    }
    return null;
  }, [remote, visit?.liveLocation, visit?.liveTrail]);

  const view = trackingView({ found: !!visit, started: !!visit?.startedAt, closed: !!visit?.closed, updatedAt: loc?.updatedAt, now });
  const live = view.state === "live";

  // Load Leaflet CSS + JS from the CDN once there is something to show.
  useEffect(() => {
    if (access !== "ok" || !loc) return;
    if (window.L && document.querySelector('link[href*="leaflet@1.9.4"]')) { setMapState("ready"); return; }
    let cssLoaded = false;
    let jsLoaded = false;
    const check = () => { if (cssLoaded && jsLoaded) setMapState("ready"); };
    const fail = () => setMapState("failed");
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    css.onload = () => { cssLoaded = true; check(); };
    css.onerror = fail;
    document.head.appendChild(css);
    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.onload = () => { jsLoaded = true; check(); };
    script.onerror = fail;
    document.head.appendChild(script);
    // Only the first reading triggers the load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [access, !!loc]);

  // Create the map at the first reading; move the marker, accuracy circle and trail on each new one.
  useEffect(() => {
    const L = window.L;
    if (!L || mapState !== "ready" || !mapHostRef.current || !loc) return;
    const pos: [number, number] = [loc.lat, loc.lng];
    if (!mapRef.current) {
      const map = L.map(mapHostRef.current, { zoomControl: false }).setView(pos, 15);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap", maxZoom: 19 }).addTo(map);
      L.control.zoom({ position: "topright" }).addTo(map);
      map.on("dragstart", () => setFollow(false));
      mapRef.current = map;
      for (const ms of [0, 200, 600]) setTimeout(() => map.invalidateSize(), ms);
    }
    const map = mapRef.current;
    const icon = L.divIcon({ className: "", html: markerHtml(live), iconSize: [40, 40], iconAnchor: [20, 20] });
    if (!markerRef.current) markerRef.current = L.marker(pos, { icon }).addTo(map);
    else { markerRef.current.setLatLng(pos); markerRef.current.setIcon(icon); }
    if (typeof loc.accuracy === "number") {
      if (!circleRef.current) circleRef.current = L.circle(pos, { radius: loc.accuracy, weight: 1, className: "opshub-accuracy" }).addTo(map);
      else { circleRef.current.setLatLng(pos); circleRef.current.setRadius(loc.accuracy); }
    }
    const trail = (loc.trail ?? []).map(p => [p.lat, p.lng] as [number, number]);
    if (trail.length > 1) {
      if (!trailRef.current) trailRef.current = L.polyline(trail, { weight: 3, className: "opshub-trail" }).addTo(map);
      else trailRef.current.setLatLngs(trail);
    }
    if (followRef.current) map.panTo(pos, { animate: true, duration: 0.5 });
  }, [loc, mapState, live]);

  function goBack() {
    if (window.history.length > 1) window.history.back();
    else window.location.href = "/client-lifecycle?tab=meetings";
  }

  if (access !== "ok") {
    return (
      <div className="flex min-h-dvh flex-col bg-surface-page text-primary">
        <PublicHeader />
        <main className="flex flex-1 items-start justify-center px-4 pt-10 sm:items-center">
          {access === "checking" ? <p role="status" className="text-sm text-muted">Checking access…</p>
            : access === "signed_out"
              ? <StatePanel tone="neutral" title="Sign in to see this meeting" actions={<Button asChild className="h-11"><Link href="/login">Sign in</Link></Button>}>
                  <p>Live location is shared only with the agent&apos;s managers and meeting approvers.</p>
                </StatePanel>
              : <StatePanel tone="warning" title="You can't see this meeting's location">
                  <p>Live location is shared only with the agent, their managers and meeting approvers.</p>
                </StatePanel>}
        </main>
      </div>
    );
  }

  const title = visit ? `${visit.employeeName} · ${visit.clientName}` : "Meeting location";
  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden bg-surface-page text-primary">
      <style>{`
        @keyframes opshubpulse{0%{transform:scale(.6);opacity:.6}100%{transform:scale(2.2);opacity:0}}
        .opshub-pulse{animation:opshubpulse 1.6s ease-out infinite}
        @media (prefers-reduced-motion: reduce){.opshub-pulse{animation:none}}
        .opshub-accuracy{stroke:var(--brand-700);fill:var(--brand-700);fill-opacity:.1}
        .opshub-trail{stroke:var(--brand-700);stroke-opacity:.55;fill:none}
        .leaflet-control-zoom a{width:44px!important;height:44px!important;line-height:44px!important;font-size:20px!important}
        .leaflet-container{font-family:inherit}
      `}</style>

      <header className="relative z-[1000] flex items-center gap-2 border-b border-muted bg-surface-card px-2 py-2 sm:px-4" style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}>
        <Button variant="ghost" size="icon" onClick={goBack} aria-label="Back" className="h-11 w-11 shrink-0"><ArrowLeft className="h-5 w-5" aria-hidden="true" /></Button>
        <Image src={mark} alt="" width={24} height={24} className="hidden h-6 w-6 sm:block" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[15px] font-semibold text-primary">{title}</h1>
          <p className="truncate text-[13px] text-secondary">{visit ? (visit.projectName || visit.zone) + (visit.meetingLocation ? ` · ${visit.meetingLocation}` : "") : PRODUCT_NAME}</p>
        </div>
        <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold", PILL[view.state])}>
          {live && <span className="h-2 w-2 rounded-full bg-success-500" aria-hidden="true" />}
          {view.label}
        </span>
      </header>

      <div className="relative flex-1">
        {loc ? (
          <>
            <div ref={mapHostRef} className={cn("absolute inset-0 z-0", !live && "saturate-50")} aria-label="Map of the last location reading" role="img" />
            {mapState !== "ready" && (
              <div className="absolute inset-0 grid place-items-center bg-surface-page text-sm text-muted" role="status">
                {mapState === "loading" ? "Loading the map…" : "The map couldn't load. The reading below is still correct; open it in Google Maps."}
              </div>
            )}
          </>
        ) : (
          <div className="absolute inset-0 grid place-items-center px-6 text-center">
            <div>
              <MapPin className="mx-auto h-8 w-8 text-muted" aria-hidden="true" />
              <p className="mt-2 text-[15px] font-medium text-primary">No location to show</p>
              <p className="mt-1 max-w-sm text-sm text-secondary">The map appears with the first reading from the agent&apos;s phone.</p>
            </div>
          </div>
        )}
      </div>

      <section aria-live="polite" className="relative z-[1000] border-t border-muted bg-surface-card px-4 py-3 sm:px-6" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-primary">{view.label}</p>
            <p className="text-sm text-secondary">{view.detail}</p>
            {loc && view.state !== "not_found" && (
              <p className="text-sm text-secondary">Accuracy: {accuracyText(loc.accuracy)}</p>
            )}
            <p className="mt-1 text-[13px] text-muted">A reading shows where the agent&apos;s phone was at that moment. It doesn&apos;t prove they are at the meeting.</p>
          </div>
          {loc && (
            <div className="flex shrink-0 gap-2">
              {!follow && mapState === "ready" && (
                <Button variant="outline" className="h-11" onClick={() => { setFollow(true); mapRef.current?.panTo([loc.lat, loc.lng]); }}>
                  <Crosshair className="h-4 w-4" aria-hidden="true" /> Re-centre
                </Button>
              )}
              <Button asChild variant="outline" className="h-11">
                <a href={`https://www.google.com/maps?q=${loc.lat},${loc.lng}`} target="_blank" rel="noopener noreferrer">
                  <Navigation className="h-4 w-4" aria-hidden="true" /> Open in Google Maps
                </a>
              </Button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

