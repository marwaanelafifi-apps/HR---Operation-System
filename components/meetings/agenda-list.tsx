"use client";

import { groupByDay } from "@/lib/meetings";
import type { VisitRequest } from "@/lib/requests-store";
import { MeetingCard, type DeviceLocation, type MeetingCardActions } from "@/components/meetings/meeting-card";

/** Meetings grouped under a heading per day: Today, Tomorrow, then dates. Keeps the list's order. */
export function AgendaList({ visits, actions, device }: { visits: VisitRequest[]; actions: MeetingCardActions; device: DeviceLocation }) {
  return (
    <div className="space-y-7">
      {groupByDay(visits).map(g => (
        <section key={g.date} aria-labelledby={`day-${g.date}`}>
          <h2 id={`day-${g.date}`} className="mb-3 flex items-baseline gap-2 text-sm font-semibold text-primary">
            {g.label}
            {g.detail && <span className="font-normal text-muted">{g.detail}</span>}
            <span className="ml-auto text-xs font-normal tabular-nums text-muted">{g.items.length} meeting{g.items.length === 1 ? "" : "s"}</span>
          </h2>
          <ul className="space-y-2.5">
            {g.items.map(v => <MeetingCard key={v.id} v={v} actions={actions} device={device} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}
