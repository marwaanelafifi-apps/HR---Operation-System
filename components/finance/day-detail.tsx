"use client";

import { readAttendanceRecord } from "@/lib/attendance-store";
import { clockLabel as clockFmt, delayMinutesFor as delayMinsForRecord } from "@/lib/attendance-view";
import type { CRMDeduction } from "@/lib/crm-store";
import { deductionForDelay, deductionLabel, type WorkSchedule } from "@/lib/work-schedule";

type Props = {
  viewYear: number;
  viewMonth: number;
  selectedDay: number;
  selectedEmp: string;
  schedule: WorkSchedule;
  crmDeductions: CRMDeduction[];
  setSelectedDay: (day: number | null) => void;
};

/** One day of the selected employee: late arrival, early departure, manager deductions and bonuses. */
export function FinanceDayDetail({ viewYear, viewMonth, selectedDay, selectedEmp, schedule, crmDeductions, setSelectedDay }: Props) {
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
}
