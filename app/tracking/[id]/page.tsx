"use client";

import { use, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MapPin, Radio, Navigation } from "lucide-react";
import { loadRequests, onRequestsChanged, type VisitRequest } from "@/lib/requests-store";
import { fetchLiveLocation, type RemoteLive } from "@/lib/live-location";
import { elapsedAgo } from "@/lib/format";

// WhatsApp-style live location tracking.
// Reads the meeting's liveLocation from localStorage and moves a map marker in
// near-real time. Same-device only (prototype uses browser localStorage).

type LeafletMap = {
  setView: (c: [number, number], z: number) => LeafletMap;
  panTo: (c: [number, number], opts?: object) => void;
  removeLayer: (l: unknown) => void;
  on: (event: string, fn: () => void) => void;
  invalidateSize: () => void;
};
type LeafletMarker = { setLatLng: (c: [number, number]) => LeafletMarker; addTo: (m: LeafletMap) => LeafletMarker };
type LeafletCircle = { setLatLng: (c: [number, number]) => LeafletCircle; setRadius: (r: number) => void; addTo: (m: LeafletMap) => LeafletCircle };
type LeafletPolyline = { setLatLngs: (c: [number, number][]) => void; addTo: (m: LeafletMap) => LeafletPolyline };

/** The parts of the Leaflet global (loaded from the CDN at runtime) this page uses. */
type LeafletGlobal = {
  map: (el: HTMLElement, opts?: object) => LeafletMap;
  tileLayer: (url: string, opts?: object) => { addTo: (m: LeafletMap) => unknown };
  divIcon: (opts: object) => unknown;
  marker: (c: [number, number], opts?: { icon?: unknown }) => LeafletMarker;
  circle: (c: [number, number], opts?: object) => LeafletCircle;
  polyline: (c: [number, number][], opts?: object) => LeafletPolyline;
};

declare global {
  interface Window { L?: LeafletGlobal }
}

export default function TrackingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const mapHostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<LeafletMarker | null>(null);
  const circleRef = useRef<LeafletCircle | null>(null);
  const trailRef = useRef<LeafletPolyline | null>(null);
  const followRef = useRef(true);

  const [visit, setVisit] = useState<VisitRequest | null>(null);
  const [remote, setRemote] = useState<RemoteLive | null>(null);
  const [ready, setReady] = useState(false);
  const [, forceTick] = useState(0);

  // Load the visit meta + subscribe to store changes (same-device fallback + header info)
  useEffect(() => {
    const read = () => setVisit(loadRequests().visits.find(v => v.id === id) ?? null);
    read();
    const unsub = onRequestsChanged(read);
    return unsub;
  }, [id]);

  // Poll the relay for the live position (works across devices)
  useEffect(() => {
    let active = true;
    const tick = async () => {
      const { location } = await fetchLiveLocation(id);
      if (active && location) setRemote(location);
    };
    tick();
    const t = setInterval(tick, 4000);
    return () => { active = false; clearInterval(t); };
  }, [id]);

  // Re-render the "updated X ago" label every second
  useEffect(() => {
    const t = setInterval(() => forceTick(n => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // Load Leaflet CSS + JS from CDN; only mark ready when BOTH have loaded
  useEffect(() => {
    if (window.L && document.querySelector('link[href*="leaflet@1.9.4"]')) {
      setReady(true);
      return;
    }
    let cssLoaded = false;
    let jsLoaded = false;
    const check = () => { if (cssLoaded && jsLoaded) setReady(true); };

    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    css.onload = () => { cssLoaded = true; check(); };
    document.head.appendChild(css);

    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.onload = () => { jsLoaded = true; check(); };
    document.head.appendChild(script);
  }, []);

  // Initialise the map once Leaflet CSS + JS are both loaded
  useEffect(() => {
    const L = window.L;
    if (!L || !ready || !mapHostRef.current || mapRef.current) return;
    const start: [number, number] = visit?.liveLocation
      ? [visit.liveLocation.lat, visit.liveLocation.lng]
      : remote
        ? [remote.lat, remote.lng]
        : [30.0444, 31.2357]; // Cairo fallback
    const map = L.map(mapHostRef.current, { zoomControl: true }).setView(start, 15);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);
    map.on("dragstart", () => { followRef.current = false; });
    mapRef.current = map;
    // Ensure tiles render correctly after the container is laid out
    setTimeout(() => map.invalidateSize(), 0);
    setTimeout(() => map.invalidateSize(), 200);
    setTimeout(() => map.invalidateSize(), 600);
    setTimeout(() => map.invalidateSize(), 1200);
  }, [ready, visit, remote]);

  // Effective location: prefer the relay (cross-device), fall back to local store (same-device demo)
  const effLoc = useMemo<RemoteLive | null>(() => {
    if (remote) return remote;
    if (visit?.liveLocation) {
      return { lat: visit.liveLocation.lat, lng: visit.liveLocation.lng, accuracy: visit.liveLocation.accuracy, updatedAt: visit.liveLocation.updatedAt, trail: visit.liveTrail ?? [] };
    }
    return null;
  }, [remote, visit?.liveLocation, visit?.liveTrail]);

  // Move the marker whenever the effective location changes
  useEffect(() => {
    const L = window.L;
    const map = mapRef.current;
    if (!L || !map || !effLoc) return;
    const { lat, lng, accuracy } = effLoc;
    const pos: [number, number] = [lat, lng];

    if (!markerRef.current) {
      const icon = L.divIcon({
        className: "",
        html: `<div style="position:relative;width:44px;height:44px">
          <div style="position:absolute;inset:0;border-radius:9999px;background:#0B4F4B;opacity:.25;animation:ophubpulse 1.6s ease-out infinite"></div>
          <div style="position:absolute;inset:4px;border-radius:9999px;background:#0B4F4B;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>
          </div>
        </div>`,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      });
      markerRef.current = L.marker(pos, { icon }).addTo(map);
      map.setView(pos, 15);
    } else {
      markerRef.current.setLatLng(pos);
    }

    if (typeof accuracy === "number") {
      if (!circleRef.current) {
        circleRef.current = L.circle(pos, { radius: accuracy, color: "#0B4F4B", weight: 1, fillColor: "#0B4F4B", fillOpacity: 0.1 }).addTo(map);
      } else {
        circleRef.current.setLatLng(pos);
        circleRef.current.setRadius(accuracy);
      }
    }

    const trail = (effLoc.trail ?? []).map(p => [p.lat, p.lng] as [number, number]);
    if (trail.length > 1) {
      if (!trailRef.current) {
        trailRef.current = L.polyline(trail, { color: "#0B4F4B", weight: 3, opacity: 0.5 }).addTo(map);
      } else {
        trailRef.current.setLatLngs(trail);
      }
    }

    if (followRef.current) map.panTo(pos, { animate: true, duration: 0.5 });
  }, [effLoc]);

  const live = Boolean(visit ? (visit.startedAt && !visit.closed) : remote);
  const loc = effLoc;

  return (
    <div className="fixed inset-0 overflow-hidden bg-slate-200">
      <style>{`
        @keyframes ophubpulse{0%{transform:scale(.6);opacity:.6}100%{transform:scale(2.4);opacity:0}}
        /* Critical Leaflet layout rules — inlined so they apply before the CDN stylesheet loads */
        .leaflet-pane,.leaflet-tile,.leaflet-marker-icon,.leaflet-marker-shadow,.leaflet-tile-container,.leaflet-pane>svg,.leaflet-pane>canvas,.leaflet-zoom-box,.leaflet-image-layer,.leaflet-layer{position:absolute;left:0;top:0}
        .leaflet-container{overflow:hidden;-webkit-tap-highlight-color:transparent;font-size:12px;line-height:1.5}
        .leaflet-tile,.leaflet-marker-icon,.leaflet-marker-shadow{-webkit-user-select:none;user-select:none;-webkit-user-drag:none}
        .leaflet-tile{filter:inherit;visibility:hidden}
        .leaflet-tile-loaded{visibility:inherit}
        .leaflet-map-pane{z-index:2}
        .leaflet-tile-pane{z-index:2}
        .leaflet-overlay-pane{z-index:4}
        .leaflet-shadow-pane{z-index:5}
        .leaflet-marker-pane{z-index:6}
        .leaflet-tooltip-pane{z-index:7}
        .leaflet-popup-pane{z-index:7}
        .leaflet-control{position:relative;z-index:8;pointer-events:auto}
        .leaflet-top,.leaflet-bottom{position:absolute;z-index:1000;pointer-events:none}
        .leaflet-top{top:0}.leaflet-right{right:0}.leaflet-bottom{bottom:0}.leaflet-left{left:0}
        .leaflet-control-zoom a{width:30px;height:30px;line-height:30px;display:block;text-align:center;text-decoration:none;color:#333;background:#fff}
        .leaflet-control-zoom{border-radius:4px;box-shadow:0 1px 5px rgba(0,0,0,.65)}
        .safe-top{padding-top:max(0.75rem,env(safe-area-inset-top))}
        .safe-bottom{padding-bottom:max(0.75rem,env(safe-area-inset-bottom))}
      `}</style>

      {/* Map */}
      <div ref={mapHostRef} className="absolute inset-0 z-0" />

      {/* Top bar */}
      <header className="absolute inset-x-0 top-0 z-[1000] flex items-center gap-2 sm:gap-3 bg-gradient-to-b from-black/55 to-transparent px-3 py-3 sm:p-4 text-white safe-top">
        <Link href="/meetings" className="grid h-8 w-8 sm:h-9 sm:w-9 shrink-0 place-items-center rounded-full bg-white/90 text-slate-800 shadow hover:bg-white">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs sm:text-sm font-semibold drop-shadow">{visit?.employeeName ?? "Sales agent"}</p>
          <p className="truncate text-[11px] sm:text-xs text-white/80 drop-shadow">
            {visit ? `${visit.clientName} · ${visit.projectName || visit.zone}` : remote ? "Live GPS feed" : "Loading meeting…"}
          </p>
        </div>
        {live ? (
          <span className="inline-flex shrink-0 items-center gap-1 sm:gap-1.5 rounded-full bg-emerald-500 px-2 sm:px-3 py-1 text-[10px] sm:text-xs font-bold shadow">
            <Radio className="h-3 w-3 sm:h-3.5 sm:w-3.5 animate-pulse" />LIVE
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-600 px-2 sm:px-3 py-1 text-[10px] sm:text-xs font-bold shadow">Ended</span>
        )}
      </header>

      {/* Bottom status card */}
      <div className="absolute inset-x-0 bottom-0 z-[1000] px-3 pb-3 sm:p-4 safe-bottom">
        <div className="mx-auto max-w-md rounded-2xl bg-white/95 p-3 sm:p-4 shadow-xl backdrop-blur dark:bg-slate-900/95">
          {loc ? (
            <div className="flex items-center gap-2 sm:gap-3">
              <span className="grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-full bg-[#E8F3F1] text-[#0B4F4B] dark:bg-[#133E3C] dark:text-[#8FD4C6]">
                <MapPin className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                  {live ? "Live location" : "Last known location"}
                </p>
                <p className="text-[10px] sm:text-xs text-slate-500">
                  {loc.lat.toFixed(6)}, {loc.lng.toFixed(6)}
                  {typeof loc.accuracy === "number" && ` · ±${Math.round(loc.accuracy)}m`}
                </p>
                <p className="text-[10px] sm:text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  Updated {elapsedAgo(loc.updatedAt)}
                </p>
              </div>
              <a
                href={`https://www.google.com/maps?q=${loc.lat},${loc.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#0B4F4B] px-2.5 py-1.5 sm:px-3 sm:py-2 text-[10px] sm:text-xs font-semibold text-white hover:bg-[#063C39]"
              >
                <Navigation className="h-3 w-3 sm:h-3.5 sm:w-3.5" />Maps
              </a>
            </div>
          ) : (
            <div className="py-2 text-center">
              <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">No location yet</p>
              <p className="mt-0.5 text-[10px] sm:text-xs text-slate-500">
                {visit ? "Waiting for the agent to start the meeting and share GPS." : "Meeting not found."}
              </p>
            </div>
          )}
          {!followRef.current && loc && (
            <button
              onClick={() => { followRef.current = true; if (mapRef.current && loc) mapRef.current.panTo([loc.lat, loc.lng]); forceTick(n => n + 1); }}
              className="mt-2 sm:mt-3 w-full rounded-xl border border-[#DCE9E6] py-1.5 sm:py-2 text-[10px] sm:text-xs font-semibold text-[#0B4F4B] hover:bg-[#E8F3F1] dark:border-slate-700 dark:text-[#8FD4C6]"
            >
              Re-center on agent
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
