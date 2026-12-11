"use client";

import { ChevronRight } from "lucide-react";
import { StatusPill } from "@/components/ui/status-pill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DayRecord } from "@/lib/attendance-store";
import { CALENDAR_LABEL, clockLabel, workedLabel, type CalendarDay } from "@/lib/attendance-view";
import { fmtWeekdayDate } from "@/lib/format";
import { KIND_HUE } from "./month-calendar";

/** Days worth listing: a stamp, an absence or an adjustment. Newest first. */
export function recordDays(days: CalendarDay[], records: Record<number, DayRecord>): CalendarDay[] {
  return days
    .filter(c => records[c.day]?.checkIn || records[c.day]?.checkOut || c.kind === "absent" || c.deductionDays > 0 || c.bonusDays > 0)
    .sort((a, b) => b.day - a.day);
}

function Adjust({ c }: { c: CalendarDay }) {
  const minus = +(c.deductionDays + c.delayDeduct).toFixed(2);
  if (minus === 0 && c.bonusDays === 0) return <span className="text-muted">—</span>;
  return (
    <span className="inline-flex gap-2 tabular-nums">
      {minus > 0 && <span className="font-semibold text-danger-700 dark:text-rose-300">−{minus}d</span>}
      {c.bonusDays > 0 && <span className="font-semibold text-success-700 dark:text-emerald-300">+{c.bonusDays}d</span>}
    </span>
  );
}

/** The month's records: a table from 1024 px, cards below. Each opens the day sheet. */
export function RecordsList({ days, records, onOpen }: { days: CalendarDay[]; records: Record<number, DayRecord>; onOpen: (day: number) => void }) {
  const rows = recordDays(days, records);
  if (rows.length === 0) return <p className="text-sm text-muted">No check-ins, absences or adjustments this month yet.</p>;
  return (
    <>
      <div className="hidden lg:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Check-in</TableHead>
              <TableHead>Check-out</TableHead>
              <TableHead>Worked</TableHead>
              <TableHead>Late</TableHead>
              <TableHead>Deductions / bonuses</TableHead>
              <TableHead><span className="sr-only">Open</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(c => {
              const r = records[c.day] ?? {};
              return (
                <TableRow key={c.day}>
                  <TableCell className="font-medium text-primary">{fmtWeekdayDate(c.ds)}</TableCell>
                  <TableCell><StatusPill status={CALENDAR_LABEL[c.kind]} hue={KIND_HUE[c.kind] ?? "slate"} /></TableCell>
                  <TableCell className="tabular-nums">{r.checkIn ? clockLabel(r.checkIn.at) : "—"}</TableCell>
                  <TableCell className="tabular-nums">{r.checkOut ? clockLabel(r.checkOut.at) : "—"}</TableCell>
                  <TableCell className="tabular-nums">{workedLabel(r)}</TableCell>
                  <TableCell className="tabular-nums">{c.delay > 0 ? `${c.delay} min` : "—"}</TableCell>
                  <TableCell><Adjust c={c} /></TableCell>
                  <TableCell className="text-right">
                    <button type="button" onClick={() => onOpen(c.day)} className="inline-flex min-h-11 items-center gap-1 rounded-sm px-2 text-sm font-semibold text-link hover:text-link-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
                      Details<span className="sr-only"> for {fmtWeekdayDate(c.ds)}</span>
                    </button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <ul className="space-y-2 lg:hidden">
        {rows.map(c => {
          const r = records[c.day] ?? {};
          return (
            <li key={c.day}>
              <button type="button" onClick={() => onOpen(c.day)}
                className="flex w-full min-w-0 items-center gap-3 rounded-md border bg-surface-card px-3.5 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-primary">{fmtWeekdayDate(c.ds)}</span>
                    <StatusPill status={CALENDAR_LABEL[c.kind]} hue={KIND_HUE[c.kind] ?? "slate"} />
                  </div>
                  <p className="mt-1 text-sm tabular-nums text-secondary">
                    {r.checkIn ? `${clockLabel(r.checkIn.at)} → ${r.checkOut ? clockLabel(r.checkOut.at) : "no check-out"}` : "No check-in"}
                    {c.delay > 0 && ` · ${c.delay} min late`}
                  </p>
                  <p className="mt-0.5 text-sm"><Adjust c={c} /></p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
