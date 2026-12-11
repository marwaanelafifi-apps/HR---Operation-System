"use client";

import { useEffect, useMemo, useState } from "react";
import { Section } from "@/components/ui/section";
import { ATTENDANCE_CHANGED, loadMonthRecords, type DayRecord } from "@/lib/attendance-store";
import { hasAnyStamp, mapRecords, monthCalendar, monthStats, ownRecord, payrollTotals, workingDaysSoFar } from "@/lib/attendance-view";
import { deductionsForEmployeeInMonth, onCRMChanged, type CRMDeduction } from "@/lib/crm-store";
import { getHolidayName, offDaysInMonth, type WorkSchedule } from "@/lib/work-schedule";
import { DaySheet } from "./day-sheet";
import { CalendarLegend, MonthCalendar } from "./month-calendar";
import { MonthNav, monthTitle } from "./month-nav";
import { MonthSummary } from "./month-summary";
import { RecordsList } from "./records-list";

/** The person's own month: payroll tiles, calendar, records and a day sheet. */
export function MonthView({ employeeId, workSchedule }: { employeeId: string; workSchedule: WorkSchedule }) {
  const [view, setView] = useState(() => { const n = new Date(); return { year: n.getFullYear(), month: n.getMonth() }; });
  const [records, setRecords] = useState<Record<number, DayRecord>>({});
  const [adjustments, setAdjustments] = useState<CRMDeduction[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const { year, month } = view;

  useEffect(() => {
    const load = () => {
      setRecords(mapRecords(loadMonthRecords(year, month), r => ownRecord(r, employeeId)));
      setAdjustments(deductionsForEmployeeInMonth(employeeId, year, month));
    };
    load();
    window.addEventListener(ATTENDANCE_CHANGED, load);
    const off = onCRMChanged(load);
    return () => { window.removeEventListener(ATTENDANCE_CHANGED, load); off(); };
  }, [employeeId, year, month]);

  const offDays = useMemo(() => offDaysInMonth(year, month, workSchedule), [year, month, workSchedule]);
  // A month with no check-in on this device proves nothing about absence (a new phone, a cleared browser).
  const noRecords = !hasAnyStamp(records);
  const days = useMemo(() => monthCalendar(year, month, records, offDays, ds => getHolidayName(ds, workSchedule), workSchedule, adjustments, undefined, noRecords),
    [year, month, records, offDays, workSchedule, adjustments, noRecords]);
  const stats = useMemo(() => monthStats(records, year, month, offDays, workSchedule), [records, year, month, offDays, workSchedule]);
  const pay = payrollTotals(adjustments, stats.delayDeductDays);
  const openDay = open !== null ? days[open - 1] ?? null : null;

  return (
    <div className="space-y-6">
      <MonthNav year={year} month={month} onChange={v => { setView(v); setOpen(null); }} />
      {noRecords && <p className="text-pretty text-sm text-secondary">No check-ins on this device for {monthTitle(year, month)}, so absences are not counted. Check-ins are kept on the device you used.</p>}
      <MonthSummary stats={stats} pay={pay} workingDaysSoFar={workingDaysSoFar(year, month, offDays)} absenceKnown={!noRecords} />
      <Section title={`Calendar · ${monthTitle(year, month)}`} description="Tap a day for its check-in, check-out and any deduction or bonus.">
        <div className="space-y-4">
          <CalendarLegend />
          <MonthCalendar year={year} month={month} days={days} onOpen={setOpen} selected={open} />
        </div>
      </Section>
      <Section title="Records" description="Days with a check-in, an absence or an adjustment.">
        <RecordsList days={days} records={records} onOpen={setOpen} />
      </Section>
      <DaySheet day={openDay} record={open !== null ? records[open] ?? {} : {}} adjustments={adjustments} schedule={workSchedule} editableNotes onClose={() => setOpen(null)} />
    </div>
  );
}
