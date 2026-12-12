"use client";

import { useMemo, useState } from "react";
import { Section } from "@/components/ui/section";
import { monthCalendar, workingDaysSoFar } from "@/lib/attendance-view";
import type { WindowKind } from "@/lib/excuse-payroll";
import { LateExcusePopup } from "./late-excuse-popup";
import { getHolidayName, type WorkSchedule } from "@/lib/work-schedule";
import { DaySheet } from "./day-sheet";
import { CalendarLegend, MonthCalendar } from "./month-calendar";
import { MonthNav, monthTitle } from "./month-nav";
import { MonthSummary } from "./month-summary";
import { RecordsList } from "./records-list";
import { useOwnMonthPay } from "./use-own-month-pay";

/** The person's own month: payroll tiles, calendar, records and a day sheet. */
export function MonthView({ employeeId, employeeName, workSchedule }: { employeeId: string; employeeName: string; workSchedule: WorkSchedule }) {
  const [view, setView] = useState(() => { const n = new Date(); return { year: n.getFullYear(), month: n.getMonth() }; });
  const [open, setOpen] = useState<number | null>(null);
  const [decide, setDecide] = useState<{ kind: WindowKind; ds: string } | null>(null);
  const { year, month } = view;
  const { owner, records, adjustments, payCtx, offDays, noRecords, stats, pay } = useOwnMonthPay(employeeId, employeeName, year, month, workSchedule);

  const days = useMemo(() => monthCalendar(year, month, records, offDays, ds => getHolidayName(ds, workSchedule), workSchedule, adjustments, undefined, noRecords, payCtx),
    [year, month, records, offDays, workSchedule, adjustments, noRecords, payCtx]);
  const openDay = open !== null ? days[open - 1] ?? null : null;

  return (
    <div className="space-y-6">
      <MonthNav year={year} month={month} onChange={v => { setView(v); setOpen(null); }} />
      {noRecords && <p className="text-pretty text-sm text-secondary">No check-ins on this device for {monthTitle(year, month)}, so absences are not counted. Check-ins are kept on the device you used.</p>}
      <MonthSummary stats={stats!} pay={pay!} workingDaysSoFar={workingDaysSoFar(year, month, offDays)} absenceKnown={!noRecords} />
      <Section title={`Calendar · ${monthTitle(year, month)}`} description="Tap a day for its check-in, check-out and any deduction or bonus.">
        <div className="space-y-4">
          <CalendarLegend />
          <MonthCalendar year={year} month={month} days={days} onOpen={setOpen} selected={open} />
        </div>
      </Section>
      <Section title="Records" description="Days with a check-in, an absence or an adjustment.">
        <RecordsList days={days} records={records} onOpen={setOpen} />
      </Section>
      <DaySheet day={openDay} record={open !== null ? records[open] ?? {} : {}} adjustments={adjustments} schedule={workSchedule} editor={owner}
        onDecide={kind => openDay && setDecide({ kind, ds: openDay.ds })} onClose={() => setOpen(null)} />
      {decide && <LateExcusePopup key={`${decide.ds}-${decide.kind}`} kind={decide.kind} ds={decide.ds} owner={owner} onClose={() => setDecide(null)} />}
    </div>
  );
}
