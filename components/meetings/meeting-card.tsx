"use client";

import { ExternalLink, MapPin, Phone, Play, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { WAIcon } from "@/components/ui/wa-icon";
import { timeLabel, toWhatsAppNumber } from "@/lib/format";
import { canStart, isHttpUrl, mapsPlaceName, meetingStatus, needsClosure } from "@/lib/meetings";
import type { GeoPermission } from "@/lib/meetings";
import type { VisitRequest } from "@/lib/requests-store";
import { LiveLocationChip } from "@/components/meetings/live-location-chip";
import { useNow } from "@/components/meetings/location-hooks";

export type MeetingCardActions = {
  onView: (v: VisitRequest) => void;
  onStart: (v: VisitRequest) => void;
  onReschedule: (v: VisitRequest) => void;
  onCancel: (v: VisitRequest) => void;
};

export type DeviceLocation = { permission: GeoPermission; supported: boolean; error: boolean };

/** Client name, number, call and WhatsApp buttons. `showName={false}` when the name is already shown next to it. */
export function ClientContact({ name, number, size = "md", showName = true }: { name: string; number?: string; size?: "sm" | "md"; showName?: boolean }) {
  const wa = toWhatsAppNumber(number);
  const btn = size === "sm" ? "h-8 w-8" : "h-9 w-9";
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      {showName && <span className="truncate text-sm text-primary">{name}</span>}
      {number && (
        <span className="flex items-center gap-1">
          <span className="text-xs tabular-nums text-muted">{number}</span>
          <a href={`tel:${number}`} aria-label={`Call ${name}`}
            className={`grid ${btn} place-items-center rounded-full text-brand-700 transition-colors duration-fast hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-brand-300 dark:hover:bg-brand-950`}>
            <Phone className="h-3.5 w-3.5" aria-hidden />
          </a>
          {wa && (
            <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${name}`}
              className={`grid ${btn} place-items-center rounded-full text-success-700 transition-colors duration-fast hover:bg-success-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:text-emerald-300 dark:hover:bg-emerald-950`}>
              <WAIcon />
            </a>
          )}
        </span>
      )}
    </div>
  );
}

export function MeetingPlace({ zone, location }: { zone: string; location?: string }) {
  const link = isHttpUrl(location);
  return (
    <p className="flex min-w-0 items-start gap-2 text-sm text-secondary">
      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
      <span className="min-w-0 break-words">
        {zone}
        {link ? (
          <> · <a href={location} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-link underline-offset-4 hover:text-link-hover hover:underline">
            {mapsPlaceName(location) ?? "Open in Maps"}<ExternalLink className="h-3 w-3" aria-hidden />
          </a></>
        ) : location ? (
          <span className="text-muted"> · {location}</span>
        ) : null}
      </span>
    </p>
  );
}

function RunningFor({ startedAt }: { startedAt: string }) {
  const now = useNow(30_000);
  const mins = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 60000));
  const label = mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 dark:text-brand-300">
      <Timer className="h-3.5 w-3.5" aria-hidden />Running for {label}
    </span>
  );
}

export function MeetingCard({ v, actions, device }: { v: VisitRequest; actions: MeetingCardActions; device: DeviceLocation }) {
  const status = meetingStatus(v);
  const live = !!v.startedAt && !v.closed;
  const startable = canStart(v);
  const closable = needsClosure(v) && !!v.startedAt;
  const changeable = v.status === "approved" && !v.startedAt && !v.closed;
  const btn = "h-10 flex-1 sm:h-8 sm:flex-none sm:px-3 sm:text-xs";

  return (
    <li className="rounded-xl border border-border bg-surface-card p-4 sm:flex sm:items-start sm:gap-5">
      <p className="hidden w-20 shrink-0 pt-0.5 text-sm font-semibold tabular-nums text-primary sm:block">{timeLabel(v.time)}</p>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold tabular-nums text-secondary sm:hidden">{timeLabel(v.time)}</p>
            <h3 className="truncate text-base font-semibold text-primary"><bdi>{v.projectName}</bdi></h3>
          </div>
          <StatusPill status={status.label} tone={status.tone} className="shrink-0" />
        </div>
        <ClientContact name={v.clientName} number={v.clientNumber} />
        <MeetingPlace zone={v.zone} location={v.meetingLocation} />
        {live && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
            <RunningFor startedAt={v.startedAt!} />
            <LiveLocationChip updatedAt={v.liveLocation?.updatedAt} permission={device.permission} supported={device.supported} error={device.error} />
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2 sm:mt-0 sm:w-auto sm:shrink-0 sm:justify-end">
        {startable && (
          <Button className={btn} onClick={() => actions.onStart(v)}><Play className="h-3.5 w-3.5" aria-hidden />Start</Button>
        )}
        {closable && (
          <Button className={btn} onClick={() => actions.onView(v)}>Close with notes</Button>
        )}
        {changeable && (
          <>
            <Button variant="outline" className={btn} onClick={() => actions.onReschedule(v)}>Reschedule</Button>
            <Button variant="outline" className={btn} onClick={() => actions.onCancel(v)}>Cancel meeting</Button>
          </>
        )}
        <Button variant="ghost" className={btn} onClick={() => actions.onView(v)} aria-label={`Details for ${v.projectName}`}>Details</Button>
      </div>
    </li>
  );
}
