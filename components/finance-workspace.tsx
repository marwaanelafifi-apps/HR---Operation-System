"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Package, Users } from "lucide-react";
import { loadRequests, onSuppliesChanged, supplyExpenses } from "@/lib/office-supplies-store";
import { calcDelayMinutes, deductionForDelay, deductionLabel, getHolidayName, isDayOff, loadWorkSchedule, offDaysInMonth, type WorkSchedule } from "@/lib/work-schedule";
import { deductionsForEmployeeInMonth, type CRMDeduction } from "@/lib/crm-store";
import { useIdentity } from "@/components/identity-context";
import { hasPermission } from "@/lib/permissions-store";
import { loadMonthRecords, readAttendanceRecord, type DayRecord } from "@/lib/attendance-store";



import { localDateISO } from "@/lib/format";
import { loadEmployees } from "@/lib/employees-store";
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const clockFmt = (iso: string) => new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));
function delayMinsForRecord(record: DayRecord, schedule: WorkSchedule): number {
  if (!record.checkIn) return 0;
  return calcDelayMinutes(record.checkIn.at, schedule);
}
function hoursWorked(record: DayRecord): number {
  if (!record.checkIn || !record.checkOut) return 0;
  return (new Date(record.checkOut.at).getTime() - new Date(record.checkIn.at).getTime()) / 3600000;
}
function dayStatus(record: DayRecord, isWorkday: boolean, isFuture: boolean, schedule: WorkSchedule): "present" | "late" | "absent" | "weekend" | "future" {
  if (!isWorkday) return "weekend";
  if (isFuture) return "future";
  if (!record.checkIn) return "absent";
  if (delayMinsForRecord(record, schedule) > 0) return "late";
  return "present";
}

// ── CSV helpers ───────────────────────────────────────────────────────────────
function buildCsvRows(employeeName: string, year: number, month: number, schedule: WorkSchedule): string[][] {
  const records = loadMonthRecords(year, month);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  const rows: string[][] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const r = records[d] ?? {};
    const isWorkday = !isDayOff(new Date(ds), schedule);
    const isFuture = new Date(ds) > today;
    const delay = delayMinsForRecord(r, schedule);
    const hrs = hoursWorked(r);
    const status = dayStatus(r, isWorkday, isFuture, schedule);
    const deduct = delay > 0 ? deductionForDelay(delay, schedule) : 0;
    rows.push([
      employeeName,
      ds,
      DAY_NAMES[new Date(ds).getDay()],
      r.checkIn ? clockFmt(r.checkIn.at) : "",
      r.checkOut ? clockFmt(r.checkOut.at) : "",
      hrs > 0 ? hrs.toFixed(2) : "",
      delay > 0 ? String(delay) : "",
      deduct > 0 ? deductionLabel(deduct) : "",
      status === "weekend" ? "Weekend" : status === "future" ? "" : status.charAt(0).toUpperCase() + status.slice(1),
    ]);
  }
  return rows;
}

function downloadCsv(filename: string, header: string[], rows: string[][]) {
  const lines = [header, ...rows].map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([lines], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

const CSV_HEADER = ["Employee", "Date", "Day", "Check-In", "Check-Out", "Hours Worked", "Delay (min)", "Deduction", "Status"];

// ── Attendance section ────────────────────────────────────────────────────────
function AttendanceSection() {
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
    return Object.entries(monthRecords).reduce((acc, [dayStr, r]) => {
      const d = parseInt(dayStr, 10);
      const isWorkday = !offDays.has(d);
      const ds = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const isFuture = new Date(ds) > today;
      if (isFuture) return acc;
      if (r.checkIn) {
        acc.present++;
        const dm = delayMinsForRecord(r, schedule);
        if (dm > 0 && isWorkday) {
          acc.late++;
          acc.lateMinTotal += dm;
          acc.delayDeductDays += deductionForDelay(dm, schedule);
        }
      } else if (isWorkday) {
        acc.absent++;
      }
      acc.hoursTotal += hoursWorked(r);
      return acc;
    }, { present: 0, late: 0, absent: 0, lateMinTotal: 0, hoursTotal: 0, delayDeductDays: 0 });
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
      <div className="flex items-start gap-3 rounded-2xl border border-[#DCE9E6] bg-[#F5F8F7] px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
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
              className="rounded-xl border border-[#DCE9E6] bg-white px-4 py-2 text-sm font-medium dark:border-slate-700 dark:bg-slate-900"
            >
              {employees.map(emp => (
                <option key={emp.id} value={emp.name}>{emp.name} — {emp.role}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1 rounded-2xl border border-[#DCE9E6] bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <button onClick={prevMonth} className="rounded-xl p-2 text-slate-500 transition hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:hover:bg-slate-800" aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-36 text-center text-sm font-semibold text-slate-900 dark:text-white">{MONTH_NAMES[viewMonth]} {viewYear}</span>
            <button onClick={nextMonth} disabled={isCurrentMonth} className="rounded-xl p-2 text-slate-500 transition hover:bg-[#E8F3F1] hover:text-[#0B4F4B] disabled:opacity-30 dark:hover:bg-slate-800" aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={handleExportSingle}
            className="inline-flex items-center gap-2 rounded-xl border border-[#DCE9E6] bg-white px-4 py-2 text-sm font-semibold text-[#0B4F4B] transition hover:bg-[#E8F3F1] dark:border-slate-700 dark:bg-slate-900 dark:text-[#8FD4C6]">
            <Download className="h-4 w-4" />Export this employee
          </button>
          <button onClick={handleExportAll}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B4F4B] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#063C39]">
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
                <div key={label} className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                  <p className={`mt-2 text-2xl font-semibold ${color}`}>{value}</p>
                  <p className="text-xs text-slate-400">{sub}</p>
                </div>
              ))}
            </div>
            {/* Row 2 — payroll adjustments */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className={`rounded-2xl border p-5 ${rawDeduct > 0 ? "border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30" : "border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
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
              <div className={`rounded-2xl border p-5 ${crmBonusTotal > 0 ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30" : "border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Bonuses</p>
                <p className={`mt-2 text-2xl font-semibold ${crmBonusTotal > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400"}`}>
                  {crmBonusTotal > 0 ? `+${crmBonusTotal}d` : "—"}
                </p>
                <p className="text-xs text-slate-400">{crmBonusTotal > 0 ? "this month" : "none this month"}</p>
              </div>
              <div className={`rounded-2xl border p-5 ${net > 0 ? "border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30" : net < 0 ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30" : "border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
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
        <div className="rounded-2xl border border-[#DCE9E6] bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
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
                  className={`${bg} rounded-xl border ${isToday ? "border-[#0B4F4B] dark:border-[#8FD4C6]" : "border-[#DCE9E6] dark:border-slate-700"} p-2 min-h-[90px] flex flex-col gap-0.5 ${hasDetail ? "cursor-pointer hover:ring-2 hover:ring-[#0B4F4B]/40 transition" : ""}`}>
                  <span className={`text-xs font-semibold ${numColor} ${isToday ? "flex h-5 w-5 items-center justify-center rounded-full bg-[#0B4F4B] text-white dark:bg-[#8FD4C6] dark:text-slate-900" : ""}`}>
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

      {/* ── Day detail modal ── */}
      {selectedDay !== null && schedule && (() => {
        const dayNum = selectedDay;
        const ds = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
        // Read fresh from localStorage so the note is always current
        const r = readAttendanceRecord(ds);
        const delay = delayMinsForRecord(r, schedule);
        const deduct = delay > 0 ? deductionForDelay(delay, schedule) : 0;
        const crmDeductDay = crmDeductions.filter(d => d.date === ds && (d.kind ?? "deduction") === "deduction");
        const crmBonusDay = crmDeductions.filter(d => d.date === ds && d.kind === "bonus");
        return (
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setSelectedDay(null)}>
            <div className="w-full max-w-xs rounded-2xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{new Date(viewYear, viewMonth, dayNum).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
                  <p className="text-xs text-slate-500">{selectedEmp}</p>
                </div>
                <button onClick={() => setSelectedDay(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition">✕</button>
              </div>
              <div className="px-5 py-4 space-y-3 text-sm">
                {delay > 0 && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-4 py-3 space-y-1">
                    <p className="font-semibold text-amber-800 dark:text-amber-200">Late arrival · +{delay} min{deduct > 0 ? ` · ${deductionLabel(deduct)} deduction` : ""}</p>
                    {r.checkIn && <p className="text-xs text-amber-700 dark:text-amber-300">Checked in at {clockFmt(r.checkIn.at)}</p>}
                    <div className="mt-1 border-t border-amber-200 dark:border-amber-800 pt-1">
                      <p className="text-xs text-amber-900 dark:text-amber-100">
                        {r.deductionNote ? `Reason: ${r.deductionNote}` : <span className="italic text-slate-400">No reason added</span>}
                      </p>
                    </div>
                  </div>
                )}
                {r.checkOut && (() => {
                  const em = r.checkOut ? Math.max(0, (() => { const co = new Date(r.checkOut!.at); const cfg = schedule.days[co.getDay()]; if (!cfg || cfg.isOff) return 0; return cfg.endHour * 60 + cfg.endMinute - (co.getHours() * 60 + co.getMinutes()); })()) : 0;
                  return em > 0 ? (
                    <div className="rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 px-4 py-3 space-y-1">
                      <p className="font-semibold text-blue-800 dark:text-blue-200">Early departure · -{em} min</p>
                      <p className="text-xs text-blue-700 dark:text-blue-300">Checked out at {clockFmt(r.checkOut!.at)}</p>
                      <div className="mt-1 border-t border-blue-200 dark:border-blue-800 pt-1">
                        <p className="text-xs text-blue-900 dark:text-blue-100">
                          {r.earlyNote ? `Reason: ${r.earlyNote}` : <span className="italic text-slate-400">No reason added</span>}
                        </p>
                      </div>
                    </div>
                  ) : null;
                })()}
                {crmDeductDay.map(d => (
                  <div key={d.id} className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 px-4 py-3 space-y-1">
                    <p className="font-semibold text-rose-800 dark:text-rose-200">Manager deduction · -{d.deductionDays}d</p>
                    {d.reason && <p className="text-xs text-rose-700 dark:text-rose-300">Note: {d.reason}</p>}
                  </div>
                ))}
                {crmBonusDay.map(b => (
                  <div key={b.id} className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-4 py-3 space-y-1">
                    <p className="font-semibold text-emerald-800 dark:text-emerald-200">Bonus · +{b.deductionDays}d</p>
                    {b.reason && <p className="text-xs text-emerald-700 dark:text-emerald-300">Note: {b.reason}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Summary table of all employees */}
      <div className="rounded-2xl border border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-[#DCE9E6] px-6 py-4 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-950 dark:text-white">All employees — {MONTH_NAMES[viewMonth]} {viewYear}</h2>
          <p className="text-xs text-slate-500 mt-0.5">Summary per employee for the selected month.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#DCE9E6] dark:border-slate-800">
                {["Employee", "Role", "Present", "Late", "Absent", "Hours", "Bonus", "Net balance"].map(h => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
              {employees.map(emp => {
                const empRecords = loadMonthRecords(viewYear, viewMonth);
                const empCRMDeductions = deductionsForEmployeeInMonth(emp.id, viewYear, viewMonth);
                const s = Object.entries(empRecords).reduce((acc, [dayStr, r]) => {
                  const d = parseInt(dayStr, 10);
                  const ds = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
                  if (new Date(ds) > today) return acc;
                  const isWorkday = !offDays.has(d);
                  const dm = schedule ? delayMinsForRecord(r, schedule) : 0;
                  if (r.checkIn) {
                    acc.present++;
                    if (dm > 0 && isWorkday) { acc.late++; acc.delayDeduct += schedule ? deductionForDelay(dm, schedule) : 0; }
                    acc.hours += hoursWorked(r);
                  } else if (isWorkday) acc.absent++;
                  return acc;
                }, { present: 0, late: 0, absent: 0, hours: 0, delayDeduct: 0 });
                const crmDeductTotal = empCRMDeductions.filter(d => (d.kind ?? "deduction") === "deduction").reduce((sum, d) => sum + d.deductionDays, 0);
                const crmBonusTotal = empCRMDeductions.filter(d => d.kind === "bonus").reduce((sum, d) => sum + d.deductionDays, 0);
                const totalDeduct = +(s.delayDeduct + crmDeductTotal).toFixed(2);
                const netBalance = +(totalDeduct - crmBonusTotal).toFixed(2);
                const isSelected = emp.name === selectedEmp;
                return (
                  <tr key={emp.id}
                    className={`cursor-pointer transition hover:bg-[#F5F8F7] dark:hover:bg-slate-800/60 ${isSelected ? "bg-[#E8F3F1] dark:bg-[#133E3C]/30" : ""}`}
                    onClick={() => setSelectedEmp(emp.name)}>
                    <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">{emp.name}</td>
                    <td className="px-5 py-3 text-slate-500">{emp.role}</td>
                    <td className="px-5 py-3"><span className={`font-semibold ${s.present > 0 ? "text-emerald-600" : "text-slate-400"}`}>{s.present}</span></td>
                    <td className="px-5 py-3"><span className={`font-semibold ${s.late > 0 ? "text-amber-600" : "text-slate-400"}`}>{s.late}</span></td>
                    <td className="px-5 py-3"><span className={`font-semibold ${s.absent > 0 ? "text-rose-600" : "text-slate-400"}`}>{s.absent}</span></td>
                    <td className="px-5 py-3 text-slate-700 dark:text-slate-300">{s.hours > 0 ? `${s.hours.toFixed(1)}h` : "—"}</td>
                    <td className="px-5 py-3"><span className={`font-semibold ${crmBonusTotal > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400"}`}>{crmBonusTotal > 0 ? `+${crmBonusTotal}d` : "—"}</span></td>
                    <td className="px-5 py-3"><span className={`font-semibold ${netBalance > 0 ? "text-rose-600" : netBalance < 0 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400"}`}>{netBalance > 0 ? `−${netBalance}d` : netBalance < 0 ? `+${Math.abs(netBalance)}d` : "—"}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── Office Supplies Expenses ──────────────────────────────────────────────────
function SuppliesExpenseSection() {
  const now = new Date();
  const [, setTick] = useState(0);

  useEffect(() => {
    return onSuppliesChanged(() => setTick(t => t + 1));
  }, []);

  const y = now.getFullYear();
  const m = now.getMonth();

  // Day range
  const todayISO = localDateISO(now);
  // Month range
  const monthStart = `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const monthEnd = `${y}-${String(m + 1).padStart(2, "0")}-${String(new Date(y, m + 1, 0).getDate()).padStart(2, "0")}`;
  // Quarter range
  const qIdx = Math.floor(m / 3);
  const qStart = `${y}-${String(qIdx * 3 + 1).padStart(2, "0")}-01`;
  const qEndMonth = qIdx * 3 + 3;
  const qEnd = `${y}-${String(qEndMonth).padStart(2, "0")}-${String(new Date(y, qEndMonth, 0).getDate()).padStart(2, "0")}`;
  // Year range
  const yearStart = `${y}-01-01`;
  const yearEnd = `${y}-12-31`;

  const tiles = [
    { label: "Today", value: supplyExpenses(todayISO, todayISO) },
    { label: `${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][m]} ${y}`, value: supplyExpenses(monthStart, monthEnd) },
    { label: `Q${qIdx + 1} ${y}`, value: supplyExpenses(qStart, qEnd) },
    { label: `Year ${y}`, value: supplyExpenses(yearStart, yearEnd) },
  ];

  const recentDone = loadRequests().filter(r => r.status === "Done" && r.cost != null).slice(0, 5);

  return (
    <div className="rounded-2xl border border-[#DCE9E6] dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="p-5 space-y-5">
        {/* Period tiles */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tiles.map(({ label, value }) => (
            <div key={label} className="rounded-xl border border-[#DCE9E6] dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-4 py-3">
              <p className="text-xs font-semibold text-slate-400 dark:text-slate-500">{label}</p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                {value > 0 ? value.toLocaleString() : "—"}
                {value > 0 && <span className="ml-1 text-xs font-semibold text-slate-400">EGP</span>}
              </p>
            </div>
          ))}
        </div>
        {/* Recent fulfilled */}
        {recentDone.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Recent fulfilled requests</p>
            <div className="divide-y divide-[#DCE9E6] dark:divide-slate-700 rounded-xl border border-[#DCE9E6] dark:border-slate-700 overflow-hidden">
              {recentDone.map(r => (
                <div key={r.id} className="flex items-center justify-between px-4 py-2.5 bg-white dark:bg-slate-900">
                  <div>
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">{r.employeeName}</span>
                    <span className="ml-2 text-xs text-slate-400">{r.items.map(i => i.name).join(", ")}</span>
                  </div>
                  <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">{r.cost!.toLocaleString()} EGP</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {recentDone.length === 0 && (
          <p className="text-sm text-slate-400 text-center py-4">No fulfilled supply requests with costs yet.</p>
        )}
      </div>
    </div>
  );
}

// ── Tab definitions ──────────────────────────────────────────────────────────
type FinanceView = "attendance" | "supplies";

const FINANCE_TABS: { key: FinanceView; label: string; icon: typeof Users }[] = [
  { key: "attendance", label: "Employees Attendance", icon: Users },
  { key: "supplies",   label: "Office Supplies Expenses", icon: Package },
];

// ── Root component ────────────────────────────────────────────────────────────
export function FinanceWorkspace() {
  const { employeeRole } = useIdentity();
  // Team attendance is behind the Admin › Roles switch "View team attendance".
  const visibleTabs = FINANCE_TABS.filter(t => t.key !== "attendance" || hasPermission(employeeRole, "view_team_attendance"));
  const [requested, setTab] = useState<FinanceView>("attendance");
  const tab: FinanceView = visibleTabs.some(t => t.key === requested) ? requested : visibleTabs[0].key;

  return (
    <div className="space-y-6 pb-8">
      {/* Tab strip */}
      <div className="flex gap-2">
        {visibleTabs.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              tab === key
                ? "bg-[#0B4F4B] text-white shadow-sm"
                : "border border-[#DCE9E6] text-slate-500 hover:border-[#0B4F4B] hover:text-[#0B4F4B] dark:border-slate-700 dark:text-slate-400"
            }`}>
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Content */}
      {tab === "attendance" && <AttendanceSection />}
      {tab === "supplies" && <SuppliesExpenseSection />}
    </div>
  );
}
