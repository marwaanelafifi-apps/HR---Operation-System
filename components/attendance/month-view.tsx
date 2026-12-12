"use client";

import { useEffect, useMemo, useState } from "react";
import { Section } from "@/components/ui/section";
import { ATTENDANCE_CHANGED, loadOwnMonth, type DayRecord } from "@/lib/attendance-store";
import { hasAnyStamp, monthCalendar, monthStats, payrollTotals, workingDaysSoFar } from "@/lib/attendance-view";
import { EMPTY_PAY, type PayContext, type WindowKind } from "@/lib/excuse-payroll";
import { activeAllocations, onPayrollChanged } from "@/lib/payroll-store";
import { excusesOf, onRequestsChanged } from "@/lib/requests-store";
import { LateExcusePopup } from "./late-excuse-popup";
import { deductionsForEmployeeInMonth, onCRMChanged, type CRMDeduction } from "@/lib/crm-store";
import { getHolidayName, offDaysInMonth, type WorkSchedule } from "@/lib/work-schedule";
import { DaySheet } from "./day-sheet";
import { CalendarLegend, MonthCalendar } from "./month-calendar";
import { MonthNav, monthTitle } from "./month-nav";
import { MonthSummary } from "./month-summary";
import { RecordsList } from "./records-list";

/** The person's own month: payroll tiles, calendar, records and a day sheet. */
export function MonthView({ employeeId, employeeName, workSchedule }: { employeeId: string; employeeName: string; workSchedule: WorkSchedule }) {
  const [view, setView] = useState(() => { const n = new Date(); return { year: n.getFullYear(), month: n.getMonth() }; });
  const [records, setRecords] = useState<Record<number, DayRecord>>({});
  const [adjustments, setAdjustments] = useState<CRMDeduction[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [payCtx, setPayCtx] = useState<PayContext>(EMPTY_PAY);
  const [decide, setDecide] = useState<{ kind: WindowKind; ds: string } | null>(null);
  const { year, month } = view;
  const owner = useMemo(() => ({ employeeId, employeeName }), [employeeId, employeeName]);

  useEffect(() => {
    const load = () => {
      setRecords(loadOwnMonth(employeeId, year, month));
      setAdjustments(deductionsForEmployeeInMonth(employeeId, year, month));
      setPayCtx({ excuses: excusesOf(owner), monthEnd: activeAllocations(employeeId) });
    };
    load();
    window.addEventListener(ATTENDANCE_CHANGED, load);
    const offs = [onCRMChanged(load), onRequestsChanged(load), onPayrollChanged(load)];
    return () => { window.removeEventListener(ATTENDANCE_CHANGED, load); offs.forEach(f => f()); };
  }, [employeeId, owner, year, month]);

  const offDays = useMemo(() => offDaysInMonth(year, month, workSchedule), [year, month, workSchedule]);
  // A month with no check-in on this device proves nothing about absence (a new phone, a cleared browser).
  const noRecords = !hasAnyStamp(records);
  const days = useMemo(() => monthCalendar(year, month, records, offDays, ds => getHolidayName(ds, workSchedule), workSchedule, adjustments, undefined, noRecords, payCtx),
    [year, month, records, offDays, workSchedule, adjustments, noRecords, payCtx]);
  const stats = useMemo(() => monthStats(records, year, month, offDays, workSchedule, undefined, undefined, payCtx), [records, year, month, offDays, workSchedule, payCtx]);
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
      <DaySheet day={openDay} record={open !== null ? records[open] ?? {} : {}} adjustments={adjustments} schedule={workSchedule} editor={owner}
        onDecide={kind => openDay && setDecide({ kind, ds: openDay.ds })} onClose={() => setOpen(null)} />
      {decide && <LateExcusePopup key={`${decide.ds}-${decide.kind}`} kind={decide.kind} ds={decide.ds} owner={owner} onClose={() => setDecide(null)} />}
    </div>
  );
}
