"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, MapPin, MapPinOff, Navigation, TriangleAlert } from "lucide-react";
import { locationView, type LocationFailure, type LocationPermission, type LocationReading, type LocationState } from "@/lib/attendance-view";
import { cn } from "@/lib/utils";

/** The browser's geolocation permission, kept current. Reading it never asks the person. */
export function useLocationPermission(): LocationPermission {
  const [permission, setPermission] = useState<LocationPermission>("unknown");
  useEffect(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) { setPermission("unsupported"); return; }
    if (!navigator.permissions?.query) return;
    let status: PermissionStatus | null = null;
    const update = () => { if (status) setPermission(status.state as LocationPermission); };
    navigator.permissions.query({ name: "geolocation" as PermissionName }).then(s => { status = s; update(); s.addEventListener("change", update); }).catch(() => {});
    return () => status?.removeEventListener("change", update);
  }, []);
  return permission;
}

const STYLE: Record<LocationState, { icon: typeof MapPin; tone: string }> = {
  asking: { icon: Navigation, tone: "text-secondary" },
  allowed: { icon: MapPin, tone: "text-success-700 dark:text-emerald-300" },
  stale: { icon: TriangleAlert, tone: "text-warning-700 dark:text-amber-300" },
  denied: { icon: MapPinOff, tone: "text-danger-700 dark:text-rose-300" },
  unavailable: { icon: MapPinOff, tone: "text-danger-700 dark:text-rose-300" },
};

/** One honest line about location: never claims presence without a fresh reading. */
export function LocationStatus({ permission, busy, failure, reading }: {
  permission: LocationPermission;
  busy: boolean;
  failure: LocationFailure | null;
  reading: LocationReading | null;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const view = locationView({ permission, busy, failure, reading, now });
  const { icon: Icon, tone } = STYLE[view.state];
  return (
    <div role="status" className="flex items-start gap-3 text-sm">
      {busy ? <LoaderCircle className={cn("mt-0.5 h-4 w-4 shrink-0 animate-spin", tone)} aria-hidden /> : <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", tone)} aria-hidden />}
      <div className="min-w-0">
        <p className={cn("font-semibold", tone)}><bdi>{view.title}</bdi></p>
        <p className="mt-0.5 text-pretty text-secondary">{view.detail}</p>
      </div>
    </div>
  );
}
