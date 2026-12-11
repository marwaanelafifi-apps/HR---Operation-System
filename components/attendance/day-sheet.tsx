"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StatusPill } from "@/components/ui/status-pill";
import { Textarea } from "@/components/ui/textarea";
import { writeAttendanceRecord, readAttendanceRecord, type DayRecord } from "@/lib/attendance-store";
import { CALENDAR_LABEL, clockLabel, stampSource, workedLabel, type CalendarDay } from "@/lib/attendance-view";
import type { CRMDeduction } from "@/lib/crm-store";
import { fmtLongDate, fmtTimeShort } from "@/lib/format";
import { calcEarlyMinutes, deductionLabel, type WorkSchedule } from "@/lib/work-schedule";

const TONE: Record<CalendarDay["kind"], "success" | "warning" | "danger" | "info" | "neutral"> = {
  present: "success", late: "warning", absent: "danger", unknown: "neutral", holiday: "info", "day-off": "neutral", today: "info", future: "neutral",
};

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-medium tabular-nums text-primary">
        {value}
        {note && <span className="block text-pretty text-xs font-normal text-muted">{note}</span>}
      </dd>
    </div>
  );
}

/** The reason note on a late or early stamp; the person may change it on their own page. */
function NoteBlock({ title, note, noteKey, ds, editable }: { title: string; note?: string; noteKey: "deductionNote" | "earlyNote"; ds: string; editable: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note ?? "");
  useEffect(() => { if (!editing) setDraft(note ?? ""); }, [note, editing]);
  return (
    <div className="rounded-md border bg-surface-raised px-3.5 py-3">
      <p className="text-sm font-semibold text-primary">{title}</p>
      {editing ? (
        <div className="mt-2 space-y-2">
          <Textarea rows={2} autoFocus value={draft} onChange={e => setDraft(e.target.value)} aria-label={`Reason for ${title.toLowerCase()}`} />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => { writeAttendanceRecord({ ...readAttendanceRecord(ds), [noteKey]: draft.trim() }, ds); setEditing(false); }}>Save reason</Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </div>
      ) : (
        <div className="mt-1 flex items-start justify-between gap-3">
          <p className="text-pretty text-sm text-secondary">{note ? `Reason: ${note}` : "No reason given."}</p>
          {editable && <Button size="sm" variant="link" className="h-auto shrink-0 p-0" onClick={() => setEditing(true)}>{note ? "Edit" : "Add reason"}</Button>}
        </div>
      )}
    </div>
  );
}

function AdjustmentRow({ a }: { a: CRMDeduction }) {
  const bonus = a.kind === "bonus";
  return (
    <li className="flex items-start justify-between gap-3 py-2">
      <div className="min-w-0">
        <p className="text-sm font-medium text-primary">{bonus ? "Bonus" : "Manager deduction"}</p>
        {a.reason && <p className="text-pretty text-sm text-secondary" dir="auto">{a.reason}</p>}
        {a.createdAt && <p className="text-xs text-muted">Added at {fmtTimeShort(a.createdAt)}</p>}
      </div>
      <span className={bonus ? "shrink-0 font-semibold tabular-nums text-success-700 dark:text-emerald-300" : "shrink-0 font-semibold tabular-nums text-danger-700 dark:text-rose-300"}>
        {bonus ? "+" : "−"}{a.deductionDays}d
      </span>
    </li>
  );
}

/** Everything about one day: status, stamps and where they came from, late / early, adjustments. */
export function DaySheet({ day, record, adjustments, schedule, person, editableNotes = false, onClose }: {
  day: CalendarDay | null;
  record: DayRecord;
  adjustments: CRMDeduction[];
  schedule: WorkSchedule;
  /** Shown under the date in Finance. */
  person?: string;
  editableNotes?: boolean;
  onClose: () => void;
}) {
  const dayAdjustments = day ? adjustments.filter(a => a.date === day.ds) : [];
  const early = record.checkOut ? calcEarlyMinutes(record.checkOut.at, schedule) : 0;
  return (
    <Sheet open={day !== null} onOpenChange={o => { if (!o) onClose(); }}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-md">
        {day && (
          <>
            <SheetHeader className="border-b p-5 pr-12 text-left">
              <StatusPill status={CALENDAR_LABEL[day.kind]} tone={TONE[day.kind]} className="self-start" />
              <SheetTitle className="mt-2">{fmtLongDate(day.ds)}</SheetTitle>
              <SheetDescription>{[person, day.holidayName].filter(Boolean).join(" · ") || (day.isDayOff ? "Day off" : "Working day")}</SheetDescription>
            </SheetHeader>
            <div className="space-y-5 p-5">
              <dl className="divide-y">
                <Fact label="Check-in" value={record.checkIn ? clockLabel(record.checkIn.at) : "—"} note={record.checkIn ? stampSource(record.checkIn) : undefined} />
                <Fact label="Check-out" value={record.checkOut ? clockLabel(record.checkOut.at) : "—"} note={record.checkOut ? stampSource(record.checkOut) : undefined} />
                <Fact label="Worked" value={workedLabel(record)} />
                {day.delay > 0 && <Fact label="Late" value={`${day.delay} min`} note={day.delayDeduct > 0 ? `${deductionLabel(day.delayDeduct)} deduction` : "Within the grace time"} />}
                {early > 0 && <Fact label="Left early" value={`${early} min`} />}
              </dl>
              {day.delay > 0 && <NoteBlock title="Late arrival" note={record.deductionNote} noteKey="deductionNote" ds={day.ds} editable={editableNotes} />}
              {early > 0 && <NoteBlock title="Early departure" note={record.earlyNote} noteKey="earlyNote" ds={day.ds} editable={editableNotes} />}
              {dayAdjustments.length > 0 && (
                <section aria-labelledby="day-adjustments">
                  <h3 id="day-adjustments" className="text-sm font-semibold text-primary">Deductions and bonuses</h3>
                  <ul className="mt-1 divide-y">{dayAdjustments.map(a => <AdjustmentRow key={a.id} a={a} />)}</ul>
                </section>
              )}
              {!record.checkIn && !record.checkOut && dayAdjustments.length === 0 && (
                <p className="text-sm text-muted">{day.kind === "future" ? "This day has not come yet." : day.kind === "unknown" ? "No check-in on this device names this person for this day, so the day is not counted either way." : "No check-in or adjustment recorded on this device for this day."}</p>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
