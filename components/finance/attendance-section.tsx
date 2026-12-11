"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Users } from "lucide-react";
import { getHolidayName, isDayOff, loadWorkSchedule, offDaysInMonth, deductionForDelay, deductionLabel, type WorkSchedule } from "@/lib/work-schedule";
import { deductionsForEmployeeInMonth, type CRMDeduction } from "@/lib/crm-store";
import { loadMonthRecords, type DayRecord } from "@/lib/attendance-store";
import {
  ATTENDANCE_CSV_HEADER as CSV_HEADER, attendanceCsvRows, clockLabel as clockFmt, dayStatus, delayMinutesFor as delayMinsForRecord,
  hoursWorked, monthStats, WEEKDAY_SHORT as DAY_NAMES,
} from "@/lib/attendance-view";
import { loadEmployees } from "@/lib/employees-store";
import { FinanceDayDetail } from "./day-detail";
import { EmployeesSummary } from "./employees-summary";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function buildCsvRows(employeeName: string, year: number, month: number, schedule: WorkSchedule): string[][] {
  return attendanceCsvRows(employeeName, loadMonthRecords(year, month), year, month, d => isDayOff(d, schedule), schedule);
}

function downloadCsv(filename: string, header: readonly string[], rows: string[][]) {
  const lines = [header, ...rows].map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([lines], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

// ── Attendance section ────────────────────────────────────────────────────────
export function AttendanceSection() {
  const today = new Date();
  // Live employee store (includes people added in HR), not the static seed list.
  const [employees] = useState(() => loadEmployees());
  const [selectedEmp, setSelectedEmp] = useState(employees[0]?.name ?? "");
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [monthRecords, setMonthRecords] = useState<Record<number, DayRecord>>({});
  const [schedule, setSchedule] = useState<WorkSchedule | null>(null);
  const [crmDeductions, setCrmDeductions] = useState<CRMDeduction[]>([]);
  const [ready, setReady] = useState(false);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  useEffect(() => {
    setSchedule(loadWorkSchedule());
    setMonthRecords(loadMonthRecords(viewYear, viewMonth));
    const emp = employees.find(e => e.name === selectedEmp);
    setCrmDeductions(emp ? deductionsForEmployeeInMonth(emp.id, viewYear, viewMonth) : []);
    setReady(true);
  }, [viewYear, viewMonth, selectedEmp, employees]);

  function prevMonth() {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11); }
    else setViewMonth(m => m - 1);
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0); }
    else setViewMonth(m => m + 1);
  }
  const isCurrentMonth = viewYear === today.getFullYear() && viewMonth === today.getMonth();

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun
  const offDays = useMemo(() => schedule ? offDaysInMonth(viewYear, viewMonth, schedule) : new Set<number>(), [schedule, viewYear, viewMonth]);

  const stats = useMemo(() => {
    if (!schedule) return { present: 0, late: 0, absent: 0, lateMinTotal: 0, hoursTotal: 0, delayDeductDays: 0 };
    return monthStats(monthRecords, viewYear, viewMonth, offDays, schedule, today);
  }, [monthRecords, viewYear, viewMonth, today, offDays, schedule]);

  function handleExportSingle() {
    if (!schedule) return;
    const rows = buildCsvRows(selectedEmp, viewYear, viewMonth, schedule);
    downloadCsv(`attendance-${selectedEmp.replace(/ /g, "-")}-${viewYear}-${String(viewMonth + 1).padStart(2, "0")}.csv`, CSV_HEADER, rows);
  }
  function handleExportAll() {
    if (!schedule) return;
    const allRows: string[][] = [];
    employees.forEach(emp => { allRows.push(...buildCsvRows(emp.name, viewYear, viewMonth, schedule)); });
    downloadCsv(`attendance-all-${viewYear}-${String(viewMonth + 1).padStart(2, "0")}.csv`, CSV_HEADER, allRows);
  }

  return (
    <div className="space-y-6">
      {/* Demo notice */}
      <div className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-25 px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
        <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-amber-400" />
        <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
          <b className="text-slate-700 dark:text-slate-300">Prototype mode.</b> Attendance records are stored per-browser. Demo data exists for Ahmed Khalil. All other employees will show empty records until real check-ins are recorded.
        </p>
      </div>

      {/* Controls row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-500" />
            <select
              value={selectedEmp}
              onChange={e => setSelectedEmp(e.target.value)}
              className="rounded-xl border border-brand-100 bg-white px-4 py-2 text-sm font-medium dark:border-slate-700 dark:bg-slate-900"
            >
              {employees.map(emp => (
                <option key={emp.id} value={emp.name}>{emp.name} — {emp.role}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1 rounded-2xl border border-brand-100 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <button onClick={prevMonth} className="rounded-xl p-2 text-slate-500 transition hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-slate-800" aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-36 text-center text-sm font-semibold text-slate-900 dark:text-white">{MONTH_NAMES[viewMonth]} {viewYear}</span>
            <button onClick={nextMonth} disabled={isCurrentMonth} className="rounded-xl p-2 text-slate-500 transition hover:bg-brand-50 hover:text-brand-700 disabled:opacity-30 dark:hover:bg-slate-800" aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={handleExportSingle}
            className="inline-flex items-center gap-2 rounded-xl border border-brand-100 bg-white px-4 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-50 dark:border-slate-700 dark:bg-slate-900 dark:text-brand-300">
            <Download className="h-4 w-4" />Export this employee
          </button>
          <button onClick={handleExportAll}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-800">
            <Download className="h-4 w-4" />Export all employees
          </button>
        </div>
      </div>

      {/* Stats */}
      {ready && (() => {
        const crmDeductTotal = crmDeductions.filter(d => (d.kind ?? "deduction") === "deduction").reduce((s, d) => s + d.deductionDays, 0);
        const crmBonusTotal = crmDeductions.filter(d => d.kind === "bonus").reduce((s, d) => s + d.deductionDays, 0);
        const rawDeduct = +(crmDeductTotal + stats.delayDeductDays).toFixed(2);
        const net = +(rawDeduct - crmBonusTotal).toFixed(2);
        return (
          <div className="space-y-3">
            {/* Row 1 — attendance */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Days Present", value: String(stats.present), color: "text-emerald-600", sub: "checked in" },
                { label: "Days Late", value: String(stats.late), color: "text-amber-600", sub: stats.late > 0 ? `${Math.round(stats.lateMinTotal / stats.late)} min avg` : "no delays" },
                { label: "Days Absent", value: String(stats.absent), color: "text-rose-600", sub: "no record" },
                { label: "Total Hours", value: stats.hoursTotal.toFixed(1), color: "text-slate-950 dark:text-white", sub: "hours worked" },
              ].map(({ label, value, color, sub }) => (
                <div key={label} className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                  <p className={`mt-2 text-2xl font-semibold ${color}`}>{value}</p>
                  <p className="text-xs text-slate-400">{sub}</p>
                </div>
              ))}
            </div>
            {/* Row 2 — payroll adjustments */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className={`rounded-2xl border p-5 ${rawDeduct > 0 ? "border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30" : "border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Deductions</p>
                <p className={`mt-2 text-2xl font-semibold ${rawDeduct > 0 ? "text-rose-600" : "text-slate-400"}`}>
                  {rawDeduct > 0 ? `−${rawDeduct}d` : "—"}
                </p>
                <p className="text-xs text-slate-400">
                  {crmDeductTotal > 0 && `${crmDeductTotal}d mgmt`}
                  {crmDeductTotal > 0 && stats.delayDeductDays > 0 && " + "}
                  {stats.delayDeductDays > 0 && `${stats.delayDeductDays.toFixed(2)}d late`}
                  {rawDeduct === 0 && "none this month"}
                </p>
              </div>
              <div className={`rounded-2xl border p-5 ${crmBonusTotal > 0 ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30" : "border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Bonuses</p>
                <p className={`mt-2 text-2xl font-semibold ${crmBonusTotal > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400"}`}>
                  {crmBonusTotal > 0 ? `+${crmBonusTotal}d` : "—"}
                </p>
                <p className="text-xs text-slate-400">{crmBonusTotal > 0 ? "this month" : "none this month"}</p>
              </div>
              <div className={`rounded-2xl border p-5 ${net > 0 ? "border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30" : net < 0 ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30" : "border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Net balance</p>
                <p className={`mt-2 text-2xl font-semibold ${net > 0 ? "text-rose-600" : net < 0 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400"}`}>
                  {net > 0 ? `−${net}d` : net < 0 ? `+${Math.abs(net)}d` : "0"}
                </p>
                <p className="text-xs text-slate-400">
                  {net === 0 && rawDeduct === 0 && "no adjustments"}
                  {net === 0 && rawDeduct > 0 && "bonuses offset deductions"}
                  {net > 0 && `after ${crmBonusTotal > 0 ? `${crmBonusTotal}d bonus` : "no bonus"}`}
                  {net < 0 && "net positive this month"}
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Calendar */}
      {ready && (
        <div className="rounded-2xl border border-brand-100 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-950 dark:text-white">{selectedEmp}</h2>
            <div className="flex gap-3 text-xs text-slate-500">
              <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-sm bg-emerald-100 dark:bg-emerald-950" />Present</span>
              <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-sm bg-amber-100 dark:bg-amber-950" />Late</span>
              <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-sm bg-rose-100 dark:bg-rose-950" />Absent</span>
              <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-sm bg-slate-100 dark:bg-slate-700" />Weekend</span>
            </div>
          </div>

          {/* Day headers */}
          <div className="grid grid-cols-7 gap-1.5 mb-1.5">
            {DAY_NAMES.map(d => (
              <div key={d} className="text-center text-xs font-semibold text-slate-500 py-1">{d}</div>
            ))}
          </div>

          {/* Calendar grid */}
          <div className="grid grid-cols-7 gap-1.5">
            {/* Empty cells before first day */}
            {Array.from({ length: firstDayOfWeek }, (_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const dayNum = i + 1;
              const r = monthRecords[dayNum] ?? {};
              const ds = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
              const isFuture = new Date(ds) > today;
              const isWorkday = !offDays.has(dayNum);
              const isToday = isCurrentMonth && dayNum === today.getDate();
              const delay = schedule ? delayMinsForRecord(r, schedule) : 0;
              const deduct = delay > 0 && schedule ? deductionForDelay(delay, schedule) : 0;
              const status = schedule ? dayStatus(r, isWorkday, isFuture, schedule) : "future";
              const hrs = hoursWorked(r);

              const bg =
                status === "weekend" ? "bg-slate-50 dark:bg-slate-800/60" :
                status === "future" ? "bg-white dark:bg-slate-900" :
                status === "late" ? "bg-amber-50 dark:bg-amber-950/30" :
                status === "present" ? "bg-emerald-50 dark:bg-emerald-950/30" :
                "bg-rose-50 dark:bg-rose-950/30";

              const numColor =
                status === "weekend" ? "text-slate-400" :
                status === "late" ? "text-amber-800 dark:text-amber-200" :
                status === "present" ? "text-emerald-800 dark:text-emerald-200" :
                status === "absent" ? "text-rose-800 dark:text-rose-200" :
                "text-slate-700 dark:text-slate-300";

              const crmDeductDay = crmDeductions.filter(d => d.date === ds && (d.kind ?? "deduction") === "deduction");
              const crmBonusDay = crmDeductions.filter(d => d.date === ds && d.kind === "bonus");
              const crmDays = crmDeductDay.reduce((s, d) => s + d.deductionDays, 0);
              const bonusDays = crmBonusDay.reduce((s, d) => s + d.deductionDays, 0);

              const holidayName = !isWorkday && schedule ? getHolidayName(ds, schedule) : null;
              const hasDetail = delay > 0 || crmDeductDay.length > 0 || crmBonusDay.length > 0;
              return (
                <div key={dayNum}
                  onClick={() => hasDetail && setSelectedDay(dayNum)}
                  className={`${bg} rounded-xl border ${isToday ? "border-brand-700 dark:border-brand-300" : "border-brand-100 dark:border-slate-700"} p-2 min-h-[90px] flex flex-col gap-0.5 ${hasDetail ? "cursor-pointer hover:ring-2 hover:ring-brand-700/40 transition" : ""}`}>
                  <span className={`text-xs font-semibold ${numColor} ${isToday ? "flex h-5 w-5 items-center justify-center rounded-full bg-brand-700 text-white dark:bg-brand-300 dark:text-slate-900" : ""}`}>
                    {dayNum}
                  </span>
                  {holidayName && (
                    <span className="mt-0.5 inline-block rounded-md bg-teal-100 dark:bg-teal-900/40 px-1 py-0.5 text-[9px] font-semibold leading-tight text-teal-700 dark:text-teal-300 truncate max-w-full" title={holidayName}>{holidayName}</span>
                  )}
                  {delay > 0 && (
                    <span className="mt-0.5 inline-block rounded px-1 py-0.5 text-[10px] font-semibold bg-amber-200 text-amber-900 dark:bg-amber-900 dark:text-amber-100 leading-tight">
                      +{delay}m{deduct > 0 ? ` · ${deductionLabel(deduct)}` : ""}
                    </span>
                  )}
                  {crmDays > 0 && (
                    <span className="mt-0.5 inline-block rounded px-1 py-0.5 text-[10px] font-semibold bg-red-200 text-red-900 dark:bg-red-900 dark:text-red-100 leading-tight">
                      −{crmDays}d
                    </span>
                  )}
                  {bonusDays > 0 && (
                    <span className="mt-0.5 inline-block rounded px-1 py-0.5 text-[10px] font-semibold bg-emerald-200 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100 leading-tight">
                      +{bonusDays}d
                    </span>
                  )}
                  {r.checkIn && (
                    <span className={`text-[10px] leading-tight ${numColor}`}>
                      {clockFmt(r.checkIn.at)}{r.checkOut ? ` → ${clockFmt(r.checkOut.at)}` : ""}
                    </span>
                  )}
                  {hrs > 0 && (
                    <span className="text-[10px] leading-tight text-slate-500">{hrs.toFixed(1)}h</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}


      {selectedDay !== null && schedule && (
        <FinanceDayDetail viewYear={viewYear} viewMonth={viewMonth} selectedDay={selectedDay} selectedEmp={selectedEmp} schedule={schedule} crmDeductions={crmDeductions} setSelectedDay={setSelectedDay} />
      )}

      {/* Summary table of all employees */}
      <EmployeesSummary employees={employees} viewYear={viewYear} viewMonth={viewMonth} offDays={offDays} schedule={schedule} selectedEmp={selectedEmp} setSelectedEmp={setSelectedEmp} />
    </div>
  );
}
