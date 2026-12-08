"use client";

import { LocateFixed, LocateOff, MapPinOff, ShieldQuestion } from "lucide-react";
import { cn } from "@/lib/utils";
import { liveLocationState, type GeoPermission, type LiveLocationState } from "@/lib/meetings";
import { useNow } from "@/components/meetings/location-hooks";

const STYLE: Record<LiveLocationState, { icon: typeof LocateFixed; cls: string }> = {
  live: { icon: LocateFixed, cls: "bg-success-50 text-success-700 dark:bg-emerald-950 dark:text-emerald-300" },
  stale: { icon: LocateOff, cls: "bg-warning-50 text-warning-700 dark:bg-amber-950 dark:text-amber-300" },
  consent: { icon: ShieldQuestion, cls: "bg-danger-50 text-danger-700 dark:bg-rose-950 dark:text-rose-300" },
  unavailable: { icon: MapPinOff, cls: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
};

/**
 * Where a started meeting's location sharing stands. Shows the age of the last reading; it never
 * says the person is at the meeting, because a reading only shows where the device was.
 */
export function LiveLocationChip({ updatedAt, permission, supported, error, className }: {
  updatedAt?: string;
  permission?: GeoPermission;
  supported?: boolean;
  error?: boolean;
  className?: string;
}) {
  const now = useNow(10_000);
  const s = liveLocationState({ updatedAt, now, permission, supported, error });
  const { icon: Icon, cls } = STYLE[s.state];
  return (
    <p role="status" className={cn("inline-flex max-w-full items-start gap-2 rounded-md px-2.5 py-1.5 text-xs", cls, className)}>
      <Icon className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="min-w-0">
        <span className="font-semibold">{s.label}</span>
        <span className="opacity-90"> · {s.detail}</span>
      </span>
    </p>
  );
}
