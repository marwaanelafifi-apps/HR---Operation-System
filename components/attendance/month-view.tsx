"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { readAttendanceRecord, writeAttendanceRecord, type DayRecord } from "@/lib/attendance-store";
import { clockLabel as clock } from "@/lib/attendance-view";
import type { CRMDeduction } from "@/lib/crm-store";
import { calcDelayMinutes, calcEarlyMinutes, deductionForDelay, deductionLabel, getHolidayName, offDaysInMonth, type WorkSchedule } from "@/lib/work-schedule";

const colorMap = {
  amber: { bg: "bg-amber-50 dark:bg-amber-950/30", border: "border-amber-200 dark:border-amber-800", title: "text-amber-800 dark:text-amber-200", sub: "text-amber-700 dark:text-amber-300", note: "text-amber-900 dark:text-amber-100", div: "border-amber-200 dark:border-amber-800", btn: "text-amber-600 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-200" },
  blue:  { bg: "bg-blue-50 dark:bg-blue-950/30",   border: "border-blue-200 dark:border-blue-800",   title: "text-blue-800 dark:text-blue-200",   sub: "text-blue-700 dark:text-blue-300",   note: "text-blue-900 dark:text-blue-100",   div: "border-blue-200 dark:border-blue-800",   btn: "text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-200"   },
};

function DayNoteCard({ color, title, sub, note, noteKey, dateStr }: { color: "amber" | "blue"; title: string; sub?: string; note?: string; noteKey: "deductionNote" | "earlyNote"; dateStr: string }) {
  const c = colorMap[color];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note ?? "");
  // Keep draft in sync when note prop changes (e.g. parent re-reads)
  useEffect(() => { if (!editing) setDraft(note ?? ""); }, [note, editing]);
  function save() {
    const rec = readAttendanceRecord(dateStr);
    writeAttendanceRecord({ ...rec, [noteKey]: draft.trim() }, dateStr);
    setEditing(false);
  }
  return (
    <div className={`rounded-xl ${c.bg} border ${c.border} px-4 py-3 space-y-1`}>
      <p className={`font-semibold ${c.title}`}>{title}</p>
      {sub && <p className={`text-xs ${c.sub}`}>{sub}</p>}
      {editing ? (
        <div className="mt-2 space-y-2">
          <textarea
            rows={2}
            autoFocus
            value={draft}
            onChange={e => setDraft(e.target.value)}
            placeholder="Enter reason…"
            className="w-full resize-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 outline-none focus:border-amber-400"
          />
          <div className="flex gap-2">
            <button onClick={save} className="rounded-lg bg-brand-700 px-3 py-1 text-xs font-semibold text-white hover:bg-brand-800">Save</button>
            <button onClick={() => { setDraft(note ?? ""); setEditing(false); }} className="text-xs text-slate-500 hover:text-slate-700">Cancel</button>
          </div>
        </div>
      ) : (
        <div className={`mt-1 border-t ${c.div} pt-1 flex items-start justify-between gap-2`}>
          <p className={`text-xs ${c.note}`}>{note ? `Reason: ${note}` : <span className="italic text-slate-400">No reason added</span>}</p>
          <button onClick={() => { setDraft(note ?? ""); setEditing(true); }} className={`shrink-0 text-xs underline underline-offset-2 ${c.btn}`}>Edit</button>
        </div>
      )}
    </div>
  );
}

export function MonthView({ monthRecords, workSchedule, crmDeductions = [] }: { monthRecords: Record<number, DayRecord>; workSchedule: WorkSchedule; crmDeductions?: CRMDeduction[] }) {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const offDays = offDaysInMonth(year, month, workSchedule);

  const stats = Object.entries(monthRecords).reduce((acc, [dayStr, record]) => {
    const dayNum = parseInt(dayStr, 10);
    const isWorkday = !offDays.has(dayNum);

    if (record.checkIn) {
      acc.daysPresent++;
      if (isWorkday) {
        const dm = calcDelayMinutes(record.checkIn.at, workSchedule);
        if (dm > 0) { acc.lateDays++; acc.totalLateMinutes += dm; }
      }
    }
    if (record.checkIn && record.checkOut) {
      acc.totalMinutes += Math.round((new Date(record.checkOut.at).getTime() - new Date(record.checkIn.at).getTime()) / 60000);
    }
    return acc;
  }, { daysPresent: 0, lateDays: 0, totalLateMinutes: 0, totalMinutes: 0 });

  const absenceDays = Array.from({ length: daysInMonth }, (_, i) => i + 1).filter(d => !offDays.has(d) && !monthRecords[d]?.checkIn);
  const totalCRMDeductionDays = crmDeductions.filter(d => (d.kind ?? "deduction") === "deduction").reduce((s, d) => s + d.deductionDays, 0);
  const totalCRMBonusDays = crmDeductions.filter(d => d.kind === "bonus").reduce((s, d) => s + d.deductionDays, 0);
  const totalDelayDeductionDays = Object.entries(monthRecords).reduce((acc, [dayStr, rec]) => {
    const dayNum = parseInt(dayStr, 10);
    if (!rec?.checkIn || offDays.has(dayNum)) return acc;
    const dm = calcDelayMinutes(rec.checkIn.at, workSchedule);
    return dm > 0 ? acc + deductionForDelay(dm, workSchedule) : acc;
  }, 0);
  const rawDeductionDays = +(totalCRMDeductionDays + totalDelayDeductionDays).toFixed(2);
  const netDays = +(rawDeductionDays - totalCRMBonusDays).toFixed(2);

  return (
    <div className="space-y-6">
      {/* Row 1 — attendance stats */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Days present</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-600">{stats.daysPresent}</p>
          <p className="text-xs text-slate-400">of {daysInMonth} days</p>
        </div>
        <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Days late</p>
          <p className="mt-2 text-2xl font-semibold text-amber-600">{stats.lateDays}</p>
          <p className="text-xs text-slate-400">{stats.totalLateMinutes > 0 ? `${Math.floor(stats.totalLateMinutes / stats.lateDays)}` : "0"} min avg</p>
        </div>
        <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Days absent</p>
          <p className="mt-2 text-2xl font-semibold text-rose-600">{absenceDays.length}</p>
          <p className="text-xs text-slate-400">without record</p>
        </div>
        <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total hours</p>
          <p className="mt-2 text-2xl font-semibold text-slate-950 dark:text-white">{Math.floor(stats.totalMinutes / 60)}</p>
          <p className="text-xs text-slate-400">{stats.daysPresent > 0 ? (stats.totalMinutes / stats.daysPresent / 60).toFixed(1) : "0"} avg / day</p>
        </div>
      </div>

      {/* Row 2 — payroll adjustments */}
      <div className="grid gap-3 sm:grid-cols-3">
        {/* Deductions */}
        <div className={`rounded-2xl border p-5 ${rawDeductionDays > 0 ? "border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30" : "border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Deductions</p>
          <p className={`mt-2 text-2xl font-semibold ${rawDeductionDays > 0 ? "text-rose-600" : "text-slate-400"}`}>
            {rawDeductionDays > 0 ? `-${rawDeductionDays}d` : "—"}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            {totalCRMDeductionDays > 0 && `${totalCRMDeductionDays}d mgmt`}
            {totalCRMDeductionDays > 0 && totalDelayDeductionDays > 0 && " + "}
            {totalDelayDeductionDays > 0 && `${totalDelayDeductionDays.toFixed(2)}d late`}
            {rawDeductionDays === 0 && "none this month"}
          </p>
        </div>

        {/* Bonuses */}
        <div className={`rounded-2xl border p-5 ${totalCRMBonusDays > 0 ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30" : "border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Bonuses</p>
          <p className={`mt-2 text-2xl font-semibold ${totalCRMBonusDays > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400"}`}>
            {totalCRMBonusDays > 0 ? `+${totalCRMBonusDays}d` : "—"}
          </p>
          <p className="text-xs text-slate-400">{totalCRMBonusDays > 0 ? "this month" : "none this month"}</p>
        </div>

        {/* Net balance */}
        <div className={`rounded-2xl border p-5 ${netDays > 0 ? "border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30" : netDays < 0 ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30" : "border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900"}`}>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Net balance</p>
          <p className={`mt-2 text-2xl font-semibold ${netDays > 0 ? "text-rose-600" : netDays < 0 ? "text-emerald-700 dark:text-emerald-400" : "text-slate-400"}`}>
            {netDays > 0 ? `-${netDays}d` : netDays < 0 ? `+${Math.abs(netDays)}d` : "0"}
          </p>
          <p className="text-xs text-slate-400">
            {netDays === 0 && rawDeductionDays === 0 && "no adjustments"}
            {netDays === 0 && rawDeductionDays > 0 && "bonuses offset deductions"}
            {netDays > 0 && `after ${totalCRMBonusDays > 0 ? `${totalCRMBonusDays}d bonus` : "no bonus"}`}
            {netDays < 0 && "net positive this month"}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-brand-100 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-semibold text-slate-950 dark:text-white mb-4">Calendar</h2>
        <div className="grid grid-cols-7 gap-2">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
            <div key={day} className="text-center text-xs font-semibold text-slate-500 py-2">{day}</div>
          ))}
          {/* Empty cells for first-day offset */}
          {Array.from({ length: new Date(year, month, 1).getDay() }, (_, i) => <div key={`e${i}`} />)}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const dayNum = i + 1;
            const rec = monthRecords[dayNum];
            const isToday = dayNum === today.getDate();
            const isOff = offDays.has(dayNum);
            const dm = rec?.checkIn && !isOff ? calcDelayMinutes(rec.checkIn.at, workSchedule) : 0;
            const deductFrac = dm > 0 ? deductionForDelay(dm, workSchedule) : 0;
            const ds = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
            const dayCRMDeductions = crmDeductions.filter(d => d.date === ds && (d.kind ?? "deduction") === "deduction");
            const dayCRMBonuses = crmDeductions.filter(d => d.date === ds && d.kind === "bonus");

            const bgColor = isOff ? "bg-slate-100 dark:bg-slate-700" :
              dm > 0 ? "bg-amber-50 dark:bg-amber-950/30" :
              rec?.checkIn && rec?.checkOut ? "bg-emerald-50 dark:bg-emerald-950/30" :
              rec?.checkIn ? "bg-blue-50 dark:bg-blue-950/30" :
              "bg-rose-50 dark:bg-rose-950/30";
            const textColor = isOff ? "text-slate-400" :
              dm > 0 ? "text-amber-900 dark:text-amber-100" :
              rec?.checkIn && rec?.checkOut ? "text-emerald-900 dark:text-emerald-100" :
              rec?.checkIn ? "text-blue-900 dark:text-blue-100" :
              "text-rose-900 dark:text-rose-100";
            const borderColor = isToday ? "border-brand-700 dark:border-brand-300" : "border-brand-100 dark:border-slate-700";

            const holidayName = isOff ? getHolidayName(ds, workSchedule) : null;
            const hasDetail = dm > 0 || dayCRMDeductions.length > 0 || dayCRMBonuses.length > 0;
            return (
              <div
                key={dayNum}
                onClick={() => hasDetail && setSelectedDay(dayNum)}
                className={`rounded-lg border ${borderColor} ${bgColor} p-3 text-center min-h-[100px] flex flex-col justify-between ${hasDetail ? "cursor-pointer hover:ring-2 hover:ring-brand-700/40 transition" : ""}`}
              >
                <p className={`text-sm font-semibold ${textColor} ${isToday ? "ring-2 ring-brand-700 rounded-full w-6 h-6 flex items-center justify-center mx-auto" : ""}`}>
                  {dayNum}
                </p>
                {holidayName && (
                  <p className="mt-0.5 inline-block rounded-md bg-teal-100 dark:bg-teal-900/40 px-1 py-0.5 text-[9px] font-semibold leading-tight text-teal-700 dark:text-teal-300 truncate max-w-full" title={holidayName}>{holidayName}</p>
                )}
                {rec?.checkIn && (
                  <div className="text-xs space-y-0.5">
                    {dm > 0 && (
                      <p className="rounded px-1.5 py-0.5 bg-amber-200 text-amber-900 dark:bg-amber-900 dark:text-amber-100 font-semibold">
                        +{dm}m{deductFrac > 0 ? ` · ${deductionLabel(deductFrac)}` : ""}
                      </p>
                    )}
                    <p className={textColor}>{clock(rec.checkIn.at)}{rec.checkOut && ` → ${clock(rec.checkOut.at)}`}</p>
                    {rec.checkOut && <p className="text-slate-500">{Math.floor((new Date(rec.checkOut.at).getTime() - new Date(rec.checkIn.at).getTime()) / 3600000)}h</p>}
                  </div>
                )}
                {(dayCRMDeductions.length > 0 || dayCRMBonuses.length > 0) && (
                  <div className="mt-1 space-y-0.5">
                    {dayCRMDeductions.map(d => (
                      <p key={d.id} className="rounded px-1.5 py-0.5 bg-rose-200 text-rose-900 dark:bg-rose-900 dark:text-rose-100 text-xs font-semibold">
                        -{d.deductionDays}d
                      </p>
                    ))}
                    {dayCRMBonuses.map(b => (
                      <p key={b.id} className="rounded px-1.5 py-0.5 bg-emerald-200 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100 text-xs font-semibold">
                        +{b.deductionDays}d
                      </p>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Day detail modal ── */}
      {selectedDay !== null && (() => {
        const dayNum = selectedDay;
        // Read fresh from localStorage so we always see the latest note (not a stale prop snapshot)
        const ds = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
        const rec = readAttendanceRecord(ds);
        const dm = rec?.checkIn ? calcDelayMinutes(rec.checkIn.at, workSchedule) : 0;
        const deductFrac = dm > 0 ? deductionForDelay(dm, workSchedule) : 0;
        const dayCRMDeductions = crmDeductions.filter(d => d.date === ds && (d.kind ?? "deduction") === "deduction");
        const dayCRMBonuses = crmDeductions.filter(d => d.date === ds && d.kind === "bonus");
        return (
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setSelectedDay(null)}>
            <div className="w-full max-w-xs rounded-2xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                <p className="font-semibold text-slate-900 dark:text-white">{new Date(year, month, dayNum).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
                <button onClick={() => setSelectedDay(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"><X className="h-4 w-4" /></button>
              </div>
              <div className="px-5 py-4 space-y-3 text-sm">
                {dm > 0 && (
                  <DayNoteCard
                    color="amber"
                    title={`Late arrival · +${dm} min${deductFrac > 0 ? ` · ${deductionLabel(deductFrac)} deduction` : ""}`}
                    sub={rec?.checkIn ? `Checked in at ${clock(rec.checkIn.at)}` : undefined}
                    note={rec?.deductionNote}
                    noteKey="deductionNote"
                    dateStr={ds}
                  />
                )}
                {rec?.checkOut && (() => {
                  const em = calcEarlyMinutes(rec.checkOut.at, workSchedule);
                  return em > 0 ? (
                    <DayNoteCard
                      color="blue"
                      title={`Early departure · -${em} min`}
                      sub={`Checked out at ${clock(rec.checkOut.at)}`}
                      note={rec?.earlyNote}
                      noteKey="earlyNote"
                      dateStr={ds}
                    />
                  ) : null;
                })()}
                {dayCRMDeductions.map(d => (
                  <div key={d.id} className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 px-4 py-3 space-y-1">
                    <p className="font-semibold text-rose-800 dark:text-rose-200">Manager deduction · -{d.deductionDays}d</p>
                    {d.reason && <p className="text-xs text-rose-700 dark:text-rose-300">Note: {d.reason}</p>}
                  </div>
                ))}
                {dayCRMBonuses.map(b => (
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
    </div>
  );
}
