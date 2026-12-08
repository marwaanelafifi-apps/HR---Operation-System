"use client";

import { useEffect, useState } from "react";
import type { GeoPermission } from "@/lib/meetings";

/** Browser geolocation permission, kept current. "unknown" where the Permissions API is missing. */
export function useGeoPermission(): GeoPermission {
  const [state, setState] = useState<GeoPermission>("unknown");
  useEffect(() => {
    let status: PermissionStatus | null = null;
    let cancelled = false;
    const sync = () => { if (status && !cancelled) setState(status.state as GeoPermission); };
    navigator.permissions?.query({ name: "geolocation" }).then(s => {
      status = s;
      sync();
      s.addEventListener("change", sync);
    }).catch(() => { /* Permissions API unavailable: stay "unknown" */ });
    return () => { cancelled = true; status?.removeEventListener("change", sync); };
  }, []);
  return state;
}

/** Re-renders every `ms` so relative times ("12s ago") stay true. */
export function useNow(ms = 15_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

export function geoSupported(): boolean {
  return typeof navigator !== "undefined" && "geolocation" in navigator;
}
