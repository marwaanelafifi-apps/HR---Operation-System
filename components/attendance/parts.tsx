import { AlertTriangle } from "lucide-react";
import { formatDistance, type GeoFailure } from "@/lib/office-location";

export type Blocked =
  | { kind: "outside"; distance: number; radius: number; accuracy: number }
  | { kind: "imprecise"; accuracy: number; limit: number }
  | { kind: GeoFailure };

export function Line({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-right font-semibold tabular-nums text-primary">
        {value}
        {note && <span className="block text-pretty text-xs font-normal text-muted">{note}</span>}
      </dd>
    </div>
  );
}

/** Why a check-in did not happen, and what to do next. */
export function BlockedMessage({ blocked }: { blocked: Blocked }) {
  const copy = blocked.kind === "outside"
    ? { title: "You are too far from the office", body: `Your reading puts you about ${formatDistance(blocked.distance)} away (±${Math.round(blocked.accuracy)} m). Check-in works within ${blocked.radius} m. If you are working elsewhere today, ask the CEO / Owner or Operations Admin to unlock your check-in. An excuse does not check you in; it explains a late arrival or early departure.` }
    : blocked.kind === "imprecise"
      ? { title: "Your location is not precise enough", body: `Your device located you only to within about ${formatDistance(blocked.accuracy)}, and check-in needs ${blocked.limit} m or better. Computers often locate by Wi-Fi or internet address and can be kilometres off. Try again on your phone with precise location turned on.` }
    : blocked.kind === "denied"
      ? { title: "Location is blocked for this site", body: "Allow location for this site in your browser's site settings, then try again. Check-in reads your location once, when you tap." }
      : blocked.kind === "timeout"
        ? { title: "Location took too long", body: "Move near a window or turn on Wi-Fi, then try again." }
        : blocked.kind === "unsupported"
          ? { title: "This browser has no location support", body: "Open the app in Chrome, Safari or Edge." }
          : { title: "Location is unavailable", body: "Your device could not find its position. Try again in a moment." };
  return (
    <div role="alert" className="flex items-start gap-3 rounded-md border border-rose-200 bg-danger-50 p-4 text-danger-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div className="min-w-0"><p className="text-sm font-semibold"><bdi>{copy.title}</bdi></p><p className="mt-1 text-pretty text-sm">{copy.body}</p></div>
    </div>
  );
}
