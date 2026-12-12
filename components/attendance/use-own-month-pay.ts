"use client";

import { useEffect, useMemo, useState } from "react";
import { ATTENDANCE_CHANGED, loadOwnMonth, type DayRecord } from "@/lib/attendance-store";
import { hasAnyStamp, monthStats, payrollTotals } from "@/lib/attendance-view";
import { EMPTY_PAY, type PayContext } from "@/lib/excuse-payroll";
import { activeAllocations, onPayrollChanged } from "@/lib/payroll-store";
import { excusesOf, onRequestsChanged } from "@/lib/requests-store";
import { deductionsForEmployeeInMonth, onCRMChanged, type CRMDeduction } from "@/lib/crm-store";
import { offDaysInMonth, type WorkSchedule } from "@/lib/work-schedule";

/**
 * One person's own month as Attendance computes it (Phase 6e rule: every screen reads the same
 * functions): this device's records, manager adjustments, excuses and month-end allocations →
 * `monthStats` and `payrollTotals`. Used by Attendance › Month and the own profile.
 */
export function useOwnMonthPay(employeeId: string, employeeName: string, year: number, month: number, workSchedule: WorkSchedule | null) {
  const [records, setRecords] = useState<Record<number, DayRecord>>({});
  const [adjustments, setAdjustments] = useState<CRMDeduction[]>([]);
  const [payCtx, setPayCtx] = useState<PayContext>(EMPTY_PAY);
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

  const offDays = useMemo(() => (workSchedule ? offDaysInMonth(year, month, workSchedule) : new Set<number>()), [year, month, workSchedule]);
  // A month with no check-in on this device proves nothing about absence (a new phone, a cleared browser).
  const noRecords = !hasAnyStamp(records);
  const stats = useMemo(() => (workSchedule ? monthStats(records, year, month, offDays, workSchedule, undefined, undefined, payCtx) : null), [records, year, month, offDays, workSchedule, payCtx]);
  const pay = stats ? payrollTotals(adjustments, stats.delayDeductDays) : null;
  return { owner, records, adjustments, payCtx, offDays, noRecords, stats, pay };
}
